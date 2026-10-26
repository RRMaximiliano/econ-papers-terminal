# Plan 021: "Related papers" are chosen by content similarity, computed at build time

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If a
> STOP condition occurs, stop and report — do not improvise. A reviewer
> dispatched you and maintains `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git diff --stat f54c149..HEAD -- "src/app/papers/[id]/page.tsx" scripts/lib/artifacts.mjs scripts/regenerate-artifacts.mjs scripts/validate-catalog.mjs`
> Any change → compare against the excerpts below; a mismatch is a STOP condition.

## Status

- **Priority**: P1 · **Effort**: S · **Risk**: LOW · **Depends on**: none (base `f54c149`, plans 011–020 landed)
- **Category**: bug (feature not delivering) · **Planned at**: commit `f54c149`, 2026-10-25

## Why this matters

Every paper page ("Econ Papers", Next.js 16 on Vercel) shows four "Related
papers". They are scored only by overlap of a few coarse tags. With just three
fields and a handful of methods, a typical paper has **~18 candidates tied for
the top score (p90: 230)**, so the four shown are effectively "the newest
papers with the same tags", not related work. Researchers notice this
immediately. Content similarity over title + abstract fixes it, and computing
it once per refresh keeps page rendering free.

## Current state

- `src/app/papers/[id]/page.tsx` (~line 396):
  ```tsx
  function getRelatedPapers(paper: Paper) {
    return papers
      .filter((candidate) => candidate.id !== paper.id)
      .map((candidate) => ({
        paper: candidate,
        score:
          overlap(candidate.fields, paper.fields) * 6 +
          overlap(candidate.methods, paper.methods) * 4 +
          overlap(candidate.jelCodes, paper.jelCodes) * 2 +
          overlap(candidate.datasets, paper.datasets),
      }))
      .filter((candidate) => candidate.score > 0)
      .sort((a, b) => b.score - a.score || b.paper.date.localeCompare(a.paper.date))
      .slice(0, 4)
      .map((candidate) => candidate.paper);
  }
  ```
  `papers` comes from `@/lib/catalog` (server-only; imports `src/generated/catalog.json`, 1,349 papers with `title`, `abstract`, `date`, `fields`, `methods`, …). The page renders related papers with `PaperCard` under `<SectionLabel icon={LinkIcon}>Related papers</SectionLabel>`. Paper pages render on first visit (ISR, `generateStaticParams` returns `[]` — keep that).
- `scripts/lib/artifacts.mjs` owns every derived generated file: `writeArtifacts({ catalog, snapshot, archive, aliases })` writes `src/generated/catalog.json`, `catalog-stats.json`, `paper-ids.json`, `archive.json`, `aliases.json`, `public/generated/{list-catalog,abstracts,archive}.json`, `data/generated/source-snapshot.json`. Style: single quotes, compact arrow functions.
- `scripts/regenerate-artifacts.mjs` rebuilds all derived files offline from committed data (no network). The ingest's `main()` calls `writeArtifacts` too.
- `scripts/validate-catalog.mjs` checks derived files (pattern: numbered `pass()`/`fail()` checks).
- Tests: `TZ=UTC node --test 'scripts/test/*.test.mjs'`; examples in `scripts/test/artifacts.test.mjs`.

## Commands

| Purpose | Command | Expected |
|---|---|---|
| Install | `npm ci` | exit 0 |
| Tests | `npm test` | all pass |
| Regenerate | `node scripts/regenerate-artifacts.mjs` | exit 0 |
| Full gate | `npm run validate` | exit 0 |

Use Node 24 (`.nvmrc`); `npx -y -p node@24 -c '<cmd>'` works if the shell has another version.

## Scope

**In scope**: `scripts/lib/related.mjs` (create), `scripts/lib/artifacts.mjs`, `scripts/validate-catalog.mjs`, `scripts/test/related.test.mjs` (create), `scripts/test/validate-catalog.test.mjs` and any other existing validator test fixtures (only to add `related.json` to their fixture directories), `src/generated/related.json` (create via regenerate), `src/app/papers/[id]/page.tsx`, `src/lib/catalog.ts` (add a `getRelatedIds` accessor), `README.md`/`docs/ingestion-strategy.md` (one line each listing the new file).

