# Plan 012: The ingest script can be imported by tests without running an ingest

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. A reviewer dispatched you and maintains
> `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git diff --stat 279706d..HEAD -- scripts/`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1 (enabler for plans 015, 017, 018, 019)
- **Effort**: M
- **Risk**: LOW–MED (pure restructuring of untested network code — behavior must not change)
- **Depends on**: none
- **Category**: tests
- **Planned at**: commit `279706d`, 2026-10-25

## Why this matters

`scripts/ingest-nber-cepr.mjs` (1,602 lines) builds the whole paper catalog for
the app, but it runs everything at module top level: importing it reads files,
fetches from NBER/World Bank/Crossref/CEPR, and overwrites five committed
generated files. So none of its ~40 mapping/filtering functions can be tested.
Four upcoming fixes (junk-title filter, tag ordering, retention, stable IDs)
all live in this untested code. This plan makes the module importable with
zero side effects and adds characterization tests that pin today's behavior,
**without changing what the ingest produces**.

## Current state

- `scripts/ingest-nber-cepr.mjs` — the ingest. Top-level side effects:
  - Lines 49–62: reads the previous catalog and overrides with **cwd-relative** paths:
    ```js
    let previousCatalog = null;
    let abstractOverrides = [];

    try {
      previousCatalog = JSON.parse(await readFile("src/generated/catalog.json", "utf8"));
    } catch {
      previousCatalog = null;
    }

    try {
      abstractOverrides = JSON.parse(await readFile("data/abstract-overrides.json", "utf8"));
    } catch {
      abstractOverrides = [];
    }
    ```
    (Bug: run from outside the repo root, the catch silently sets `previousCatalog = null`, which disables abstract preservation.)
  - Lines 285–287: `const rules = compileTaggingRules(JSON.parse(await readFile("data/tagging-rules.json", "utf8")));` (cwd-relative).
  - Lines 1415–1602: builds `snapshot`, calls `ingestNber()`, `ingestWps()`, `ingestTopJournals()`, `ingestCepr()` in try/catch blocks, canonicalizes, then writes five files with `writeFile(new URL("../src/generated/catalog.json", import.meta.url), ...)` etc. and logs a summary.
- Functions that read module state:
  - `previousCatalogLookup()` (line 926) reads `previousCatalog`; used by `preservePreviousAbstracts(papers)` (945).
  - `abstractOverrideLookup()` (970) reads `abstractOverrides`; used by `applyAbstractOverrides(papers)` (993).
  - Many mappers read `rules` (e.g. `ingestTopJournal`, line 1284: `const fields = tagWithRules(text, rules.fields);`).
- Per-source functions mix fetching and mapping. Example, `ingestTopJournal` (1284–1375): fetches Crossref, then for each `item` computes `title`, `abstract` (via async `resolveJournalAbstract`), tags, pushes a `rawRecords` entry, filters with `if (!title || fields.length === 0 || !isResearchArticleCandidate(title)) continue;`, and pushes a paper object with `id: \`${source.toLowerCase()}-${String(doi ?? title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}\``.
- `scripts/lib/ingest-core.mjs` — already-extracted pure helpers (date parsing, canonicalization, tagging). Tests: `scripts/test/ingest-core.test.mjs` (node:test). Pattern to copy:
  ```js
  import { test } from "node:test";
  import assert from "node:assert/strict";
  import { parseDate } from "../lib/ingest-core.mjs";

  test("parseDate: YYYY/MM/DD format returns YYYY-MM-DD", () => {
    assert.equal(parseDate("2026/05/04", ""), "2026-05-04");
  });
  ```
- `package.json` scripts: `"test": "node --test 'scripts/test/*.test.mjs'"`, `"ingest": "node scripts/ingest-nber-cepr.mjs"` (and `ingest:quick|full|deep` variants that set env vars then run the same file).
- Code style: ESM `.mjs`, 2-space indent, double quotes, trailing commas, no semicolon-less style. Match it.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `npm ci` | exit 0 |
| Tests | `npm test` | all pass |
| Lint | `npm run lint` | exit 0 |
| Import-safety probe | `node -e 'import("./scripts/ingest-nber-cepr.mjs").then(m=>console.log(Object.keys(m).length))'` | prints a number, makes NO network calls, `git status` shows no changes under `src/generated` or `public/generated` |
| Full gate | `npm run validate` | exit 0 |

