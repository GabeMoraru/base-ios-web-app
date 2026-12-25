/* The real sync backend: Firebase Auth (Google sign-in) and Firestore, behind SyncBackend. The only file that imports
   Firebase (eslint.config.js); cloud.svelte.ts loads it on demand, so the first screen never waits for the SDK. */
import {initializeApp, type FirebaseOptions} from 'firebase/app';
import {
  GoogleAuthProvider,
  connectAuthEmulator,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence,
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocFromCache,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  terminate,
  waitForPendingWrites,
} from 'firebase/firestore';
import type {GeminiRequest, SyncBackend} from './backend.ts';

/** a long video takes Gemini up to four minutes */
const GEMINI_TIMEOUT_MS = 300_000;

/** emulatorHost: the Mac running the Firebase emulators (ports in firebase.json); null for production.
    appCheckSiteKey: the reCAPTCHA Enterprise key Firebase AI Logic requires; '' when the app never asks Gemini */
export function createFirebaseBackend(
  config: FirebaseOptions,
  emulatorHost: string | null,
  appCheckSiteKey: string,
): SyncBackend {
  const app = initializeApp(config),
    auth = getAuth(app),
    google = new GoogleAuthProvider();
  // the account's documents stay readable and writable without signal; writes go out when it returns
  const firestore = initializeFirestore(app, {
    localCache: persistentLocalCache({tabManager: persistentMultipleTabManager()}),
  });
  if (emulatorHost) {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, {disableWarnings: true});
    connectFirestoreEmulator(firestore, emulatorHost, 8080);
  }
  // loaded with the first question: most launches ask nothing, and App Check brings Google's reCAPTCHA script with it
  let geminiLoading: Promise<typeof import('firebase/ai')> | null = null;
  const loadGemini = () =>
    (geminiLoading ??= Promise.all([import('firebase/ai'), import('firebase/app-check')])
      .then(([ai, appCheck]) => {
        appCheck.initializeAppCheck(app, {
          provider: new appCheck.ReCaptchaEnterpriseProvider(appCheckSiteKey),
          isTokenAutoRefreshEnabled: true,
        });
        return ai;
      })
      .catch((error: unknown) => {
        geminiLoading = null;
        throw error;
      }));
  async function askGemini({model, prompt, videoUrl, replySchema}: GeminiRequest): Promise<string> {
    if (!appCheckSiteKey) throw new Error('app.config.ts firebase.appCheckSiteKey is empty: Gemini refuses this app');
    const {AIError, GoogleAIBackend, ThinkingLevel, getAI, getGenerativeModel} = await loadGemini();
    const gemini = getGenerativeModel(
      getAI(app, {backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true}),
      {
        model,
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: replySchema,
          // answers a video in about 30 seconds instead of two minutes, as accurate in our trials
          thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
        },
      },
      {timeout: GEMINI_TIMEOUT_MS},
    );
    try {
      const {response} = await gemini.generateContent([
        {type: 'fileData', fileData: {mimeType: 'video/mp4', fileUri: videoUrl}},
        {type: 'text', text: prompt},
      ]);
      return response.text();
    } catch (error) {
      if (!(error instanceof AIError)) throw error;
      throw Object.assign(new Error(error.message), {code: error.code, status: error.customErrorData?.status ?? 0});
    }
  }
  return {
    get currentUser() {
      return auth.currentUser;
    },
    onAuthStateChanged: (callback) => onAuthStateChanged(auth, callback),
    signInWithPopup: () => signInWithPopup(auth, google),
    signInWithRedirect: () => signInWithRedirect(auth, google),
    getRedirectResult: () => getRedirectResult(auth),
    signOut: () => signOut(auth),
    waitForPendingWrites: () => waitForPendingWrites(firestore),
    clearCache: async () => {
      await terminate(firestore);
      await clearIndexedDbPersistence(firestore);
    },
    watchDocuments: (collectionPath, next, fail) =>
      onSnapshot(collection(firestore, collectionPath), {includeMetadataChanges: true}, next, fail),
    setDocument: (path, value) => setDoc(doc(firestore, path), value),
    getDocument: async (path) => {
      const document = doc(firestore, path);
      const snapshot = await getDocFromCache(document).catch(() => getDoc(document));
      return snapshot.data() ?? null;
    },
    askGemini,
    idToken: () => (auth.currentUser ? auth.currentUser.getIdToken() : Promise.reject(new Error('Not signed in'))),
  };
}
