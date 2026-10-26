# Plan 022: "JEL" shows only real JEL codes; keyword guesses become plain-language topics

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If a
> STOP condition occurs, stop and report — do not improvise. A reviewer
> dispatched you and maintains `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git log --oneline f54c149..HEAD`
> Plans 021 (precomputed `related.json`) and 024 (server-rendered first feed
> page, `feed-initial.json`, facet counts in `catalog-stats.json`) may have
> landed before you; they touch `scripts/lib/artifacts.mjs`,
> `src/app/papers/[id]/page.tsx`, `src/components/feed-view.tsx`. Read the
> current files; excerpts below show the JEL-related logic, which those plans
> did not change. If the JEL logic differs, STOP.

## Status

- **Priority**: P1 · **Effort**: M · **Risk**: MED (changes a data field every surface reads; network backfill)
- **Depends on**: none strictly; run after 021/024 to avoid conflicts
- **Category**: bug (misleading data) · **Planned at**: commit `f54c149`, 2026-10-25

## Why this matters

Economists read "JEL" as the official classification assigned by authors or
journals. This app (Next.js 16, "Econ Papers") shows a JEL filter, JEL chips,
and a "JEL" property on every paper, but the codes are **keyword guesses**:
`jelRules` in `scripts/lib/ingest-core.mjs` maps words like "workers/jobs" →
J21 and "wage" → J31. Result: 1,173 of 1,349 papers carry JEL codes (J31 on
536, J21 on 490). Real JEL codes exist on IDEAS/RePEc pages as
`<META NAME="jel_code" CONTENT="C26; C41; G01">` (verified on
`https://ideas.repec.org/p/nbr/nberwo/32000.html`), and the ingest already
fetches IDEAS pages for some journal abstracts. Fix: keep "JEL" for real codes
only, and present the keyword tags honestly as **Topics** ("Wages",
"Employment", …).

## Current state

- `scripts/lib/ingest-core.mjs` ~line 230: `export const jelRules = [{ code: "I21", pattern: /\b(school|schools|test scores?|students?)\b/i }, { code: "I22", … }, { code: "I23", … }, { code: "I24", … }, { code: "J21", pattern: /\b(employment|labor market|workers?|jobs?)\b/i }, …]` (16 codes in use: J24 J21 J22 J31 J64 I21 I22 I23 H24 H63 H52 D72 K40 E31 E62 J68 — read the file for all rules); `inferJelCodes(text)` returns codes.
- `scripts/ingest-nber-cepr.mjs`: mappers set `jelCodes: unique(inferJelCodes(text))`; `retagPapers(papers, rules)` unions `jelCodes` with `inferJelCodes(text)`; `preservePreviousAbstracts` shows the "carry a field forward from the previous catalog by id/DOI" pattern to copy. IDEAS fetching: `fetchRepecPageAbstract(url, extractor)` (retries, 404 → "", user-agent header), `repecUrlFromCrossrefItem(source, item)` (JPE/JOLE via `a/ucp/<serial>/doi…`, Elsevier journals via `a/eee/<serial>/v…y…i…s<pii>.html`), `econPapersMirrorUrl(url)`, `sleep(ms)`.
- Paper `versions[]` have `source` and `sourceId`: NBER `w35895`, CEPR `dp22034` (check actual values in `src/generated/catalog.json`), WPS report numbers (check format), journals the DOI.
- `scripts/lib/artifacts.mjs`: `LIST_KEYS = ['id','title','authors','year','date','tldr','fields','methods','datasets','outcomes','jelCodes','reasonChips','versions']`; `catalogStats` returns `jelCodes` (sorted unique).
- UI reading `jelCodes`: `src/components/papers-browser.tsx` (filter state `jel`, `<… label="JEL" options={["All", ...jelCodes]}>` ~282, active-filter label `JEL: ${filters.jel}` ~156, copy "JEL-like tags" ~424/460/468, search placeholder ~234), `src/app/papers/[id]/page.tsx` (`<Property label="JEL" values={paper.jelCodes} />` ~239; related-papers fallback scoring), `src/lib/paper-search.ts` (`SearchablePaper.jelCodes` in search text), `src/lib/catalog-meta.ts` (`Paper.jelCodes`, `PaperListItem` picks `jelCodes`), `src/components/feed-view.tsx` search placeholder mentions JEL, `src/app/papers/page.tsx` passes `jelCodes` from stats.
- Validator `scripts/validate-catalog.mjs` checks list items have exactly `LIST_KEYS`.

