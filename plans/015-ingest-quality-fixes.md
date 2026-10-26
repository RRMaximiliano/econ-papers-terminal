# Plan 015: The ingest keeps real papers, drops masthead junk, dates and tags them correctly

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. A reviewer dispatched you and maintains
> `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git log --oneline 279706d..HEAD -- scripts/`
> Plan 012 has landed (it restructured `scripts/ingest-nber-cepr.mjs` into an
> importable module with `main()`, exported mappers such as
> `mapTopJournalItem`, and added `scripts/test/ingest-mappers.test.mjs`). Read
> the current files first; the excerpts below show the logic, which plan 012
> did not change. If the logic itself differs, STOP.

## Status

- **Priority**: P1
- **Effort**: S–M
- **Risk**: LOW
- **Depends on**: plans/012-ingest-testable.md
- **Category**: bug
- **Planned at**: commit `279706d`, 2026-10-25

## Why this matters

"Econ Papers" builds its catalog with a Node ingest script (`scripts/`). Five
measured data-quality bugs:
1. The non-article title filter uses `\bindex\b` and `\bcorrection\b` anywhere in the title, so it **drops real papers** ("Insuring Peace: Index-Based Livestock Insurance…", "The Surrogate Index…"), while **12 JPE "Recent Referees" masthead entries** pass and show up tagged *Education* with scraped page-chrome as their abstract.
2. `parseDate("", "")` and `parseDate("", "garbage")` return **`2001-01-01`** with no warning (V8 parses `"garbage 1"` as year 2001), and month parsing depends on the machine's time zone (a test fails under `TZ=Asia/Tokyo`).
3. Tags (fields, methods, …) are computed from the abstract *before* manual abstract overrides and previous-abstract preservation are applied, and papers with zero fields are dropped at that point — so overrides can never rescue a paper and overridden papers miss tags (10 current papers measured).
4. `decodeHtml` doesn't decode `&lt;`/`&gt;`, so one AER abstract displays a literal `R &lt; G`.
5. `parseCrossrefDate` silently falls back to today when date-parts are missing (its siblings warn).

## Current state

- `scripts/lib/ingest-core.mjs`:
  - `decodeHtml` (line ~30) replaces `&amp; &quot; &#039; &apos; &nbsp; &rsquo; &lsquo; &ldquo; &rdquo;` and numeric entities — no `&lt;`/`&gt;`.
  - `parseDate(publicationDate, displayDate, context = "")` (~158):
    ```js
    if (/^\d{4}\/\d{2}\/\d{2}$/.test(publicationDate)) {
      return publicationDate.replaceAll("/", "-");
    }
    const parsed = Date.parse(`${displayDate} 1`);
    if (!Number.isNaN(parsed)) {
      const date = new Date(parsed);
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
    }
    const today = new Date().toISOString().slice(0, 10);
    console.warn(`parseDate: unparseable date — ...; falling back to today (${today})`);
    return today;
    ```
    NBER `displayDate` values look like `"May 2026"`.
  - `parseCrossrefDate(item, today)` (~176): `if (!year) { return today; }` with no warning.
- `scripts/ingest-nber-cepr.mjs`:
  - `missingAbstractPatterns` (~line 35): `[/^Crossref metadata did not include an abstract/i, /^No abstract available/i]`, used by `hasInformativeText`.
  - `isResearchArticleCandidate(title)` (~920):
    ```js
    return !/\b(front matter|back matter|erratum|correction|annual reports?|report of the|volume contents|index|editorial board)\b/i.test(title);
    ```
  - Every source mapper tags at mapping time, e.g. top journals: `const text = \`${title} ${abstract} ${(item.subject ?? []).join(" ")}\`; const fields = tagWithRules(text, rules.fields); ... if (!title || fields.length === 0 || !isResearchArticleCandidate(title)) continue;` and builds `reasonChips` from those tags. NBER/WPS/CEPR mappers follow the same pattern.
  - In `main()`: `const canonicalization = canonicalizePapers(sourcePapers); const overriddenPapers = applyAbstractOverrides(canonicalization.papers, ...); const preservedPapers = preservePreviousAbstracts(overriddenPapers, ...);`
