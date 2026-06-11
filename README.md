# Econ Papers Terminal

Prototype research terminal for academic economics papers, built for daily discovery by economics researchers.

The app shows recent papers from NBER, World Bank Policy Research Working Papers, CEPR, top-five economics journals, AEA field journals, and selected field journals. It stores source links and metadata only; it does not download or store PDFs.

## Current Scope

- Fields: labor, public finance, education
- Working paper sources: NBER, CEPR, WPS
- Top-five journals: AER, QJE, JPE, Econometrica, ReStud
- AEA field journals: AEJ Applied, AEJ Policy, AEJ Macro, AEJ Micro, AER Insights
- Field journals: Journal of Public Economics, Journal of Labor Economics, Economics of Education Review, Journal of Development Economics, The Economic Journal, Review of Economics and Statistics
- Source chips and deterministic relevance tags, with no author prestige score
- Browser-local saved papers
- Canonical paper dossiers with multiple versions when DOI/title-author matches are detected
- Source monitor at `/sources`

## Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Ingestion

```bash
npm run refresh
```

The ingestion script writes:

- `src/generated/catalog.json`
- `public/generated/source-snapshot.json`

Useful knobs:

```bash
npm run ingest:quick
npm run ingest:full
npm run summary
```

See `.env.example` for the full list of environment variables and their defaults.

CEPR uses the official Discussion Papers RSS feed at `https://cepr.org/rss/discussion-paper`.
The older local CEPR fixtures remain only as an error fallback if the RSS feed is unavailable during generation.

V1 commits generated JSON artifacts and deploys statically. See [docs/ingestion-strategy.md](docs/ingestion-strategy.md).

## Validation

```bash
npm run validate
```