## Scope

**In scope**:
- `scripts/ingest-nber-cepr.mjs`
- `scripts/lib/*.mjs` (you may create new modules here, e.g. `scripts/lib/ingest-mappers.mjs`)
- `scripts/test/*.test.mjs` (create new test files; you may add to existing ones)
- `scripts/test/fixtures/**` (create)

**Out of scope** (do NOT touch):
- `src/**`, `public/**`, `data/**` — the app and committed data.
- `scripts/validate-catalog.mjs`, `scripts/catalog-summary.mjs` — later plans change them.
- Any behavior change: filters, tagging, IDs, dates, output shape. Known bugs you will see (junk titles like "Recent Referees" passing the filter; `\bindex\b` dropping real papers; `parseDate("")` returning `2001-01-01`; tags computed before abstract overrides) are fixed by a LATER plan. **Characterize them as-is** (a test may assert the current buggy output with a comment `// current behavior; changed by plan 015`).

## Git workflow

- Fresh git worktree. `git switch -c advisor/012-ingest-testable`.
- Commit per step, short imperative subjects. Do NOT push or open a PR.

## Steps

### Step 1: Resolve every input path from the script location

Replace the three cwd-relative reads (`src/generated/catalog.json`, `data/abstract-overrides.json`, `data/tagging-rules.json`) with `new URL("../<path>", import.meta.url)` (the same style the writers at the bottom already use).

**Verify**: `grep -n 'readFile("' scripts/ingest-nber-cepr.mjs` → no matches.

### Step 2: Move orchestration into `main()` behind an entry-point guard

1. Move the previous-catalog/overrides loading (lines 49–62) and everything from `const generatedAt = ...` (line 1415) to the end into `export async function main() { ... }`. `previousCatalog` and `abstractOverrides` become locals of `main()` and are passed explicitly (Step 3).
2. Keep `rules` available to mappers, but load it lazily: e.g. a `getRules()` helper that reads + compiles `data/tagging-rules.json` on first call and caches it (a synchronous `readFileSync` is acceptable here). Importing the module must not read files.
3. At the bottom, run `main()` only when executed directly:
   ```js
   import { pathToFileURL } from "node:url";
   if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
     await main();
   }
   ```
   Keep the existing exit behavior (the script currently always finishes with exit 0 after logging; do not add `process.exit`).

**Verify**: the import-safety probe in the commands table prints a number; `git status --short` shows nothing under `src/generated/` or `public/generated/`.

### Step 3: Make state-dependent helpers take their inputs as parameters

Change signatures (and all call sites inside `main`):
- `preservePreviousAbstracts(papers, previousCatalog)`
- `applyAbstractOverrides(papers, overrides)`
- their lookup helpers accordingly.

**Verify**: `grep -n "previousCatalog\|abstractOverrides" scripts/ingest-nber-cepr.mjs` → every occurrence is inside `main()` or a parameter list.

### Step 4: Separate per-item mapping from fetching for each source

For each of `ingestTopJournal`, `ingestWps`, `ingestCepr`, `ingestNber`: extract the per-record mapping into an exported **pure, synchronous** function that receives the already-fetched record plus any already-resolved async values (e.g. the resolved abstract) and returns `{ rawRecord, paper }` where `paper` is `null` when the record is filtered out. Suggested names: `mapTopJournalItem({ item, source, journalTitle, abstract })`, `mapWpsDocument(...)`, `mapCeprItem(...)`, `mapNberRecord(...)`. The async fetch functions keep doing the fetching/enrichment and call the mapper. The produced objects must be **identical** (same keys, same key order, same values) to what the code produces today.

If a source's mapping is entangled with fetches in a way that cannot be separated without behavior change (e.g. NBER detail-page fetch in the middle of the mapping), extract what is pure (e.g. `buildNberPaper(listingRecord, detail)`) and note it in your report.

**Verify**: `npm test` still passes; `node -e 'import("./scripts/ingest-nber-cepr.mjs").then(m=>console.log(["mapTopJournalItem","mapWpsDocument","mapCeprItem"].map(k=>typeof m[k])))'` → all `function` (adjust names if you chose different ones; report them).

