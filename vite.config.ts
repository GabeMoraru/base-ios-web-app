import {svelte} from '@sveltejs/vite-plugin-svelte';
import {defineConfig} from 'vite';
import appConfig from './app.config.ts';
import {appShellPlugin} from './scripts/app-shell.js';

export default defineConfig({
  plugins: [svelte(), appShellPlugin(appConfig)],
  // relative URLs: GitHub Pages serves the app under /<repository>/
  base: './',
  // the live preview over Wi-Fi on an iPhone: http://<mac>.local:5173
  server: {allowedHosts: ['.local']},
  // Firebase is imported lazily; pre-bundled so the dev server doesn't reload on the first sign-in
  optimizeDeps: {include: ['firebase/app', 'firebase/auth', 'firebase/firestore', 'three']},
  // three.js and Firebase are lazy chunks over the default warning size
  build: {target: ['es2022', 'safari18', 'chrome120'], chunkSizeWarningLimit: 800},
});
