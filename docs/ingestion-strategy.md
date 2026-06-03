# Ingestion Strategy

## Decision

V1 uses a static generated catalog committed to the repository.

The ingestion script fetches source metadata, builds `src/generated/catalog.json` and `public/generated/source-snapshot.json`, and those generated artifacts are committed. The deployed app reads those JSON files at build time and does not run live ingestion in the browser or server runtime.

## Why This Strategy

- The app has no accounts, no database, and no PDF storage.
- Generated JSON keeps the site deployable as a static Next.js app.
- Git diffs make source-count changes, merge changes, and tag changes auditable.
- Failed or noisy source refreshes do not automatically affect production.
- The catalog is small enough for committed artifacts in V1.

## Refresh Workflow

For routine local refresh:

```bash
npm run refresh
```

This runs ingestion and prints a source/tag summary.

For a smaller smoke refresh:

```bash
npm run ingest:quick
npm run summary
```

For a broader refresh:

```bash
npm run ingest:full
npm run summary
```

Before committing a refresh:

```bash
npm run validate
git diff --stat
git diff src/generated/catalog.json public/generated/source-snapshot.json
```

Commit generated artifacts only after checking the summary and source monitor counts.

## GitHub Refresh Automation

The repository includes `.github/workflows/refresh-catalog.yml`.

It runs weekly and can also be triggered manually from GitHub Actions. The workflow:

```bash
npm ci
npm run ingest:deep
npm run summary
npm run validate
```

If generated artifacts change, it opens or updates a pull request from
`automation/refresh-catalog`. Review the summary output and generated JSON diff before merging.

## Source Policy

Discovery sources are curated:

- NBER Working Papers
- CEPR Discussion Papers RSS
- World Bank Policy Research Working Papers
- Top-five journals through Crossref
- AEA field journals through Crossref
- Selected field journals through Crossref

OpenAlex is not a V1 discovery source. It may be evaluated later for metadata enrichment, deduplication, or related-paper discovery, but not as an uncurated feed.

## Production Deployment

Recommended V1 deployment:

1. Refresh locally or in a controlled scheduled job.
2. Commit `src/generated/catalog.json` and `public/generated/source-snapshot.json`.
3. Deploy the static Next.js app from Git.

Vercel can build the app without running ingestion because the generated catalog is already committed.

## When To Revisit

Reconsider this strategy if any of these become true:

- Catalog diffs become too large for normal review.
- Refreshes need to run multiple times per day.
- Users need accounts, private saved states, or server-side personalization.
- We need durable source history, not just the latest generated snapshot.
- We need source-level alerting or retry orchestration.

At that point, move toward scheduled ingestion with stored snapshots, then eventually a database-backed paper/version model.
