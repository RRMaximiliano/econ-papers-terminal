# Plan 013: The UI handles load failures, storage errors, and first paint correctly

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. A reviewer dispatched you and maintains
> `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git diff --stat 279706d..HEAD -- src/`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M (seven small, independent fixes)
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `279706d`, 2026-10-25

## Why this matters

"Econ Papers" is a Next.js 16 App Router app with no backend. Client components
fetch static JSON from `public/generated/*.json` and keep user state (saved
papers, swipe history, theme) in `localStorage`. Several failure paths are
wrong today:
1. A failed or slow JSON fetch shows an endless skeleton or a **false empty state** ("No saved papers yet" to someone with saved papers).
2. The swipe game forgets "seen" papers beyond 800, but the catalog has ~1,349, so skipped papers come back.
3. Game shortcuts fire on Cmd/Ctrl/Alt combos (Alt+← "Back" skips a paper; Cmd+S saves one).
4. Dark-mode users get a white flash on every full page load; collapsed-sidebar users see it slide shut.
5. The sidebar nav is missing from all server-rendered HTML (bad for no-JS and crawlers).
6. `localStorage` access throws in storage-blocked browsers, crashing every page that renders a save star.
7. Saved-page Export is disabled when all saved papers have left the catalog, and its download can be aborted by revoking the blob URL synchronously.

## Current state

Framework: Next.js 16.4.x App Router, React 19, TypeScript strict, Tailwind 4.
**This Next.js version differs from older training data — read
`node_modules/next/dist/docs/` before using any framework API.**

1. Fetch hooks (no try/catch; `void`ed promise; no error state):
   - `src/components/use-list-catalog.ts` (whole file, 37 lines): `useListCatalog()` returns `{ papers, loading }`; on `!response.ok` it sets `loading=false` with `papers=[]`; a thrown `fetch`/`json()` leaves `loading=true` forever. Consumers: `src/components/feed-view.tsx`, `src/components/papers-browser.tsx`, `src/components/saved-view.tsx`.
   - `src/components/paper-swipe-game.tsx:204-222`:
     ```tsx
     useEffect(() => {
       let ignore = false;
       async function loadPapers() {
         const response = await fetch("/generated/game-catalog.json");
         if (!response.ok) {
           if (!ignore) setLoadingPapers(false);
           return;
         }
         const nextPapers = (await response.json()) as Paper[];
     ```
   - `src/components/command-palette.tsx:180-191`: `loadPaperCommands` fetches `/generated/command-catalog.json`, returns silently on failure; the palette then shows "No matching command or paper." for paper queries.
2. `src/components/paper-swipe-game.tsx:28` `const seenStorageLimit = 800;` and `:71-74`:
   ```tsx
   function writeSeenIds(ids: string[]) {
     window.localStorage.setItem(seenStorageKey, JSON.stringify(ids.slice(-seenStorageLimit)));
     window.dispatchEvent(new Event("swipe-seen-change"));
   }
   ```
   (`historyStorageLimit` elsewhere in the file is 2000.)
3. `src/components/paper-swipe-game.tsx:~509-538` keydown handler: `if (event.key === "ArrowRight" || event.key.toLowerCase() === "s") { event.preventDefault(); act("save"); }` and similar for ArrowLeft/x (skip), ArrowUp/i (details), u/Backspace (undo) — no modifier check.
4. `src/components/theme-bootstrap.tsx` applies `data-theme` and `data-sidebar-collapsed` on `<html>` inside `useEffect` (after hydration). `src/app/layout.tsx:48-58` renders `<html lang="en" suppressHydrationWarning ...><body ...><ThemeBootstrap /><AppShell>{children}</AppShell><Analytics /></body></html>`. `src/app/globals.css:3` `:root { color-scheme: light; --bg: #ffffff; ...}` and `:167` `html[data-theme="dark"] { color-scheme: dark; ... }` — no `prefers-color-scheme` fallback. ThemeBootstrap reads keys `"theme"` (values `"light"|"dark"`) and `"sidebar:collapsed"` (`"1"`), and dispatches `sidebar-collapsed-change`.
5. `src/components/shell.tsx:15-23` wraps `<SidebarNav counts=... />` in `<Suspense fallback={<div className="px-2 py-2" />}>`; `src/components/sidebar-nav.tsx:56` calls `useSearchParams()` (only used to highlight the active lens via `isActive(href, pathname, searchParams)`). Because of the hook, the server HTML contains only the empty fallback. `src/app/papers/page.tsx` wraps `PapersBrowser` in `<Suspense fallback={null}>`.
6. `src/components/save-button.tsx`: `getSavedSnapshot()` (~line 63) reads `window.localStorage.getItem(...)` during render via `useSyncExternalStore`; `savePaperId`, `removeSavedPaperId`, `importSavedPaperIds` call `setItem` unguarded. Same unguarded pattern for the seen/history stores in `paper-swipe-game.tsx` (~lines 55, 72, 114, 118). Exemplar of the desired guard style: `src/components/collapsible-shell.tsx:37-48` and `theme-bootstrap.tsx` already wrap storage in `try/catch`.
7. `src/components/saved-view.tsx`: Export button `disabled={savedPapers.length === 0}` (~line 138) though the payload includes `ids: savedIds`; `exportSaved()` (~45-65) does `anchor.click(); URL.revokeObjectURL(href);` on a detached anchor. Same download pattern in `paper-swipe-game.tsx` (~1017-1036, session export).