**Out of scope**: paper objects in `catalog.json` (must not change), tags, ids, client JSON files, any embedding model or external API, new npm dependencies.

## Git workflow

Fresh worktree. `git switch -c advisor/021-real-related-papers`. One commit per step. Do NOT push or open a PR.

## Steps

### Step 1: `scripts/lib/related.mjs` + tests

Export `computeRelated(papers, { k = 4 } = {})` → `{ [id]: string[] }`:
- Document text = title (counted twice) + abstract. Tokenize: lowercase, NFKD-strip accents, split on non-alphanumerics, drop tokens < 3 chars, drop a built-in English + academic stopword list (include: the, and, for, with, this, that, from, are, was, were, have, has, our, we, paper, study, studies, find, findings, results, effect, effects, evidence, using, use, data, model, analysis, impact, impacts, show, also, these, which, their, more, than, between, among, into).
- TF-IDF (log-scaled tf, smooth idf), L2-normalized sparse vectors, cosine similarity. 1,349 docs is small — an O(n²) loop over sparse vectors is fine (must finish in < 10 s).
- For each paper: top `k` others by cosine, ties broken by newer `date` then `id`. Require cosine ≥ 0.08; if fewer than `k` pass, fill remaining slots with the old tag-overlap score (port the formula above) among papers not already chosen. Exclude self.
- Deterministic output (sorted keys).
Tests: identical-topic docs rank above unrelated ones; self excluded; deterministic across input order; fallback fills to `k`; stopwords ignored.

**Verify**: `npm test` passes.

### Step 2: Generate `src/generated/related.json`

In `writeArtifacts`, compute `computeRelated(catalog.papers)` and write `src/generated/related.json` (compact). Run `node scripts/regenerate-artifacts.mjs`.

**Verify**: `git diff --stat src/generated/catalog.json` → empty; `wc -c src/generated/related.json` < 250,000; `node -e 'const r=require("./src/generated/related.json");console.log(Object.keys(r).length, Object.values(r).every(v=>v.length===4))'` → `1349 true`.

### Step 3: Quality report (for the reviewer)

Print, for 5 papers chosen deterministically (ids at indexes 0, 300, 600, 900, 1200 of `catalog.papers`): the paper title and its 4 related titles with cosine scores, plus the old tag-based picks. Paste the output in your final report. No file needed.

**Verify**: the printed related titles share subject matter with the source title (judge plainly; if most look unrelated, STOP and report with the output).

### Step 4: Page uses the precomputed ids

Add `getRelatedIds(id: string): string[]` to `src/lib/catalog.ts` (imports `@/generated/related.json`). In the paper page, replace `getRelatedPapers(paper)` with mapping those ids through `getPaper`, dropping misses; keep the old function only as a fallback when the list is empty. Remove now-unused helpers.

**Verify**: `npm run typecheck && npm run lint` → 0.

### Step 5: Validator + docs

Validator check: `related.json` keys equal catalog ids; every listed id exists in the catalog; no self-references. Add the file to the generated-file lists in `README.md` and `docs/ingestion-strategy.md` ("read by the paper page for Related papers").

**Verify**: `npm run validate` → 0; `next start` smoke: a paper page returns 200 and its HTML contains the first related paper's title.

## Done criteria

- [ ] `related.json` generated, validated, < 250 KB; `catalog.json` unchanged
- [ ] Paper page uses precomputed related ids
- [ ] Step 3 quality report included in your final message
- [ ] `npm run validate` exits 0; only in-scope files changed

## STOP conditions

- Related picks look mostly unrelated in Step 3.
- Computation takes > 30 s for the committed catalog.
- Any verification fails twice.

## Maintenance notes

- Related lists only cover current papers; archived papers don't get related lists (their stub page doesn't show any).
- If abstracts get much longer or the catalog grows past ~10k papers, revisit the O(n²) loop.
