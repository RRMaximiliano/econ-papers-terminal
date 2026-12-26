# Plan 029: Make the catalog refresh fast, measured, and polite to upstream APIs

> **Executor instructions**: Follow the steps in order, one commit per step
> (conventional commit messages). Run every verification and confirm the
> expected result before moving on. If a STOP condition occurs, stop and report;
> do not improvise. A reviewer dispatched you and maintains `plans/README.md`;
> do NOT edit it. Do NOT push, open PRs, or merge. Work only in your worktree.
>
> **Drift check (run first)**: `git diff --stat b08c0cb..HEAD -- scripts/ .github/`
> Any change outside `plans/` → compare against the excerpts below; mismatch = STOP.

## Status

- **Priority**: P1 · **Effort**: M–L · **Risk**: LOW–MED · **Planned at**: `b08c0cb`, 2026-12-26
- **Category**: ingest performance / upstream cost

## Why this matters

The daily-cadence GitHub Action runs `npm run ingest:deep` about every 2 days.
That one step took 1660 s / 744 s / 759 s / 970 s in the last four runs, while
every other step totals about 90 s. The ingest prints one line, so nobody can
tell where the time goes. A read-only audit (2026-12-24) found:

- JEL enrichment re-asks IDEAS about the same ~250 papers every run (newest
  first, so it never reaches older ones) and retries every "HTTP 200 but no JEL
  meta" page 3 times. Papers with real JEL fell 185 → 177 → 165 → 159 across
  the Dec 17–23 catalogs; the last 3 runs gained 0, 10, 0 papers.
- Non-article Crossref items (front matter, errata) run the full abstract
  fallback chain before `isResearchArticleCandidate` throws them out.
- The same `ideas.repec.org/a/...` page is downloaded twice per run (abstract
  chain, then JEL).
- OpenAlex DOI lookups are one request per DOI with full records.
- NBER detail pages are fetched one at a time.

The owner (Rony) has approved all items below, including the ones that change
how often old records are re-checked.

## Current state (excerpts; line numbers at `b08c0cb`)

`scripts/ingest-nber-cepr.mjs`:
- `fetchRepecPageAbstract(url, extractor, onStatus)` at :670-709 — loop of 3
  attempts; a 404 returns `""` (:681); a 200 whose extractor returns nothing
  falls through to `await sleep(350 * (attempt + 1))` (:705) and retries.
- `fetchRepecAbstract` :711-738 caches only the extracted abstract
  (`repecAbstractCache`, :322/:720), not HTML or JEL.
- `resolveJournalAbstract` :740-770 — chain: Crossref abstract → Elsevier →
  OpenAlex DOI (`fetchOpenAlexAbstract` :432, `openAlexWorkUrl` :325) →
  RePEc → OpenAlex title → Crossref title/NBER.
- `fetchJson` :772-812 — 5 attempts, `FETCH_TIMEOUT_MS` (20 s) each.
- `ingestNber` :1048-1072 — detail pages fetched sequentially (:1060).
- `mapTopJournalItem` :1297 checks `isResearchArticleCandidate(title)` at
  :1327; `ingestTopJournal` :1379 calls `resolveJournalAbstract` at :1391,
  i.e. BEFORE the article check.
- `enrichJel(papers, { limit = JEL_FETCH_LIMIT ?? 250, onProgress })`
  :1473-1514 — `sleep(350)` before each call (:1487), newest-first ordering
  (:1493), IDEAS URL then econpapers mirror (:1495-1497); returns
  `{ requests, stopped }` which `main()` discards (:1717).
- `preservePreviousAbstracts` applied at :1713 (after the chain).
- `main()` :1587.

`scripts/lib/repec-jel.mjs`: `extractIdeasJel(html)` reads
`<meta name="jel_code">`; `ideasUrlsForPaper(paper)`.

Tests live in `scripts/test/*.test.mjs` (`npm test`, node:test). The ingest
is importable (plan 012); mappers have characterization tests in
`scripts/test/ingest-mappers.test.mjs` and `repec-jel.test.mjs`.

## Steps

### Step 1 — Instrumentation (behavior unchanged)
Add a small request ledger (e.g. `scripts/lib/ingest-metrics.mjs`): per-host
counters for requests, retries, timeouts, and HTTP status classes, recorded in
`fetchWithTimeout`/`fetchJson`/`fetchText`; plus phase timers around NBER, WPS,
CEPR, top journals, JEL, artifact write. Capture `enrichJel`'s return.
At the end of `main()`, print a compact table to stdout and, when
`GITHUB_STEP_SUMMARY` is set, append a Markdown table to it.
Unit-test the ledger's aggregation. Output must be byte-identical otherwise.

### Step 2 — No retry on "200 but nothing extracted"
In `fetchRepecPageAbstract` (and the JEL fetch path in `enrichJel`), a 200
response with no extractable value returns `""` immediately. Keep retries for
429, 5xx, and network errors. Test with a stubbed fetch: 200-empty → 1 call;
503 then 200 → 2 calls.

