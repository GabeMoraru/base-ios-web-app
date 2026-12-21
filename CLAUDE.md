# Notes for agents

@CLAUDE-KIT.md

The base's conventions are above (CLAUDE-KIT.md, shared by every app made from the base). This file is the app's own:
what it is, its rules and its exceptions. Product and look: PRODUCT.md, DESIGN.md. Commands and layout: README.md.

## This app: the starter

base-ios-web-app's own app is a small idea board that exercises every part of the kit, as an example to copy from:

- `model/ideas.ts` (rules, pure) → `app/ideas.svelte.ts` (state: `board`, a `persisted()` value; the changes a tap
  makes) → `ui/screens/Home.svelte` (a 3D hero, the list), `IdeaScreen.svelte` (a pushed screen with a 2D sketch pad),
  `Playground.svelte` (an immersive 3D screen), sheets `AddIdeaSheet.svelte` (a field over the keyboard) and
  `SettingsSheet.svelte` (account, Add to Home Screen).
- Deleting an idea from its own screen pops back with the removal in `alongside`, then offers Undo.

## Starting a new app from the base

1. On GitHub: "Use this template" on base-ios-web-app (or `gh repo create <name> --template GabeMoraru/base-ios-web-app
--public --clone`), then `npm ci && npm run test:install`.
2. `npm run create-app -- --name "…" --short-name "…" --slug <repository name> --description "…"` (colors optional):
   rewrites `app.config.ts`, the theme's two brand colors, PRODUCT.md, this file's app notes, and removes the starter
   (`--keep-starter` keeps it) and the base-only tooling (itself and its test; `BASE_ONLY_FILES`).
3. Draw `brand/icon.svg`, `npm run assets`. Fill PRODUCT.md and DESIGN.md with the owner before building screens.
4. Enable Pages: `gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow`. Then work in PRs (auto-merge).
