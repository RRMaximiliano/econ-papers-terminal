# Plan 004: Stop embedding the full catalog in the /game page payload

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 04b7132..HEAD -- src/app/game/ src/components/paper-swipe-game.tsx src/lib/catalog.ts scripts/ingest-nber-cepr.mjs`
> `paper-swipe-game.tsx` is high-churn — if it changed since `04b7132`,
> re-verify every excerpt below against the live file before proceeding.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: MED (touches the highest-churn component; type-alias approach keeps the diff small)
- **Depends on**: none (Plan 001's `typecheck` script helps; if 002/003 landed, keep `scripts/` changes consistent with `ingest-core.mjs`)
- **Category**: perf
- **Planned at**: commit `04b7132`, 2026-06-11

## Why this matters

`/game` is rendered with `export const dynamic = "force-dynamic"` and passes the **entire catalog** (1,289 papers, ~2.9MB serialized compact) as a prop to the client `PaperSwipeGame` component, so every visit downloads ~3MB of inlined data inside the HTML/RSC payload and re-renders on the server each request. The game is the mobile-first feature — that's the worst place for this. The repo already has the fix pattern: browse/feed/saved fetch a slim static JSON from `public/generated/` client-side. This plan adds a `game-catalog.json` (list fields + abstract, ~2.1MB raw, CDN/browser-cacheable, loaded async behind a skeleton) and makes the game page a static shell.

## Current state

- `src/app/game/page.tsx` (entire file, 23 lines):
  ```tsx
  import { PaperSwipeGame } from "@/components/paper-swipe-game";
  import { AppShell } from "@/components/shell";
  import type { Paper } from "@/lib/catalog";
  import { sortedPapers } from "@/lib/catalog";

  export const dynamic = "force-dynamic";

  export default function GamePage() {
    return (
      <AppShell>
        <PaperSwipeGame initialPapers={shufflePapers(sortedPapers())} />
      </AppShell>
    );
  }

  function shufflePapers(papers: Paper[]) { /* Fisher-Yates */ }
  ```
  (`force-dynamic` exists because of the server-side `Math.random()` shuffle; both go away.)
- `src/components/paper-swipe-game.tsx` (1,577 lines, `"use client"`):
  - Line 7: `import { fields, paperAbstractDisplay } from "@/lib/catalog";` — type `Paper` is imported nearby; find the exact type-import line at the top of the file.
  - Line 30-37: its own private `shufflePapers(papers: Paper[])` (Fisher-Yates) — already exists, reused below.
  - Line 132: `export function PaperSwipeGame({ initialPapers }: { initialPapers: Paper[] }) {`
  - Line 136: `const [paperOrder, setPaperOrder] = useState(initialPapers);`
  - Lines 164-167: `papersById` memo built from `initialPapers`.
  - Lines 199, 301: `setPaperOrder(shufflePapers(initialPapers))` (in `selectField` and `resetQueue`).
  - Fields of `Paper` the component actually reads (verified by grep at the planned-at commit): `id, title, authors, date, fields, methods, datasets, jelCodes, reasonChips, versions` directly, plus `abstract`, `tldr`, `title` via `paperAbstractDisplay(paper)` (calls at lines 841, 1155, 1262), and `version.source/label/url`. It does NOT read `year`, `outcomes`, `geography`, `identifiers`, `sourceNote`.
- `src/lib/catalog.ts`:
  - `PaperListItem` (lines 72-87): `Pick<Paper, "id" | "title" | "authors" | "year" | "date" | "tldr" | "fields" | "methods" | "datasets" | "outcomes" | "jelCodes" | "reasonChips" | "versions">` — everything the game needs **except `abstract`**.
  - `sortedPapers()` (line 223) returns the full `Paper[]`.
- `scripts/ingest-nber-cepr.mjs` (~lines 1955-2003): builds `commandCatalog` and `listCatalog` arrays by mapping `preservedPapers`, then four `writeFile` calls. `listCatalog` mapping (lines ~1965-1979) selects exactly the `PaperListItem` fields; `list-catalog.json` and `command-catalog.json` are written compact (`JSON.stringify(x)` + `\n`), into `public/generated/`.
- Generated files in `public/generated/` are **committed to git** (list-catalog.json 926KB, command-catalog.json 599KB exist in the tree). The new game-catalog.json gets committed too.
- Payload measurement at planning time: full papers array serialized compact = 2,960,877 bytes; list-fields + abstract = 2,103,746 bytes.
- Loading-state convention: see `LoadingRows()` in `src/components/feed-view.tsx:266-278` (pulsing placeholder divs using `--chip-default-bg`).
- Per `AGENTS.md`: Next.js 16.2.6 may differ from training data — consult `node_modules/next/dist/docs/` before changing page-level exports.

## Commands you will need

| Purpose   | Command            | Expected on success |
|-----------|--------------------|---------------------|
| Typecheck | `npx tsc --noEmit` | exit 0              |
| Lint      | `npm run lint`     | exit 0              |
| Build     | `npm run build`    | exit 0; `/game` listed as static (`○`) not dynamic (`ƒ`) in the route table |
| Dev smoke | `npm run dev` + open `/game` | game loads behind skeleton, swipe works |

## Scope

**In scope**:
- `scripts/ingest-nber-cepr.mjs` (add gameCatalog mapping + write)
- `public/generated/game-catalog.json` (create via one-off generation, commit)
- `src/lib/catalog.ts` (add `PaperGameItem` type only)
- `src/app/game/page.tsx`
- `src/components/paper-swipe-game.tsx` (data plumbing only — NOT gesture/render logic)
- `plans/README.md` (status row)

**Out of scope** (do NOT touch):
- Any gesture, animation, undo, or feed-scroll logic inside `paper-swipe-game.tsx` — Plan 005 and the deferred decomposition own behavior changes; this plan changes only where the data comes from.
- `src/generated/catalog.json` and the other generated files.
- The `/papers/[id]` dossier pages (they legitimately use the full catalog server-side).
- Decomposing the 1,577-line component (audit finding #8, deferred until a test baseline exists).

## Git workflow

- Branch: `advisor/004-slim-game-payload` off `main`.
- Commit per step; short imperative messages (repo style: "Make mobile Paper Swipe a full-screen TikTok-style experience").
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Add the `PaperGameItem` type

In `src/lib/catalog.ts`, directly after `PaperListItem` (line 87), add:

```ts
export type PaperGameItem = PaperListItem & Pick<Paper, "abstract">;
```

**Verify**: `npx tsc --noEmit` → exit 0.

### Step 2: Emit `game-catalog.json` from the ingest script

In `scripts/ingest-nber-cepr.mjs`, next to the `listCatalog` mapping (~line 1965), add a `gameCatalog` built the same way but including `abstract`:

```js
const gameCatalog = preservedPapers.map((paper) => ({
  id: paper.id,
  title: paper.title,
  authors: paper.authors,
  year: paper.year,
  date: paper.date,
  abstract: paper.abstract,
  tldr: paper.tldr,
  fields: paper.fields,
  methods: paper.methods,
  datasets: paper.datasets,
  outcomes: paper.outcomes,
  jelCodes: paper.jelCodes,
  reasonChips: paper.reasonChips,
  versions: paper.versions,
}));
```

and a fifth `writeFile` mirroring the list-catalog one (compact stringify + `\n`) to `../public/generated/game-catalog.json`.

**Verify**: `node --check scripts/ingest-nber-cepr.mjs` → exit 0.

### Step 3: Generate the file once from the committed catalog

The ingest script needs network; instead generate from the committed source of truth:

```bash
node -e '
const c = require("./src/generated/catalog.json");
const pick = (p) => ({ id: p.id, title: p.title, authors: p.authors, year: p.year, date: p.date, abstract: p.abstract, tldr: p.tldr, fields: p.fields, methods: p.methods, datasets: p.datasets, outcomes: p.outcomes, jelCodes: p.jelCodes, reasonChips: p.reasonChips, versions: p.versions });
require("fs").writeFileSync("public/generated/game-catalog.json", JSON.stringify(c.papers.map(pick)) + "\n");
'
```

(The field list MUST match Step 2's mapping exactly.)

**Verify**: `node -e "const g=require('./public/generated/game-catalog.json'); console.log(g.length, Object.keys(g[0]).length)"` → `1289 14` (paper count may differ if the catalog was refreshed since planning — it must equal `require("./src/generated/catalog.json").papers.length`); file size ≈ 2.1MB (`du -h`).

### Step 4: Switch `PaperSwipeGame` to fetch its data

In `src/components/paper-swipe-game.tsx`, **change the type import to an alias** so the 60+ internal `Paper` references need no edits:

- Find the top-of-file type import of `Paper` from `@/lib/catalog` and change it to import `PaperGameItem` aliased as `Paper`: `import type { PaperGameItem as Paper } from "@/lib/catalog";` (keep the value import of `fields, paperAbstractDisplay` as is). `paperAbstractDisplay` accepts `Pick<Paper, "abstract" | "tldr" | "title">`, which `PaperGameItem` satisfies.
- Change the component signature from `({ initialPapers }: { initialPapers: Paper[] })` to `()` — no props.
- Add internal data loading, mirroring the repo's established pattern (`feed-view.tsx:28-52`; if Plan 001 landed, do NOT reuse `useListCatalog` — different file — but copy its shape):
  ```tsx
  const [initialPapers, setInitialPapers] = useState<Paper[]>([]);
  const [loadingPapers, setLoadingPapers] = useState(true);

  useEffect(() => {
    let ignore = false;
    async function loadPapers() {
      const response = await fetch("/generated/game-catalog.json");
      if (!response.ok) {
        if (!ignore) setLoadingPapers(false);
        return;
      }
      const nextPapers = (await response.json()) as Paper[];
      if (!ignore) {
        setInitialPapers(nextPapers);
        setPaperOrder(shufflePapers(nextPapers));
        setLoadingPapers(false);
      }
    }
    void loadPapers();
    return () => { ignore = true; };
  }, []);
  ```
  and change `const [paperOrder, setPaperOrder] = useState(initialPapers)` to `useState<Paper[]>([])`. The existing `papersById` memo (lines 164-167) and the `shufflePapers(initialPapers)` calls in `selectField` (line 199) and `resetQueue` (line 301) keep working since `initialPapers` is now state with the same name.
- Render a loading skeleton while `loadingPapers` is true: early in the JSX (after the header/field-selector so layout doesn't jump, or as the card-stack placeholder), show pulsing placeholder blocks styled like `LoadingRows()` in `feed-view.tsx:266-278`. Keep it simple — a single card-shaped placeholder div is fine. Important: the existing "queue cleared" empty state must NOT flash while loading — gate it on `!loadingPapers`.

**Verify**: `npx tsc --noEmit` → exit 0 — this is the load-bearing check: if the game reads any `Paper` field missing from `PaperGameItem`, it fails here, and the fix is to add that field to the type AND both mappings (Steps 1-3), not to widen the type with `any`.

### Step 5: Make the game page a static shell

Replace `src/app/game/page.tsx` body: remove `force-dynamic`, `sortedPapers`, the local `shufflePapers`, and the `Paper` import; render `<AppShell><PaperSwipeGame /></AppShell>`.

**Verify**: `npm run build` → exit 0 AND the route table marks `/game` as prerendered/static (`○`), no longer `ƒ` (dynamic).

### Step 6: Smoke test

`npm run dev`, open `http://localhost:3000/game`: skeleton appears, then cards; swipe/arrow keys save & skip; details sheet opens and shows abstract text; "reset queue" reshuffles. Open devtools Network: document response is small (tens of KB), `game-catalog.json` loads as a separate cacheable request.

**Verify**: all of the above observed; no console errors.

## Test plan

No test runner targets components yet (Plan 002 covers scripts). Gates: typecheck (field-completeness proof), build route-table check (static), manual smoke per Step 6. If Plan 002 landed, also confirm `npm run validate` is green.

## Done criteria

ALL must hold:

- [ ] `npm run build` exits 0 and `/game` is static (`○`) in the route output
- [ ] `grep -c "force-dynamic" src/app/game/page.tsx` → 0
- [ ] `grep -c "sortedPapers" src/app/game/page.tsx` → 0
- [ ] `public/generated/game-catalog.json` exists, parses, `length === require("./src/generated/catalog.json").papers.length`
- [ ] `grep -c "game-catalog.json" scripts/ingest-nber-cepr.mjs` → ≥ 1 (future ingests regenerate it)
- [ ] `npx tsc --noEmit` exits 0 with NO new `any`/`as` casts in `paper-swipe-game.tsx` (`git diff` inspection)
- [ ] Manual smoke (Step 6) passed
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `paper-swipe-game.tsx` drifted from the excerpts (check lines 132, 136, 199, 301 anchors) — Plan 005 or other work may have touched it; re-anchor or report.
- Typecheck reveals the game reads a `Paper` field NOT in the Step 2 mapping list — add it to type + both mappings; if that field is `identifiers` or `sourceNote` (large), report instead: payload math changes.
- The build refuses to mark `/game` static for a reason other than `force-dynamic` (would indicate an unmodeled dynamic API usage in `AppShell`).
- You find yourself editing gesture/animation/undo code.

## Maintenance notes

- Plan 005 modifies this same component (persistence/export). Execute 004 → 005 in order; rebase 005 on this result.
- The next `npm run ingest` (or the daily CI refresh) regenerates `game-catalog.json` from live data; the Step 3 one-off only bridges until then. If Step 2 and Step 3 field lists ever diverge, the catalog and the type silently disagree — reviewer should diff the two mappings.
- If the catalog grows several-fold, revisit: at ~5MB+ the right move becomes splitting abstracts out of the game payload (fetch-on-details) — deliberately not done now because one cacheable 2MB static file is simpler and the dominant cost was the per-request inline payload.
- README "Ingestion" section lists only two generated files; it's already stale (command/list catalogs) — updating it is a 2-line courtesy fix a reviewer may request.
