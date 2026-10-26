# Plan 027: Each paper card opens the paper itself in one click

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If a
> STOP condition occurs, stop and report — do not improvise. A reviewer
> dispatched you and maintains `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git diff --stat f420218..HEAD -- src/components/paper-card.tsx`
> Any change → compare against the excerpt; mismatch = STOP.

## Status

- **Priority**: P1 · **Effort**: S · **Risk**: LOW · **Depends on**: none
- **Category**: UX · **Planned at**: commit `f420218`, 2026-10-25

## Why this matters

"Econ Papers" calls itself a "links-first filter", but every paper card has
two links to the same internal dossier page (the title and an ↗ icon) and
none to the paper. Reading a paper takes two clicks and a page load. The ↗
icon conventionally means "opens elsewhere"; make it do that.

## Current state

`src/components/paper-card.tsx` (whole component, ~70 lines; used by the feed, `/papers`, saved view, related papers):
```tsx
const primaryVersion = paper.versions[0];
const paperHref = `/papers/${encodeURIComponent(paper.id)}`;
…
<Link href={paperHref} prefetch={false} className="mt-2 block"><h2 …>{paper.title}</h2></Link>
…
<div className="flex shrink-0 items-center gap-1.5">
  <SaveButton paperId={paper.id} />
  <Link prefetch={false} href={paperHref}
    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--fg-faint)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
    aria-label={`Open ${paper.title}`} title="Open paper">
    <ArrowUpRight className="h-3.5 w-3.5" />
  </Link>
</div>
```
Version objects have `url` (always http/https, validated) and optional `pdfUrl`; `source` is e.g. `NBER`, `AER`. Existing external links in the app use `target="_blank" rel="noreferrer"`. Keep `prefetch={false}` on internal links (it protects Vercel usage).

## Commands

| Purpose | Command | Expected |
|---|---|---|
| Install / Gate | `npm ci` / `npm run validate` | 0 / 0 |

Node 24.

## Scope

**In scope**: `src/components/paper-card.tsx` only.
**Out of scope**: card layout/visual design beyond the action buttons, other components.

## Git workflow

Fresh worktree. `git switch -c advisor/027-card-source-link`. One commit per step. No push/PR.

## Steps

### Step 1: ↗ opens the paper at its source

Replace the second `Link` with a plain `<a>` to `primaryVersion.pdfUrl ?? primaryVersion.url`, `target="_blank"`, `rel="noreferrer"`, same classes, `aria-label={\`Open at ${primaryVersion.source}: ${paper.title}\`}`, `title={primaryVersion.pdfUrl ? "Open PDF" : \`Open at ${primaryVersion.source}\`}`. Use `FileText` icon from lucide-react when it's a PDF, `ArrowUpRight` otherwise. If the URL is empty, render nothing. The title link keeps going to the dossier.

**Verify**: `npm run typecheck && npm run lint` → 0.

### Step 2: Runtime check and gate

`npm run build`, `next start`, fetch `/` and `/papers`.

**Verify**: in `/` HTML, the count of `target="_blank"` anchors whose `aria-label` starts with `Open at` is ≥ 80; no card has two links to the same `/papers/…` href; `npm run validate` → 0.

## Done criteria

- [ ] ↗ opens PDF or source in a new tab; title still opens the dossier
- [ ] `npm run validate` exits 0; only `paper-card.tsx` changed

## STOP conditions

- Any change needed outside `paper-card.tsx`; any verification fails twice.

## Maintenance notes

- Plan 028 (keyboard shortcuts) will use the same URL rule for its `o` shortcut — keep the rule in one small exported helper (`paperSourceUrl(paper)`) inside this file.
