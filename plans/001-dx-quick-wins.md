# Plan 001: Add typecheck script, env documentation, shared catalog hook, and deferred search

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 04b7132..HEAD -- package.json README.md src/components/papers-browser.tsx src/components/feed-view.tsx src/components/saved-view.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx + perf
- **Planned at**: commit `04b7132`, 2026-06-11

## Why this matters

Type errors currently surface only via the full `next build` (~30s); a standalone `tsc --noEmit` script gives every later plan (and CI) a fast gate. The ingestion script reads seven env vars that are documented nowhere. Three components copy-paste the same `fetch("/generated/list-catalog.json")` block, so error/retry behavior can't be changed in one place. And search re-filters the full ~1,300-paper list synchronously on every keystroke, which lags on slow devices. Four small fixes, bundled because each is under an hour.

## Current state

- `package.json` — scripts are: `dev`, `build`, `lint` (`eslint`), `ingest`, `ingest:quick`, `ingest:full`, `ingest:deep`, `summary`, `refresh`, `validate` (`npm run lint && npm run build`). No `typecheck`, no `test`.
- `tsconfig.json` — already has `"strict": true` and `"noEmit": true`, paths alias `@/* → ./src/*`.
- `scripts/ingest-nber-cepr.mjs:3-12` — env vars read via `process.env`:
  ```js
  const NBER_PER_PAGE = Number(process.env.NBER_PER_PAGE ?? 20);
  const WPS_ROWS = Number(process.env.WPS_ROWS ?? 20);
  const TOP_JOURNAL_ROWS = Number(process.env.TOP_JOURNAL_ROWS ?? 40);
  const TOP_JOURNAL_FROM_DATE = process.env.TOP_JOURNAL_FROM_DATE ?? "2025-01-01";
  const OPENALEX_MAILTO = process.env.OPENALEX_MAILTO ?? "";
  const ELSEVIER_API_KEY = process.env.ELSEVIER_API_KEY ?? "";
  const FETCH_TIMEOUT_MS = Number(process.env.FETCH_TIMEOUT_MS ?? 20000);
  ```
  Note: the script does NOT load `.env` files — vars are passed inline (see the `ingest:quick` script). The `.env.example` is documentation, not loaded config. Say so in its header comment.
- The duplicated fetch block appears three times, near-identically:
  - `src/components/papers-browser.tsx:107-131`
  - `src/components/feed-view.tsx:28-52`
  - `src/components/saved-view.tsx:16-40`

  Shape (from `feed-view.tsx:28-52`):
  ```tsx
  useEffect(() => {
    let ignore = false;
    async function loadPapers() {
      const response = await fetch("/generated/list-catalog.json");
      if (!response.ok) {
        if (!ignore) { setLoadingPapers(false); }
        return;
      }
      const nextPapers = (await response.json()) as PaperListItem[];
      if (!ignore) { setPapers(nextPapers); setLoadingPapers(false); }
    }
    void loadPapers();
    return () => { ignore = true; };
  }, []);
  ```
- Per-keystroke filtering:
  - `src/components/feed-view.tsx:20` — `const [query, setQuery] = useState("")`; input `onChange` at line 139-142 sets it directly; `visiblePapers` useMemo at lines 54-102 filters all papers with `query` in scope.
  - `src/components/papers-browser.tsx:133-182` — `visiblePapers` useMemo keyed on `[filters, papers, savedIds]`; `filters.query` is updated per keystroke via `updateFilters({ query: ... })` (input around line 280).
- Conventions: all three components are `"use client"`, flat files in `src/components/`, named exports, types imported from `@/lib/catalog`. React 19 is installed (`useDeferredValue` available).
- Per `AGENTS.md`: this Next.js version (16.2.6) may differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing framework-touching code.

## Commands you will need

| Purpose   | Command            | Expected on success |
|-----------|--------------------|---------------------|
| Typecheck | `npx tsc --noEmit` | exit 0, no output   |
| Lint      | `npm run lint`     | exit 0              |
| Build     | `npm run build`    | exit 0, "Compiled successfully" |

(`npm install` is not needed; `node_modules` is present. Do not add dependencies.)

## Scope

**In scope** (the only files you should modify/create):
- `package.json` (scripts only)
- `.env.example` (create)
- `README.md` (Ingestion section only)
- `src/components/use-list-catalog.ts` (create)
- `src/components/papers-browser.tsx`
- `src/components/feed-view.tsx`
- `src/components/saved-view.tsx`
- `plans/README.md` (status row)

**Out of scope** (do NOT touch):
- `src/components/command-palette.tsx` — it fetches a *different* file (`command-catalog.json`) lazily on open; unifying it changes UX. Leave it.
- `src/components/paper-swipe-game.tsx` — Plans 004/005 own that file.
- `scripts/ingest-nber-cepr.mjs` — Plans 002/003 own it.
- Adding a formatter (prettier/biome) — deliberately excluded: it would reformat the whole repo and pollute every later plan's diff.
- Any dependency changes.

## Git workflow

- Branch: `advisor/001-dx-quick-wins` off `main`.
- Commit per step; message style matches repo (`git log`): short imperative sentence, e.g. "Add typecheck script and env documentation".
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Add `typecheck` script and wire it into `validate`

