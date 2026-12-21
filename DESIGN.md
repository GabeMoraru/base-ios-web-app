# Design

A starting point, not a style: an app made from the base replaces this file with its own design system (the impeccable
plugin's document command can record it from the finished screens). The look lives in `src/styles/theme.css` as tokens; components read tokens only (`test/conventions.js`). This file says
what each is for. A new app replaces the palette and type with its own and keeps the roles.

## Starter look: ink night

A dark, quiet base so each app's own color and 3D work carry the personality.

- Background `--color-background` (`#0d0f14`, also `backgroundColor` in `app.config.ts`): the page, the launch screen.
  Always dark: the status bar's text is white.
- Surfaces: `--color-surface` (cards, sheets), `--color-surface-raised` (buttons, fields), `--color-surface-pressed`
  (the `:active` state). Lines: `--color-line`, hairline 0.5–1 px.
- Text: `--color-text`, `--color-text-muted` (secondary), `--color-text-faint` (placeholders, hints).
- Accent `--color-accent` (also `accentColor`): the one main action per view, focus rings, the 3D orb. Warm
  `--color-warm`: favorites and highlights. `--color-danger`, `--color-success`: meaning only.

## Type

SF Pro (system) for text, SF Pro Rounded (`ui-rounded`) for display: no font download, native feel. Scale:
`--font-large-title` 34, `--font-title` 22, `--font-headline` 17 semibold, `--font-body` 17, `--font-callout` 15,
`--font-caption` 12. Fields stay at 16 px or more (iOS zooms into smaller ones).

## Shape and space

Radii `--radius-small` 10, `--radius-medium` 16 (rows, buttons), `--radius-large` 24 (cards), `--radius-sheet` 28.
A 4 px spacing grid (`--space-1` … `--space-8`); `--page-gutter` 20. Tap targets ≥ 44 px (`--tap-min`).

## Motion

`--ease-out` settles in (most things), `--ease-in` exits, `--ease-spring` pops and snap-backs, `--ease-sheet` and
`--ease-screen` the iOS sheet and push curves. Durations `--duration-fast` 150 ms (also the longest fade reduced motion allows) (presses, color), `--duration-base`
280 ms, `--duration-slow` 460 ms (sheets), `--duration-screen` 420 ms (push and pop).

## Components

Buttons: `.button` (`.primary` for the one main action, `.danger`), `.barButton` (round glass, 44 px, in bars and sheet
heads). Grouped lists: `.group`, `.groupRow`, `.groupLabel` (settings style). Fields: `.field`. Cards carry
`--shadow-raised`; floating things (toasts) `--shadow-floating`.