### Step 5: Export the remaining pure helpers

Export (no behavior change): `isResearchArticleCandidate`, `hasInformativeText`, `buildTldr`, `buildReasonChips`, `crossrefAuthors`, `crossrefLabel`, `parseCeprTitle`, `parseCeprAuthors`, `parseWorldBankAuthors`, `parseWorldBankAbstract`, `extractNberAbstract`, `extractElsevierAbstract`, `extractIdeasAbstract`, `extractEconPapersAbstract`, `repecUrlFromCrossrefItem`, `econPapersMirrorUrl`, `abstractFromOpenAlexIndex`, `isOpenAlexTitleMatch`, `hasAuthorOverlap`, `authorKey`, `applyAbstractOverrides`, `preservePreviousAbstracts`. You may instead move them to a new `scripts/lib/ingest-mappers.mjs` and import them back — either is fine, but do not change their bodies.

**Verify**: import-safety probe still clean.

### Step 6: Characterization tests with fixtures

Create `scripts/test/ingest-mappers.test.mjs` and fixtures under `scripts/test/fixtures/`:
- A Crossref `item` JSON (build one from a real paper in `src/generated/catalog.json`'s `sourceStatus.topJournals.records` — e.g. an AER record; include `title`, `DOI`, `author`, `published.date-parts`, `URL`, `volume`, `issue`, `page`) → assert the mapped paper's `id`, `date`, `fields`, `methods`, `versions[0]`, and that a title of `"Front Matter"` maps to `paper === null`.
- One WPS document and one CEPR RSS item (shape taken from the parsing code; take values from `sourceStatus.wps.records[0]` / `sourceStatus.cepr.records[0]` in the catalog for realism).
- `isResearchArticleCandidate`: current behavior for `"Front Matter"` (false), `"Recent Referees"` (true — current bug), `"The Surrogate Index: Combining Short-Term Proxies"` (false — current bug). Mark the two bug cases `// current behavior; changed by plan 015`.
- `applyAbstractOverrides` and `preservePreviousAbstracts` with small in-memory inputs: override by id, override by DOI, preservation only when current abstract is uninformative.
- `buildTldr`, `parseCeprTitle`, `parseWorldBankAuthors`, `abstractFromOpenAlexIndex` — one or two cases each.

**Verify**: `npm test` → all pass, with at least 15 new tests.

### Step 7 (optional, only if network is available): end-to-end smoke

```bash
NBER_PER_PAGE=5 WPS_ROWS=5 TOP_JOURNAL_ROWS=3 node scripts/ingest-nber-cepr.mjs
git checkout -- src/generated public/generated
```
**Verify**: the script prints its `Wrote catalog: ...` line and exits 0; after the checkout, `git status --short src/generated public/generated` is empty. If network is unavailable, skip and say so in your report.

### Step 8: Full gate

**Verify**: `npm run validate` exits 0.

## Test plan

New file `scripts/test/ingest-mappers.test.mjs` (pattern: `scripts/test/ingest-core.test.mjs`), cases listed in Step 6. Fixtures are static JSON/XML strings — tests must not use the network or timers.

## Done criteria

- [ ] Import-safety probe prints a number and produces no file changes or network calls
- [ ] `grep -n 'readFile("' scripts/ingest-nber-cepr.mjs` → no matches
- [ ] `npm test` passes with ≥ 15 new tests
- [ ] `npm run validate` exits 0
- [ ] `git status` shows changes only under `scripts/`

## STOP conditions

- Extracting a mapper would change the produced paper object (any key, order or value) and you can't avoid it.
- You find yourself editing `src/`, `public/`, `data/`, `validate-catalog.mjs` or `catalog-summary.mjs`.
- A verification fails twice after a reasonable fix attempt.

## Maintenance notes

- Plans 015, 017, 018 and 019 build on the exported mappers and on `main()` — keep names stable or report renames clearly.
- Reviewers: diff the bodies of moved functions (`git diff -M --color-moved`) — moves must be byte-identical apart from parameterization.
- Deferred: splitting providers into `scripts/lib/abstracts/*.mjs` / `sources/*.mjs` — only worth it if ingest work continues.
