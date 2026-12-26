# Ingestion Strategy

## Decision

V1 commits a generated catalog to Git. Ingestion runs separately from deployment; neither the browser nor the deployed server fetches discovery feeds. Next.js serves the committed data through server pages and slim public JSON, with paper pages rendered and cached on first visit (ISR).

## Why This Strategy

- The app has no accounts, no database, and no PDF storage.
- Committed artifacts keep deployment independent of source availability.
- Git diffs make source-count changes, merges, and tags auditable.
- Refresh PRs merge automatically only after app and catalog gates pass. Failed gates leave the PR open for review and mark the workflow red.
- Error or empty sources retain prior papers where available; partial and fallback sources also block auto-merge. Carry-forward is a continuity measure, not permission to publish a degraded refresh.

## Refresh Workflow

Use Node 24 (`.nvmrc` and `package.json`); the app uses Next.js 16.4.3.

```bash
npm ci
npm run refresh
npm run validate
```

`refresh` runs `ingest:deep` and the summary: NBER 100 per page, WPS 40 rows, and Crossref journals 150 rows from 2024-01-01. The default `ingest`, `ingest:quick`, and `ingest:full` profiles fetch smaller samples and may not meet the validator's 1,000-paper minimum.

**All `npm run ingest*` commands rewrite committed generated files.** Inspect the summary, source monitor, and generated diffs before committing. `node scripts/regenerate-artifacts.mjs` rebuilds derived artifacts offline from the committed catalog, snapshot, archive, and aliases without fetching sources.

Generated files and readers:

- `src/generated/catalog.json` — server paper resolution in `src/lib/catalog.ts`; summary and validation scripts.
- `src/generated/related.json` — read by the paper page for Related papers.
- `src/generated/catalog-stats.json` — shell counts and `src/lib/catalog-stats.ts` for page metadata and filters.
- `src/generated/paper-ids.json` — `src/proxy.ts` paper route allowlist.
- `src/generated/archive.json` — archived paper resolution in `src/lib/catalog.ts`.
- `src/generated/aliases.json` — old-id resolution in `src/lib/catalog.ts`.
- `public/generated/list-catalog.json` — cached browser list loader in `src/lib/client-data.ts`.
- `public/generated/abstracts.json` — cached browser abstract loader in `src/lib/client-data.ts`.
- `public/generated/archive.json` — browser archive/alias loader used by Saved.
- `data/generated/source-snapshot.json` — private raw quality records read by `scripts/catalog-summary.mjs` and validated by `scripts/validate-catalog.mjs`; not a public asset.
- `data/generated/jel-checks.json` — private per-paper dates used to rotate IDEAS checks for missing JEL codes. The refresh PR commits this file with the catalog.

IDs are assigned through `scripts/lib/stable-ids.mjs` using prior matches and source identifiers. Old IDs redirect permanently (308) through aliases. Departed papers remain as slim archive stubs, including in Saved; archive retention is capped at 5,000 entries. The baseline gate rejects any prior paper ID that no longer resolves through the current catalog, aliases, or archive.

## GitHub Refresh Automation

`.github/workflows/refresh-catalog.yml` schedules a daily age check at 11:17 UTC. It refreshes only when the committed catalog is older than 60 hours; manual dispatch bypasses the age check.

The workflow installs dependencies, preserves a baseline, runs `ingest:deep`, and writes a Markdown summary to both the job summary and PR body. Its gates are:

```bash
npm run validate
node scripts/validate-catalog.mjs --require-fresh --baseline "$RUNNER_TEMP/baseline-catalog.json" --fail-on-degraded
```

`validate` runs lint, typecheck, tests, build, client bundle checks, and catalog invariants. The additional gate requires today's UTC generation date, baseline count/source retention and ID resolution, and no degraded source. Any `error`, `empty`, `partial`, or `fallback` status (including journal statuses) fails that gate.

If artifacts change, the workflow opens or updates `automation/refresh-catalog`. Passing both gates permits squash auto-merge; either gate failing leaves the PR open with `needs-review` and makes the run red. This review path applies even when carry-forward preserved enough records to pass count checks.

## Source Policy

Discovery sources are curated:

- NBER Working Papers
- CEPR Discussion Papers RSS
- World Bank Policy Research Working Papers
- Top-five, AEA field, and selected field journals through Crossref

OpenAlex enriches missing abstracts through DOI and title lookup; it does not discover papers. Optional Elsevier enrichment requires `ELSEVIER_API_KEY`. CEPR's local fixtures are a fallback when no previous catalog is available after an RSS error; otherwise prior CEPR papers are carried forward.

The refresh workflow currently passes neither `OPENALEX_MAILTO` nor `ELSEVIER_API_KEY` to ingestion. OpenAlex lookup still runs without an email; Elsevier enrichment does not run without its key. Adding `OPENALEX_MAILTO` as a repository secret or variable and explicitly passing it to the ingest step is optional. Wiring either setting is a maintainer decision; simply defining a repository secret does not expose it to the script.

## Production Deployment

Commit all generated artifacts above and deploy from Git; Vercel does not need to run ingestion. Keep each deployment small: do not prebuild per-paper pages. `generateStaticParams` returns an empty list so valid paper routes render on first visit. `src/proxy.ts` checks the current/alias/archive ID union and rewrites unknown `/papers/<id>` requests to an unmatched path, producing the styled 404 without creating a paper ISR entry.

`vercel.json` disables deployments for `automation/refresh-catalog`. Preview retention is intended to be one week in Vercel project settings; that external setting is not represented or verifiable in this repository.

Client components use `@/lib/catalog-meta` for shared types and filter constants, keeping the full server catalog out of browser bundles. `scripts/test/client-bundle.test.mjs` guards runtime imports and `npm run check:bundle` checks built chunks for catalog markers and the 400,000-byte chunk budget.

## When To Revisit

Reconsider this strategy if catalog diffs become too large, refreshes need to run several times per day, users need accounts or private server state, or durable source history and source-level retry orchestration become necessary. Move toward scheduled ingestion with stored snapshots, then a database-backed paper/version model as those requirements arise.

JEL classifications are official codes retrieved from RePEc and retained with `jelSource: "repec"`; keyword matches are stored separately as plain-language `topics`. The JEL filter displays the number of papers with real codes because coverage is incomplete, mainly covering NBER and CEPR papers. Paper pages show “Not available” when codes are missing. `JEL_FETCH_LIMIT` (default 250) caps the number of new IDEAS lookups per ingest. The ingest records the UTC date when all known IDEAS pages for a paper return no JEL codes or a 404. It checks never-checked papers first, then papers with the oldest check date, skipping checks less than `JEL_RECHECK_DAYS` (default 14) old. Within each group, newer papers go first. Transient and access failures leave the prior check date intact. Existing codes carry forward, and entries are removed when a paper gains codes or leaves the catalog.