## Commands

| Purpose | Command | Expected |
|---|---|---|
| Install / Tests / Gate | `npm ci` / `npm test` / `npm run validate` | 0 / pass / 0 |
| Regenerate derived files | `node scripts/regenerate-artifacts.mjs` | exit 0 |

Use Node 24 (`npx -y -p node@24 -c '<cmd>'` if needed).

## Scope

**In scope**: `scripts/lib/ingest-core.mjs`, `scripts/ingest-nber-cepr.mjs`, `scripts/lib/repec-jel.mjs` (create), `scripts/backfill-jel.mjs` (create), `scripts/lib/artifacts.mjs`, `scripts/validate-catalog.mjs`, `scripts/test/**`, `src/generated/*`, `public/generated/*`, `src/lib/catalog-meta.ts`, `src/lib/paper-search.ts`, `src/lib/catalog-stats.ts`, `src/components/papers-browser.tsx`, `src/components/feed-view.tsx` (copy only), `src/app/papers/[id]/page.tsx`, `src/app/papers/page.tsx`, `README.md`, `docs/ingestion-strategy.md`.

**Out of scope**: paper ids, fields/methods/datasets tagging, related-paper computation (plan 021), new dependencies, any non-RePEc JEL source.

## Git workflow

Fresh worktree. `git switch -c advisor/022-real-jel-codes`. One commit per step. Do NOT push or open a PR.

## Steps

### Step 1: Topics instead of guessed JEL

1. In `ingest-core.mjs`, replace `jelRules` codes with plain-language labels (keep every pattern unchanged): e.g. J31 → "Wages", J21 → "Employment", J22 → "Labor supply", J24 → "Human capital", J64 → "Unemployment", J68 → "Labor policy", I21 → "Schools", I22 → "Educational attainment", I23 → "Higher education", I24 → "Education inequality", H24 → "Income taxes", H52 → "Education spending", H63 → "Public debt", E31 → "Inflation", E62 → "Fiscal policy", D72 → "Political economy", K40 → "Law and regulation" (read every rule; label any others sensibly and list your mapping in the report). Rename to `topicRules` / `inferTopics(text)`.
2. Papers gain `topics: string[]`; mappers and `retagPapers` compute `topics` (union semantics as today); `jelCodes` now means **real JEL only** and starts empty for new papers.
3. One-time migration of committed data: a small node script (inline or `scripts/migrate-topics.mjs`) that, for every paper in `src/generated/catalog.json`, sets `topics` = mapped labels of its current `jelCodes` and sets `jelCodes = []`; then run `node scripts/regenerate-artifacts.mjs`.
4. `LIST_KEYS` gains `topics` (after `outcomes`); `catalogStats` returns `topics` (sorted unique) and real `jelCodes`; types in `catalog-meta.ts` updated.
Tests: `inferTopics`, migration mapping, `LIST_KEYS`.

**Verify**: `npm test` passes; `node -e 'const P=require("./src/generated/catalog.json").papers;console.log(P.filter(p=>p.jelCodes.length).length, P.filter(p=>p.topics.length).length)'` → `0` and ~1,173.

### Step 2: Real JEL from RePEc

Create `scripts/lib/repec-jel.mjs`:
- `extractIdeasJel(html)` → array of codes from `<meta name="jel_code" content="…">` (case-insensitive; split on `;`/`,`; trim; keep `^[A-Z]\d{0,2}$`). Tests with an inline HTML fixture modeled on the real tag above.
- `ideasUrlsForPaper(paper)` → candidate IDEAS URLs from versions: NBER `w12345` → `https://ideas.repec.org/p/nbr/nberwo/12345.html`; CEPR `dp12345` → `https://ideas.repec.org/p/cpr/ceprdp/12345.html`; WPS → `https://ideas.repec.org/p/wbk/wbrwps/<number>.html` (verify the number format against 2–3 real WPS papers with curl before relying on it); journal versions: reuse `repecUrlFromCrossrefItem` only when a raw Crossref item is available (at ingest time). Tests for URL building.
In `main()`: after retagging, carry `jelCodes` forward from the previous catalog by id/DOI (same pattern as `preservePreviousAbstracts`); then for papers still without JEL, newest first, fetch up to `JEL_FETCH_LIMIT` (env, default 250) IDEAS pages with `sleep(350)` between requests, reusing the existing fetch-with-retry helper and the econpapers mirror fallback when it applies. Record `jelSource: "repec"` on papers that got codes. Never fail the ingest because of JEL fetching.

