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

`refresh` uses the deep profile (NBER 100, WPS 40, Crossref journals 150 rows from 2024-01-01) and prints a summary. Use Node 24 (`.nvmrc`); this app uses Next.js 16.4.3.

Generated files and their readers:

- `src/generated/catalog.json` — server paper resolution in `src/lib/catalog-meta.ts`; summary and validation scripts.
- `src/generated/related.json` — read by the paper page for Related papers.
- `src/generated/catalog-stats.json` — shell counts and `src/lib/catalog-stats.ts` for page metadata and filters.
- `src/generated/paper-ids.json` — `src/proxy.ts` paper route allowlist.
- `src/generated/archive.json` — archived paper resolution in `src/lib/catalog-meta.ts`.
- `src/generated/aliases.json` — old-id resolution in `src/lib/catalog-meta.ts`.
- `public/generated/list-catalog.json` — cached browser list loader in `src/lib/client-data.ts`.
- `public/generated/abstracts.json` — cached browser abstract loader in `src/lib/client-data.ts`.
- `public/generated/archive.json` — browser archive/alias loader used by Saved.
- `data/generated/source-snapshot.json` — private raw quality records read by `scripts/catalog-summary.mjs` and validated by `scripts/validate-catalog.mjs`; not a public asset.
- `data/generated/jel-checks.json` — private per-paper dates used to rotate IDEAS checks for missing JEL codes.

All `npm run ingest*` commands rewrite committed files. `ingest:quick` and `ingest:full` are smaller samples that may fail catalog minimums. Run `npm run summary` to inspect counts. Rebuild derived artifacts without network ingestion with `node scripts/regenerate-artifacts.mjs`.

See `.env.example` for environment variables. CEPR uses its official Discussion Papers RSS feed; local fixtures are an error fallback only when no previous catalog exists. OpenAlex fills missing abstracts through DOI/title lookup, not discovery. The refresh workflow reads the optional `OPENALEX_MAILTO` and `ELSEVIER_API_KEY` repository secrets. OpenAlex works without email, and Elsevier requires its key.

V1 commits generated artifacts and renders paper pages on first visit. See [docs/ingestion-strategy.md](docs/ingestion-strategy.md) for refresh gates, aliases, archives, and deployment settings.

### Architecture rules

- Client components import shared types and filter constants from `@/lib/catalog-meta`; keep runtime imports from `@/lib/catalog` on the server. Import tests and `npm run check:bundle` enforce the boundary.
- Do not prebuild paper pages. The proxy rejects unknown IDs before ISR; valid routes render on first visit.
- Change IDs only through `scripts/lib/stable-ids.mjs`; retain old links through aliases and archive entries.
- `npm run validate` is the gate: lint, typecheck, tests, build, bundle check, and catalog invariants.

### Tagging rules

Relevance tags (fields, methods, datasets, outcomes, geography) are deterministic regex matches loaded at ingest time from `data/tagging-rules.json`. Each entry has a `tag` string and a `pattern` string (case-insensitive regex source, applied with the `i` flag only). To add or change a pattern, edit `data/tagging-rules.json` and re-run `npm run ingest`.

**Adding a new tag — which categories require extra steps:**

| Category | Type in TypeScript | Adding a new value requires |
|----------|-------------------|-----------------------------|
| `fields` | `PaperField` union (`src/lib/catalog-meta.ts`) | Edit JSON **and** add to the `PaperField` union **and** the `fields` array in `src/lib/catalog-meta.ts` (UI filter chips derive from it), then re-run ingest |
| `methods` | `PaperMethod` union (`src/lib/catalog-meta.ts`) | Edit JSON **and** add to the `PaperMethod` union and the `methods` array in `src/lib/catalog-meta.ts`, then re-run ingest |
| `datasets` | `string[]` (open) | Edit JSON only, then re-run ingest |
| `outcomes` | `string[]` (open) | Edit JSON only, then re-run ingest |
| `geography` | `string[]` (open) | Edit JSON only, then re-run ingest |

A missing or corrupt `data/tagging-rules.json` is a hard failure — the ingest script exits immediately rather than producing a catalog with zero tags.

## Validation

```bash
npm run validate
```
