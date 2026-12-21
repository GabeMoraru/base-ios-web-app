# Base

A base for iPhone Home Screen web apps: Svelte 5, Vite and TypeScript, with three.js for 3D, optional Firebase sign-in
and sync, a motion system whose every tap is tested to animate, and a CI that merges and deploys a passing PR by itself.
Fork it (GitHub "Use this template") and run `npm run create-app` to start a new app. Published to GitHub Pages.

## What you get

- **Home Screen first**: safe areas at both edges (status bar blur, home indicator, keyboard), the WebKit full-height
  fix, launch screens for every iPhone, an icon pipeline, offline launch, and reload onto a new deploy.
- **Add to Home Screen guide**: a miniature iPhone acting out each tap with the app's own icon and name, offered once.
- **Screens and sheets**, iOS style: a navigation stack with View Transitions and edge-swipe back, large titles that
  move into a frosted bar, stacking bottom sheets you can flick away, haptics.
- **2D and 3D scenes**: a `Stage` that runs a canvas 2D or three.js scene, sizes it, pauses it, and frees it.
- **Saves**: device saves per app, synced to a Google account when Firebase is configured (BACKEND.md).
- **Guard rails**: layered imports, house rules, docs that can't go stale, and tests that crawl every tap.

## Development

```sh
npm ci && npm run test:install   # dependencies + Playwright's Chromium and WebKit
npm run dev                      # dev server (?fresh forgets this app's saves); on an iPhone: http://<mac>.local:5173
npm run check                    # ESLint, Prettier, svelte-check, production build, at once
npm test                         # every test/*.js; one: node test/taps.js
npm run test:quick               # all but the two tap crawlers
npm run test:webkit              # the layout and guide tests in WebKit (Safari's engine)
npm run assets                   # icons and launch screens from brand/icon.svg and app.config.ts
npm run create-app -- --help     # turn a copy of the base into a new app
npm run sync-base                # pull the base's latest kit, tests and CI into an app
```

| Path                            | What                                                                        |
| ------------------------------- | --------------------------------------------------------------------------- |
| `app.config.ts`                 | the app's identity: name, slug, colors, Firebase config                     |
| `src/main.ts`, `src/App.svelte` | entry and shell (the current screen, sheets)                                |
| `src/model/`                    | the app's rules, pure (Node-testable)                                       |
| `src/app/`                      | state and the changes a tap makes                                           |
| `src/ui/`                       | `screens/`, `sheets/`, `parts/`, `scenes/`                                  |
| `src/kit/`                      | the base: navigation, sheets, motion, stage, saves, backend, offline, guide |
| `src/styles/`                   | the look: `theme.css` tokens, `components.css`                              |
| `brand/`, `public/`             | icon art; generated icons, launch screens, the service worker               |
| `scripts/`                      | shell plugin, assets, create-app, sync-base, parallel check                 |
| `test/`                         | Playwright and Node suites; `support/` harness, scenes, CI groups           |

Changes land through pull requests: CI runs `npm run check` and the tests in parallel jobs; a passing PR by the owner
merges itself, and the merge publishes CI's build to GitHub Pages (Settings › Pages › Source: GitHub Actions).
Agents: CLAUDE.md (and CLAUDE-KIT.md, which it imports).