Conventions: client components start with `"use client";`, use `useSyncExternalStore` for browser stores, Tailwind classes with CSS variables (`text-[color:var(--fg-muted)]`, `border-[color:var(--border)]`). Icons from `lucide-react`. Match surrounding code.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `npm ci` | exit 0 |
| Lint | `npm run lint` | exit 0 |
| Typecheck | `npm run typecheck` | exit 0 |
| Tests | `npm test` | all pass |
| Build | `npm run build` | exit 0 |
| Full gate | `npm run validate` | exit 0 |

## Scope

**In scope**:
- `src/components/use-list-catalog.ts`, `command-palette.tsx`, `paper-swipe-game.tsx`, `feed-view.tsx`, `papers-browser.tsx`, `saved-view.tsx`, `save-button.tsx`, `theme-bootstrap.tsx`, `sidebar-nav.tsx`, `shell.tsx`
- `src/app/layout.tsx`, `src/app/globals.css`, `src/app/papers/page.tsx`
- New: `src/lib/safe-storage.ts`, `src/components/load-error.tsx` (or similar small shared component)

**Out of scope** (do NOT touch):
- Search/filter logic inside `feed-view.tsx`, `papers-browser.tsx`, `command-palette.tsx` (a later plan unifies it — keep your edits there to data loading and empty/error rendering).
- `src/app/papers/[id]/page.tsx`, `src/lib/catalog.ts`, `src/lib/catalog-meta.ts`, `scripts/**`, `public/**`.
- Swipe-game decomposition or behavior beyond the listed fixes (undo/field-switch behavior is deliberately deferred).
- Which JSON files are fetched (a later plan merges them) — keep the same URLs.

## Git workflow

- Fresh git worktree. `git switch -c advisor/013-frontend-robustness`. One commit per step. Do NOT push or open a PR.

## Steps

### Step 1: `safeStorage` helper and adopt it

Create `src/lib/safe-storage.ts` exporting `safeGetItem(key): string | null`, `safeSetItem(key, value): boolean`, `safeRemoveItem(key): void` — each wraps `window.localStorage` in `try/catch`, returns `null`/`false` on failure, and is SSR-safe (`typeof window === "undefined"` → `null`/`false`). No `@/` imports in this file (keeps it unit-testable later). Replace direct `window.localStorage` calls in `save-button.tsx` and in the seen/history stores of `paper-swipe-game.tsx` with it. In `paper-swipe-game.tsx`'s decision path, make sure a failed write does not leave React state half-updated (write storage first or ignore the boolean — keep UI consistent either way).

**Verify**: `grep -n "window.localStorage" src/components/save-button.tsx src/components/paper-swipe-game.tsx` → no matches; `npm run typecheck` → 0.

### Step 2: Explicit load status with retry

1. Rewrite `useListCatalog()` to return `{ papers, status, retry }` with `status: "loading" | "ready" | "error"`; wrap fetch+parse in `try/catch`; non-OK → `"error"`; `retry()` re-runs the load. Keep the existing `ignore` cleanup.
2. Create a small shared `LoadError` component (`src/components/load-error.tsx`): one line of muted text ("Couldn't load the paper catalog.") and a "Retry" button, styled like the existing small bordered buttons in `saved-view.tsx` (the Export button classes).
3. Update `feed-view.tsx`, `papers-browser.tsx`, `saved-view.tsx` to: show the existing skeleton while `"loading"`, `LoadError` on `"error"`, and their current empty states only when `"ready"` and empty. Saved view must NOT show "No saved papers yet" while loading or on error if `savedIds.length > 0`.
4. Game: same three-state handling for the `game-catalog.json` load (reuse `LoadError`; "Queue cleared" only when ready).
5. Command palette: track `"idle" | "loading" | "ready" | "error"` for paper commands; while loading show a non-selectable "Loading papers…" row in place of paper results; on error show "Couldn't load papers" (no crash, commands still work); retry on next open.

**Verify**: `npm run typecheck` and `npm run lint` → 0, and `grep -c '"error"' src/components/use-list-catalog.ts src/components/feed-view.tsx src/components/papers-browser.tsx src/components/saved-view.tsx src/components/paper-swipe-game.tsx src/components/command-palette.tsx` → at least 1 per file. Optional manual check: run `npx next start`, move `public/generated/list-catalog.json` aside, reload `/saved` (expect the LoadError row, not "No saved papers yet"), then move the file back — `git status --short public/` must be empty afterwards.

