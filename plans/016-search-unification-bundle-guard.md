# Plan 016: One search implementation everywhere, and a build-time guard on client bundle size

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. A reviewer dispatched you and maintains
> `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git log --oneline 279706d..HEAD -- src/components package.json`
> Plans 011 (Next upgrade, Node 24 pin) and 013 (load-status/retry handling,
> shared `LoadError`, safe storage) have landed and touched these files.
> The search code excerpted below was out of scope for them; if the search
> logic itself differs from the excerpts, STOP.

## Status

- **Priority**: P2
- **Effort**: S–M
- **Risk**: LOW–MED (intentionally changes search results slightly)
- **Depends on**: plans/011-next-upgrade-node-pin.md, plans/013-frontend-robustness.md
- **Category**: tech-debt
- **Planned at**: commit `279706d`, 2026-10-25

## Why this matters

The app ("Econ Papers", Next.js 16, React 19, TS strict) has three separate
search implementations that already disagree: the home feed searches
`outcomes`, `/papers` does not; the command palette strips accents ("Pérez"
matches "perez"), the other two don't. Every search change has to be made
three times, and the search text for all ~1,349 papers is rebuilt on every
keystroke. Separately, the only guard against the 6 MB catalog leaking back
into browser JavaScript is a source-level test that only inspects files with a
`"use client"` directive; a shared component without the directive could
import `@/lib/catalog` and silently re-add 6 MB to every page.

## Current state

- `src/components/feed-view.tsx` (~50-91), inside a `useMemo` filter:
  ```tsx
  const normalizedQuery = deferredQuery.trim().toLowerCase();
  ...
  const haystack = [
    paper.title, paper.authors.join(" "), paper.fields.join(" "), paper.methods.join(" "),
    paper.outcomes.join(" "), paper.datasets.join(" "), paper.jelCodes.join(" "),
  ].join(" ").toLowerCase();
  return haystack.includes(normalizedQuery);
  ```
- `src/components/papers-browser.tsx` (~120-138): same pattern **without** `outcomes`, using `deferredQuery.trim().toLowerCase()`.
- `src/components/command-palette.tsx`: paper items get `keywords: [title, authors, fields, methods, datasets, jelCodes, versions' sources].join(" ")` (~150-160); scoring via `scoreItem(item, query)` (~362) using a local `normalize()`:
  ```tsx
  function normalize(value: string) {
    return value.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  }
  ```
  Palette paper items are `PaperCommandItem` (no `outcomes`, no `tldr`).
