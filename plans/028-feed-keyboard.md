# Plan 028: The feed can be scanned with the keyboard

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If a
> STOP condition occurs, stop and report — do not improvise. A reviewer
> dispatched you and maintains `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git log --oneline f420218..HEAD -- src/components/feed-view.tsx src/components/paper-card.tsx`
> Plans 025 (persisted lenses, "new since" banner in `feed-view.tsx`) and 027
> (card ↗ opens source via an exported `paperSourceUrl(paper)` helper in
> `paper-card.tsx`) have landed. Read the current files first.

## Status

- **Priority**: P2 · **Effort**: S–M · **Risk**: LOW · **Depends on**: plans 025, 027
- **Category**: UX · **Planned at**: commit `f420218`, 2026-10-25

## Why this matters

Daily scanning happens on the home feed, but only the swipe game has keyboard
shortcuts. Researchers skimming 80+ papers want to move, save and open
without the mouse.

## Current state

- `src/components/feed-view.tsx` renders `renderedPapers.map((paper) => <PaperCard key={paper.id} paper={paper} />)` plus a search `<input>` and a "Show next N papers" button.
- `src/components/paper-card.tsx`: `<article className="group border-b … hover:bg-[color:var(--bg-hover)] …">`; save toggle lives in `SaveButton` (`src/components/save-button.tsx` exports `savePaperId`, `removeSavedPaperId`, and the `useSavedPapers()` hook); `paperSourceUrl(paper)` (from plan 027) gives the PDF/source URL.
- Existing global shortcut patterns: `src/components/paper-swipe-game.tsx` keydown handler (ignores editable targets and Cmd/Ctrl/Alt — copy that guard); `src/components/command-palette.tsx` uses Cmd/Ctrl+K. Don't conflict with those.
- Router: `useRouter` from `next/navigation` (read docs in `node_modules/next/dist/docs/` — this Next.js version differs from older training data).

## Commands

| Purpose | Command | Expected |
|---|---|---|
| Install / Gate | `npm ci` / `npm run validate` | 0 / 0 |

Node 24.

## Scope

**In scope**: `src/components/feed-view.tsx`, `src/components/paper-card.tsx` (a `selected` prop + ref forwarding only), `src/components/feed-shortcuts-help.tsx` (create).
**Out of scope**: `/papers` browser, saved view, game, palette.

## Git workflow

Fresh worktree. `git switch -c advisor/028-feed-keyboard`. One commit per step. No push/PR.

## Steps

### Step 1: Selection

`PaperCard` gets optional `selected?: boolean` (adds a visible left accent/ring using existing CSS variables, `aria-current="true"`) and accepts a ref (or `data-paper-id` attribute) so the feed can scroll it into view. Feed keeps `selectedIndex` (null until first use; reset to null when the filtered list changes).

**Verify**: `npm run typecheck` → 0.

### Step 2: Shortcuts

A `keydown` listener on `window` in the feed, ignoring events from inputs/textareas/contenteditable and any with Cmd/Ctrl/Alt or `defaultPrevented`:
- `j` / `k`: next / previous card (first press selects the first card); `scrollIntoView({ block: "nearest" })`; at the end of the rendered list, `j` triggers the existing "Show next" behaviour.
- `s`: toggle save for the selected paper.
- `o`: open `paperSourceUrl(selected)` in a new tab (`window.open(url, "_blank", "noopener,noreferrer")`).
- `Enter`: navigate to the selected paper's dossier.
- `/`: focus the search input (preventDefault).
- `?`: toggle a small help popover (`feed-shortcuts-help.tsx`) listing these keys; `Escape` closes it.
Add a discreet "Keyboard shortcuts (?)" hint near the "N of M visible" counter.

**Verify**: `npm run typecheck && npm run lint` → 0.

### Step 3: Runtime check and gate

`next start`; with browser tools if available: press `j` three times → third card selected and visible; `s` → star filled; `o` → a new tab request to the source URL; `/` focuses search; typing `j` in search does not move selection; `?` shows help. Otherwise describe the code paths and say browser checks weren't possible.

**Verify**: observations reported; `npm run validate` → 0.

## Done criteria

- [ ] j/k/s/o/Enter/`/`/`?` work on the feed; ignored while typing or with modifiers
- [ ] Visible selection state; help popover
- [ ] `npm run validate` exits 0; only in-scope files changed

## STOP conditions

- Conflicts with the palette or game shortcuts that can't be resolved within scope; any verification fails twice.

## Maintenance notes

- `/papers` and Saved could reuse the same hook later; keep the key handling in a small hook inside `feed-view.tsx` that's easy to extract.
