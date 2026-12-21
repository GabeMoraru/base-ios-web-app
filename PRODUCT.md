# Base

<!-- impeccable:product-schema 1 -->

## Platform

web, used on iPhone from a Safari Add to Home Screen icon (standalone) first; on desktop as a centered phone-width column.

## Stack

Svelte 5 (runes) + strict TypeScript + Vite, three.js for 3D, optional Firebase sign-in and sync. Published to GitHub
Pages. Conventions: CLAUDE-KIT.md.

## Users

The owner, building passion projects for themselves, friends and family; and the agents building them. Each app made
from the base has its own users: describe them in that app's PRODUCT.md.

## Product Purpose

Remove the setup between an app idea and a polished, tested iPhone app: every new app starts with the Home Screen
behavior, motion, layout rules, tests and deploy pipeline already right, and spends its effort on what makes it itself.

## Product Principles

- Feels native: iPhone gestures, safe areas, haptics, sheets, no web-page tells (no stuck hover, no zoom, no text selection).
- Every interaction animates, and reduced motion is respected; tests enforce both.
- Fast on a phone: a small first bundle, lazy 3D and backend, frames only while something moves.
- Open-ended: the kit gives screens, sheets and a stage; an app may be a list, a game or a full-screen 3D world.
- Free to run: GitHub Pages hosting, Firebase's free plan only when an app needs accounts.
