# Plan 014: Unknown paper URLs stop creating cache entries, and paper pages have real metadata

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. A reviewer dispatched you and maintains
> `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git diff --stat 279706d..HEAD -- "src/app/papers/[id]/page.tsx" src/app/sitemap.ts src/app/robots.ts src/proxy.ts scripts/ingest-nber-cepr.mjs package.json`
> Plans 011 (Next 16.4.3 upgrade) and 012 (ingest `main()` refactor) have
> landed before this plan — changes from them in `package.json` and
> `scripts/ingest-nber-cepr.mjs` are expected. Any other change to the
> excerpts below is a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S–M
- **Risk**: LOW
- **Depends on**: plans/011-next-upgrade-node-pin.md, plans/012-ingest-testable.md
- **Category**: perf / security / bug
- **Planned at**: commit `279706d`, 2026-10-25

## Why this matters

The app is deployed on Vercel. To fit Vercel's deployment-storage cap,
`/papers/[id]` was changed to render each paper page on first visit and cache
it (on-demand ISR). Side effect: **any** URL like `/papers/anything` renders
the page, hits `notFound()`, and the 404 result is cached as its own ISR
entry (verified locally: `.next/server/app/papers/does-not-exist.meta` contains
`"status":404`). Scanners and bad links can therefore create unlimited cache
entries and function invocations. Separately, all ~1,349 paper pages share the
site-wide `<title>Econ Papers</title>` and OG card, and there is no sitemap, so
search results and link previews are useless and crawlers can't discover
paper pages.

## Current state

