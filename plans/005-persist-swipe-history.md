# Plan 005: Persist Paper Swipe judgments and add session export

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 04b7132..HEAD -- src/components/paper-swipe-game.tsx`
> Plan 004 is EXPECTED to have changed this file (data loading). The
> anchors that matter here are `decide()`, `undoLastAction()`, `resetQueue()`,
> and `SessionPanel` — re-locate them by grep and compare against the
> excerpts before proceeding.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED (touches the high-churn game component; changes are additive write-through, no gesture logic)
- **Depends on**: plans/004-slim-game-payload.md (same file — execute in order to avoid conflicts)
- **Category**: direction
- **Planned at**: commit `04b7132`, 2026-06-11

## Why this matters

The swipe game is the repo's biggest recent investment (7 of the last 10 commits), and it collects a real signal — save/skip judgments per paper — then throws it away: `reviewHistory` is plain `useState`, gone on reload. Only the bare "seen" IDs persist. Researchers lose their session record, and nothing downstream (export, preference-aware ordering) can ever be built on data that doesn't survive a refresh. This plan persists judgments as an append-only log in localStorage and adds an export button, deliberately *without* changing any in-session semantics (undo, counters, reset all behave exactly as today).

## Current state

All in `src/components/paper-swipe-game.tsx` (line numbers at commit `04b7132`; Plan 004 shifts them — re-anchor by grep):

- Line 15: `type ReviewRecord = { paperId: string; action: Action };` (`Action` is `"save" | "skip"`).
- Lines 27-86 — the persistence pattern this plan must copy exactly (key constant, parse with try/catch, snapshot reader, subscribe with `storage` + custom event, write + dispatch):
  ```tsx
  const seenStorageKey = "econ-papers-terminal:swipe-seen";
  const seenStorageLimit = 800;
  function parseSeen(value: string) { /* JSON.parse in try/catch, filter strings */ }
  function readSeenSnapshot() { /* SSR-safe localStorage read */ }
  function subscribeSeen(callback) { /* "storage" + "swipe-seen-change" events */ }
  function writeSeenIds(ids: string[]) {
    window.localStorage.setItem(seenStorageKey, JSON.stringify(ids.slice(-seenStorageLimit)));
    window.dispatchEvent(new Event("swipe-seen-change"));
  }
  function addSeenId(paperId) { ... } function removeSeenId(paperId) { ... } function clearSeenIds() { ... }
  ```
- `decide()` (lines 206-219) — the single choke point where a judgment is recorded:
  ```tsx
  function decide(paper: Paper, action: Action) {
    if (reviewedSet.has(paper.id)) { return; }
    if (action === "save") { savePaperId(paper.id); }
    setAnnouncement(...);
    setLastAction(action);
    setReviewHistory((history) => [...history, { paperId: paper.id, action }]);
    addSeenId(paper.id);
  }
  ```
- `undoLastAction()` (lines 311-332) — reverses the last judgment (`removeSavedPaperId`, `removeSeenId`, pops `reviewHistory`).
- `resetQueue()` (lines 300-309) — clears seen IDs and session state (`clearSeenIds()`, `setReviewHistory([])`).
- `SessionPanel` (line 903+) — desktop-only sidebar (`hidden ... lg:block`) receiving `history={reviewHistory}` and `papersById` (line 683-690); renders the last 6 records.
- Saved-papers helpers (different file, for reference only): `src/components/save-button.tsx` — `savePaperId`/`removeSavedPaperId` follow the same storage pattern.
- After Plan 004: `papersById` is built from fetched `PaperGameItem[]`; paper objects expose `title` and `versions[0].url`.

## Commands you will need

| Purpose   | Command            | Expected on success |
|-----------|--------------------|---------------------|
| Typecheck | `npx tsc --noEmit` | exit 0              |
| Lint      | `npm run lint`     | exit 0              |
| Build     | `npm run build`    | exit 0              |
| Dev smoke | `npm run dev` + `/game` | behaviors in Step 5 |

## Scope

**In scope**:
- `src/components/paper-swipe-game.tsx`
- `plans/README.md` (status row)

**Out of scope** (do NOT touch):
- Gesture/animation/feed-scroll code in the same file.
- `save-button.tsx` and the saved-papers store (Plan 006 owns export there).
- Any preference-based reordering / recommender using this data — explicitly deferred (see Maintenance notes). Do not build it.
- Syncing history to any server. The app's privacy posture is browser-local; keep it.
- Hydrating `reviewHistory` state from the persisted log on mount — undo semantics must stay session-scoped (you can't undo an action from a previous session).

## Git workflow

- Branch: `advisor/005-persist-swipe-history` off the Plan 004 result (or `main` if 004 is merged).
- Commit per step; short imperative messages.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Add the persisted history store

Next to the seen-store block (after line 86), add a parallel store following the IDENTICAL pattern:

```tsx
const historyStorageKey = "econ-papers-terminal:swipe-history";
const historyStorageLimit = 2000;

type StoredReview = { paperId: string; action: Action; at: string };

