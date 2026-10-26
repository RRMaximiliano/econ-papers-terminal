# Plan 020: Docs describe how the app and its refresh pipeline actually work

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. A reviewer dispatched you and maintains
> `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git log --oneline 279706d..HEAD`
> Plans 011–019 have all landed. This plan documents the **resulting** state,
> so read the code, not this plan, as the source of truth for behavior. The
> facts listed below were planned by those plans — verify each against the
> code before writing it down; if one is false, document what the code does
> and list the discrepancy in your report.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plans 011–019
- **Category**: docs / dx
- **Planned at**: commit `279706d`, 2026-10-25

## Why this matters

The decision doc's central safety claim ("Failed or noisy source refreshes do
not automatically affect production") was false until plan 017; docs still say
the refresh "runs daily" and should be "reviewed before merging" (it
auto-merges), say OpenAlex isn't used (it's used for abstract enrichment),
list 2 of the generated files, point to line numbers in a file that was split,
and recommend a local `npm run refresh` whose default profile produces < 1,000
papers and therefore can never pass `npm run validate`. Wrong docs are worse
than none: the next maintainer (or agent) will trust them.

## Current state (pre-plan; re-verify against code)

- `README.md` (74 lines): "Ingestion" section says the script writes `src/generated/catalog.json` and `public/generated/source-snapshot.json`; recommends `npm run refresh`, `ingest:quick`, `ingest:full`; tagging table says `PaperField` is at "`src/lib/catalog.ts` line ~24" and the `fields`/`methods` arrays are in `src/lib/catalog.ts`; "V1 commits generated JSON artifacts and deploys statically."
- `docs/ingestion-strategy.md` (100 lines): line ~16 "Failed or noisy source refreshes do not automatically affect production."; "GitHub Refresh Automation" (~51-66): "It runs daily…", lists 4 commands, "Review the summary output and generated JSON diff before merging."; "Source Policy" ~78: OpenAlex "may be evaluated later for metadata enrichment…"; "Production Deployment" ~85-90: commit two files, "deploy the static Next.js app".
- `.env.example` lines 11 and 14 call `TOP_JOURNAL_ROWS` / `TOP_JOURNAL_FROM_DATE` "OpenAlex" rows/queries — they drive the **Crossref** journal query.
- `src/app/changelog/page.tsx:41`: "The daily catalog refresh now auto-merges behind machine-checked invariant gates."
- `src/app/project/page.tsx:~55`: says OpenAlex is intentionally left out until evaluated for enrichment.
- `package.json` scripts: `ingest` (defaults: NBER 20, WPS 20, journals 40 rows), `ingest:quick`, `ingest:full`, `ingest:deep` (CI profile: NBER 100, WPS 40, journals 150 from 2024-01-01), `refresh` = `npm run ingest && npm run summary`.
- CI does not pass `OPENALEX_MAILTO` or `ELSEVIER_API_KEY` to the ingest (`.github/workflows/refresh-catalog.yml`), so Elsevier enrichment never runs in production refreshes.

## Facts to verify and document (as planned by 011–019)

- Node 24 pinned (`.nvmrc`, `engines`); Next 16.4.x.
- Paper pages render on first visit (ISR); unknown ids are rejected by `src/proxy.ts` using `src/generated/paper-ids.json`.
- Vercel: `vercel.json` disables deploys of `automation/refresh-catalog`; project retention is 1 week for previews (set in Vercel, not in the repo); keep each deployment small — don't prebuild per-paper pages.
- Refresh workflow: scheduled daily check; refreshes when the committed catalog is older than ~60 h; ingest (`ingest:deep`), summary to job summary + PR body, gates (`npm run validate` incl. `check:bundle`; validator `--require-fresh --baseline … --fail-on-degraded`); passing → auto-merge; failing → PR left open with `needs-review` and a red run. Degraded sources are carried forward from the previous catalog.
- Ids are stable (`scripts/lib/stable-ids.mjs`); old ids resolve via `aliases.json` (308 redirect); papers that leave the feed are kept in `archive.json` and shown as stubs and in the Saved page.
- Generated files and their readers (from plan 019): `src/generated/{catalog.json, catalog-stats.json, paper-ids.json, archive.json, aliases.json}`, `public/generated/{list-catalog.json, abstracts.json, archive.json}`, `data/generated/source-snapshot.json`. `scripts/regenerate-artifacts.mjs` rebuilds derived files offline.
- Client components import `@/lib/catalog-meta` (never `@/lib/catalog`), enforced by `scripts/test/client-bundle.test.mjs` and `npm run check:bundle`.
- `PaperField` / `PaperMethod` unions and `fields` / `methods` arrays live in `src/lib/catalog-meta.ts` (refer to them by symbol name, not line number).

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `npm ci` | exit 0 |
| Full gate | `npm run validate` | exit 0 |