In `package.json` scripts, add `"typecheck": "tsc --noEmit"` and change `"validate"` to `"npm run lint && npm run typecheck && npm run build"`.

**Verify**: `npm run typecheck` → exit 0. If it reports pre-existing type errors, STOP (see STOP conditions).

### Step 2: Create `.env.example` and document it in README

Create `.env.example` listing all seven vars from `scripts/ingest-nber-cepr.mjs:3-12` with their defaults as values and a one-line comment each (what it controls, optional vs. unused-when-empty). Header comment must state: "The ingest script reads process.env directly; this file is documentation — pass vars inline or export them, e.g. `NBER_PER_PAGE=10 npm run ingest`." Note `ELSEVIER_API_KEY` and `OPENALEX_MAILTO` are optional enrichment knobs; never commit real key values.

In `README.md`, under the existing "Ingestion" section's "Useful knobs" block, add one sentence pointing to `.env.example` for the full list of environment variables.

**Verify**: `cat .env.example` shows all 7 vars; `grep -c "env.example" README.md` → `1`.

### Step 3: Extract `useListCatalog()` hook

Create `src/components/use-list-catalog.ts`:

```ts
"use client";

import { useEffect, useState } from "react";
import type { PaperListItem } from "@/lib/catalog";

export function useListCatalog() {
  const [papers, setPapers] = useState<PaperListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;

    async function loadPapers() {
      const response = await fetch("/generated/list-catalog.json");
      if (!response.ok) {
        if (!ignore) {
          setLoading(false);
        }
        return;
      }

      const nextPapers = (await response.json()) as PaperListItem[];
      if (!ignore) {
        setPapers(nextPapers);
        setLoading(false);
      }
    }

    void loadPapers();

    return () => {
      ignore = true;
    };
  }, []);

  return { papers, loading };
}
```

Replace the duplicated `useEffect` + `papers`/`loadingPapers` state in each of the three components with this hook. In each file: delete the local `const [papers, setPapers] = useState...`, `const [loadingPapers, setLoadingPapers] = useState(true)`, and the fetch `useEffect`; add `const { papers, loading: loadingPapers } = useListCatalog();`. Keep every downstream reference (`papers`, `loadingPapers`) unchanged. Behavior must be identical.

**Verify**: `npm run typecheck` → exit 0; `grep -rn 'fetch("/generated/list-catalog.json")' src/components/` → exactly 1 match, in `use-list-catalog.ts`.

### Step 4: Defer the search query in feed-view and papers-browser

Use React 19's `useDeferredValue` so typing stays responsive while filtering lags one beat behind:

- `feed-view.tsx`: add `const deferredQuery = useDeferredValue(query);` after the `query` state; in the `visiblePapers` useMemo, replace `query` with `deferredQuery` (both the `normalizedQuery` computation at line 55 and the dependency array entry). The input keeps `value={query}`.
- `papers-browser.tsx`: add `const deferredQuery = useDeferredValue(filters.query);` after `const { filters, visibleLimit } = browserState;` (line 105). In the `visiblePapers` useMemo (lines 133-182), replace `filters.query` with `deferredQuery` (line 162) and change the dependency array from `[filters, papers, savedIds]` to `[filters, deferredQuery, papers, savedIds]` (keep `filters` — the other filter fields still come from it). The search input keeps reading `filters.query`.

Import `useDeferredValue` from `"react"` in both files.

**Verify**: `npm run typecheck` → exit 0; `npm run lint` → exit 0 (in particular no `react-hooks/exhaustive-deps` warning on the changed memos); `npm run build` → exit 0.

## Test plan

There is no test runner yet (Plan 002 adds one). Verification is typecheck + lint + build, plus a manual smoke check if a browser is available: `/` (feed) and `/papers` still list papers, search narrows results, `/saved` renders.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm run validate` exits 0
- [ ] `grep -rn 'fetch("/generated/list-catalog.json")' src/` → exactly 1 match (the hook)
- [ ] `grep -c useDeferredValue src/components/feed-view.tsx src/components/papers-browser.tsx` → ≥1 each
- [ ] `.env.example` exists and contains `ELSEVIER_API_KEY` with an empty/placeholder value (never a real key)
- [ ] `git status` shows no modified files outside the in-scope list
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `npx tsc --noEmit` fails on the **unmodified** codebase (pre-existing type errors — fixing them is not in scope).
- The fetch blocks in the three components no longer match the excerpt (drift).
- Replacing the fetch block in any component requires changing that component's rendering logic (it shouldn't — only state wiring).
- You are tempted to add a dependency (debounce lib, SWR, react-query). Don't — `useDeferredValue` and the hand-rolled hook are the intended fix.

## Maintenance notes

- Plan 004 adds a similar fetch for `game-catalog.json` inside `paper-swipe-game.tsx`; if both plans land, consider generalizing `useListCatalog` into `useGeneratedCatalog(path)` — deferred deliberately to keep this plan mechanical.
- Reviewer should scrutinize: the `papers-browser.tsx` memo dependency array (easy to break URL-driven filters), and that loading-state names were rewired correctly in all three components.
- If CI later runs `validate`, the new `typecheck` step will make type failures show up as their own step rather than inside `build`.
