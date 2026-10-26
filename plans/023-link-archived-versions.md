# Plan 023: Journal papers are linked to their earlier working-paper versions

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If a
> STOP condition occurs, stop and report — do not improvise. A reviewer
> dispatched you and maintains `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git log --oneline f54c149..HEAD`
> Plans 021, 022, 024 may have landed (related.json, topics/real JEL,
> feed-initial.json). Read current files; the archive/stable-id logic excerpted
> below was not changed by them. If it differs, STOP.

## Status

- **Priority**: P1 · **Effort**: M · **Risk**: MED (false merges would attach the wrong working paper to a journal article)
- **Depends on**: plans 018 (archive, aliases), ideally after 022
- **Category**: bug (promised feature not delivering) · **Planned at**: commit `f54c149`, 2026-10-25

## Why this matters

The README promises "canonical paper dossiers with multiple versions when
DOI/title-author matches are detected", but only **6 of 1,349** papers have
more than one version. Matching (`canonicalizePapers` in
`scripts/lib/ingest-core.mjs`, keys `doi:` and `title-author:<titleKey>:<firstAuthorKey>`)
only sees papers fetched in the same refresh, while NBER's window is ~3 weeks
and journal versions appear months or years later. Plan 018 added a durable
archive of papers that left the feed (`src/generated/archive.json`, ~1,000
entries, backfilled from git history), so the working paper is now available
when its journal version arrives — it just isn't used for matching.

## Current state

- `scripts/lib/archive.mjs` `updateArchive({ previousArchive, previousCatalog, currentPapers, aliases })` → `{ papers: [{ id, title, authors, date, source, url, doi }] }` (sorted by date desc, cap 5,000). Entries lack the version `label` and `sourceId`.
- `scripts/lib/stable-ids.mjs`: `resolveAlias`, `paperKeys`, `assignStableIds({ papers, previous })` → `{ papers, aliases }`.
- `scripts/backfill-archive.mjs` rebuilds archive/aliases from every historical `src/generated/catalog.json` in git (`git rev-list --all`).
- `scripts/lib/ingest-core.mjs` exports `titleKey(title)`, `firstAuthorKey(authors)`, `normalizeComparableText`, `normalizeDoi`, `mergePaperGroup` (versions sorted by `date` desc via `uniqueBy(... version.source:sourceId ...)`).
- `scripts/ingest-nber-cepr.mjs` `main()` order (after plans 017–019): canonicalize → overrides → preserve abstracts → `assignStableIds` → `retagPapers` → `updateArchive` (with retagged papers) → alias filtering → artifacts.
- Paper page `src/app/papers/[id]/page.tsx` renders all `paper.versions` under "Source versions" (label, date, link).
- Version object shape: `{ source, label, date, url, sourceId, pdfUrl? }`. Working-paper sources: `NBER`, `CEPR`, `WPS`; everything else is a journal.

## Commands

| Purpose | Command | Expected |
|---|---|---|
| Install / Tests / Gate | `npm ci` / `npm test` / `npm run validate` | 0 / pass / 0 |
| Regenerate | `node scripts/regenerate-artifacts.mjs` | exit 0 |

Use Node 24 (`npx -y -p node@24 -c '<cmd>'` if needed).

## Scope

**In scope**: `scripts/lib/archive.mjs`, `scripts/lib/link-versions.mjs` (create), `scripts/backfill-archive.mjs`, `scripts/link-archived-versions.mjs` (create, one-time offline apply), `scripts/ingest-nber-cepr.mjs` (wire-up), `scripts/validate-catalog.mjs`, `scripts/test/**`, `src/generated/*`, `public/generated/*`, `src/app/papers/[id]/page.tsx` (presentation of linked versions only).

**Out of scope**: `canonicalizePapers` grouping logic for same-run papers; id assignment rules; network calls; tags.

## Git workflow

Fresh worktree. `git switch -c advisor/023-link-archived-versions`. One commit per step. Do NOT push or open a PR.

## Steps

### Step 1: Archive entries keep version details

Extend archive entries with `label` and `sourceId` (from `versions[0]`) in `updateArchive`; re-run `node scripts/backfill-archive.mjs` so historical entries get them (it must keep current `src/generated/catalog.json` byte-identical), then `node scripts/regenerate-artifacts.mjs`.

**Verify**: every archive entry has `label` and `sourceId` (node one-liner; report how many lack `sourceId`, if any); `git diff --stat src/generated/catalog.json` → empty; `wc -c public/generated/archive.json` reported.

### Step 2: `linkArchivedVersions` + tests

`scripts/lib/link-versions.mjs` exports pure `linkArchivedVersions({ papers, archive, aliases })` → `{ papers, archive, aliases, links: [{ paperId, archivedId, rule }] }`:
- Only link an archived **working paper** (`NBER|CEPR|WPS`) to a current **journal** paper, or an archived working paper to a current working paper from a *different* series (e.g. CEPR ↔ NBER twin). Never journal→journal.
- Match rules, in order: (a) exact `titleKey` + `firstAuthorKey`; (b) same `firstAuthorKey` AND token-set Jaccard ≥ 0.8 on `normalizeComparableText(title)` tokens (≥ 4 tokens each) AND at least 2 shared author last names when both have ≥ 2 authors. Archived date must be ≤ current paper date.
- One archived entry links to at most one paper (best Jaccard, then nearest date); a paper may receive several.
- On link: append `{ source, label, date, url, sourceId }` to `paper.versions` (dedupe by `source:sourceId`, keep date-desc order), add `sourceId` to `paper.identifiers.sourceIds`, set `aliases[archivedId] = paper.id`, remove the entry from the archive.
- Tests: exact match links; near-title match links; different first author doesn't; journal→journal doesn't; archived date after paper doesn't; output deterministic.

**Verify**: `npm test` passes.

### Step 3: Wire into the ingest and apply once offline

- In `main()`, call `linkArchivedVersions` after `updateArchive` and before alias filtering/artifacts; the published `canonicalization` metrics (plan 017's `recountPublished`) must count the added versions.
- Create `scripts/link-archived-versions.mjs` that applies the function to the committed catalog/archive/aliases and runs `writeArtifacts` (offline). Run it once.

**Verify**: print the number of links and list ALL links as `current title ← archived title (rule)` in your report (the reviewer will judge precision). `node -e 'console.log(require("./src/generated/catalog.json").papers.filter(p=>p.versions.length>1).length)'` → report before/after. Every archived id that was linked now resolves via alias (validator passes).

### Step 4: Presentation

On the paper page, label versions from working-paper series as "Working paper" and journal ones as "Published", and if a paper has both, show a one-line note under the title: "Also circulated as <series> <number> (<year>)". Keep the existing "Source versions" layout.

**Verify**: `npm run typecheck && npm run lint` → 0; `next start` smoke: one linked paper's page returns 200 and contains "Also circulated as".

### Step 5: Gate

**Verify**: `npm run validate` → 0.

## Done criteria

- [ ] Archive entries carry `label`/`sourceId`
- [ ] Links listed in full in the report; multi-version count before/after reported
- [ ] Linked archived ids redirect to the journal paper
- [ ] `npm run validate` exits 0; only in-scope files changed

## STOP conditions

- More than ~10% of proposed links look wrong on inspection (same first author, different paper) — report the list instead of applying.
- Step 1 backfill would change `catalog.json`.
- Any verification fails twice.

## Maintenance notes

- Linking runs every refresh, so new journal articles pick up archived working papers automatically.
- Precision over recall: titles often change at publication; rule (b) is deliberately strict. Loosen only with evidence.
