/* The app's identity, in one place. Read by vite.config.ts (page title, manifest, launch screens), scripts/assets.js
   (icons and launch screens), the Add to Home Screen guide, the service worker's cache name and the sync
   backend's storage keys (src/kit/backend/cloud.svelte.ts).
   Plain data, erasable TypeScript only: Node imports this file directly (scripts, tests, CI).
   `npm run create-app` rewrites it for a new app; after changing colors, the name or brand/ run `npm run assets`. */

export interface AppConfig {
  /** full name: the launch screen, the share sheet, the manifest */
  name: string;
  /** under the Home Screen icon: 12 characters at most or iOS truncates it */
  shortName: string;
  /** one sentence: the page description and the manifest */
  description: string;
  /** lowercase letters, digits and dashes: the GitHub repository, the Pages path (/<slug>/), storage keys, caches */
  slug: string;
  /** the screen behind everything from the first paint: the launch screen, the manifest, the html background. The
      status bar draws white text over it (black-translucent), so keep it dark. */
  backgroundColor: string;
  /** the launch screen's name and the accent the theme starts from (src/styles/theme.css reads its own copy) */
  accentColor: string;
  /** Firebase web config (not a secret: firestore.rules decide who reads what). Empty apiKey = no sign-in, saves stay
      on the device. See BACKEND.md.
      appCheckSiteKey: only an app that asks Gemini needs one. */
  firebase: {apiKey: string; authDomain: string; projectId: string; appId: string; appCheckSiteKey?: string};
}

const config: AppConfig = {
  name: 'Base',
  shortName: 'Base',
  description: 'A starting point for iPhone Home Screen apps.',
  slug: 'base-ios-web-app',
  backgroundColor: '#000000',
  accentColor: '#0a84ff',
  firebase: {apiKey: '', authDomain: '', projectId: '', appId: ''},
};

export default config;
