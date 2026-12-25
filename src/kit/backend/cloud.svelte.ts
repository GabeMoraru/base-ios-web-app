/* Sign-in and sync, when the app has a backend (app.config.ts firebase.apiKey; off by default: saves stay on the
   device). Every persisted value (kit/persisted.svelte.ts) is one document under the signed-in account:
   users/<uid>/docs/<storage key> = {updatedAt, j: JSON}; every record of a collection (kit/syncedRecords.svelte.ts) is
   one in the same shape under the collection's own path, which several accounts may share. Between the device and the account the newer copy wins, whole
   (last writer wins per document; firestore.rules refuse a write older than the stored copy). Offline, Firestore keeps
   writes and sends them later. A failed connection is quiet and retried; a refused write keeps the change on the device.
   Screens reach this only through src/app/account.ts. */
import {SvelteSet} from 'svelte/reactivity';
import appConfig from '../../../app.config.ts';
import {errorCode, reportUnlessConnectionError} from '../errors.ts';
import {onPersistedChange, persistedDocuments} from '../persisted.svelte.ts';
import {isHomeScreenApp} from '../platform.ts';
import {forgetEverythingSaved, loadSaved, save, storageKey} from '../storage.ts';
import {syncedCollections, type SyncedCollection} from '../syncedRecords.svelte.ts';
import {addReloadGuard} from '../update.ts';
import type {AuthUser, GeminiRequest, SyncBackend} from './backend.ts';

// a reload onto a new build waits while a sign-in or sign-out is under way (saved changes are safe across one anyway)
addReloadGuard(() => account.busy);

/** the dev server opened over Wi-Fi (http://<mac>.local:5173): the Firebase emulators on that Mac, under a demo-
    project, so it can never reach production */
const EMULATOR_HOST = import.meta.env.DEV && location.hostname.endsWith('.local') ? location.hostname : null;
/** how long sign-out waits for unsent changes before asking */
const SIGN_OUT_SEND_WAIT_MS = 3000;
/** which account the device's saves belong to: another account's sign-in starts from nothing */
const DEVICE_ACCOUNT_KEY = storageKey('deviceAccount', 1);

export const account = $state({
  /** the app has a backend: Settings offers sign-in */
  available: false,
  signedIn: false,
  /** whether someone is signed in is known (the backend loads after the first screen): offer sign-in only then */
  checked: false,
  /** the account's own copy of everything has arrived since launch, not just this device's cache of it */
  upToDate: false,
  email: '',
  /** a sign-in or sign-out is under way */
  busy: false,
  /** the last thing worth telling the user ('' for nothing) */
  message: '',
  /** sign-out found changes the account hasn't received: Settings offers to sign out anyway (signOutAnyway) */
  signOutWouldLoseChanges: false,
});

/** the documents (by path) with a change from this device that the account hasn't confirmed */
const unsentPaths = new SvelteSet<string>();
/** the account has this device's copy of a record: the app can be closed and nothing waits on it */
export const isInAccount = (path: string) => account.upToDate && !unsentPaths.has(path);

let backend: SyncBackend | null = null;
let backendLoading: Promise<SyncBackend> | null = null;
function loadBackend(): Promise<SyncBackend> {
  if (window.firebaseStandIn) return Promise.resolve(window.firebaseStandIn);
  // a failed load (an offline launch) is tried again on the next call
  return (backendLoading ??= import('./firebase.ts')
    .then(({createFirebaseBackend}) =>
      createFirebaseBackend(
        EMULATOR_HOST ? {...appConfig.firebase, projectId: 'demo-' + appConfig.slug} : appConfig.firebase,
        EMULATOR_HOST,
        appConfig.firebase.appCheckSiteKey ?? '',
      ),
    )
    .catch((error: unknown) => {
      backendLoading = null;
      throw error;
    }));
}

/** Starts sign-in state and sync, once at launch (main.ts). Does nothing when the app has no backend. */
export function startCloudSync() {
  // the test build never reaches a real project: only a test's stand-in (its sign-in iframe held the page's load)
  const realProject = !!appConfig.firebase.apiKey && import.meta.env.MODE !== 'test';
  account.available = !!(window.firebaseStandIn || realProject || EMULATOR_HOST);
  if (!account.available) return;
  const start = () =>
    loadBackend().then(
      (loaded) => {
        backend = loaded;
        // a failed redirect sign-in reports back only here
        loaded.getRedirectResult().catch((error: unknown) => (account.message = signInErrorMessage(error)));
        loaded.onAuthStateChanged((user) => {
          if (user) connect(loaded, user);
          else disconnect();
          account.checked = true;
        });
      },
      (error: unknown) => {
        console.warn('Sync backend could not load; trying again when the connection returns', error);
        addEventListener('online', start, {once: true});
      },
    );
  void start();
}

