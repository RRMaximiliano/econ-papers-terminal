# Plan 025: The feed remembers your lenses and shows what's new since your last visit

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If a
> STOP condition occurs, stop and report — do not improvise. A reviewer
> dispatched you and maintains `plans/README.md`; do NOT edit it.
>
> **Drift check (run first)**: `git diff --stat f420218..HEAD -- src/components/feed-view.tsx src/app/page.tsx scripts/lib/artifacts.mjs scripts/ingest-nber-cepr.mjs`
> Any change → compare against the excerpts; mismatch = STOP.

## Status

- **Priority**: P1 · **Effort**: M · **Risk**: MED (hydration; data field added) · **Depends on**: none
- **Category**: UX · **Planned at**: commit `f420218`, 2026-10-25

## Why this matters

"Econ Papers" (Next.js 16, React 19) describes itself as a daily-scanning
radar, but the home feed forgets everything: the field/method/source
watchlist lenses reset on every load, and nothing marks which papers arrived
since you were last here. Returning researchers re-pick lenses and can't tell
new from seen.

## Current state

- `src/components/feed-view.tsx` (client), top of `FeedView`:
  ```tsx
  export function FeedView({ summary, initialPapers, facetCounts }: { … }) {
    const [needsFullList, setNeedsFullList] = useState(false);
    const { papers: fullPapers, status, retry } = useListCatalog({ enabled: needsFullList });
    const papers = status === "ready" ? fullPapers : initialPapers;
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const [watchedFields, setWatchedFields] = useState<PaperField[]>([]);
    const [watchedMethods, setWatchedMethods] = useState<PaperMethod[]>([]);
    const [watchedSources, setWatchedSources] = useState<PaperSource[]>([]);
    const [visibleLimit, setVisibleLimit] = useState(FEED_PAGE_SIZE);
  ```
  Lens toggles call e.g. `setWatchedFields(toggle(watchedFields, field))` (~line 172) and also set `needsFullList` (read the file). Server renders the first 80 papers from `src/generated/feed-initial.json` (passed as `initialPapers` by `src/app/page.tsx`); the full list loads lazily on interaction. Do not break that: on a first visit with no stored lenses, `/` must still not request `/generated/list-catalog.json`.
- Browser-store pattern to copy: `useSyncExternalStore` + `safeGetItem/safeSetItem` from `@/lib/safe-storage` + a custom change event — see the seen-store in `src/components/paper-swipe-game.tsx` (~lines 25–85) and `src/components/save-button.tsx`.
- Data: list items (`public/generated/list-catalog.json`, keys = `LIST_KEYS` in `scripts/lib/artifacts.mjs`) have `date` (publication date) but no "first seen in this app" date. Journal articles often carry older publication dates, so `date` can't mean "new". `scripts/lib/artifacts.mjs` `catalogStats(...)` builds `src/generated/catalog-stats.json`; `catalog.generatedAt` is the refresh time. Git history holds ~79 committed catalogs (`git rev-list --all -- src/generated/catalog.json`); `scripts/backfill-archive.mjs` shows how to iterate them. The ingest's `main()` has `previousCatalog`.
- Validator: `scripts/validate-catalog.mjs`; tests `TZ=UTC node --test 'scripts/test/*.test.mjs'`.

## Commands

| Purpose | Command | Expected |
|---|---|---|
| Install / Tests / Gate | `npm ci` / `npm test` / `npm run validate` | 0 / pass / 0 |
| Regenerate | `node scripts/regenerate-artifacts.mjs` | exit 0 |

Node 24 (`npx -y -p node@24 -c '<cmd>'` or cached Node 24).

## Scope

**In scope**: `scripts/ingest-nber-cepr.mjs` (firstSeen carry-forward only), `scripts/lib/first-seen.mjs` (create), `scripts/backfill-first-seen.mjs` (create), `scripts/lib/artifacts.mjs`, `scripts/validate-catalog.mjs`, `scripts/test/**`, `src/generated/*`, `public/generated/*`, `src/lib/catalog-meta.ts`, `src/lib/feed-prefs.ts` (create), `src/components/feed-view.tsx`, `src/app/page.tsx`, `src/lib/catalog-stats.ts`.

**Out of scope**: `/papers` browser, game, saved view, paper cards, ids, tags, visual redesign beyond the new divider/toggle.

## Git workflow

Fresh worktree. `git switch -c advisor/025-feed-memory-new-since`. One commit per step. No push/PR.

