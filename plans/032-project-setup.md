# Plan 032: Easier local setup and a CI gate on every pull request

> **Executor instructions**: One commit per step (conventional commit
> messages). Run every verification. If a STOP condition occurs, stop and
> report. A reviewer dispatched you and maintains `plans/README.md`; do NOT edit
> it. Do NOT push, open PRs, or merge. Work only in your worktree.
>
> **Drift check (run first)**: `git diff --stat b08c0cb..HEAD -- README.md docs/ .github/ package.json .env.example`
> Any change outside `plans/` → compare against the excerpts; mismatch = STOP.

## Status

- **Priority**: P1 · **Effort**: S–M · **Risk**: LOW · **Planned at**: `b08c0cb`, 2026-12-26
- **Category**: developer experience / CI

## Why this matters

- The only GitHub workflow is `.github/workflows/refresh-catalog.yml`. Human
  pull requests get no automated check; `npm run validate` (lint, typecheck,
  tests, build, bundle check, catalog invariants) runs only if someone
  remembers.
- `README.md` (82 lines) mixes product description, ingestion internals and
  architecture rules; there is no short "clone → running in 2 minutes" path,
  no check that the right Node version is active (`.nvmrc` says 24,
  `package.json` engines `24.x`), and no CONTRIBUTING guide.
- `AGENTS.md` is rewritten by `next dev` (Next 16.4 writes an agent block);
  contributors see an unexplained dirty file.

## Hard boundaries (other executors edit these in parallel)

Do NOT edit `scripts/ingest-nber-cepr.mjs`, `scripts/lib/**`,
`.github/workflows/refresh-catalog.yml`, `src/**`, `next.config.ts`.
In README, edit only the top sections (intro, development/setup) and add links;
leave the "Generated files and their readers" list and "Architecture rules" in
place (others will add lines there). Do not add dependencies.

## Steps

### Step 1 — CI workflow
Add `.github/workflows/ci.yml`: on `pull_request` and `push` to `main`;
`concurrency` cancels superseded runs per ref; `permissions: contents: read`;
`actions/checkout`, `actions/setup-node` with `node-version-file: .nvmrc` and
npm cache; `npm ci`; `npm run validate`. Skip it for the bot branch
`automation/refresh-catalog` only if that branch's PRs already run validate in
`refresh-catalog.yml` (check — it runs `npm run validate` at its "validate"
step; if so, add `if: github.head_ref != 'automation/refresh-catalog'` on the
job). Pin action major versions consistent with `refresh-catalog.yml`.
Validate syntax with `npx --yes actionlint` if available offline, otherwise
by careful review; report which.

### Step 2 — `npm run doctor`
Add `scripts/doctor.mjs` (no deps, Node built-ins only) and a `doctor` npm
script. It checks and prints a clear ✓/✗ line with a fix hint for: Node major
matches `.nvmrc`; `node_modules` present and `next` version matches
package.json; required generated files exist and parse
(`src/generated/catalog.json`, `src/generated/paper-ids.json`,
`public/generated/list-catalog.json`); catalog `generatedAt` age (warn if > 7
days, suggest `git pull`); port 3000 free (warn only). Exit 1 only on hard
failures. Add a `predev` script? No — keep `dev` untouched; mention doctor in
README instead. Add a test in `scripts/test/doctor.test.mjs` for its pure
helpers.

### Step 3 — README quick start + CONTRIBUTING
Restructure the top of README: one-paragraph what-it-is with the live URL
(https://econ-papers-terminal.app), then "Quick start" (nvm use / npm ci /
npm run doctor / npm run dev), "Common tasks" table (dev, validate, test,
regenerate artifacts offline with `node scripts/regenerate-artifacts.mjs`,
refresh data with `npm run refresh` noting it hits public APIs and rewrites
committed files), then the existing sections. Add `CONTRIBUTING.md`: branch
and PR flow, `npm run validate` must pass (CI enforces), never commit refreshed
catalog data in feature PRs (the bot does that), the `AGENTS.md` note (written
by `next dev`; commit it if it changes so the tree stays clean), where plans
live (`plans/`), and the architecture rules link. Keep both concise.

### Step 4 — `.env.example` clarity
Group variables under "Ingest sizes", "Optional enrichment", "Network";
add `JEL_RECHECK_DAYS=14` and `SETTLED_DAYS=30` with one-line comments (another
executor is implementing them; document defaults exactly as written here).
Note that the refresh workflow reads `OPENALEX_MAILTO` and `ELSEVIER_API_KEY`
from repository secrets when present.

## Verification

1. `npm run doctor` on your worktree prints all ✓ (or explains any ✗ honestly).
2. `npm test` passes, including the doctor test; `npm run lint` clean.
3. `npm run validate` passes. Restore any tracked file the build rewrites.
4. README renders sensibly (check headings and links resolve to existing paths).

## Report

Commits, doctor output, how CI YAML was validated, and any deviation.
