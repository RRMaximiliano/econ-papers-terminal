# Plan 024: The home feed shows papers immediately, without downloading the full list first

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If a
> STOP condition occurs, stop and report — do not improvise. A reviewer
> dispatched you and maintains `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git diff --stat f54c149..HEAD -- src/app/page.tsx src/components/feed-view.tsx src/components/use-list-catalog.ts src/lib/client-data.ts scripts/lib/artifacts.mjs`
> Any change → compare against the excerpts below; a mismatch is a STOP condition.

## Status

- **Priority**: P2 · **Effort**: M · **Risk**: MED (hydration and filter state)
- **Depends on**: none (base `f54c149`) · **Category**: perf/UX · **Planned at**: commit `f54c149`, 2026-10-25

## Why this matters

"Econ Papers" (Next.js 16 App Router, React 19) is a daily-scanning feed, yet
the home page renders only skeleton rows until the browser downloads and
parses all of `public/generated/list-catalog.json` (~968 KB, ~150 KB brotli),
even though it shows the 80 newest papers first. Rendering those 80 on the
server (~60 KB) makes the feed appear instantly and lets most visits skip the
full download entirely (a bandwidth saving on Vercel's Hobby plan).

## Current state

- `src/app/page.tsx` renders `<FeedView summary={…} />` (read it; summary comes from `src/lib/catalog-stats.ts`).
- `src/components/feed-view.tsx` (client): `const { papers, status, retry } = useListCatalog();`, watchlist state (`watchedFields`, `watchedMethods`, `watchedSources` via `useState`), `query` + `deferredQuery`, `FEED_PAGE_SIZE = 80`, `visibleLimit`, a `searchIndex` built from `papers`, lens chip counts computed from `papers` (`lensCounts.fieldCounts/methodCounts/sourceCounts`), `<LoadingRows />` while loading, `<LoadError retry={retry} />` on error, a "Show next N papers" button.
- `src/components/use-list-catalog.ts` → `{ papers, status, retry }` backed by `src/lib/client-data.ts` `loadList()` (module-level cached promise, fetched once per session).
- `scripts/lib/artifacts.mjs` `writeArtifacts(...)` writes all derived files; `catalogStats(papers, canonicalization)` → `src/generated/catalog-stats.json` (`totalPapers`, `latestDate`, `latestDateCount`, `lensCounts`, `datasets`, `jelCodes`, `canonicalization`). `toListItem(paper)` builds list items (`LIST_KEYS`). `list-catalog.json` is sorted newest first.
- `scripts/regenerate-artifacts.mjs` rebuilds derived files offline. `scripts/validate-catalog.mjs` checks derived files. `npm run check:bundle` limits client chunks to 400 KB.
- Next.js docs for this version: `node_modules/next/dist/docs/` (this version differs from older training data — read before using framework APIs).

## Commands

| Purpose | Command | Expected |
|---|---|---|
| Install / Tests / Gate | `npm ci` / `npm test` / `npm run validate` | 0 / pass / 0 |
| Regenerate | `node scripts/regenerate-artifacts.mjs` | exit 0 |

## Scope

**In scope**: `scripts/lib/artifacts.mjs`, `scripts/validate-catalog.mjs`, `scripts/test/**`, `src/generated/feed-initial.json` + `src/generated/catalog-stats.json` (via regenerate), `src/app/page.tsx`, `src/components/feed-view.tsx`, `src/components/use-list-catalog.ts`, `src/lib/client-data.ts`, `src/lib/catalog-stats.ts`.

**Out of scope**: `/papers` browser, saved view, game, palette loading behaviour (they keep loading the list as today), visual design, `FEED_PAGE_SIZE`.

## Git workflow

Fresh worktree. `git switch -c advisor/024-feed-first-page-ssr`. One commit per step. Do NOT push or open a PR.

## Steps

### Step 1: Generated inputs

In `writeArtifacts`: write `src/generated/feed-initial.json` = first 80 list items of the date-sorted catalog (compact), and extend `catalogStats` with `facetCounts: { fields: {…}, methods: {…}, sources: {…} }` using the **same counting rules** the feed uses today (read `feed-view.tsx` lens-count code and mirror it; sources counted by any version's source if that's what the feed does). Regenerate. Validator: `feed-initial.json` equals the first 80 of `list-catalog.json`; facet counts match a recount. Tests for the stats addition.

**Verify**: `npm test`; `node scripts/regenerate-artifacts.mjs`; `npm run validate:catalog`; `wc -c src/generated/feed-initial.json` < 90,000.

### Step 2: Lazy full list

Give `useListCatalog` an options arg `{ enabled = true }`: when `enabled` is false it returns `{ papers: [], status: "idle", retry }` without fetching; flipping to true starts the load (shared cached promise unchanged). Other callers keep the default.

**Verify**: `npm run typecheck` → 0.

### Step 3: Feed renders the initial page on the server

- `src/app/page.tsx` imports `feed-initial.json` and `facetCounts` and passes `initialPapers` and `facetCounts` to `FeedView`.
- `FeedView`: `needsFullList` becomes true on the first of: any watchlist toggle, a non-empty query, focusing the search input, or clicking "Show next" (keep it true afterwards). Call `useListCatalog({ enabled: needsFullList })`.
  - Before the full list is ready and no filter/query is active: render `initialPapers` (no skeleton); counts in the header use `summary`, chip counts use `facetCounts`.
  - When a filter/query is active and the list is still loading: show the existing skeleton; on error `LoadError`.
  - Once loaded: current behaviour, unchanged.
  - The "Show next" button is visible on the initial page; clicking it loads the full list and then extends `visibleLimit` as today.
- No hydration mismatch: the server and first client render must output the same initial cards.

**Verify**: `npm run build` → 0, then `grep -c "<article" .next/server/app/index.html` → ≥ 80 and the first paper title from `feed-initial.json` appears in that HTML; `npm run check:bundle` → 0.

### Step 4: Runtime behaviour

`npx next start -p 3135`, then in a browser (or by reading network logs with a headless check if available): loading `/` must NOT request `/generated/list-catalog.json`; typing in search or toggling a lens must request it once and filter correctly; no React hydration warnings in the console. If you cannot drive a browser, state that and verify with `curl` that `/` returns 200 with ≥ 80 `<article` elements, and describe the code path for the lazy load.

**Verify**: as described; report what you observed.

### Step 5: Gate

**Verify**: `npm run validate` → 0.

## Done criteria

- [ ] `/` HTML contains the first 80 papers; no skeleton on first paint; gzip growth ≤ 60 KB
- [ ] Full list fetched only after interaction
- [ ] Facet/summary counts correct before the list loads (validator-checked)
- [ ] `npm run validate` exits 0; only in-scope files changed

## STOP conditions

- Hydration mismatch you can't resolve without changing out-of-scope components.
- The **gzip-compressed** HTML for `/` grows by more than 60 KB (measure with `gzip -9c .next/server/app/index.html | wc -c` before/after). Raw size is not the limit: a first run measured +397 KB raw but only ~+30 KB gzip / 22 KB brotli total, versus ~214 KB gzip for the full list it replaces — that is acceptable.
- Any verification fails twice.

## Maintenance notes

- `feed-initial.json` is derived; it regenerates with every ingest/regenerate run.
- If `FEED_PAGE_SIZE` changes, change the slice in `writeArtifacts` too (consider exporting one constant).