let stopSync = () => {};
function connect(sync: SyncBackend, user: AuthUser) {
  // the device's saves belong to the last account signed in here; another account starts from nothing
  const deviceAccount = loadSaved<string>(DEVICE_ACCOUNT_KEY);
  if (deviceAccount && deviceAccount !== user.uid) {
    forgetEverythingSaved();
    save(DEVICE_ACCOUNT_KEY, user.uid);
    location.reload();
    return;
  }
  save(DEVICE_ACCOUNT_KEY, user.uid);
  stopSync();
  account.signedIn = true;
  account.email = user.email ?? '';
  const kept = [{path: `users/${user.uid}/docs`, collection: persistedCollection}, ...syncedCollections];
  let stillToHear = kept.length;
  const stops = kept.map(({path, collection}) =>
    keepInStep(sync, path, collection, () => {
      if (--stillToHear === 0) account.upToDate = true;
    }),
  );
  stopSync = () => {
    for (const stop of stops) stop();
    unsentPaths.clear();
    stopSync = () => {};
    account.upToDate = false;
  };
}

/** the persisted() values as a collection: a fixed set of keys, so a document no value declares is ignored */
const persistedCollection: SyncedCollection = {
  keys: () => persistedDocuments.keys(),
  read(key) {
    const document = persistedDocuments.get(key);
    if (!document) throw new Error('No persisted document ' + key);
    return document.read();
  },
  applyIfNewer: (key, updatedAt, value) => persistedDocuments.get(key)?.applyIfNewer(updatedAt, value),
  onChange: onPersistedChange,
};

/** keeps a collection on this device and its Firestore documents in step; returns the stop */
function keepInStep(sync: SyncBackend, collectionPath: string, collection: SyncedCollection, onFirstHeard: () => void) {
  /** the newest updatedAt the account holds per document, as far as this device has heard */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping for the sync, never rendered
  const accountUpdatedAt = new Map<string, number>();
  let heardFromServer = false;

  function send(key: string) {
    const {updatedAt, value} = collection.read(key);
    // never changed here (a default value), or the account already has this copy or a newer one
    if (!updatedAt || updatedAt <= (accountUpdatedAt.get(key) ?? 0)) return;
    const path = `${collectionPath}/${key}`;
    unsentPaths.add(path);
    sync.setDocument(path, {updatedAt, j: JSON.stringify(value)}).then(
      () => {
        accountUpdatedAt.set(key, Math.max(updatedAt, accountUpdatedAt.get(key) ?? 0));
        // unless he changed it again meanwhile
        if (collection.read(key).updatedAt <= updatedAt) unsentPaths.delete(path);
      },
      (error: unknown) => {
        // refused as older than the account's copy: that copy arrives through the watch
        if (errorCode(error) === 'permission-denied' && (accountUpdatedAt.get(key) ?? 0) >= updatedAt) return;
        if (errorCode(error) === 'permission-denied') {
          console.error('The account refused a change to ' + key + '; it stays on this device', error);
          account.message = 'Couldn’t sync. Your changes stay on this iPhone.';
        } else reportUnlessConnectionError('Sending ' + key + ' failed', error);
      },
    );
  }

  const stopWatching = sync.watchDocuments(
    collectionPath,
    (snapshot) => {
      for (const synced of snapshot.docs) {
        // this device's own write echoed back before the server answered: not yet the account's copy
        if (synced.metadata.hasPendingWrites) continue;
        const data = synced.data() as {updatedAt?: unknown; j?: unknown};
        if (typeof data.updatedAt !== 'number' || typeof data.j !== 'string') continue;
        accountUpdatedAt.set(synced.id, Math.max(data.updatedAt, accountUpdatedAt.get(synced.id) ?? 0));
        collection.applyIfNewer(synced.id, data.updatedAt, JSON.parse(data.j));
      }
      // once the server's copy is known (not just this device's cache), send what is newer here
      if (!heardFromServer && !snapshot.metadata.fromCache) {
        heardFromServer = true;
        for (const key of collection.keys()) send(key);
        onFirstHeard();
      }
    },
    (error) => {
      if (errorCode(error) === 'permission-denied')
        account.message = 'This Google account doesn’t have access yet. Your changes stay on this iPhone.';
      reportUnlessConnectionError('Watching ' + collectionPath + ' failed', error);
    },
  );
  const stopListening = collection.onChange((key) => heardFromServer && send(key));
  return () => {
    stopWatching();
    stopListening();
  };
}

