# Plan 031: Make the app friendlier for first-time and everyday visitors

> **Executor instructions**: This plan has an audit phase and an implement
> phase. One commit per improvement (conventional commit messages). If a STOP
> condition occurs, stop and report. A reviewer dispatched you and maintains
> `plans/README.md`; do NOT edit it. Do NOT push, open PRs, or merge. Work only
> in your worktree. This is Next.js 16.4.3 with breaking changes: read the
> relevant guide in `node_modules/next/dist/docs/` before using any Next API.
>
> **Drift check (run first)**: `git log --oneline -1` should be on or after `b08c0cb`.

## Status

- **Priority**: P1 · **Effort**: M · **Risk**: LOW–MED · **Planned at**: `b08c0cb`, 2026-12-26
- **Category**: UX / accessibility

## Context

Econ Papers Terminal (live: https://econ-papers-terminal.app) is a
links-first daily feed of new economics papers (NBER, CEPR, World Bank WPS,
top-five and field journals) for economics researchers. Routes: `/` (feed with
field/method/source lenses, "N new since last visit", keyboard shortcuts j/k/s/o/
Enter///?), `/papers` (catalog browser with URL filters), `/papers/[id]` (paper
dossier), `/saved` (browser-local saved papers with import/export), `/game`
(Paper Swipe), `/sources` (source monitor), `/project` (about), `/changelog`.
Components are in `src/components/`; styles use CSS variables in
`src/app/globals.css` (light/dark). There is a command palette
(`command-palette.tsx`) and a shortcuts help (`feed-shortcuts-help.tsx`).

The owner asked to improve the app's "friendliness": how quickly a new
visitor understands what it is and how to use it, and how pleasant everyday use
is, without a redesign.

## Hard boundaries (another executor is editing these files in parallel)

Do NOT edit: `src/components/icons.tsx`, `src/lib/client-data.ts`,
`next.config.ts`, `scripts/**`, the data-loading logic in
`src/components/saved-view.tsx` (its hooks and `useListCatalog` calls — copy
changes in its JSX are fine), `src/components/use-list-catalog.ts`,
`src/generated/**`, `public/generated/**`. Do not add dependencies. Do not
change the visual identity (fonts, palette, layout grid). Do not add tracking.
Do not change URLs or paper ids.

## Phase A — Audit (no code changes)

1. `npm ci` (if needed) then `npm run dev` on port 3200. Visit every route at
   desktop width (1280) and mobile width (390), light and dark mode, with empty
   localStorage and with a few saved papers. Use whatever browser automation you
   have to take screenshots; save them under your scratch dir.
2. Write a ranked list of friction points (max 15), each with route, what a
   first-time visitor would struggle with, evidence (screenshot or file:line),
   and the proposed fix. Look in particular at:
   - First visit: is it clear in one glance what this is, what the lenses do,
     where papers come from, and how fresh the data is?
   - Empty / zero-result states: feed with filters that match nothing, `/saved`
     with nothing saved (should explain saving is per-browser and point to the
     star), search with no results (offer clearing filters).
   - Discoverability: keyboard shortcuts and command palette hint, what the
     star / arrow / card title each do.
   - Mobile: tap targets ≥ 40px for primary controls, sidebar/nav usability,
     horizontal overflow, readable abstract text.
   - Accessibility: visible focus rings, `aria-label`s on icon-only buttons,
     heading order, contrast of faint text (WCAG AA 4.5:1 for body text),
     `prefers-reduced-motion` respected for transitions and the game.
   - Errors / 404: the unknown-paper page and data-load errors offer a way back.
   - Paper page: easy to copy a citation or link? (A "Copy link" or
     "Copy citation" action is in scope if missing; keep it client-only.)
3. Put the list at the top of your final report.

## Phase B — Implement

Implement the top items you can do safely within the boundaries, roughly 6–10
small improvements. Prefer copy, empty states, hints, focus/ARIA, mobile
spacing, and small client-only actions over new pages. Keep each change small
and in its own commit. Use existing components (`LoadError`, `LoadingRows`,
chips, `SaveButton`) and CSS variables. Any persisted UI state (e.g. a
dismissible first-visit hint) must use the existing safe-storage pattern in the
codebase (search for how feed prefs are stored) and must not cause hydration
mismatches (server render must equal first client render).

## Verification

1. `npm run validate` passes (lint, typecheck, test, build, bundle check,
   catalog). Restore any tracked generated file the build rewrites.
2. Re-run the Phase A walkthrough on your HEAD: before/after screenshots for
   each change (desktop + mobile, light + dark where relevant).
3. No hydration warnings or console errors on any route.
4. Keyboard-only pass: Tab through `/`, `/saved`, a paper page; every
   interactive element has a visible focus ring and an accessible name.

## STOP conditions

- An improvement requires editing a file in the hard-boundary list → skip it and
  list it in the report as "needs follow-up".
- Hydration mismatch you cannot resolve → revert that change.

## Report

Phase A ranked list; then commits (sha + subject) with before/after screenshot
paths; skipped items with reasons.