- `scripts/test/ingest-core.test.mjs` lines ~56-66 contain a test that depends on V8's `Date.parse` quirk (`"99999-Zz"`), and plan 012's `scripts/test/ingest-mappers.test.mjs` contains cases marked `// current behavior; changed by plan 015` — update those to the new expected behavior.
- `package.json`: `"test": "node --test 'scripts/test/*.test.mjs'"`.
- Real examples in the committed catalog to use in tests: `jpe-10-1086-744595` ("Recent Referees"); `aer-10-1257-aer-20220308` (abstract contains `R &lt; G`).

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `npm ci` | exit 0 |
| Tests | `npm test` | all pass |
| Tests in another TZ | `TZ=Asia/Tokyo npm test` | all pass |
| Full gate | `npm run validate` | exit 0 |

## Scope

**In scope**: `scripts/lib/ingest-core.mjs`, `scripts/ingest-nber-cepr.mjs`, any `scripts/lib/*.mjs` created by plan 012, `scripts/test/*.test.mjs`, `package.json` (the `test` script only).

**Out of scope**: `src/**`, `public/**`, `data/**` (do NOT regenerate the committed catalog — the next scheduled refresh will), `scripts/validate-catalog.mjs`, `scripts/catalog-summary.mjs`, `.github/**`, paper id construction (plan 018 owns ids).

## Git workflow

- Fresh git worktree. `git switch -c advisor/015-ingest-quality-fixes`. One commit per step. Do NOT push or open a PR.

## Steps

### Step 1: Deterministic tests

Set `"test": "TZ=UTC node --test 'scripts/test/*.test.mjs'"` in `package.json`.

**Verify**: `npm test` passes.

### Step 2: Explicit, timezone-free `parseDate`

Rewrite `parseDate` so `displayDate` is parsed only by an explicit regex `^(January|February|...|December|Jan|Feb|...|Dec)\.?\s+(\d{4})$` (case-insensitive, trim input) using a month table, returning `YYYY-MM-01` with no `Date` object. Keep the `YYYY/MM/DD` branch. Anything else → existing warn + today fallback. Add the same `console.warn` (with `context`) to `parseCrossrefDate` when `year` is missing. Replace the V8-quirk test with explicit cases: `"May 2026"` → `2026-05-01`; `"Sept. 2025"` is NOT matched unless you add `Sept` (add it); `""`, `"garbage"`, `"TBD"`, `"Forthcoming"` → today (and warn).

**Verify**: `npm test` and `TZ=Asia/Tokyo npm test` both pass; `node -e 'import("./scripts/lib/ingest-core.mjs").then(m=>console.log(m.parseDate("","garbage")))'` prints today's date, not `2001-01-01`.

### Step 3: Decode `&lt;` and `&gt;`

Add `&lt;` → `<` and `&gt;` → `>` to `decodeHtml`, **after** the `&amp;` replacement (so double-encoded `&amp;lt;` also decodes). Add tests: `stripHtml("R &lt; G")` → `"R < G"`, `stripHtml("R &amp;lt; G")` → `"R < G"`, and tags are still stripped (`stripHtml("<p>a</p>")` → `"a"`).

**Verify**: `npm test` passes.

### Step 4: Whole-title masthead filter and chrome-abstract rejection