### Step 3: Seen list holds the whole catalog

Change `seenStorageLimit` from `800` to `5000` (above any foreseeable catalog size; ids are short, ~150 KB worst case).

**Verify**: `grep -n "seenStorageLimit = " src/components/paper-swipe-game.tsx` → `5000`.

### Step 4: Ignore modified keypresses in the game

At the top of the game's keydown handler (after the existing editable-target guard), add:
```tsx
if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) {
  return;
}
```
**Verify**: `grep -n "event.metaKey || event.ctrlKey || event.altKey" src/components/paper-swipe-game.tsx` → 1 match.

### Step 5: Apply theme and sidebar state before first paint

1. Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/layout.md` and any doc on `<head>`/inline scripts in the App Router for this version.
2. In `src/app/layout.tsx`, add a `<head>` containing a tiny blocking inline script (via `dangerouslySetInnerHTML`) that, inside `try { ... } catch {}`, reads `localStorage` `"theme"` (fallback `matchMedia("(prefers-color-scheme: dark)")`) and sets `document.documentElement.dataset.theme`, and sets/removes the `data-sidebar-collapsed` attribute from `"sidebar:collapsed" === "1"`. Same keys and values as `theme-bootstrap.tsx`. Keep `suppressHydrationWarning` on `<html>`.
3. Keep `ThemeBootstrap` (it still dispatches `sidebar-collapsed-change` for subscribers), but it must no longer be the only place the attributes are set.
4. In `globals.css`, add a no-JS fallback: `@media (prefers-color-scheme: dark) { html:not([data-theme]) { ...same variables as html[data-theme="dark"]... } }`. If duplicating the variable block is large, it is acceptable to restructure with a shared selector list — do not change any color values.

**Verify**: after `npm run build`, `grep -c 'sidebar:collapsed' .next/server/app/index.html` → ≥ 1 (script is in server HTML).

### Step 6: Server-render the sidebar nav

Make the nav links present in server HTML while keeping query-param highlighting:
- Split `SidebarNav` so the link list renders from `pathname` alone, and only the query-param-dependent "active lens" computation lives in a small child that calls `useSearchParams()` inside its own `<Suspense>`; **or** make the existing `Suspense` fallback render the same nav with `searchParams` treated as empty. Either approach is fine; pick the smaller diff.
- In `src/app/papers/page.tsx`, replace `fallback={null}` with a fallback that renders the same loading skeleton rows the browser shows while loading (no data needed).

**Verify**: after `npm run build`: `grep -c 'href="/papers?field=Labor"' .next/server/app/index.html` → ≥ 1, and `grep -c 'href="/changelog"' .next/server/app/game.html` → ≥ 1.

### Step 7: Saved-page export fixes

- Export button: `disabled={savedIds.length === 0}`.
- In both `saved-view.tsx` `exportSaved()` and the game's session export: append the anchor to `document.body`, click, remove it, and revoke the URL in `setTimeout(..., 0)` (or later).

**Verify**: `grep -n "disabled={savedIds.length === 0}" src/components/saved-view.tsx` → 1 match; `grep -n "revokeObjectURL" src/components/saved-view.tsx src/components/paper-swipe-game.tsx` → each occurrence is inside a `setTimeout`.

### Step 8: Full gate and smoke

`npm run validate` → exit 0. Then:
```bash
npx next start -p 3124 > /tmp/next-013.log 2>&1 & sleep 4
for p in / /papers /saved /game; do curl -s -o /dev/null -w "%{http_code} $p\n" http://localhost:3124$p; done
pkill -f "next start -p 3124"
```
**Verify**: four `200` lines; `grep -i error /tmp/next-013.log` → nothing.

## Test plan

No component-test harness exists; do not add one. Verification is typecheck,
lint, build, the server-HTML greps above, and the smoke run. If you create pure
helpers without `@/` imports, you may add `node:test` cases in
`scripts/test/` only if they import plain `.mjs` — skip otherwise.

## Done criteria

- [ ] All step verifications pass
- [ ] `npm run validate` exits 0
- [ ] Server HTML for `/` contains the nav links and the theme script
- [ ] `git status` shows changes only in the in-scope files

## STOP conditions

- The Next.js docs indicate inline `<script>` in the root layout `<head>` is unsupported or causes a hydration error you can't resolve with `suppressHydrationWarning`.
- Making the nav server-rendered requires changing `collapsible-shell.tsx` structure substantially (more than prop plumbing).
- Any fix requires editing an out-of-scope file.
- A verification fails twice after a reasonable fix attempt.

## Maintenance notes

- A later plan replaces the three JSON fetches with a shared, cached loader; keep the `{ status, retry }` contract so it can be swapped in.
- Theme keys (`"theme"`, `"sidebar:collapsed"`) now live in two places (inline script and ThemeBootstrap); a reviewer should check they match exactly.
- Deferred: game undo after switching fields (MED-confidence bug), root `error.tsx`.
