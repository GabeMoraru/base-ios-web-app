// An in-memory stand-in for the Firebase backend (src/kit/backend/firebase.ts): the same SyncBackend interface, set as
// window.firebaseStandIn before the app starts. Use: page.addInitScript(fakeFirebase, seed).
// Accounts and documents live in sessionStorage, so they survive reloads (a sign-out reloads the app).
// seed (applied on the first load only): uid = already signed in (with seed.email), docs = {path: {updatedAt, j}}.
// It follows firestore.rules: only the signed-in account's users/<uid>/docs/*, shaped {updatedAt, j}, never older than
// the stored copy. Knobs, set on window in the page:
// - googleAs = an email: Google sign-in signs in that account (new emails get a new uid); unset = the popup is closed
// - popupError = a code: the popup fails with it ('auth/popup-blocked' falls back to the redirect)
// - refuseWrites: every write is refused (permission-denied); writesHang: writes never reach the server (offline)
// - firebaseStandIn.remoteWrite(path, value): another device writes a document (watchers hear it)
// - firebaseStandIn.documents(): every stored document
// - sessionStorage 'standInCacheCleared' = '1' once sign-out cleared the cache; window.redirected after a redirect
export default function fakeFirebase(seed = {}) {
  if (!sessionStorage.getItem('standInSeeded')) {
    sessionStorage.setItem('standInSeeded', '1');
    if (seed.uid) {
      sessionStorage.setItem('standInUser', seed.uid);
      sessionStorage.setItem(
        'standInAccounts',
        JSON.stringify({[seed.uid]: {email: seed.email ?? 'friend@example.com'}}),
      );
    }
    if (seed.docs) sessionStorage.setItem('standInDocs', JSON.stringify(seed.docs));
  }
  const load = (key) => JSON.parse(sessionStorage.getItem(key) || '{}'),
    keep = (key, value) => sessionStorage.setItem(key, JSON.stringify(value));
  const accounts = load('standInAccounts'),
    docs = load('standInDocs'),
    authListeners = [],
    watchers = [];
  const userOf = (uid) => (uid ? {uid, email: accounts[uid]?.email ?? null} : null);
  let current = userOf(sessionStorage.getItem('standInUser'));
  const fail = (code) => Promise.reject(Object.assign(new Error(code), {code}));
  const become = (user) => {
    current = user;
    if (user) sessionStorage.setItem('standInUser', user.uid);
    else sessionStorage.removeItem('standInUser');
    authListeners.forEach((listener) => setTimeout(() => listener(current), 0));
  };
  const google = () => {
    const email = window.googleAs;
    if (!email) return fail('auth/popup-closed-by-user');
    let uid = Object.keys(accounts).find((key) => accounts[key].email === email);
    if (!uid) {
      uid = 'u' + (Object.keys(accounts).length + 1);
      accounts[uid] = {email};
      keep('standInAccounts', accounts);
    }
    become(userOf(uid));
    return Promise.resolve({user: current});
  };
  const parentOf = (path) => path.slice(0, path.lastIndexOf('/'));
  const snapshotOf = (collectionPath) => ({
    metadata: {fromCache: false},
    docs: Object.entries(docs)
      .filter(([path]) => parentOf(path) === collectionPath)
      .map(([path, value]) => ({id: path.split('/').pop(), data: () => value})),
  });
  const notify = (collectionPath) =>
    watchers
      .filter((watcher) => watcher.collectionPath === collectionPath)
      .forEach((watcher) => setTimeout(() => watcher.next(snapshotOf(collectionPath)), 5));
  // firestore.rules, in short
  const mayWrite = (path, value) => {
    const match = /^users\/([^/]+)\/docs\/([^/]+)$/.exec(path);
    return (
      !!current &&
      !!match &&
      match[1] === current.uid &&
      Object.keys(value).sort().join() === 'j,updatedAt' &&
      typeof value.j === 'string' &&
      typeof value.updatedAt === 'number' &&
      (!docs[path] || value.updatedAt > docs[path].updatedAt)
    );
  };

  window.firebaseStandIn = {
    get currentUser() {
      return current;
    },
    onAuthStateChanged(listener) {
      authListeners.push(listener);
      setTimeout(() => listener(current), 10);
      return () => authListeners.splice(authListeners.indexOf(listener), 1);
    },
    signInWithPopup: () => (window.popupError ? fail(window.popupError) : google()),
    // the real one leaves the page and comes back signed in
    signInWithRedirect: () => {
      window.redirected = true;
      return google();
    },
    getRedirectResult: () => Promise.resolve(null),
    signOut: () => Promise.resolve(become(null)),
    waitForPendingWrites: () => (window.writesHang ? new Promise(() => {}) : Promise.resolve()),
    clearCache() {
      sessionStorage.setItem('standInCacheCleared', '1');
      return Promise.resolve();
    },
    watchDocuments(collectionPath, next, failWatch) {
      if (!current || collectionPath !== `users/${current.uid}/docs`) {
        setTimeout(() => failWatch(Object.assign(new Error('permission-denied'), {code: 'permission-denied'})), 0);
        return () => {};
      }
      const watcher = {collectionPath, next};
      watchers.push(watcher);
      setTimeout(() => next(snapshotOf(collectionPath)), 10);
      return () => watchers.splice(watchers.indexOf(watcher), 1);
    },
    setDocument(path, value) {
      if (window.writesHang) return new Promise(() => {});
      if (window.refuseWrites || !mayWrite(path, value)) return fail('permission-denied');
      docs[path] = value;
      keep('standInDocs', docs);
      notify(parentOf(path));
      return Promise.resolve();
    },
    remoteWrite(path, value) {
      docs[path] = value;
      keep('standInDocs', docs);
      notify(parentOf(path));
    },
    documents: () => structuredClone(docs),
  };
}
