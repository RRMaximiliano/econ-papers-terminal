# Plan 002: Establish a test baseline for the ingestion pipeline

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 04b7132..HEAD -- scripts/ package.json`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW (extraction is move-only; tests are additive)
- **Depends on**: none (001 recommended first for the `typecheck` script, not required)
- **Category**: tests
- **Planned at**: commit `04b7132`, 2026-06-11

> **AMENDMENT (2026-06-11, advisor, after first execution attempt)**: The
> characterization tests in Step 2 exposed a real pre-existing bug, verified
> against commit `04b7132`: `unique()` (originally `ingest-nber-cepr.mjs:1024`)
> is `Array.from(new Set(values.filter(Boolean)))`, and `filter(Boolean)`
> drops the number `0`. In `canonicalizePapers`, group index `0` is therefore
> discarded when collecting `groupIndexes`, so the FIRST canonical group can
> never receive merges. Sanctioned fix (supersedes "move-only" for this one
> site): inside `canonicalizePapers` ONLY, replace the
> `unique(keys.map(...))` call with
> `Array.from(new Set(keys.map((key) => keyToGroupIndex.get(key))))` (the
> existing `.filter((index) => index !== undefined)` then does its job).
> Do NOT change `unique()` itself — its other call sites rely on
> `filter(Boolean)` to drop empty strings. The Step 2 canonicalize tests
> must assert the CORRECT (merging) behavior, not the buggy one. Commit the
> fix as its own commit ("Fix canonical group index 0 dropped by unique()").

## Why this matters

The repo has zero tests and no test runner. The riskiest code is `scripts/ingest-nber-cepr.mjs` (2,006 lines): it runs unattended daily in GitHub Actions, and its output — the catalog researchers see — is auto-PR'd. Its dedup logic (`canonicalizePapers`) and date parsing decide what appears and in what order, and today nothing would catch a regression. This plan extracts the pure functions into an importable module, characterizes their current behavior with `node:test` (zero new dependencies), and adds a catalog invariant checker. Plans 003, 007, and 008 build on these artifacts.

## Current state

- `scripts/ingest-nber-cepr.mjs` — single ESM file. **It executes top-level code on import** (reads `src/generated/catalog.json` at line ~31, then runs the whole fetch pipeline and writes output files at lines ~1984-2003). You can NEVER import it from a test — that is why functions must move to a new module.
- Pure helpers live among the fetch code. Key ones, with locations at the planned-at commit (use `grep -n "^function <name>" scripts/ingest-nber-cepr.mjs` to relocate after drift):
  - `normalizeComparableText` (line 399) — lowercase/NFKD/strip-accent normalizer
  - `stripHtml`, `decodeHtml` (~lines 374-393) — regex HTML strip + entity decode
  - `extractXml`, `extractRssItems`, `extractMeta`, `extractAllMeta` (~lines 940-961) — regex XML/meta extraction
  - `parseDate` (lines 972-984):
    ```js
    function parseDate(publicationDate, displayDate) {
      if (/^\d{4}\/\d{2}\/\d{2}$/.test(publicationDate)) {
        return publicationDate.replaceAll("/", "-");
      }
      const parsed = Date.parse(`${displayDate} 1`);
      if (!Number.isNaN(parsed)) {
        const date = new Date(parsed);
        return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
      }
      return new Date().toISOString().slice(0, 10);
    }
    ```
  - `parseCrossrefDate` (~line 986), `parseRssDate`, `parseWorldBankDate` (locate by grep)
  - `tagWithRules`, `inferJelCodes` (locate by grep) — apply the `rules` regex dictionaries
  - `matchKeysForPaper`, `choosePrimaryPaper`, `mergePaperGroup` (~lines 1241-1295), `canonicalizePapers` (lines 1297-1349) — the dedup/merge cluster. `canonicalizePapers(papers)` returns `{ papers, sourceRecords, canonicalRecords, mergedRecords, mergedGroups }`. I verified the splice/index-remap logic is **correct today** — the tests below lock that in.
  - `unique` and similar tiny utilities these functions call (locate by grep; move them along).
- Functions that must **stay** in the main script: anything referencing `fetch`, `FETCH_TIMEOUT_MS`, `previousCatalog`, `abstractOverrides`, `rules` (module-level config), or `TODAY`. If a function you want to move references one of those, either leave it or pass the value as a parameter — do not import network/state into the new module.
- The catalog shape (`src/generated/catalog.json`, 1,289 papers at planning time): top-level keys `generatedAt`, `papers`, `sourceStatus`, `canonicalization`. Each paper: `{ id, title, authors, year, date (YYYY-MM-DD), abstract, tldr, fields, methods, datasets, outcomes, geography, jelCodes, reasonChips, identifiers?, versions: [{ source, label, date, url, pdfUrl?, sourceId? }], sourceNote }` (authoritative types: `src/lib/catalog.ts:36-70`).
- CI uses Node 24 (`.github/workflows/refresh-catalog.yml`); `node:test` and `node --test` are available. **Do not add a test framework dependency.**
- `package.json` has no `test` script; `validate` is `lint && build` (or `lint && typecheck && build` if Plan 001 landed).

## Commands you will need

| Purpose        | Command                          | Expected on success |
|----------------|----------------------------------|---------------------|
| Syntax check   | `node --check scripts/ingest-nber-cepr.mjs` | exit 0 |
| Tests          | `npm test` (added in step 3)     | all pass, 0 fail    |
| Lint           | `npm run lint`                   | exit 0              |
| Build          | `npm run build`                  | exit 0              |
| Catalog check  | `node scripts/validate-catalog.mjs` | exit 0, prints OK summary |

Do NOT run `npm run ingest*` as a verification gate — it hits live external APIs and rewrites generated files. (A single optional smoke run of `npm run ingest:quick` at the very end is permitted if network is available, but a network failure there is not a plan failure.)

## Scope

**In scope** (create/modify only):
- `scripts/lib/ingest-core.mjs` (create)
- `scripts/ingest-nber-cepr.mjs` (move functions out, add one import line)
- `scripts/test/ingest-core.test.mjs` (create)
- `scripts/validate-catalog.mjs` (create)
- `package.json` (add `test` and `validate:catalog` scripts; extend `validate`)
- `plans/README.md` (status row)

**Out of scope** (do NOT touch):
- Any behavior change to the moved functions — this is move-only plus tests. Plan 003 changes behavior.
- `scripts/catalog-summary.mjs`, `src/**`, `.github/**` (Plan 008 wires CI).
- The `rules` regex dictionaries (Plan 007 owns them).
- React component tests — deliberately deferred; the ingestion pipeline is the dangerous untested path.

## Git workflow

- Branch: `advisor/002-ingestion-test-baseline` off `main`.
- Commit per step; message style: short imperative sentence (e.g. "Extract pure ingestion helpers into scripts/lib").
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Extract pure functions to `scripts/lib/ingest-core.mjs`

Create `scripts/lib/ingest-core.mjs`. Move (cut, don't copy) the functions listed in "Current state" — the text/normalization helpers, XML/meta extractors, date parsers, `tagWithRules`, `inferJelCodes`, and the dedup cluster (`matchKeysForPaper`, `choosePrimaryPaper`, `mergePaperGroup`, `canonicalizePapers`) plus any tiny utilities they call (`unique`, etc.). Export each with `export function ...`. The module must import nothing and reference no `process.env`, no `fetch`, no top-level state.

Two functions need a parameter instead of captured state — handle exactly like this:
- If `mergePaperGroup`/`choosePrimaryPaper` reference module-level config (check before moving), pass it as an argument with the current value as default.
- `tagWithRules(text, ruleList)` already takes rules as a parameter (verify); `rules` itself stays in the main script.

In `scripts/ingest-nber-cepr.mjs`, add one import at the top: `import { normalizeComparableText, stripHtml, ... } from "./lib/ingest-core.mjs";` listing every moved function that the script still uses.

**Verify**: `node --check scripts/ingest-nber-cepr.mjs` → exit 0; `node --check scripts/lib/ingest-core.mjs` → exit 0; `node -e "import('./scripts/lib/ingest-core.mjs').then(m => console.log(Object.keys(m).length, 'exports'))"` → prints a count ≥ 10 **with no side effects** (no file reads, no network).

### Step 2: Write characterization tests

Create `scripts/test/ingest-core.test.mjs` using `import { test } from "node:test"; import assert from "node:assert/strict";`. Cover at minimum:

1. **`parseDate`**: `("2024/03/15", anything)` → `"2024-03-15"`; `("", "March 2024")` → `"2024-03-01"`; `("", "garbage")` → today's date (`new Date().toISOString().slice(0, 10)`) — this characterizes the silent-fallback behavior that Plan 003 will instrument; do not "fix" it here.
2. **`normalizeComparableText`**: accents stripped (`"Pères"` → `"peres"`), punctuation collapsed, case folded.
3. **`stripHtml` / `decodeHtml`**: tags removed; `&amp;`, `&#8217;`, `&lt;` decoded.
4. **`extractXml`**: extracts a tag's inner text from a small XML string; returns empty/undefined (match actual behavior) for a missing tag.
5. **`canonicalizePapers`** — the critical suite. Build minimal fake papers (only the fields `matchKeysForPaper`/`mergePaperGroup` read — inspect them and construct accordingly; expect `id`, `title`, `authors`, `date`, `identifiers.doi`, `versions`). Cases:
   - Two papers, same DOI, different titles → 1 canonical paper, `mergedRecords === 1`.
   - Two papers, same normalized title + first author, no DOI → merged.
   - Two unrelated papers → 2 canonical papers, `mergedRecords === 0`.
   - **Transitive merge**: paper A shares a DOI key with B; C shares a title-author key with B but nothing with A → all three end in ONE group (this exercises the group-splice/index-remap path at `canonicalizePapers`'s duplicate-merge loop).
   - Order independence: reversing input order yields the same number of canonical papers for the transitive case.
6. **`tagWithRules`**: with a small inline rule list (e.g. `[{ tag: "Labor", pattern: /\bwage\b/i }]`), text containing "wage" → `["Labor"]`, text without → `[]`.

Add to `package.json`: `"test": "node --test scripts/test/"`.

**Verify**: `npm test` → all tests pass (expect ≥ 12 assertions across ≥ 6 test blocks), exit 0.

### Step 3: Create the catalog invariant checker

Create `scripts/validate-catalog.mjs`: reads `src/generated/catalog.json` (plain `readFile` + `JSON.parse`), checks invariants, prints one line per check, exits 1 with a clear message on the first violation:

1. `papers` is an array with `length >= 1000` (current: 1,289 — threshold leaves headroom for source outages without rubber-stamping a gutted catalog).
2. All `paper.id` values unique.
3. Every paper has `versions.length >= 1`.
4. Every `version.url` matches `/^https?:\/\//i` — **at the planned-at commit this may legitimately fail if any committed record carries a non-http URL; if it fails, print the offending records and downgrade this check to a warning (non-fatal), leaving a `// TODO(plan-003)` comment. Plan 003 makes it fatal.**
5. Every `paper.date` matches `/^\d{4}-\d{2}-\d{2}$/` and is not in the future (compare lexically against `new Date().toISOString().slice(0,10)`).
6. `generatedAt` parses via `Date.parse`. (Do NOT require it to be today — local runs validate stale catalogs legitimately; Plan 008 adds the freshness check in CI only.)

Add to `package.json`: `"validate:catalog": "node scripts/validate-catalog.mjs"` and extend `"validate"` to run it after build: `... && npm run validate:catalog`. Also extend `validate` to run `npm test` before build.

**Verify**: `npm run validate:catalog` → exit 0 against the committed catalog; then `npm run validate` → exit 0 end-to-end.

## Test plan

The tests ARE the deliverable; see Step 2. Pattern to follow: none exists in the repo — `scripts/test/ingest-core.test.mjs` becomes the exemplar for future tests. Final check: `npm test` and `npm run validate` both exit 0.

## Done criteria

ALL must hold:

- [ ] `npm test` exits 0 with ≥ 6 passing test blocks
- [ ] `node -e "import('./scripts/lib/ingest-core.mjs')"` completes with no side effects
- [ ] `node --check scripts/ingest-nber-cepr.mjs` exits 0
- [ ] `npm run validate:catalog` exits 0
- [ ] `npm run validate` exits 0 (lint, tests, build, catalog check all green)
- [ ] `git diff main --stat` touches only in-scope files
- [ ] The diff for `scripts/ingest-nber-cepr.mjs` is delete-lines + one import line (move-only; `git diff` shows no logic edits inside moved functions)
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- A function slated for extraction references `fetch`, `previousCatalog`, `abstractOverrides`, or other top-level mutable state in a way a default parameter can't cleanly carry — report which function and why instead of redesigning.
- The transitive-merge test FAILS against the moved code: that means the dedup logic has a real bug (advisor's read says it's correct). Do not patch `canonicalizePapers` — report the failing case verbatim.
- `validate-catalog` invariant 1, 2, 3, or 5 fails against the committed catalog — the committed data is worse than the audit assumed; thresholds need a human decision.
- The script no longer matches the line numbers AND `grep -n "^function"` can't locate a listed function.

## Maintenance notes

- Plans 003 (URL/date hardening), 007 (tagging config), and 008 (CI gates) all build on `ingest-core.mjs`, the test file, and `validate-catalog.mjs` — keep their names/paths stable.
- Reviewer should scrutinize: that extraction is genuinely move-only (diff the function bodies), and that the fake papers in the canonicalize tests use the real key fields from `matchKeysForPaper` rather than invented ones.
- Deferred consciously: React component tests (gesture/undo logic in `paper-swipe-game.tsx`) — worth doing after Plan 004/005 settle that file; and any fix to the today-date fallback (Plan 003).
