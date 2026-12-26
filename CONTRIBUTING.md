# Contributing

## Branch and PR flow

1. Branch off `main` (e.g. `feat/short-name` or `fix/short-name`).
2. Verify your environment with `npm run doctor` (Node 24 per [`.nvmrc`](.nvmrc)).
3. Keep commits focused and open a pull request against `main`.
4. Run `npm run validate` locally before pushing — [`.github/workflows/ci.yml`](.github/workflows/ci.yml) enforces it on every pull request and push to `main`.

## Validation gate

`npm run validate` must pass before merge. It runs:

- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run check:bundle`
- `npm run validate:catalog`

## Catalog data policy

Do not commit refreshed catalog data (`src/generated/*`, `public/generated/*`, `data/generated/*`) in feature PRs. Scheduled refreshes are handled automatically by [`.github/workflows/refresh-catalog.yml`](.github/workflows/refresh-catalog.yml) on the `automation/refresh-catalog` branch. See [docs/ingestion-strategy.md](docs/ingestion-strategy.md) for refresh gates and artifact ownership.

If you need to test derived-artifact changes offline without hitting external APIs, use `node scripts/regenerate-artifacts.mjs`.

## `AGENTS.md`

Next.js 16.4 (`next dev`) automatically writes or updates an agent rules block in [`AGENTS.md`](AGENTS.md). If `next dev` updates `AGENTS.md`, commit the change so the working tree stays clean.

## Plans and architecture rules

- Implementation plans and backlog notes live in [`plans/`](plans/).
- Follow the [Architecture rules](README.md#architecture-rules) in `README.md` (client/server catalog boundaries, on-demand ISR without prebuilding paper pages, and stable ID handling).