/** Asks Gemini, through Firebase (no key in the app: Firebase holds it, and App Check and sign-in guard it). Resolves
    to the reply's text; rejects with a `code`, and a `status` when a server answered. */
export function askGemini(request: GeminiRequest): Promise<string> {
  if (!backend || !account.signedIn)
    return Promise.reject(Object.assign(new Error('Gemini needs a signed-in account'), {code: 'unauthenticated'}));
  return backend.askGemini(request);
}

const signedOut = () => Promise.reject(Object.assign(new Error('Not signed in'), {code: 'unauthenticated'}));

/** Proof of who is signed in, for a server of the app's own (`Authorization: Bearer …`). The server must check it, for
    instance by reading a document of a shared space with it: firestore.rules then decide. Never send it anywhere else. */
export const accountToken = (): Promise<string> => (backend && account.signedIn ? backend.idToken() : signedOut());

/** Keeps a value that is written once, never changed, and too big for syncedRecords() (a photo), as the document `path`
    of a shared space. Offline, Firestore holds it and sends it later: resolves only once the server has it. */
export const keepInAccount = (path: string, value: unknown): Promise<void> =>
  backend && account.signedIn
    ? backend.setDocument(path, {updatedAt: Date.now(), j: JSON.stringify(value)})
    : signedOut();
/** what keepInAccount() kept, null when there is none (yet); rejects offline when this device never had it */
export async function readFromAccount(path: string): Promise<unknown> {
  const data = (await (backend && account.signedIn ? backend.getDocument(path) : signedOut())) as {j?: unknown} | null;
  return typeof data?.j === 'string' ? JSON.parse(data.j) : null;
}

function disconnect() {
  stopSync();
  account.signedIn = false;
  account.email = '';
}

const SIGN_IN_ERROR_MESSAGES: Record<string, string> = {
  'auth/network-request-failed': 'No connection. Try again.',
  'auth/too-many-requests': 'Too many tries. Wait a minute.',
  'auth/user-disabled': 'This account is disabled.',
  'auth/unauthorized-domain': 'Sign-in isn’t set up for this site yet.',
  'auth/popup-closed-by-user': '',
  'auth/cancelled-popup-request': '',
  'auth/user-cancelled': '',
};
const signInErrorMessage = (error: unknown) =>
  SIGN_IN_ERROR_MESSAGES[errorCode(error)] ?? 'Couldn’t sign in. Try again.';

export async function signInWithGoogle() {
  if (!backend) {
    account.message = 'Sign-in is still loading. Try again.';
    return;
  }
  const sync = backend;
  account.busy = true;
  account.message = '';
  try {
    // a Home Screen app refuses popups: leave the page for Google and come back signed in
    if (isHomeScreenApp()) await sync.signInWithRedirect();
    else
      await sync
        .signInWithPopup()
        .catch((error: unknown) =>
          /popup-blocked|operation-not-supported/.test(errorCode(error))
            ? sync.signInWithRedirect()
            : Promise.reject(error),
        );
  } catch (error) {
    account.message = signInErrorMessage(error);
  } finally {
    account.busy = false;
  }
}

/** Signs out and forgets this device's copy (the next person to sign in here never sees it). Asks first when changes
    haven't reached the account yet. */
export const signOut = () => signOutOfAccount({evenIfUnsent: false});
/** signs out even though some changes haven't reached the account: they are lost */
export const signOutAnyway = () => signOutOfAccount({evenIfUnsent: true});

async function signOutOfAccount({evenIfUnsent}: {evenIfUnsent: boolean}) {
  const sync = backend;
  if (!sync) return;
  account.busy = true;
  account.signOutWouldLoseChanges = false;
  account.message = '';
  try {
    if (!evenIfUnsent) {
      const sent = await Promise.race([
        sync.waitForPendingWrites().then(() => true),
        new Promise<boolean>((done) => setTimeout(() => done(false), SIGN_OUT_SEND_WAIT_MS)),
      ]);
      if (!sent) {
        account.message = 'Some changes haven’t reached your account yet. Signing out now loses them.';
        account.signOutWouldLoseChanges = true;
        return;
      }
    }
    try {
      await sync.signOut();
    } catch (error) {
      reportUnlessConnectionError('Sign-out failed', error);
      account.message = 'Couldn’t sign out. Try again.';
      return;
    }
    await sync
      .clearCache()
      .catch((error: unknown) =>
        console.error('Could not clear Firestore’s cache after sign-out: the account’s documents may remain', error),
      );
    forgetEverythingSaved();
    location.reload();
  } finally {
    account.busy = false;
  }
}
