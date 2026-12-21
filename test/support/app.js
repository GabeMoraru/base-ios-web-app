// Opens the app in Chromium as an iPhone would show it, once its modules expose window.T (src/main.ts). TEST_BROWSER=webkit
// runs a file in Playwright's WebKit instead (Safari's engine, not iOS itself): CI runs groups.js's WEBKIT files so.
// Tests run against one build of the app (`vite build --mode test`: the production bundle plus window.T), served
// statically. `npm test` builds it once for every file (test/support/setup.js passes APP_TEST_URL); a file run on its
// own builds its own.
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium, webkit} from 'playwright';
import {build, preview} from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));

/** iPhones the layout tests fit (points): the SE, the base model, the Pro, the Pro Max. Insets: the status bar (Dynamic
    Island on all but the SE) and the home indicator. */
export const IPHONES = {
  se: {width: 375, height: 667, safeTop: 20, safeBottom: 0},
  base: {width: 393, height: 852, safeTop: 59, safeBottom: 34},
  pro: {width: 402, height: 874, safeTop: 62, safeBottom: 34},
  proMax: {width: 440, height: 956, safeTop: 62, safeBottom: 34},
};
/** a desktop browser window: the app shows as a centered phone-width column (kit/styles/kit.css --app-column-width) */
export const DESKTOP = {width: 1280, height: 800, safeTop: 0, safeBottom: 0, desktop: true};
/** the phone a test uses when the size is not the point */
export const PHONE = IPHONES.pro;

/** Builds the test bundle into a temporary folder and serves it; `close()` stops the server and removes the folder. */
export async function serveTestBuild() {
  const outDir = mkdtempSync(join(tmpdir(), 'app-test-'));
  await build({root, mode: 'test', logLevel: 'error', build: {outDir, emptyOutDir: true}});
  const server = await preview({root, logLevel: 'error', build: {outDir}, preview: {host: '127.0.0.1', port: 0}});
  return {
    url: server.resolvedUrls.local[0],
    server,
    outDir,
    close: async () => {
      await server.close();
      rmSync(outDir, {recursive: true, force: true});
    },
  };
}

let ownServer;
export const appUrl = async () => {
  if (process.env.APP_TEST_URL) return process.env.APP_TEST_URL;
  ownServer ??= serveTestBuild().then((served) => {
    // never keep a finished test process alive, and leave no build behind
    served.server.httpServer.unref();
    process.once('exit', () => rmSync(served.outDir, {recursive: true, force: true}));
    return served;
  });
  return (await ownServer).url;
};

const TEST_BROWSER = process.env.TEST_BROWSER ?? 'chromium';
if (!['chromium', 'webkit'].includes(TEST_BROWSER))
  throw new Error(`TEST_BROWSER=${TEST_BROWSER}: expected chromium or webkit`);
/** Chromium with WebGL in software (CI runners have no GPU), so 3D scenes run in every test; or WebKit (TEST_BROWSER) */
export const launch = () =>
  TEST_BROWSER === 'webkit'
    ? webkit.launch()
    : chromium.launch({args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']});

/** A page sized like `phone` (IPHONES), with touch and the given reduced-motion preference. */
export async function newPhonePage(browser, {phone = PHONE, reducedMotion = 'no-preference', userAgent} = {}) {
  const context = await browser.newContext({
    viewport: {width: phone.width, height: phone.height},
    // 1×: CSS layout is the same at any pixel ratio, and software WebGL (no GPU on CI) costs a quarter as much
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: false,
    reducedMotion,
    userAgent,
  });
  const page = await context.newPage();
  // CSS env(safe-area-inset-*) is 0 in Chromium: the phone's insets stand in for it (kit/styles/kit.css --safe-*)
  await page.addInitScript(
    ({safeTop, safeBottom}) =>
      addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = `html:root{--safe-top:${safeTop}px;--safe-bottom:${safeBottom}px}`;
        document.head.append(style);
      }),
    phone,
  );
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  return page;
}

// Every CSS, WAAPI and View Transition animation plays this many times faster, so a tap does not wait for motion to
// land (Playwright taps only still elements). Timers are untouched: app waits shrink through T.pace (kit/pace).
const ANIMATION_SPEED = 10;
// the rate holds only while its devtools session stays attached: one per page, kept
const sessions = new WeakMap();
/** Sets how many times faster than real time the page's animations play, from now on and after reloads. Chromium only
    (a devtools protocol call): WebKit plays them in real time, so a WebKit run is slower, never different. */
export async function setAnimationSpeed(page, playbackRate) {
  if (TEST_BROWSER === 'webkit') return;
  if (!sessions.has(page)) sessions.set(page, page.context().newCDPSession(page));
  await (await sessions.get(page)).send('Animation.setPlaybackRate', {playbackRate});
}

/** Opens the app, fresh (nothing saved) unless `keepSaved`, and waits `settleMs` once its modules are up. */
export default async function open(page, {settleMs = 250, animationSpeed = ANIMATION_SPEED, keepSaved = false} = {}) {
  if (animationSpeed !== 1) await setAnimationSpeed(page, animationSpeed);
  await page.goto(await appUrl());
  if (!keepSaved) {
    const hadSaves = await page.evaluate(() => {
      const count = localStorage.length;
      localStorage.clear();
      return count > 0;
    });
    if (hadSaves) await page.reload();
  }
  await page.waitForFunction(() => window.T);
  await page.waitForTimeout(settleMs);
}

/** Waits until no finite animation runs (entrances landed); endless loops don't count. Use it instead of fixed waits.
    Checked in animation frames: WebKit applies an animation's end only in a rendering update, so between frames (a
    starved CI runner) a finished entrance can still hold its last sampled transform. */
export const waitForStillness = (page, timeout = 15000) =>
  page.waitForFunction(
    () =>
      !document
        .getAnimations()
        .some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity),
    null,
    {timeout, polling: 'raf'},
  );

/** Runs `run` on each item in turn. Pages that render 3D in software (CI has no GPU) starve each other when run side
    by side, and a starved page fails on time, not on behavior: heavy per-phone loops go one at a time. */
export async function oneAtATime(items, run) {
  for (const item of items) await run(item);
}