**Verify**: `npm test` passes; import-safety probe `node -e 'import("./scripts/ingest-nber-cepr.mjs").then(()=>console.log("ok"))'` → `ok`, no file changes.

### Step 3: One-time network backfill

Create `scripts/backfill-jel.mjs`: for every current paper without `jelCodes`, try `ideasUrlsForPaper` (no raw Crossref items offline — journals whose IDEAS URL needs one are skipped unless a DOI-based URL applies), politely (`sleep(350)`, max ~1,500 requests, abort cleanly on repeated 429/5xx), write codes into `src/generated/catalog.json`, then run `node scripts/regenerate-artifacts.mjs`. Run it once.

**Verify**: report coverage by source: `node -e 'const P=require("./src/generated/catalog.json").papers;const m={};P.forEach(p=>{const s=p.versions[0].source;m[s]=m[s]||[0,0];m[s][0]++;if(p.jelCodes.length)m[s][1]++});console.log(m)'`. Paste it in your report. Spot-check 3 papers' codes against their IDEAS pages. `git diff` of the catalog changes only `jelCodes`/`jelSource` (and `topics` from Step 1).

### Step 4: UI

- `/papers` browser: add a **Topic** filter (options from stats `topics`, URL param `topic`) using `paper.topics`; keep the **JEL** filter but only with real codes, labelled "JEL (RePEc)", hidden entirely if the stats list is empty. Update active-filter labels and remove "JEL-like" wording from the lens descriptions.
- Paper page: "JEL" property shows real codes with "via RePEc" hint (or "Not available" when empty); add a "Topics" property. Related-paper fallback scoring uses `topics` instead of `jelCodes`.
- Search (`paper-search.ts`): include both `topics` and `jelCodes`. Search placeholders: "Search title, author, topic, JEL, method, dataset…".
- `JEL lens` deep links (`?jel=J31`) whose code isn't in real codes: fall back to "All" (existing `valueIn` behaviour) — acceptable.

**Verify**: `npm run typecheck && npm run lint` → 0; `grep -rn "JEL-like" src/` → none.

### Step 5: Validator, docs, gate

Validator: `topics` present (array) on every paper; `jelCodes` entries match `^[A-Z]\d{0,2}$`; papers with `jelCodes` have `jelSource`. Docs: one paragraph in `docs/ingestion-strategy.md` on JEL vs topics and the `JEL_FETCH_LIMIT` knob; add the knob to `.env.example`.

**Verify**: `npm run validate` → 0; `next start` smoke: `/papers?topic=Wages` and a paper page return 200.

## Done criteria

- [ ] No keyword-guessed code is presented as JEL anywhere
- [ ] Real JEL coverage reported by source; spot-checks match IDEAS
- [ ] Topic filter works; JEL filter shows only real codes
- [ ] `npm run validate` exits 0; only in-scope files changed

## STOP conditions

- IDEAS blocks the backfill (repeated 403/429) — stop after committing Steps 1–2 and report coverage so far.
- ~~Real-JEL coverage after backfill is < 15% overall~~ — **Reviewer decision (2026-10-25, coverage 7.9%: NBER 53/53, CEPR 11/15, JOLE 22/113, JPE 20/74, others 0):** keep the JEL filter, labelled with its coverage, e.g. `JEL (RePEc · 106 papers)` using the count of papers with real codes from stats; add a one-line hint under it: "Official JEL codes from RePEc; available mainly for NBER and CEPR papers." Paper pages show real codes when present and "Not available" otherwise. Do not hide the filter.
- Any verification fails twice.

## Maintenance notes

- New NBER papers appear on IDEAS with a delay; the per-run fetch budget retries papers without JEL each refresh, so coverage fills in over time.
- If coverage for AEA/OUP journals matters later, their own article pages list JEL codes — a separate plan.
