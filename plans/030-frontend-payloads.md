# Plan 030: Smaller pages and fewer downloads for visitors

> **Executor instructions**: Follow the steps in order, one commit per step
> (conventional commit messages). Run every verification and confirm the
> expected result before moving on. If a STOP condition occurs, stop and report;
> do not improvise. A reviewer dispatched you and maintains `plans/README.md`;
> do NOT edit it. Do NOT push, open PRs, or merge. Work only in your worktree.
> This is Next.js 16.4.3: read the relevant guide in `node_modules/next/dist/docs/`
> before using any Next API (e.g. `headers()` in next.config).
>
> **Drift check (run first)**: `git diff --stat b08c0cb..HEAD -- src/ next.config.ts scripts/lib/artifacts.mjs`
> Any change outside `plans/` → compare against the excerpts; mismatch = STOP.

## Status

- **Priority**: P2 · **Effort**: M · **Risk**: LOW · **Planned at**: `b08c0cb`, 2026-12-26
- **Category**: frontend performance

## Why this matters

Measured on the live site (2026-12-24):
- `/saved` downloads `list-catalog.json` (215,136 B brotli) and `archive.json`
  (111,467 B brotli) even when the visitor has saved nothing.
- `/` is 701,934 B of raw HTML (37 KB brotli); 268 inline SVGs = 369,346 B.
  The per-row CalendarDays icon alone is 80 × 1,796 B, Star 80 × 1,716 B.
  930 of 2,735 DOM elements are SVG. Paper pages (stored per ISR entry) are
  37% SVG.
- Every `/generated/*.json` is served `cache-control: public, max-age=0,
  must-revalidate`, so returning visitors pay a revalidation round-trip per file.

## Current state

- `src/components/saved-view.tsx:19-20` calls `useListCatalog()` and
  `useSavedArchive()` (defined ~:245-262) unconditionally.
  `useSavedPapers()` (`src/components/save-button.tsx`) uses
  `useSyncExternalStore` with server snapshot `"[]"` (:128), so on first render
  `savedIds` is `[]` even for users with saves.
- `src/components/use-list-catalog.ts` — list hook with `{ papers, status, retry }`.
- `src/lib/client-data.ts:19-21`:
  ```ts
  export const loadList = cachedLoader<PaperListItem[]>("/generated/list-catalog.json");
  export const loadAbstracts = cachedLoader<Record<string, string>>("/generated/abstracts.json");
  export const loadArchive = cachedLoader<{ aliases: …; papers: ArchiveEntry[] }>("/generated/archive.json");
  ```
- `scripts/lib/artifacts.mjs:52-67` writes `public/generated/list-catalog.json`,
  `abstracts.json`, `archive.json` (and src/generated files).
- `next.config.ts` is empty.
- `src/components/icons.tsx` wraps `HugeiconsIcon` per icon;
  `src/components/paper-card.tsx` renders Calendar (:32), SaveButton/Star,
  File and ArrowUpRight (:64-78) per row.

## Steps

### Step 1 — Gate `/saved` downloads
Load the list and archive only after hydration AND when `savedIds.length > 0`.
Add an `enabled` option to `useListCatalog` (default true, so other callers are
unchanged) and to `useSavedArchive`. Use a hydrated flag (e.g.
`useSyncExternalStore` with server `false`/client `true`, or the existing
pattern if one exists in the codebase) so users with saves see a loading state
(the existing `LoadingRows`), never a flash of the empty state. Importing saves
flips the gate on. With zero saves, render the empty state immediately.

### Step 2 — Content-hashed, immutable JSON
In `scripts/lib/artifacts.mjs`, compute a short content hash (sha256, first 12
hex) of each of the three public JSON files' exact bytes and write
`src/generated/asset-versions.json`
(`{ "list-catalog": "…", "abstracts": "…", "archive": "…" }`).
`client-data.ts` imports it and requests `/generated/<name>.json?v=<hash>`.
In `next.config.ts`, add `headers()` for source `/generated/:path*` with
`has: [{ type: "query", key: "v" }]` → `Cache-Control: public, max-age=31536000, immutable`.
Requests without `v` keep the default. Run `node scripts/regenerate-artifacts.mjs`
and commit the new `asset-versions.json`; update the artifact tests
(`scripts/test/artifacts.test.mjs`) and `scripts/validate-catalog.mjs` if it
enumerates generated files. Add the file to README's generated-files list.
Check `.github/workflows/refresh-catalog.yml` stages it (if it lists paths).

### Step 3 — SVG sprite for repeated per-row icons
Keep the look pixel-identical. Render one hidden sprite
(`<svg width="0" height="0" aria-hidden="true" style="position:absolute">`
with `<symbol id="icon-…" viewBox="0 0 24 24">` for the per-row icons:
calendar, star (both states used by SaveButton), file, arrow-up-right) once
in the root layout or shell, and give `icons.tsx` a sprite variant
(`<svg …><use href="#icon-…"/></svg>`) with the same className/size/stroke
behavior. Use it only for icons repeated per paper row (paper-card and
SaveButton). Derive symbol content from the same Hugeicons data so the shapes
match exactly. Ensure `currentColor` and stroke width carry over.

## Verification (report numbers)

1. `npm run validate` passes (lint, typecheck, test, build, bundle check,
   catalog). Restore any tracked file the build rewrites.
2. `npm run build && npm start` (port 3100) then:
   - `curl -s localhost:3100/ | wc -c` before (on base) and after Step 3.
     Expect roughly −250 KB or more raw. Count `<svg` occurrences before/after.
   - `curl -sI 'localhost:3100/generated/list-catalog.json?v=<hash>'` shows the
     immutable header; without `v` it does not.
3. Browser check of `/saved` with the T3 preview tools or Playwright-equivalent
   you have: with empty localStorage → 0 requests to `/generated/*.json`; after
   saving a paper on `/` then visiting `/saved` → list loads, no empty-state
   flash. Light and dark mode icons look identical to base (screenshot both).
4. No hydration warnings in the console on `/`, `/saved`, a paper page.

## STOP conditions

- Sprite icons render visibly different from base and you cannot match them.
- `headers()` with `has` query matching is unsupported per the bundled docs.

## Report

Commits, byte counts before/after, header output, screenshots paths, and any
deviation.
