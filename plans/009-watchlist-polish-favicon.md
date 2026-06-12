# Plan 009: Make the watchlist lenses native to the terminal aesthetic; add a brand favicon

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW (presentation-only; no filtering logic changes)
- **Depends on**: 001–008 chain (works on top of `advisor/008-refresh-automerge-gates`)
- **Category**: direction / design
- **Planned at**: 2026-06-11, requested interactively by the maintainer

## Why this matters

The watchlist lenses block on the feed reads as a generic bolted-on "filter card" — rounded box, icon header, plain pill chips — while the rest of the app speaks a terminal idiom: hairline dividers, mono uppercase micro-labels, tabular-nums counts (see the sidebar lenses with their counts). Aligning it removes the one obviously template-looking element on the page. Separately, the site ships no brand favicon; the tab icon should match the sidebar's Sparkles mark in the accent color.

## Current state

- `src/components/feed-view.tsx` — the lenses block (a `rounded-lg border ... shadow` box containing a header row with `SlidersHorizontal` icon + "Watchlist lenses" + "N active" + Clear button, then three `WatchlistRow`s of `ToggleChip`s). `papers` (full `PaperListItem[]`) is already in scope from `useListCatalog()`.
- Sidebar congruence reference: `src/components/sidebar-nav.tsx` — mono uppercase section labels, counts right-aligned in `tabular-nums`, quiet hover states.
- Micro-label idiom: `font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]` (used in the lenses header row already and across cards).
- Brand mark: `src/components/collapsible-shell.tsx:67-69` — `<Sparkles className="h-4 w-4" />` inside `text-[color:var(--accent)]`. Accent token defined in `src/app/globals.css`.
- Favicon: `public/favicon.ico` is the create-next-app default (verify, then delete); no `src/app/icon.svg` exists; `layout.tsx` metadata has no `icons` entry (none needed — App Router auto-links `src/app/icon.svg`).

## Scope

**In scope**: `src/components/feed-view.tsx` (presentation of the lenses block + chip counts), `src/app/icon.svg` (create), `public/favicon.ico` (delete if default).
**Out of scope**: filtering logic/state, `papers-browser.tsx` filters, sidebar, any other page; do not add dependencies or images.

## Design spec (lenses)

1. **Un-card it.** Remove the outer `rounded-lg border ... shadow` box. The block becomes a full-bleed section inside the header, separated by the same hairline rules as the search row (`border-b border-[color:var(--border)]` / `divide-y divide-[color:var(--divider)]`).
2. **Header row** keeps "WATCHLIST LENSES" in the micro-label idiom (drop the `SlidersHorizontal` icon — the site uses icons sparingly). Right side: `N ACTIVE` in mono tabular-nums; the Clear control becomes a quiet mono text button (`uppercase`, `text-[color:var(--fg-faint)]`, hover → `--fg`), rendered only when `activeWatchlistCount > 0`.
3. **Chips** get flatter and denser: keep `h-6 rounded-md px-2 text-[12px]`, but inactive = transparent background, `border-transparent`, `text-[color:var(--fg-muted)]`, hover → hairline border + `--bg-hover`; active = `bg-[color:var(--bg-soft)] border-[color:var(--border-strong)] text-[color:var(--fg)]` (no solid black fill). Keep `aria-pressed`.
4. **Counts.** Append each lens's paper count to its chip, mirroring the sidebar: `<span className="ml-1 font-mono text-[10.5px] tabular-nums text-[color:var(--fg-faint)]">858</span>`. Compute once in a `useMemo` over `papers`: fields/methods from `paper.fields`/`paper.methods`, sources from `paper.versions[].source` (count each paper once per source). Hide the count span while `loadingPapers` (avoid a flash of zeros).
5. Row labels (FIELD/METHOD/SOURCE) unchanged.

## Favicon spec

Create `src/app/icon.svg`: a 32×32 SVG of the lucide `Sparkles` glyph (copy the path data from `node_modules/lucide-react`'s sparkles icon source or the rendered SVG), stroke set to the resolved `--accent` color value read from `src/app/globals.css` (hardcode the hex — favicons can't use CSS vars), `fill="none"`, `stroke-width="2"`, `stroke-linecap/linejoin="round"`, on transparent background with a small padding via viewBox. Delete `public/favicon.ico` only after confirming it's the framework default (open it / check git history), so the SVG icon route serves the tab icon.

## Verification

- `npm run typecheck`, `npm run lint` (0/0), `npm run build` all green; `npm test` untouched (48).
- Dev server hot-reload visual check by the reviewer (screenshots) — layout matches spec, counts match the sidebar's numbers for Labor/Public Finance/Education.
- `curl -s http://localhost:3100/icon.svg` returns the SVG (status 200).

## STOP conditions

- `public/favicon.ico` is NOT the framework default (custom art) — keep it and report.
- Counting sources requires data not present on `PaperListItem`.
- Any change would alter which papers are filtered (logic), not just how the controls look.
