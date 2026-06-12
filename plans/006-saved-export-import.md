# Plan 006: Add export and import for the saved-papers list

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 04b7132..HEAD -- src/components/saved-view.tsx src/components/save-button.tsx`
> Plan 001 may have replaced saved-view's fetch block with `useListCatalog()`
> — that's expected. Compare the other excerpts before proceeding.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none (composes with 001 if landed)
- **Category**: direction
- **Planned at**: commit `04b7132`, 2026-06-11

## Why this matters

Saved papers live only in one browser's localStorage — clear site data or switch devices and the reading list is gone. The only escape hatch is a "Copy links" clipboard button that loses structure. The saved view even advertises the constraint ("No account, no server sync"). Export/import keeps that honest privacy posture while giving researchers a backup and a manual cross-device path: download JSON on the laptop, import it on the desktop. Small, self-contained, no server.

## Current state

- `src/components/save-button.tsx` — the saved-papers store. Storage key `econ-papers-terminal:saved` (line 6), holds a JSON array of paper-ID strings. Existing exports: `savedPapersStorageKey`, `savePaperId`, `removeSavedPaperId`, `SaveButton`, `useSavedPapers`. Internal (not exported): `parseSaved` (try/catch parse to `Set<string>`, lines 8-19), `readSaved` (line 25-31), and the write pattern:
  ```tsx
  window.localStorage.setItem(savedPapersStorageKey, JSON.stringify(Array.from(next)));
  window.dispatchEvent(new Event("saved-papers-change"));
  ```
- `src/components/saved-view.tsx` — `"use client"`; `savedIds = useSavedPapers()` (line 11); `savedPapers` memo filters fetched `PaperListItem[]` (lines 42-45); header actions block (lines 86-111) holds the "Browse catalog" link and the "Copy links" button with `copyState: "idle" | "copied" | "blocked"` feedback (lines 12, 52-68, 94-110). Button style to copy:
  ```tsx
  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[color:var(--border)] px-2.5 text-[12px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] disabled:cursor-not-allowed disabled:opacity-45"
  ```
- Icons come from `lucide-react` (already imported: `BookMarked, Check, Clipboard, FileText, Search`). Suitable additions: `Download`, `Upload`.
- `PaperListItem` fields available for export metadata: `id, title, authors, year, date, versions[{source,label,date,url,...}]` (`src/lib/catalog.ts:72-87`).

## Commands you will need

| Purpose   | Command            | Expected on success |
|-----------|--------------------|---------------------|
| Typecheck | `npx tsc --noEmit` | exit 0              |
| Lint      | `npm run lint`     | exit 0              |
| Build     | `npm run build`    | exit 0              |
| Dev smoke | `npm run dev` + `/saved` | behaviors in Step 4 |

## Scope

**In scope**:
- `src/components/save-button.tsx` (two new exported functions)
- `src/components/saved-view.tsx` (two new buttons + handlers)
- `plans/README.md` (status row)

**Out of scope** (do NOT touch):
- Any server/cloud sync, accounts, or URL-fragment sharing — bigger product decisions, explicitly not this plan.
- The swipe game's seen/history stores (Plan 005).
- The "Copy links" button behavior.
- Export from other views (papers browser, dossier pages).

## Git workflow

- Branch: `advisor/006-saved-export-import` off `main`.
- Commit per step; short imperative messages.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Export store helpers from `save-button.tsx`

Add two exported functions beside the existing ones, reusing `readSaved` and the established write+dispatch pattern:

```tsx
export function getSavedPaperIds() {
  return Array.from(readSaved());
}