### Step 3 — Article filter before the abstract chain
In `ingestTopJournal`, check `isResearchArticleCandidate(title)` before calling
`resolveJournalAbstract`; non-candidates get `abstract: ""` and skip the chain.
The catalog papers must be unchanged (non-candidates were dropped anyway); only
the private raw snapshot (`data/generated/source-snapshot.json`) can lose
abstracts on non-article rows — that is an intended spec change.

### Step 4 — Reuse IDEAS pages within a run
Cache fetched IDEAS/econpapers HTML-derived results by URL for the run
(abstract and JEL codes extracted from the same HTML). `enrichJel` consults the
cache before fetching. Then check whether econpapers pages carry
`<meta name="jel_code">`: fetch 3 real econpapers article pages (any URLs from
`econPapersMirrorUrl` of IDEAS `/a/` URLs in the current catalog). If none has
the meta, drop the econpapers mirror from the JEL path (keep it for abstracts).
Record the 3 URLs and the finding in your report.

### Step 5 — JEL negative cache with fair rotation
Add a private, committed file `data/generated/jel-checks.json`:
`{ "<paperId>": "YYYY-MM-DD" }` = last date IDEAS was asked and returned no
JEL. `enrichJel` skips papers checked within the last 14 days
(`JEL_RECHECK_DAYS`, default 14), orders candidates never-checked first, then
oldest check, then newest paper, and still honors `JEL_FETCH_LIMIT`. Prune
entries for ids no longer in the catalog. Successful finds remove the entry.
Do not store anything for 403/429/network failures. The refresh workflow must
commit this file along with the other generated files — check how
`.github/workflows/refresh-catalog.yml` stages files and add the path if it
lists paths explicitly. Document it in README's generated-files list and in
`docs/ingestion-strategy.md`.

### Step 6 — Reuse previous abstracts and NBER details for settled papers
A paper is "settled" when its `firstSeen` (see `scripts/lib/first-seen.mjs`)
is more than 30 days before today (`SETTLED_DAYS`, default 30).
- Top journals: when Crossref gives no informative abstract and the previous
  catalog has an informative abstract for the same id/DOI and the paper is
  settled, use it and skip the fallback chain. Crossref abstracts still win.
- NBER: for settled papers whose previous record has an informative abstract,
  skip the detail-page fetch and reuse the previous detail-derived fields
  (verify which fields `mapNberRecord` derives from `detailHtml` and reuse
  exactly those).
Unit-test both decisions with fixtures.

### Step 7 — Batch OpenAlex DOI lookups
Before resolving a journal's items, collect DOIs that will need OpenAlex (no
informative Crossref abstract, not settled-reused, article candidates) and
prefetch them in batches of ≤50:
`https://api.openalex.org/works?filter=doi:<a>|<b>|…&select=doi,abstract_inverted_index&per-page=50`
(append `mailto` exactly as `openAlexWorkUrl` does when `OPENALEX_MAILTO` is
set). Seed `openAlexAbstractCache` keyed the same way `fetchOpenAlexAbstract`
keys it (normalize DOI case/prefix consistently; test it). A batch failure
falls back to per-DOI lookups. The chain order must not change.

### Step 8 — Bounded NBER detail concurrency
Fetch remaining NBER detail pages with concurrency 4 (tiny local helper, no new
dependency), preserving output order. Output must be identical to sequential.

### Step 9 — Optional enrichment secrets in CI
In `.github/workflows/refresh-catalog.yml`, pass
`OPENALEX_MAILTO: ${{ secrets.OPENALEX_MAILTO }}` and
`ELSEVIER_API_KEY: ${{ secrets.ELSEVIER_API_KEY }}` to the ingest step. Verify
empty strings are treated as unset in code (they must be). Do NOT create any
secret. Update the README sentence that says the workflow passes neither.

## Verification (run all, report numbers)

1. `npm test` passes; new tests cover Steps 1, 2, 5, 6, 7, 8.
2. `npm run lint && npm run typecheck` clean.
3. Live smoke: `npm run ingest:quick` once on the base commit (stash nothing —
   use `git stash`-free approach: run it in a temporary second worktree of
   `b08c0cb` under the scratch dir, or record the base run first), and once on
   your HEAD. Report the metrics table from HEAD, and wall time of both.
   `ingest:quick` may fail catalog minimums — that is acceptable for the smoke.
4. After live runs, restore every generated file you did not intend to change:
   `git checkout -- src/generated public/generated data/generated` (then re-add
   only `data/generated/jel-checks.json` if you need a seeded empty `{}` file).
   Commit code, tests, docs, workflow, and an empty or minimal
   `jel-checks.json` only. Never commit refreshed catalog data.
5. `node scripts/regenerate-artifacts.mjs` then `git status` shows no changes
   to committed artifacts (proves artifact generation unchanged), then restore.
6. `npm run validate` passes on your final HEAD (restore artifacts afterwards if
   the build writes any tracked file).

## STOP conditions

- Any step changes the catalog's papers in a way not described above.
- OpenAlex batch filter returns errors for DOIs with special characters you
  cannot escape safely → skip Step 7 and report.
- `npm run validate` fails for reasons unrelated to your change → report.

## Report

Commits (sha + subject), test counts, metrics table, wall times, the Step 4
econpapers finding, and any deviation with reason.
