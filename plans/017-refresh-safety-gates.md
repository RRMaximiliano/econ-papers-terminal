# Plan 017: A degraded catalog refresh can no longer auto-merge silently

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. A reviewer dispatched you and maintains
> `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git log --oneline 279706d..HEAD -- scripts/ .github/ package.json`
> Plans 011 (Node pin; workflow `Setup Node` uses `node-version-file: .nvmrc`),
> 012 (ingest importable, `main()`), 014 (`writePaperIds` call in `main()`),
> and 015 (date/title/retag fixes) have landed. Read current files first. If
> the orchestration/status logic or the workflow steps differ from the
> excerpts beyond those plans' described changes, STOP.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: MED (too-strict gates block legitimate refreshes)
- **Depends on**: plans 011, 012, 014, 015
- **Category**: bug
- **Planned at**: commit `279706d`, 2026-10-25

## Why this matters

A GitHub Action refreshes the paper catalog every 3 days, validates it, opens
a PR and **auto-merges it to `main`**, which Vercel deploys. If an upstream
source fails (NBER API change, World Bank outage, CEPR feed down), the ingest
records `status: "error"`, the source's papers become `[]`, and the script
still writes everything and exits 0. The only size gate is "≥ 1,000 papers",
so losing NBER+CEPR+WPS together (~100 papers) or three journals (~340) still
passes and ships. The summary script already *detects* failures but only
prints them. The PR body even claims failing gates leave the PR open for
review — impossible, since gates run before the PR is created.

## Current state

- `scripts/ingest-nber-cepr.mjs`, inside `main()`: a `snapshot.sources` object with `nber`, `wps`, `topJournals`, `cepr` entries (`status: "unknown"`, `records`, `error`, …). Each source is fetched in its own `try/catch`:
  ```js
  try {
    const nber = await ingestNber();
    nberPapers = nber.papers;
    snapshot.sources.nber.records = nber.rawRecords;
    snapshot.sources.nber.totalResults = nber.totalResults;
    snapshot.sources.nber.status = "ok";
  } catch (error) {
    snapshot.sources.nber.status = "error";
    snapshot.sources.nber.error = error.message;
  }
  ```
  Top journals: `status = Object.values(topJournals.journals).some((journal) => journal.status === "ok") ? "ok" : "error"` (one success among 16 journals → "ok"). CEPR failure → `ceprPapers = ceprFixtures` (4 hard-coded old papers, ~line 165) and `status: "fallback"`. A successful fetch with zero rows is recorded as `"ok"`. The previous catalog is loaded in `main()` (plan 012) as `previousCatalog`.
- Paper → source: each paper has `versions[]` with `source` values like `"NBER"`, `"WPS"`, `"CEPR"`, `"AER"`, `"QJE"`, `"JPubE"`, `"AEJ Applied"` … (19 total). Journal entries in `topJournals.journals` are keyed per journal with their own `status`.
- `scripts/validate-catalog.mjs` (146 lines): loads `src/generated/catalog.json`; Check 1 `papers.length >= 1000`; Checks 2–6 structure (ids, versions, URLs `^https?://` when non-empty, dates `YYYY-MM-DD` and ≤ today, `generatedAt` parses); Check 7 `--require-fresh`. Uses `pass(msg)` / `fail(msg)` (prints and `process.exit(1)`).
- `scripts/catalog-summary.mjs`: `buildQualityWarnings(rows)` (~153) already produces warnings: "Source fetch failures: …", "Fallback sources active: …", "X returned zero raw records", "zero visible records", "latest raw record is N days old", "empty abstracts", "DOI coverage is low", "failed record/detail fetches". Output goes to stdout only.
- `.github/workflows/refresh-catalog.yml` (current, abridged):
  ```yaml
  on:
    workflow_dispatch:
    schedule:
      # Check daily; the cadence job permits the full refresh only every three days.
      - cron: "17 11 * * *"
  permissions: { contents: write, pull-requests: write }
  jobs:
    cadence:            # python: anchor = date(2026, 9, 1); due = (today - anchor).days % 3 == 0
      ...               # comment says "Anchor to the last successful full refresh" (misleading)
    refresh:
      needs: cadence
      if: needs.cadence.outputs.should_refresh == 'true'
      steps:
        - Checkout (actions/checkout@v4)
        - Setup Node (node-version-file: .nvmrc, cache: npm)
        - npm ci
        - npm run ingest:deep
        - npm run summary
        - npm run validate
        - node scripts/validate-catalog.mjs --require-fresh
        - peter-evans/create-pull-request@v7 (id: refresh-pr, branch automation/refresh-catalog, fixed body text claiming "left open for human review when any gate fails")
        - gh pr merge "<number>" --squash --delete-branch   (if operation created/updated)
  ```