1. Replace `isResearchArticleCandidate` with whole-title patterns, case-insensitive, anchored: titles that *are* (after trim) or *start with* one of: `front matter`, `back matter`, `erratum`, `errata`, `correction`, `corrigendum`, `annual report`, `report of the`, `volume contents`, `index to volume`, `index`, `editorial board`, `recent referees`, `referees`, `introduction by the editor`, `editor's note`, `retraction`. Mid-title words like "Index-Based" or "The Surrogate Index" must pass.
2. Add a chrome-text pattern to `missingAbstractPatterns`: abstracts containing `Previous article` and `Next article`, or starting with `PDF`/`Free` page-chrome tokens, are not informative (use one regex such as `/Previous article\s*Next article|^Free(Recent|Front)|PDF\s*PDF PLUS/i` — check the actual text of `jpe-10-1086-744595`'s abstract in `src/generated/catalog.json` and match it).
3. Update the plan-012 characterization tests marked `changed by plan 015` and add: "Recent Referees" → false; "Introduction by the Editor" → false; "Erratum: …" → false; "Insuring Peace: Index-Based Livestock Insurance, Droughts, and Conflict" → true; "The Surrogate Index: Combining Short-Term Proxies to Estimate Long-Term Treatment Effects" → true; "Disentangling Rent Index Differences" → true; `hasInformativeText(<the JPE chrome abstract>, "Recent Referees")` → false.

**Verify**: `npm test` passes; `node -e 'import("./scripts/ingest-nber-cepr.mjs").then(m=>{const c=require("./src/generated/catalog.json");console.log(c.papers.filter(p=>!m.isResearchArticleCandidate(p.title)).map(p=>p.title))})'` lists only masthead-type titles (the 12 "Recent Referees", "Introduction by the Editor", etc.) and no research titles. Paste that list into your report.

### Step 5: Tag after overrides and preservation

Restructure so tagging and the zero-field filter run as a **final pass** in `main()`:
1. Mappers produce papers *with* tags as today (keep their output shape), but must no longer `continue` on `fields.length === 0` — instead keep the paper. Keep the title/masthead filter and empty-title filter in the mappers.
2. After `canonicalizePapers` → `applyAbstractOverrides` → `preservePreviousAbstracts`, run a new exported pure function `retagPapers(papers, rules)` that recomputes `fields`, `methods` (with the existing `"Descriptive"` default), `datasets`, `outcomes`, `geography`, `jelCodes` and `reasonChips` from `title + abstract` (+ subjects where the mapper used them — if subjects are not on the paper object, use title + abstract and note it), then filter out papers with zero fields.
   - Tag sets for a paper must be the **union** of the mapper's tags and the retag (so retagging can only add tags, never remove).
   - Reuse the existing `buildReasonChips` for chips; keep each paper's existing `newThisWeek`/`hasPdf` inputs if they are recoverable, otherwise pass what the mapper passed (`false` for journals). If chips cannot be rebuilt faithfully, keep the mapper's chips and only union tag-derived chips — note it.
3. `canonicalization` stats in the catalog should still describe the canonicalization step (unchanged). `catalog.papers` = retagged & filtered list.
4. Tests: `retagPapers` adds a field when an override abstract mentions it; drops a paper whose final text has no field; never removes an existing tag.

**Verify**: `npm test` passes; `npm run validate` exits 0.

### Step 6 (optional, only if network is available): smoke

`NBER_PER_PAGE=5 WPS_ROWS=5 TOP_JOURNAL_ROWS=3 node scripts/ingest-nber-cepr.mjs && git checkout -- src/generated public/generated` → prints `Wrote catalog:` and restores files. Skip if no network and say so.

## Test plan

Covered per step: date-parser table tests (UTC and Tokyo), entity decoding, title filter positives/negatives from real catalog titles, chrome-abstract rejection, `retagPapers` behavior. Model after `scripts/test/ingest-core.test.mjs`.

## Done criteria

- [ ] `npm test` and `TZ=Asia/Tokyo npm test` pass
- [ ] `parseDate("", "garbage")` returns today, not 2001-01-01
- [ ] Title filter list from Step 4 contains only masthead titles
- [ ] `npm run validate` exits 0
- [ ] No changes under `src/`, `public/`, `data/`

## STOP conditions

- Retagging changes the output shape of papers (new/removed keys).
- The union rule can't be implemented because mapper tags aren't recoverable on canonical papers.
- Any verification fails twice after a reasonable fix attempt.

## Maintenance notes

- The committed catalog still contains the junk entries until the next refresh; that's expected. The first refresh after this lands will show a small diff (junk removed, a few papers added/retagged) — reviewers of that refresh PR should expect it.
- Plan 017 adds baseline-comparison gates; the first post-015 refresh is a good calibration run for its thresholds.