- Next.js 16.4.x App Router (upgraded by plan 011). **This version differs from
  older training data. Read, before coding:**
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` (Next 16 renamed `middleware.ts` to `proxy.ts`; it runs on the Node.js runtime; `config.matcher` must be a constant)
  - `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-metadata.md`
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/01-metadata/sitemap.md` and `robots.md`
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/src-folder.md` (where `proxy.ts` goes when using `src/`)
- `src/app/papers/[id]/page.tsx` (lines 18–36):
  ```tsx
  type PageProps = {
    params: Promise<{ id: string }>;
  };

  // Render paper pages on first visit and cache them, instead of prebuilding all of them.
  // Prebuilding ~1,350 pages stored ~300 MB per deployment and exhausted Vercel deployment storage.
  export function generateStaticParams() {
    return [];
  }

  export default async function PaperPage({ params }: PageProps) {
    const { id } = await params;
    const decodedId = decodeURIComponent(id);
    const paper = getPaper(decodedId);

    if (!paper) {
      notFound();
    }
  ```
  It imports `getPaper`, `paperAbstractDisplay`, `papers` from `@/lib/catalog` (server-only module that imports the full 6 MB `src/generated/catalog.json`). **Do not change `generateStaticParams`.**
- Paper ids look like `nber-w35895`, `paper-10-3386-w35900`, `aej applied-10-1257-app-20180378` (312 ids contain a space; none contain `%` or `/`). Links are built with `encodeURIComponent(paper.id)`. Next passes `params.id` to the page still URL-encoded; the page's `decodeURIComponent` reverses it.
- `src/app/layout.tsx` sets `metadataBase: new URL("https://econ-papers-terminal.app")` and `title: { default: "Econ Papers", template: "%s | Econ Papers" }`.
- `scripts/ingest-nber-cepr.mjs` — after plan 012, orchestration lives in an exported `async function main()` that ends by writing generated files with `writeFile(new URL("../src/generated/catalog.json", import.meta.url), ...)` etc.
- No `src/proxy.ts`, `src/app/sitemap.ts`, or `src/app/robots.ts` exist.
- Tests: `node --test 'scripts/test/*.test.mjs'`; pattern in `scripts/test/ingest-core.test.mjs`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `npm ci` | exit 0 |
| Lint / Typecheck / Tests | `npm run lint` / `npm run typecheck` / `npm test` | exit 0 / 0 / all pass |
| Build | `npm run build` | exit 0 |
| Full gate | `npm run validate` | exit 0 |

## Scope

**In scope**:
- `src/proxy.ts` (create)
- `src/app/papers/[id]/page.tsx` (add `generateMetadata` only)
- `src/app/sitemap.ts`, `src/app/robots.ts` (create)
- `scripts/lib/paper-ids.mjs` (create), `src/generated/paper-ids.json` (create, committed)
- `scripts/ingest-nber-cepr.mjs` — ONLY: import the writer and call it at the end of `main()`
- `scripts/test/paper-ids.test.mjs` (create)

**Out of scope**:
- `generateStaticParams`, rendering, or caching settings of the paper page.
- `src/lib/catalog.ts`, any component, any other ingest logic.
- Importing `@/lib/catalog` or `catalog.json` from `src/proxy.ts` (it would put 6 MB into the proxy bundle).

## Git workflow

- Fresh git worktree. `git switch -c advisor/014-paper-page-guard-metadata`. One commit per step. Do NOT push or open a PR.

## Steps

### Step 1: Generate a compact id list

1. Create `scripts/lib/paper-ids.mjs` exporting `paperIdsFromCatalog(catalog)` → sorted array of `catalog.papers[].id`, and `writePaperIds(catalog)` that writes `src/generated/paper-ids.json` (compact `JSON.stringify(ids)` + `"\n"`) using `new URL("../../src/generated/paper-ids.json", import.meta.url)`.
2. Call `await writePaperIds(catalog)` at the end of `main()` in `scripts/ingest-nber-cepr.mjs`, right after the catalog file is written.
3. Generate the file now from the committed catalog without running the ingest:
   `node -e 'import("./scripts/lib/paper-ids.mjs").then(async m=>m.writePaperIds(JSON.parse(require("fs").readFileSync("src/generated/catalog.json","utf8"))))'`
4. Create `scripts/test/paper-ids.test.mjs`: (a) `paperIdsFromCatalog` returns sorted unique ids for a small fixture; (b) the committed `src/generated/paper-ids.json` equals `paperIdsFromCatalog(<committed catalog.json>)` — this keeps the two files in sync.

**Verify**: `node -e 'console.log(require("./src/generated/paper-ids.json").length)'` equals `node -e 'console.log(require("./src/generated/catalog.json").papers.length)'`; `npm test` passes; the file is < 60 KB (`wc -c src/generated/paper-ids.json`).

### Step 2: Proxy that short-circuits unknown paper ids

Create `src/proxy.ts`:
- `config = { matcher: "/papers/:id" }` (single segment; adjust to the docs' syntax).
- Import the id list from `@/generated/paper-ids.json` into a module-level `Set`.
- For a request, take the last path segment, `decodeURIComponent` it inside `try/catch` (malformed → treat as unknown). If the id is in the set → `NextResponse.next()`.
- Unknown → rewrite to a path that matches **no route**, so the app's static not-found page renders with status 404 and nothing is ISR-cached: `return NextResponse.rewrite(new URL("/__unknown-paper", request.url))`. (Confirm in the docs that a rewrite to an unmatched path renders `not-found` with 404. If not, use `new NextResponse(null, { status: 404 })` instead and note it.)
- Do not touch RSC prefetch semantics beyond what `NextResponse.rewrite`/`next` already do.

**Verify**: `npm run typecheck` → 0; `npm run build` → 0 and the build output lists a Proxy/middleware entry.

### Step 3: Per-paper metadata

In `src/app/papers/[id]/page.tsx`, add `export async function generateMetadata({ params }: PageProps): Promise<Metadata>` (import `type Metadata` from `"next"`). Same id handling as the page (`decodeURIComponent(id)` then `getPaper`). For an unknown id return `{}`. For a paper return:
- `title: paper.title` (the layout template appends " | Econ Papers")
- `description`: `paper.tldr` if non-empty, else the first 200 characters of `paper.abstract` (trimmed, add "…" if cut), else omit
- `alternates: { canonical: \`/papers/${encodeURIComponent(paper.id)}\` }`
- `openGraph: { title: paper.title, description: <same>, type: "article", url: <canonical> }`

**Verify**: build passes.

### Step 4: Sitemap and robots

- `src/app/sitemap.ts`: default export returning static routes (`/`, `/papers`, `/sources`, `/project`, `/changelog`, `/game`) plus one entry per paper: `url: \`https://econ-papers-terminal.app/papers/${encodeURIComponent(paper.id)}\``, `lastModified: paper.date`. Import `papers` from `@/lib/catalog`.
- `src/app/robots.ts`: allow all user agents; `sitemap: "https://econ-papers-terminal.app/sitemap.xml"`.

**Verify**: after `npm run build`, `ls .next/server/app/ | grep -E "sitemap|robots"` shows both.

### Step 5: Runtime verification

```bash
npm run build
npx next start -p 3125 > /tmp/next-014.log 2>&1 & sleep 4
ID=$(node -e 'console.log(encodeURIComponent(require("./src/generated/catalog.json").papers.find(p=>p.id.includes(" ")).id))')
curl -s -o /tmp/p.html -w "%{http_code}\n" "http://localhost:3125/papers/$ID"; grep -o "<title>[^<]*</title>" /tmp/p.html
for x in does-not-exist also-fake %E0%A4%A; do curl -s -o /dev/null -w "%{http_code} $x\n" "http://localhost:3125/papers/$x"; done
ls .next/server/app/papers/ | grep -cE "does-not-exist|also-fake"
curl -s http://localhost:3125/sitemap.xml | grep -c "<loc>"
curl -s http://localhost:3125/robots.txt
pkill -f "next start -p 3125"
```
**Verify**: first request `200` and the title is `<paper title> | Econ Papers`; the three fake ids return `404` (or `400` for the malformed one); the `grep -c` of cached fake ids prints `0`; sitemap `<loc>` count ≥ papers count + 6; robots.txt references the sitemap.

### Step 6: Full gate

**Verify**: `npm run validate` → exit 0.

## Test plan

- `scripts/test/paper-ids.test.mjs` (Step 1): generator unit test + committed-file sync test.
- Runtime checks in Step 5 cover proxy behavior, metadata, sitemap, robots.

## Done criteria

- [ ] `src/generated/paper-ids.json` committed and in sync (test passes)
- [ ] Unknown ids return 404 and leave no `.next/server/app/papers/<fake-id>.*` files
- [ ] Paper pages have per-paper `<title>` and canonical/OG tags
- [ ] `/sitemap.xml` and `/robots.txt` served
- [ ] `npm run validate` exits 0
- [ ] Only in-scope files changed

## STOP conditions

- The proxy can't be made to avoid the ISR write for unknown ids with either documented approach.
- The proxy bundle would need the full catalog.
- `generateMetadata` forces the page to become dynamic or prebuild all paths (check the build output: `/papers/[id]` must stay `●`/ISR with no listed paths).
- A verification fails twice after a reasonable fix attempt.

## Maintenance notes

- Any plan that changes paper ids or adds alias/archived ids (plan 018) must also feed those ids into `paperIdsFromCatalog`, or the proxy will 404 valid URLs.
- Reviewer: check the proxy matcher only covers `/papers/<one segment>` and never `/papers` itself or static assets.
