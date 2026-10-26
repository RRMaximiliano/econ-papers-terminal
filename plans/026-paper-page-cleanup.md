# Plan 026: The paper page leads with the paper, not with internal plumbing

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If a
> STOP condition occurs, stop and report — do not improvise. A reviewer
> dispatched you and maintains `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git diff --stat f420218..HEAD -- "src/app/papers/[id]/page.tsx"`
> Any change → compare against the excerpts; mismatch = STOP.

## Status

- **Priority**: P1 · **Effort**: S · **Risk**: LOW · **Depends on**: none
- **Category**: UX · **Planned at**: commit `f420218`, 2026-10-25

## Why this matters

On every paper page of "Econ Papers" (Next.js 16 App Router):
1. A "TL;DR" block sits above the abstract, but for **1,343 of 1,349** papers it's just the abstract's first sentence (`buildTldr` takes the first sentence), so the page says the same sentence twice and calls it a summary.
2. Fields and methods appear twice: "Metadata matches" (main column) and "Research tags" (sidebar).
3. The sidebar shows internal plumbing to every reader: "Canonical identifiers" (dossier id, title key, source ids) and a ~450-character templated "Source note" about Crossref enrichment and dictionary tags.

## Current state

`src/app/papers/[id]/page.tsx` (current paper branch of the page):
- Main column starts with:
  ```tsx
  {paper.tldr ? (
    <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
      <SectionLabel>TL;DR</SectionLabel>
      <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-[color:var(--fg)]">{paper.tldr}</p>
      <div className="mt-4 flex flex-wrap gap-1">{paper.reasonChips.map((chip) => <ReasonChip key={chip}>{chip}</ReasonChip>)}</div>
    </section>
  ) : ( <section …>{reason chips only}</section> )}
  ```
  then `<SectionLabel icon={Tags}>Metadata matches</SectionLabel>` with `MetadataSummary` cards (Sources, Fields, Methods and data), then the abstract section (`<SectionLabel icon={FileText}>{abstractDisplay.label}</SectionLabel>`), "Source versions", "Related papers".
- Sidebar: `MetadataPanel` "Research tags" (Fields, Methods, Datasets), `MetadataPanel` "Classification" (Outcomes, Geography, Topics, JEL + "via RePEc"), then a bordered box "Canonical identifiers" (`Identifier` rows: Dossier ID, DOI, Title key, Source IDs) and a bordered box "Source note" with `{paper.sourceNote}`.
- Header has `ExternalAction` buttons for PDF and Source, plus `SaveButton`.
- Archived-stub branch and alias redirect at the top of the page — leave them alone.
- Styling uses Tailwind with CSS variables (`text-[color:var(--fg-muted)]`, `border-[color:var(--border)]`); match it.

## Commands

| Purpose | Command | Expected |
|---|---|---|
| Install / Gate | `npm ci` / `npm run validate` | 0 / 0 |

Node 24. Next.js docs in `node_modules/next/dist/docs/` (this version differs from older training data).

## Scope

**In scope**: `src/app/papers/[id]/page.tsx` only.
**Out of scope**: data (`tldr` stays in the data — cards use it), `paper-card.tsx`, archived stub, metadata (`generateMetadata`).

## Git workflow

Fresh worktree. `git switch -c advisor/026-paper-page-cleanup`. One commit per step. No push/PR.

## Steps

### Step 1: No duplicate TL;DR

Show the TL;DR block only when the tldr is NOT simply the start of the abstract: compute `const tldrIsLead = normalize(abstract).startsWith(normalize(tldr.replace(/(\.\.\.|…)$/, "")))` (normalize = lowercase + collapse whitespace). If it's the lead (the common case), drop the block and keep the reason chips row at the top of the main column. If a distinct tldr exists (manual overrides), keep the block but label it "Summary".

**Verify**: `npm run typecheck` → 0.

### Step 2: One place for tags

Remove the "Metadata matches" section from the main column (its content is repeated in the sidebar's "Research tags"). Keep the sidebar panels.

**Verify**: `grep -c "Metadata matches" "src/app/papers/[id]/page.tsx"` → 0.

### Step 3: Collapse the plumbing

Replace the two sidebar boxes ("Canonical identifiers", "Source note") with one native `<details>` element styled like the other sidebar panels, summary text "About this record", closed by default, containing the same identifier rows and the source note. Additionally, if `paper.identifiers?.doi` exists, show a **DOI** `ExternalAction` in the header next to Source, linking to `https://doi.org/<doi>`.

**Verify**: `npm run build` → 0.

### Step 4: Runtime check and gate

`next start`; fetch two paper pages: one with a lead-sentence tldr and one with a distinct tldr if any exists (`node -e` over the catalog to find one; if none, say so).

**Verify**: lead-tldr page HTML doesn't contain `TL;DR`; contains `About this record` inside a `<details` element; contains a `doi.org` link when the paper has a DOI; `npm run validate` → 0.

## Done criteria

- [ ] No duplicated first sentence; distinct summaries labelled "Summary"
- [ ] Tags shown once
- [ ] Identifiers and source note collapsed under "About this record"; DOI link in header
- [ ] `npm run validate` exits 0; only `page.tsx` changed

## STOP conditions

- Any change needed outside `page.tsx`.
- Any verification fails twice.

## Maintenance notes

- If real (LLM or author) summaries are added later, the "Summary" path is ready for them.
