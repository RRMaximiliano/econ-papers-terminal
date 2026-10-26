# Plan 011: Next.js is on a patched release and the Node version is pinned

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. A reviewer dispatched you and maintains
> `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git diff --stat 279706d..HEAD -- package.json package-lock.json .github/workflows/refresh-catalog.yml .nvmrc`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW–MED
- **Depends on**: none
- **Category**: security / migration
- **Planned at**: commit `279706d`, 2026-10-25

## Why this matters

`npm audit --omit=dev` reports `next` 16.2.6 in a **critical** advisory range
(fixed in 16.4.3). One advisory (GHSA-mcj8-r9mp-w47p, SSG/ISR cache poisoning)
now applies directly: `/papers/[id]` was just switched to on-demand ISR
(`generateStaticParams` returns `[]`). Separately, the Node version is not
pinned anywhere: CI uses Node 24, a developer machine runs Node 26, and
`@types/node` is `^20`. A later plan relies on Node ≥ 23.6 behavior, and the
ingest tests depend on V8 date parsing, so the runtime must be explicit.

## Current state

- `package.json` (relevant lines):
  ```json
  "dependencies": {
    "@vercel/analytics": "^2.0.1",
    "lucide-react": "^1.17.0",
    "next": "16.2.6",
    "react": "19.2.4",
    "react-dom": "19.2.4"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4",
    "@types/node": "^20",
    ...
    "eslint-config-next": "16.2.6",
  ```
  There is no `"engines"` field. There is no `.nvmrc` file.
- `.github/workflows/refresh-catalog.yml` (the refresh job):
  ```yaml
      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
  ```
- `npm view next@16 version` lists `16.4.3` as the newest 16.x release.
- Framework docs for the installed version live in `node_modules/next/dist/docs/`
  (this Next.js version differs from older training data — read the docs, not memory).
- The app has no server actions, no `next/image`, no `middleware.ts`/`proxy.ts`,
  no `"use cache"`. `/papers/[id]` uses on-demand ISR.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `npm ci` | exit 0 |
| Lint | `npm run lint` | exit 0 |
| Typecheck | `npm run typecheck` | exit 0 |
| Tests | `npm test` | all pass (49 at time of writing) |
| Build | `npm run build` | exit 0 |
| Full gate | `npm run validate` | exit 0, ends with "All catalog invariants passed." |
| Audit | `npm audit --omit=dev` | no advisory listing `next` |

## Scope

**In scope** (the only files you should modify):
- `package.json`
- `package-lock.json`
- `.nvmrc` (create)
- `.github/workflows/refresh-catalog.yml` — ONLY the `Setup Node` step

**Out of scope** (do NOT touch):
- `react` / `react-dom` versions — a 19.3 bump is optional and deliberately deferred.
- TypeScript 7, ESLint 10, or any other major-version bump.
- Any source file under `src/` or `scripts/` unless the build fails because of
  the upgrade (see STOP conditions).
- Any other step of the workflow file (another plan rewrites the gating steps).

## Git workflow

- You are in a fresh git worktree. Create the branch: `git switch -c advisor/011-next-upgrade-node-pin`.
- Commit in logical units with short imperative subject lines (repo style example: `Cut Vercel deployment storage and client payload`).
- Do NOT push, open a PR, or touch `main`.

## Steps

### Step 1: Install and record the baseline

Run `npm ci`, then `npm audit --omit=dev 2>&1 | grep -A2 "^next"`.

**Verify**: output contains `next  9.3.4-canary.0 - 16.4.0` (or similar range ending ≤ 16.4.0) and `Severity: critical`.

### Step 2: Upgrade Next.js and its ESLint config

`npm install --save-exact next@16.4.3 eslint-config-next@16.4.3`
(`--save-exact` keeps the existing exact-pin style; `eslint-config-next` lives in devDependencies — confirm `npm` left it there.)

**Verify**: `node -e 'const p=require("./package.json");console.log(p.dependencies.next,p.devDependencies["eslint-config-next"])'` → `16.4.3 16.4.3`.

### Step 3: Apply non-breaking transitive fixes

Run `npm audit fix` (NO `--force`).

**Verify**: `git diff --stat package.json` shows only the Step 2 changes (audit fix must not change direct dependency ranges). `npm audit --omit=dev` prints no line starting with `next`.

### Step 4: Pin Node 24

1. Create `.nvmrc` containing exactly `24` and a trailing newline.
2. In `package.json` add `"engines": { "node": "24.x" }` (place it after `"private": true`).
3. `npm install --save-dev @types/node@^24`.
4. In `.github/workflows/refresh-catalog.yml`, change the `Setup Node` step's
   `node-version: 24` to `node-version-file: .nvmrc` (keep `cache: npm`).

**Verify**: `cat .nvmrc` → `24`; `grep -n "node-version" .github/workflows/refresh-catalog.yml` → one line, `node-version-file: .nvmrc`; `npm run typecheck` → exit 0.

### Step 5: Full gate and runtime smoke test

1. `npm run validate` → exit 0.
2. Read `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-static-params.md`
   and confirm the "All paths at runtime" section still says returning `[]`
   renders paths on first visit. (If it no longer does, STOP.)
3. Smoke test the production server:
   ```bash
   npx next start -p 3123 > /tmp/next-011.log 2>&1 &
   sleep 4
   ID=$(node -e 'console.log(encodeURIComponent(require("./src/generated/catalog.json").papers[0].id))')
   curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3123/papers/$ID"
   curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3123/papers/does-not-exist"
   curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3123/"
   pkill -f "next start -p 3123"
   ```

**Verify**: the three status codes are `200`, `404`, `200`.

## Test plan

No new tests: this is a dependency change. The existing suite (`npm test`), the
build, and the Step 5 smoke test are the regression net.

## Done criteria

- [ ] `package.json` has `"next": "16.4.3"`, `"eslint-config-next": "16.4.3"`, `"engines": { "node": "24.x" }`, `@types/node` `^24.x`
- [ ] `.nvmrc` exists with `24`
- [ ] Workflow `Setup Node` uses `node-version-file: .nvmrc`
- [ ] `npm audit --omit=dev` lists no `next` advisory
- [ ] `npm run validate` exits 0
- [ ] Smoke test returns 200 / 404 / 200
- [ ] `git status` shows no modified files outside the in-scope list

## STOP conditions

- `npm audit fix` wants `--force`, or changes any direct dependency's major version.
- The build or typecheck fails after the upgrade and the fix requires editing files under `src/` or `scripts/`.
- The Next.js docs for 16.4.3 show `generateStaticParams` returning `[]` no longer renders on demand.
- Any verification fails twice after a reasonable fix attempt.

## Maintenance notes

- Future Next upgrades: re-run the Step 5 smoke test; the on-demand ISR behavior of `/papers/[id]` is load-bearing for Vercel deployment storage.
- Vercel's project Node version setting should match `engines.node` (24.x); check it in the dashboard after merge.
- Deferred: React 19.3.x, TypeScript 7, ESLint 10.