- Typical current per-source visible counts (for calibrating thresholds): NBER 53, WPS 34, CEPR 15, JDE 88, AEJ Macro 80, Labor-heavy journals up to ~150; total 1,349. Natural churn: ~5% of ids change per 3-day refresh (papers aging out of fetch windows).

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `npm ci` | exit 0 |
| Tests | `npm test` | all pass |
| Validator | `node scripts/validate-catalog.mjs` | "All catalog invariants passed." |
| Summary | `npm run summary` | exit 0 |
| Workflow lint | `npx --yes actionlint@latest .github/workflows/refresh-catalog.yml` if available, else `python3 -c 'import yaml,sys;yaml.safe_load(open(".github/workflows/refresh-catalog.yml"))'` | exit 0 |
| Full gate | `npm run validate` | exit 0 |

## Scope

**In scope**: `scripts/ingest-nber-cepr.mjs` (status + carry-forward only), `scripts/validate-catalog.mjs`, `scripts/catalog-summary.mjs`, `.github/workflows/refresh-catalog.yml`, `scripts/test/*.test.mjs`, `scripts/lib/*.mjs` (new helpers).

**Out of scope**: `src/**`, `public/**`, committed generated data, paper id construction, tagging, the Vercel config, repository settings/secrets.

## Git workflow

- Fresh git worktree. `git switch -c advisor/017-refresh-safety-gates`. One commit per step. Do NOT push or open a PR. You cannot run the workflow; verify it statically.

## Steps

### Step 0: Follow-ups from the plan 015 review (do these first)

Plan 015 moved the zero-field filter out of the per-source mappers into a final `retagPapers(...)` pass in `main()` (papers without any field are now dropped *after* canonicalization). Two side effects to fix:

1. **Published metrics are now computed before the filter.** `catalog.canonicalization` (`sourceRecords`, `canonicalRecords`, `mergedRecords`, `mergedGroups`), each top journal's `visibleRecords` (set in `ingestTopJournals` from `result.papers.length`), and the final `console.log("Wrote catalog: …")` would all count papers that `retagPapers` later drops. `/sources` and `/project` display these numbers as "visible papers after the field filter" and "canonical papers". After `retagPapers`, recompute them from the published list: `canonicalRecords = papers.length`; `sourceRecords` = number of source versions across published papers (sum of `versions.length`); `mergedRecords = sourceRecords - canonicalRecords`; `mergedGroups` = only groups whose member ids ended up in a published paper (match via each published paper's `identifiers.sourceIds` / version `sourceId`s, or carry the canonical id through `canonicalizePapers` if simpler — do not change grouping); each journal's `visibleRecords` = count of published papers whose `versions` include that journal's source. Add a unit test for the recount helper.
2. **Title filter is slightly too broad.** In `isResearchArticleCandidate`, `index` and `referees` currently match as title *prefixes* (`^(…|index|…|referees|…)\b`), so a research title like "Index Insurance and Drought Risk" or "Referees and Gender Gaps in Peer Review" is dropped. Make `index`, `referees`, `recent referees` match only the **entire** title (optionally followed by trailing punctuation / volume info such as "Index to Volume 134"), keep the other prefixes as they are. Add tests for both example titles (→ `true`) and for "Recent Referees" / "Index" (→ `false`).

**Verify**: `npm test` passes; `node -e 'import("./scripts/ingest-nber-cepr.mjs").then(m=>console.log(m.isResearchArticleCandidate("Index Insurance and Drought Risk"), m.isResearchArticleCandidate("Recent Referees")))'` → `true false`.

### Step 1: Honest source statuses

In `main()`:
- A source whose fetch succeeded but produced 0 raw records → `status: "empty"`.
- Top journals: `"ok"` only if every journal is ok; `"partial"` if some failed or are empty; `"error"` if none succeeded. Per-journal entries get `"empty"` for 0 rows.

**Verify**: `npm test` passes (add unit tests for any helper you extract for status computation).

### Step 2: Carry forward the previous run's papers for degraded sources

Extract a pure helper (e.g. `scripts/lib/carry-forward.mjs`): `carryForwardPapers({ previousCatalog, degradedSources, currentPapers })` → previous-catalog papers whose primary source (`versions[0].source`) is in `degradedSources` and whose id is not already present. Map statuses to degraded sources: NBER `error|empty` → `"NBER"`; WPS → `"WPS"`; CEPR → `"CEPR"`; each journal with `error|empty` → that journal's source name. Append carried papers before canonicalization; record `carriedForward: <count>` on each affected source's status entry. CEPR: use carry-forward when a previous catalog exists; fall back to `ceprFixtures` only when there is no previous catalog (keep the `"fallback"` status in that case). Tests: carry-forward picks only degraded sources, skips duplicates, handles `previousCatalog = null`.

**Verify**: `npm test` passes.

### Step 3: Regression gates in the validator