## Steps

### Step 1: `firstSeen` on every paper

- Pure helper `assignFirstSeen(papers, previousCatalog, generatedAt)`: keep `previous.firstSeen` for ids present before (resolve via the paper's old id if the catalog has aliases — at minimum by id); otherwise `generatedAt.slice(0, 10)`.
- Wire into `main()` before artifacts are written.
- One-time `scripts/backfill-first-seen.mjs`: walk historical catalogs oldest → newest and record the first commit date (`git show -s --format=%cs <sha>`) each current paper id (or any of its `identifiers.sourceIds` / alias keys) appears; write `firstSeen` into `src/generated/catalog.json`; run `node scripts/regenerate-artifacts.mjs`.
- Add `firstSeen` to `LIST_KEYS` and `PaperListItem`; add `firstSeenCounts: { [YYYY-MM-DD]: number }` (all papers) to `catalogStats`.
- Validator: every paper has `firstSeen` matching `YYYY-MM-DD` and ≤ the `generatedAt` date. Tests for the helper and stats.

**Verify**: `npm test`; `node -e 'const P=require("./src/generated/catalog.json").papers;console.log(P.every(p=>/^\d{4}-\d{2}-\d{2}$/.test(p.firstSeen)), [...new Set(P.map(p=>p.firstSeen))].sort().slice(-5))'` → `true` and recent dates; `git diff` of `catalog.json` adds only `firstSeen`.

### Step 2: Feed preferences store

`src/lib/feed-prefs.ts` (client-safe, no `@/lib/catalog` import): a `useSyncExternalStore`-backed store over localStorage key `econ-papers-terminal:feed-prefs` holding `{ fields: string[], methods: string[], sources: string[] }` (validate shapes on read; unknown values dropped against `fields`/`methods`/`sources` from `@/lib/catalog-meta`), and a visit store `econ-papers-terminal:feed-visit` = `{ previous: string | null, current: string }` (ISO timestamps). Visit rule: on feed mount, if `current` is older than 6 hours, set `previous = current, current = now`; if no record, `{ previous: null, current: now }`. Server snapshot: empty prefs and `previous: null` (so SSR output is unchanged).

**Verify**: `npm run typecheck` → 0.

### Step 3: Feed uses them

- Lens state reads/writes the prefs store instead of `useState`; toggles persist. If stored lenses are non-empty on load, set `needsFullList` (filters are active) — expected.
- "New since" banner: when `visit.previous` exists, compute `newCount` = sum of `firstSeenCounts` entries with date > `previous`'s date (from `facetCounts`/stats passed by `page.tsx`, no list download). If `newCount > 0`, show above the list: "**N new since {Mon D}**" with a "Show only new" toggle (sets a `newOnly` state → `needsFullList` → filter `paper.firstSeen > previousDate`) and a "Mark all seen" link (sets `previous = current`).
- On cards in the rendered list, mark new papers (firstSeen > previous) with a small "New" dot or chip — use the existing chip style (`ReasonChip`) or a muted dot; keep it subtle.
- No hydration mismatch: the banner/marks render only after the client store is read (they're absent in SSR).

**Verify**: `npm run build` → 0; `npm run check:bundle` → 0. Runtime (`next start`, browser tools if available): first visit → no banner, no list request; set `localStorage["econ-papers-terminal:feed-visit"]` to `{"previous":"2026-10-01T00:00:00Z","current":"2026-10-01T00:00:00Z"}` and reload → banner shows a count, "Show only new" filters, "Mark all seen" hides it; toggle a lens, reload → lens still active. Report observations; no console hydration warnings.

### Step 4: Gate

**Verify**: `npm run validate` → 0.

## Done criteria

- [ ] Every paper has `firstSeen`; list items include it; stats include `firstSeenCounts`
- [ ] Lenses persist across reloads
- [ ] "N new since …" banner with Show-only-new and Mark-all-seen works without downloading the list until used
- [ ] No hydration warnings; `npm run validate` exits 0; only in-scope files changed

## STOP conditions

- Backfill would change anything in `catalog.json` other than adding `firstSeen`.
- Persisted lenses cause a hydration mismatch you can't resolve with the server-snapshot approach.
- Any verification fails twice.

## Maintenance notes

- `firstSeen` is a data contract now; the ingest must carry it forward for every paper (aliases included).
- Shareable lens URLs (`?field=…` on `/`) are a natural follow-up.