function parseStoredHistory(value: string): StoredReview[] { /* try/catch JSON.parse; keep entries where paperId is string, action is "save"|"skip", at is string */ }
function readHistorySnapshot() { /* SSR-safe, default "[]" */ }
function writeStoredHistory(entries: StoredReview[]) {
  window.localStorage.setItem(historyStorageKey, JSON.stringify(entries.slice(-historyStorageLimit)));
  window.dispatchEvent(new Event("swipe-history-change"));
}
function appendStoredReview(paperId: string, action: Action) {
  writeStoredHistory([...parseStoredHistory(readHistorySnapshot()), { paperId, action, at: new Date().toISOString() }]);
}
function removeLastStoredReview(paperId: string) {
  const entries = parseStoredHistory(readHistorySnapshot());
  const last = entries.at(-1);
  writeStoredHistory(last && last.paperId === paperId ? entries.slice(0, -1) : entries);
}
```

(No `subscribe` function is needed unless you display the log reactively; export reads on click.)

**Verify**: `npx tsc --noEmit` → exit 0.

### Step 2: Write-through from `decide` and `undoLastAction`

- In `decide()`, after `addSeenId(paper.id)`, add `appendStoredReview(paper.id, action);`.
- In `undoLastAction()`, after `removeSeenId(lastReview.paperId)`, add `removeLastStoredReview(lastReview.paperId);` (the paperId match guards against removing an entry from a previous session when the in-session history is empty — but note `undoLastAction` already early-returns when `lastReview` is null, so the guard is belt-and-braces).
- In `resetQueue()`: do NOT clear the stored history. Reset clears the *queue* (seen IDs); the judgment log is an archive. Add a one-line comment saying exactly that, since the asymmetry is intentional:
  ```tsx
  // Persisted swipe history is an append-only archive; resetting the queue does not erase it.
  ```

**Verify**: `npx tsc --noEmit` → exit 0; `npm run lint` → exit 0.

### Step 3: Add "Export history" to `SessionPanel`

In `SessionPanel` (line 903+), add an export button (match the repo's small-button style — copy classes from the "Copy links" button in `src/components/saved-view.tsx:94-110`). On click:

```tsx
function exportHistory() {
  const entries = parseStoredHistory(readHistorySnapshot());
  const rows = entries.map((entry) => {
    const paper = papersById.get(entry.paperId);
    return {
      ...entry,
      title: paper?.title ?? null,
      url: paper?.versions[0]?.url ?? null,
    };
  });
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), reviews: rows }, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = "swipe-history.json";
  anchor.click();
  URL.revokeObjectURL(href);
}
```

Disable the button when the stored log is empty (read length on render via `readHistorySnapshot()` is NOT reactive — acceptable: gate on `history.length === 0 && parseStoredHistory(readHistorySnapshot()).length === 0`, or simply leave it always enabled and export an empty list; pick the simpler and note it). `SessionPanel` is desktop-only (`lg:block`) — that's acceptable for v1; do not redesign the mobile UI for this.

**Verify**: `npx tsc --noEmit` → exit 0; `npm run build` → exit 0.

### Step 4: Mark the panel button swipe-safe

`SessionPanel`'s `<aside>` already has `data-swipe-ignore="true"` — confirm the new button lives inside it (no extra attribute needed). If you placed the button anywhere else, add `data-swipe-ignore` to it (see `isInteractiveSwipeTarget`, lines 121-130).

**Verify**: `grep -n "data-swipe-ignore" src/components/paper-swipe-game.tsx` shows the aside containing your button.

### Step 5: Smoke test

`npm run dev` → `/game` (desktop viewport):
1. Swipe/key through 3 papers (mix save/skip). DevTools → Application → localStorage: `econ-papers-terminal:swipe-history` holds 3 entries with ISO timestamps.
2. Press `U` (undo) → last entry removed from storage.
3. Reload the page → storage still has 2 entries; session counters show 0 (session-scoped — correct).
4. Click "Export history" → downloads `swipe-history.json` containing 2 reviews with titles and URLs.
5. Reset queue → storage entries remain.

**Verify**: all five observed; no console errors.

## Test plan

No component test runner exists (see Plan 002's deferral note). Gates: typecheck, lint, build, and the 5-point manual smoke above. If a component test baseline lands later, the store functions (`parseStoredHistory`, append/remove) are pure enough to unit-test — they were shaped that way on purpose.

## Done criteria

ALL must hold:

- [ ] `npm run validate` exits 0 (or lint+typecheck+build individually if Plan 001/002 absent)
- [ ] `grep -c "swipe-history" src/components/paper-swipe-game.tsx` ≥ 3 (key, event, usage)
- [ ] `decide()` and `undoLastAction()` each contain exactly one new store call (`git diff` inspection)
- [ ] `resetQueue()` does NOT call any history-clearing function and carries the intent comment
- [ ] Manual smoke (Step 5) passed, including reload survival
- [ ] No gesture/animation lines changed (`git diff` shows only the described regions)
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `decide()`/`undoLastAction()`/`resetQueue()`/`SessionPanel` can't be located by grep or their bodies materially differ from the excerpts (post-004 drift beyond data plumbing).
- Plan 004 has NOT been executed and the file still takes `initialPapers` as a prop — order matters; report rather than adapting both at once.
- You find an existing history-persistence mechanism (would mean this landed independently — check `git log -- src/components/paper-swipe-game.tsx`).
- The change seems to require touching `save-button.tsx` — it doesn't; stop and re-read Step 2.

## Maintenance notes

- **Deferred follow-up (next direction step, not this plan)**: use save-rate by field from the stored log to bias `shufflePapers` ordering. The data shape (`{paperId, action, at}` + `papersById` lookup) was chosen so that becomes a pure client-side fold. Build it only when the maintainer asks.
- Storage budget: 2,000 entries ≈ 60 chars each ≈ 120KB — well under localStorage limits alongside the 800-ID seen list. If `historyStorageLimit` is raised, recheck the total.
- Reviewer should scrutinize: the undo path (the only subtle interaction — last-entry paperId match), and that reset intentionally keeps the archive (the comment must survive review).
- CSV export was considered and dropped: JSON keeps titles with commas un-escaped and the audience (economists) can `jsonlite::fromJSON` / `pd.read_json` it trivially.