Add to `scripts/validate-catalog.mjs` (keep existing checks and numbering; add new numbered checks):
- Always: every paper has `fields.length >= 1`; every `versions[0].url` is non-empty; every `date >= "2000-01-01"`.
- With `--baseline <path>` (a previous `catalog.json`):
  - total papers ≥ 85% of baseline total;
  - for each source with ≥ 10 papers in the baseline (count by any version's source), current count ≥ 50% of baseline;
  - ≥ 70% of baseline ids still present;
  - print a one-line comparison table either way.
- With `--fail-on-degraded`: fail if any `sourceStatus` entry (or journal entry) has status `error`, `empty`, `partial`, or `fallback`.
Make the thresholds named constants at the top of the file. Create `scripts/test/validate-catalog.test.mjs` that runs the validator as a child process against small fixture catalogs in `scripts/test/fixtures/` (pass case, shrink-fail case, source-drop-fail case, missing-fields-fail case). If running the validator on a fixture requires a `--catalog <path>` option, add it (default stays `src/generated/catalog.json`).

**Verify**: `npm test` passes; `node scripts/validate-catalog.mjs --baseline src/generated/catalog.json` passes against itself.

### Step 4: Summary to the job summary and the PR body

In `scripts/catalog-summary.mjs`: keep stdout output; additionally write a Markdown version (source table + warnings list) to the file named by `--markdown <path>` when given, and append it to `$GITHUB_STEP_SUMMARY` when that env var is set.

**Verify**: `node scripts/catalog-summary.mjs --markdown /tmp/summary.md && head -20 /tmp/summary.md` shows a table.

### Step 5: Workflow: gate, label, notify; fix cadence

Rewrite the refresh job steps:
1. After checkout and before ingest: `cp src/generated/catalog.json "$RUNNER_TEMP/baseline-catalog.json"`.
2. Ingest, then `node scripts/catalog-summary.mjs --markdown "$RUNNER_TEMP/summary.md"`.
3. Gates, each with an `id` and `continue-on-error: true`: `npm run validate`; `node scripts/validate-catalog.mjs --require-fresh --baseline "$RUNNER_TEMP/baseline-catalog.json" --fail-on-degraded`.
4. Build the PR body file: summary markdown + a "Gates" section stating pass/fail per gate (use `steps.<id>.outcome`).
5. `peter-evans/create-pull-request@v7` with `body-path:` that file and `labels: needs-review` only when any gate failed (use an expression; if the action can't take a conditional label, add the label afterwards with `gh pr edit --add-label needs-review` guarded by `if:`; create the label first with `gh label create needs-review --force` or tolerate failure).
6. Merge step runs only if both gate outcomes are `success` (and the PR was created/updated).
7. Final step: if any gate failed → `exit 1` with a message (so the run is red and GitHub notifies).
8. Replace the cadence check with an age check: refresh when the committed `src/generated/catalog.json` `generatedAt` is older than 60 hours (scheduled runs), always on `workflow_dispatch`. The cadence job then needs `actions/checkout@v4` and `permissions: contents: read`. Remove the hard-coded anchor date.
9. Fix the PR body wording (no "left open for human review" claim unless that path now exists — it does after this step: failing gates → PR open with `needs-review`).

**Verify**: the workflow lint command exits 0; `grep -n "anchor" .github/workflows/refresh-catalog.yml` → none; `grep -n "continue-on-error: true" .github/workflows/refresh-catalog.yml` → 2 matches.

### Step 6: Full gate

**Verify**: `npm run validate` exits 0.

## Test plan

- Status/carry-forward helper unit tests (Steps 1–2).
- Validator child-process tests against fixture catalogs (Step 3).
- Workflow verified statically (Step 5) — note in your report that live verification happens on the first scheduled run.

## Done criteria

- [ ] Ingest never ships an empty source silently: degraded sources are carried forward and flagged
- [ ] Validator supports `--baseline`, `--fail-on-degraded`, and new always-on checks, with tests
- [ ] Workflow: failing gates → PR left open with `needs-review` and a red run; passing gates → auto-merge
- [ ] Cadence based on catalog age; no hard-coded anchor date
- [ ] `npm run validate` exits 0; only in-scope files changed

## STOP conditions

- The current committed catalog fails the new always-on checks (e.g. papers with empty `versions[0].url`). Report the counts instead of loosening checks yourself.
- Carry-forward would require changing paper ids or canonicalization.
- A verification fails twice after a reasonable fix attempt.

## Maintenance notes

- Thresholds (85% total, 50% per source, 70% id retention) are first guesses calibrated on observed churn (~5% ids per refresh). If a legitimate refresh trips them, adjust the constants with a comment and the observed numbers.
- Plan 018 (durable papers) changes how ids persist; after it lands, id retention should approach 100% and the threshold can be tightened.
- Live verification: the first scheduled run after merge should show the summary in the job summary and PR body.
