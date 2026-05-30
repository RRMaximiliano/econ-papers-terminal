# Econ Papers Terminal

Prototype research terminal for academic economics papers, built for daily discovery by PhD researchers.

The app shows recent papers from NBER, World Bank Policy Research Working Papers, CEPR fixtures, and top-five economics journals. It stores source links and metadata only; it does not download or store PDFs.

## Current Scope

- Fields: labor, public finance, education
- Sources: NBER, CEPR, WPS, AER, QJE, JPE, Econometrica, ReStud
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
npm run ingest
```

The ingestion script writes:

- `src/generated/catalog.json`
- `public/generated/source-snapshot.json`

Useful knobs:

```bash
NBER_PER_PAGE=40 WPS_ROWS=40 TOP_JOURNAL_ROWS=80 npm run ingest
```

CEPR direct scraping is currently blocked by Cloudflare in this prototype, so CEPR records are fixture-backed until a compliant ingestion path is chosen.

## Validation

```bash
npm run lint
npm run build
```