export function importSavedPaperIds(ids: string[]) {
  const next = readSaved();
  for (const id of ids) {
    if (typeof id === "string" && id.trim()) {
      next.add(id.trim());
    }
  }
  window.localStorage.setItem(savedPapersStorageKey, JSON.stringify(Array.from(next)));
  window.dispatchEvent(new Event("saved-papers-change"));
  return next.size;
}
```

Import is a **merge** (union), never a replace — an import must not destroy existing saves.

**Verify**: `npx tsc --noEmit` → exit 0.

### Step 2: Add "Export" to the saved view

In `saved-view.tsx`'s header actions block (next to "Copy links"), add an Export button (same className, `Download` icon, `disabled={savedPapers.length === 0}`):

```tsx
function exportSaved() {
  const payload = {
    exportedAt: new Date().toISOString(),
    source: "econ-papers-terminal",
    papers: savedPapers.map((paper) => ({
      id: paper.id,
      title: paper.title,
      authors: paper.authors,
      url: paper.versions[0]?.url ?? null,
    })),
    // IDs whose papers dropped out of the current catalog still travel:
    ids: savedIds,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = "saved-papers.json";
  anchor.click();
  URL.revokeObjectURL(href);
}
```

Note `ids: savedIds` is the canonical list (saved IDs can outlive catalog membership since the catalog window rolls); `papers` is the human-readable enrichment.

**Verify**: `npx tsc --noEmit` → exit 0; `npm run lint` → exit 0.

### Step 3: Add "Import" to the saved view

Add an Import button (same style, `Upload` icon) that triggers a hidden `<input type="file" accept="application/json,.json" className="hidden" ref={...} />`. On file selection:

```tsx
async function onImportFile(event: React.ChangeEvent<HTMLInputElement>) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const ids = Array.isArray(parsed)
      ? parsed // bare array of id strings
      : [
          ...(Array.isArray(parsed?.ids) ? parsed.ids : []),
          ...(Array.isArray(parsed?.papers)
            ? parsed.papers.map((p: { id?: unknown }) => p?.id)
            : []),
        ];
    const valid = ids.filter((id: unknown): id is string => typeof id === "string" && id.trim() !== "");
    if (valid.length === 0) {
      setImportState("invalid");
    } else {
      importSavedPaperIds(valid);
      setImportState("imported");
    }
  } catch {
    setImportState("invalid");
  }
  window.setTimeout(() => setImportState("idle"), 1600);
}
```

with `const [importState, setImportState] = useState<"idle" | "imported" | "invalid">("idle")` and button label switching `Import` / `Imported` / `Invalid file` — exactly mirroring the existing `copyState` pattern (lines 12, 100-109). Accepted formats: this app's export shape, or a bare JSON array of ID strings.

**Verify**: `npx tsc --noEmit` → exit 0; `npm run build` → exit 0.

### Step 4: Smoke test

`npm run dev` → `/saved`:
1. Save 2 papers from `/papers`, return to `/saved`, click Export → `saved-papers.json` downloads with both papers and both ids.
2. DevTools → Application → clear the `econ-papers-terminal:saved` key → list empties (reactive).
3. Import the downloaded file → both papers reappear; button shows "Imported".
4. Import a text file containing `not json` → button shows "Invalid file"; list unchanged.
5. Import a bare array `["nber-w12345"]` (make the file by hand) → count increments even though the title may not resolve.

**Verify**: all five observed; no console errors.

## Test plan

No component test runner (Plan 002 covers scripts only). Gates: typecheck, lint, build, 5-point manual smoke. `importSavedPaperIds`'s validation is the only logic worth a unit test later; it was kept pure-ish (single storage interaction) for that reason.

## Done criteria

ALL must hold:

- [ ] `npm run validate` (or lint+typecheck+build) exits 0
- [ ] `grep -c "importSavedPaperIds\|getSavedPaperIds" src/components/save-button.tsx` → 2 definitions
- [ ] `/saved` header shows Export and Import buttons alongside Copy links (`grep -c "Download\|Upload" src/components/saved-view.tsx` ≥ 2)
- [ ] Import merges (does not replace): verified in smoke step 3 after step 5
- [ ] Manual smoke (Step 4) passed
- [ ] `git status` clean outside in-scope files
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `parseSaved`/`readSaved` are no longer in `save-button.tsx` (store refactored since planning).
- You're tempted to make import *replace* the list or to add a confirmation modal framework — out of scope; merge-only with the lightweight state-label feedback.
- The header actions block was redesigned and there's no obvious home for two more buttons — report with a screenshot/description rather than restructuring the header.

## Maintenance notes

- The export shape (`{ exportedAt, source, papers[], ids[] }`) is now a de-facto interchange format — if a future cloud-sync or share-URL feature lands, keep reading this shape for backward compatibility.
- Reviewer should scrutinize: `event.target.value = ""` reset (re-importing the same file must work) and that unknown IDs are kept (they resurface if the paper re-enters the catalog).
- Deferred: surfacing "N saved IDs not in current catalog" in the metrics row — nice-to-have, adds noise now.