## Scope

**In scope**: `README.md`, `docs/ingestion-strategy.md`, `.env.example` (comments only), `src/app/changelog/page.tsx` (fix the "daily" sentence; add one new changelog entry summarizing plans 011–019 in the existing entry format), `src/app/project/page.tsx` (OpenAlex sentence only), `package.json` (`refresh` script only).

**Out of scope**: any behavior change; wiring CI secrets (that's the maintainer's call — document it instead); `plans/**`.

## Git workflow

- Fresh git worktree. `git switch -c advisor/020-docs-refresh`. One commit per step. Do NOT push or open a PR.

## Steps

### Step 1: Verify the facts

For each bullet in "Facts to verify", find the code that implements it (`grep`/read) and note file paths. Any false bullet → document actual behavior and list it in your report.

**Verify**: your report lists each fact with its evidence path.

### Step 2: Make the local refresh valid

Change `"refresh"` to `"npm run ingest:deep && npm run summary"`.

**Verify**: `node -e 'console.log(require("./package.json").scripts.refresh)'` → `npm run ingest:deep && npm run summary`.

### Step 3: Rewrite `docs/ingestion-strategy.md`

Keep the doc's structure (Decision / Why / Refresh Workflow / GitHub Refresh Automation / Source Policy / Production Deployment / When To Revisit). Update: the safety claim (true now, explain the gates and carry-forward); cadence; auto-merge vs `needs-review`; full generated-file list with readers; ids/aliases/archive; Vercel storage constraints (no per-paper prebuilding; preview deploys off for the bot branch); OpenAlex is an **enrichment** source (DOI/title abstract lookup), not a discovery source; enrichment env vars are not passed in CI (state it as current behavior and that adding `OPENALEX_MAILTO` as a repo secret/var is optional). Warn that `npm run ingest*` rewrites committed files.

**Verify**: `grep -n "runs daily\|before merging\|do not automatically affect production" docs/ingestion-strategy.md` → no matches.

### Step 4: Update `README.md`

Ingestion section: list all generated files (one line each, with reader), recommend `npm run refresh` (now deep) and mention `scripts/regenerate-artifacts.mjs`; tagging table: point to `src/lib/catalog-meta.ts` symbols; add a short "Architecture rules" list: client components import `@/lib/catalog-meta`; don't prebuild paper pages; ids only change through `stable-ids`; `npm run validate` is the gate (lint, typecheck, tests, build, bundle check, catalog invariants). Remove "deploys statically".

**Verify**: `grep -n "line ~" README.md` → none; `grep -c "catalog-meta" README.md` ≥ 2.

### Step 5: Small text fixes

`.env.example` lines 11/14: "Crossref" instead of "OpenAlex". `changelog/page.tsx:41`: replace "daily" with accurate cadence wording; add one new entry at the top (follow the file's existing entry object shape and date format) summarizing: smaller deployments, faster pages, stable paper links and archive, safer refreshes. `project/page.tsx` OpenAlex sentence: say it's used only to fill missing abstracts, not to discover papers.

**Verify**: `grep -n "OpenAlex" .env.example` → only the `OPENALEX_MAILTO` comment; `npm run validate` → 0.

## Done criteria

- [ ] Every "Facts to verify" bullet is either documented with evidence or reported as a discrepancy
- [ ] Greps in Steps 3–5 pass
- [ ] `npm run validate` exits 0
- [ ] Only in-scope files changed

## STOP conditions

- More than two "facts" are false (the earlier plans didn't land as described) — report instead of documenting a half-built state.
- A verification fails twice after a reasonable fix attempt.

## Maintenance notes

- When the refresh workflow or generated-file layout changes, update `docs/ingestion-strategy.md` in the same PR.