- `LoadingRows` skeleton is duplicated identically in `feed-view.tsx` (~264), `papers-browser.tsx` (~413), `saved-view.tsx` (~207):
  ```tsx
  function LoadingRows() {
    return (
      <div className="divide-y divide-[color:var(--divider)]">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="px-4 py-4 sm:px-6">
            <div className="h-3 w-16 rounded bg-[color:var(--chip-default-bg)]" />
            <div className="mt-3 h-4 w-3/4 rounded bg-[color:var(--chip-default-bg)]" />
            <div className="mt-2 h-3 w-1/2 rounded bg-[color:var(--chip-default-bg)]" />
          </div>
        ))}
      </div>
    );
  }
  ```
  (Plan 013 may have reused it for `src/app/papers/page.tsx`'s Suspense fallback — check and include that site.)
- Types: `PaperListItem`, `PaperCommandItem` in `src/lib/catalog-meta.ts` (client-safe module; client components must import from `@/lib/catalog-meta`, never `@/lib/catalog`).
- `scripts/test/client-bundle.test.mjs` — source-level test: fails if any file starting with `"use client"` has a non-type import from `@/lib/catalog` or `@/generated/catalog.json`.
- `package.json` `"validate": "npm run lint && npm run typecheck && npm test && npm run build && npm run validate:catalog"`. Node 24 is pinned (plan 011); Node ≥ 23.6 runs `.ts` files with erasable type syntax natively, so `node --test` can import a dependency-free `.ts` module.
- Current largest client chunk: ~228 KB (`ls -S .next/static/chunks | head`). The catalog chunk that leaked before was ~6 MB and contained the strings `"sourceNote"` and `"canonicalization"`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `npm ci` | exit 0 |
| Lint / Typecheck / Tests | `npm run lint` / `npm run typecheck` / `npm test` | 0 / 0 / all pass |
| Build | `npm run build` | exit 0 |
| Full gate | `npm run validate` | exit 0 |

## Scope

**In scope**:
- `src/lib/paper-search.ts` (create — no `@/` imports, only erasable TS syntax: `type`/`interface`, no `enum`/`namespace`/parameter properties)
- `src/components/loading-rows.tsx` (create)
- `src/components/feed-view.tsx`, `papers-browser.tsx`, `command-palette.tsx`, `saved-view.tsx`, `src/app/papers/page.tsx` (only to use the shared pieces)
- `scripts/test/paper-search.test.mjs` (create), `scripts/check-client-bundle.mjs` (create)
- `package.json` (`validate` script and a new `check:bundle` script only)

**Out of scope**: filter/facet semantics (source/field/method/dataset/JEL), ranking/sorting, palette command items, data loading (plan 013/019), `src/lib/catalog*.ts`, `public/**`, `scripts/ingest*`.

## Git workflow

- Fresh git worktree. `git switch -c advisor/016-search-unification-bundle-guard`. One commit per step. Do NOT push or open a PR.

## Steps

### Step 1: Shared search module + tests

Create `src/lib/paper-search.ts`:
- `export function normalizeSearchText(value: string): string` — NFKD, strip combining marks `̀-ͯ`, lowercase, collapse whitespace, trim.
- `export type SearchablePaper = { title: string; authors: string[]; fields: string[]; methods: string[]; datasets: string[]; jelCodes: string[]; outcomes?: string[]; versions: { source: string }[] }`
- `export function paperSearchText(paper: SearchablePaper): string` — normalized join of title, authors, fields, methods, outcomes (if present), datasets, jelCodes, and version sources.
- `export function matchesQuery(searchText: string, query: string): boolean` — normalize query, split on whitespace, every token must be a substring of `searchText`; empty query → true.

Create `scripts/test/paper-search.test.mjs` importing `../../src/lib/paper-search.ts`: accent folding ("Pérez" vs "perez"), multi-token AND ("labor dId" matches a DiD labor paper, "labor rct" doesn't), outcomes included when present, source included, empty query.

**Verify**: `npm test` passes including the new tests (if Node refuses to import `.ts`, STOP — do not add a loader or dependency).

### Step 2: Use it in the feed and the browser with a precomputed index

In `feed-view.tsx` and `papers-browser.tsx`: build `const searchIndex = useMemo(() => new Map(papers.map(p => [p.id, paperSearchText(p)])), [papers])` once per loaded catalog; in the filter, replace the haystack code with `matchesQuery(searchIndex.get(paper.id) ?? "", deferredQuery)`. Keep the facet checks untouched and in the same order.

**Verify**: `grep -n "toLowerCase()" src/components/feed-view.tsx src/components/papers-browser.tsx` → no search-haystack matches remain (other unrelated uses may remain; list them in your report); typecheck passes.

### Step 3: Palette uses the shared normalizer and search text

In `command-palette.tsx`: delete the local `normalize`, import `normalizeSearchText`; build paper items' `keywords` with `paperSearchText(paper)`. Keep `scoreItem`'s scoring logic otherwise unchanged.

**Verify**: `grep -n "function normalize" src/components/command-palette.tsx` → none; typecheck passes.

### Step 4: One `LoadingRows`

Create `src/components/loading-rows.tsx` exporting the skeleton above (identical markup; add `"use client"` only if needed — it doesn't use hooks, so it shouldn't be). Replace the three local copies (and any copy plan 013 added).

**Verify**: `grep -rn "function LoadingRows" src/` → exactly one match, in `loading-rows.tsx`.

### Step 5: Build-time client bundle guard

Create `scripts/check-client-bundle.mjs`: read every `*.js` in `.next/static/chunks/` (recursively); fail (exit 1, print file + reason) if any file contains `"sourceNote"` or `"canonicalization"`, or is larger than 400,000 bytes; otherwise print the largest chunk and its size and exit 0. Fail with a clear message if `.next/static/chunks` doesn't exist ("run npm run build first"). Add `"check:bundle": "node scripts/check-client-bundle.mjs"` and insert `npm run check:bundle` right after `npm run build` in `validate`.

**Verify**: `npm run build && npm run check:bundle` → exit 0 and prints the largest chunk (~230 KB). Negative check (then revert): add `import { papers } from "@/lib/catalog"; console.log(papers.length);` to `src/components/chips.tsx`, run `npm run build && npm run check:bundle` → exit 1 naming a chunk; then `git checkout -- src/components/chips.tsx`.

### Step 6: Full gate and smoke

`npm run validate` → exit 0. Then `npx next start -p 3126 &`, `curl -s -o /dev/null -w "%{http_code}\n"` for `/`, `/papers`, `/saved` → `200` each; `pkill -f "next start -p 3126"`.

## Test plan

`scripts/test/paper-search.test.mjs` (Step 1) unit-tests the shared module; `check:bundle` (Step 5) is the regression guard, proven by the negative check.

## Done criteria

- [ ] `src/lib/paper-search.ts` is the only search normalization/matching code in `src/components`
- [ ] One `LoadingRows` definition
- [ ] `npm run validate` exits 0 and includes `check:bundle`
- [ ] Negative bundle check failed as expected and was reverted (`git status` clean for `chips.tsx`)
- [ ] Only in-scope files changed

## STOP conditions

- Node can't import the `.ts` module in tests without extra tooling.
- Unifying search would require changing facet/filter semantics.
- A verification fails twice after a reasonable fix attempt.

## Maintenance notes

- Search behavior intentionally changes: `/papers` now also matches outcomes and sources, all surfaces fold accents, and multi-word queries match tokens in any order. Mention this in the PR.
- If client chunks legitimately grow past 400 KB, raise the budget deliberately in `check-client-bundle.mjs` with a comment explaining why.
