# Plan 010: Persistent shell navigation (sophon.at-inspired), route transitions, About credits, changelog

## Status

- **Priority**: P1 (user-reported jank)
- **Effort**: M
- **Risk**: MED (touches every page's composition; mechanical but broad)
- **Depends on**: 001–009 chain (executes on top of `advisor/009-watchlist-polish-favicon`)
- **Category**: perf / design / docs
- **Planned at**: 2026-06-11, requested interactively by the maintainer

## Diagnosis (why navigation feels broken)

Maintainer report: clicking About → a sidebar lens, or Papers → Sources, shows an animation "breakage"; reference site https://sophon.at/ stays composed during navigation. Root causes, confirmed in code:

1. **The shell remounts on every navigation.** Every page wraps itself in `<AppShell>` (8 pages), while `src/app/layout.tsx` renders bare `{children}`. In the Next.js App Router only layout-level components persist across navigations — so each click tears down and rebuilds the sidebar, topbar, and command palette. Sidebar scroll position resets, in-flight CSS transitions (`transition-[margin,opacity] duration-200` on the aside) restart, and the whole frame flashes.
2. **Sidebar collapse state resets.** `CollapsibleShell` initializes `useState(false)` for `collapsed`; the pre-hydration attribute (`data-sidebar-collapsed`, set by `theme-bootstrap.tsx` from localStorage) keeps the CSS right, but the component state desyncs after every remount.
3. **`/papers` is server-dynamic.** The page awaits `searchParams`, so every lens click (`/papers?field=Labor`) requires a server round trip before the swap — a visible hitch, worst in dev.
4. **No route-level transition.** Content swaps abruptly mid-frame; there is no template-level enter animation, while the app does have a motion vocabulary (`globals.css` swipe keyframes, 180–280ms, `cubic-bezier(0.2, 0.85, 0.25, 1)`).

The sophon-style behavior we want: the shell never moves; only the content pane swaps, with a barely-there enter animation; param-only navigation is instant.

## Scope

**In scope**:
- `src/app/layout.tsx` (host AppShell)
- All 8 page files (`src/app/page.tsx`, `changelog/page.tsx`, `saved/page.tsx`, `papers/page.tsx`, `papers/[id]/page.tsx`, `game/page.tsx`, `project/page.tsx`, `sources/page.tsx`) — remove their `<AppShell>` wrapper + import
- `src/components/collapsible-shell.tsx` (collapsed-state sync only)
- `src/app/template.tsx` (create), `src/app/globals.css` (one keyframe + reduced-motion line)
- `src/components/papers-browser.tsx` (read searchParams client-side)
- `src/app/project/page.tsx` (Credits section), `src/app/changelog/page.tsx` (new entry)

**Out of scope**: gesture animations in the game, sidebar visual design, command palette, any filtering logic semantics, new dependencies.

## Steps

1. **Persist the shell.** Move `<AppShell>` into `src/app/layout.tsx` wrapping `{children}` (AppShell is a server component — fine in the root layout). Strip the `<AppShell>` wrapper and import from all 8 pages. Per AGENTS.md, consult `node_modules/next/dist/docs/` on layouts/templates before editing.
2. **Sync collapse state.** In `CollapsibleShell`, add a mount-time `useEffect` setting `collapsed` from `document.documentElement.hasAttribute("data-sidebar-collapsed")` (hydration-safe; the CSS attribute already prevents visual flash on hard load).
3. **Route enter transition.** Add `src/app/template.tsx` (client component) rendering `<div className="route-enter">{children}</div>`; in `globals.css` add `@keyframes route-enter` (opacity 0→1, translateY 4px→0) applied as `animation: route-enter 180ms cubic-bezier(0.2, 0.85, 0.25, 1)`, and `animation: none` inside the existing `prefers-reduced-motion` block. Templates remount per navigation by design — that is the mechanism.
4. **Instant lens navigation.** Make `/papers` static: the page stops awaiting `searchParams` and renders `<Suspense><PapersBrowser summary datasets jelCodes /></Suspense>`; `PapersBrowser` derives the incoming filters from `useSearchParams()` (move the page's `valueIn`/`stringValue` validation in). The existing `urlKey` reconciliation and `history.replaceState` sync (router-integrated in Next 16) keep internal filter changes working. Verify the build route table shows `○ /papers`.
5. **About page credits.** Append a `ProjectSection` (match existing eyebrow/title/prose style) with: author **Rony Rodrigo Maximiliano Rodriguez Ramirez** (link `https://github.com/RRMaximiliano`), and a line that the terminal's interface direction is inspired by **sophon.at** (link `https://sophon.at/`, `target="_blank" rel="noreferrer"`).
6. **Changelog.** Prepend a `June 11, 2026` entry to `entries` in `changelog/page.tsx` covering the user-visible batch: Improved (Paper Swipe loads a slim cacheable catalog — page payload ~46KB from ~3MB; persistent sidebar shell with smooth route transitions; watchlist lenses redesigned with per-lens counts), Added (brand favicon; swipe history persistence + session export; saved-list JSON export/import; daily catalog refresh now auto-merges behind invariant gates), Fixed (duplicate paper dossiers caused by a dedup bug where the first canonical group never received merges; external links from sources are now protocol-validated).

## Verification

- `npm run typecheck` exit 0; `npm run lint` 0/0; `npm test` 48/48; `npm run build` exit 0 with `○ /papers` (no longer `ƒ`) and `/game` still `○`.
- `grep -rn "AppShell" src/app/` → exactly one match (`layout.tsx`).
- Reviewer (advisor) browser pass: sidebar does not remount across About → lens → Papers → Sources (checked via DOM identity), collapse state survives navigation, enter animation visible, lens clicks instant.

## STOP conditions

- Next 16 docs (node_modules/next/dist/docs) contradict the layout/template/useSearchParams approach — report what they say instead.
- Moving `searchParams` parsing breaks the saved-only (`?saved=1`) flow or any existing filter deep link.
- The template animation causes layout shift on the game page's gesture surface.
