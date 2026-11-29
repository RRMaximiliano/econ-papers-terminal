"use client";

import { safeGetItem, safeSetItem } from "@/lib/safe-storage";

import { ArrowUp, ArrowUpRight, Check, Download, RotateCcw, Undo2, X } from "@/components/icons";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { loadList, loadAbstracts } from "@/lib/client-data";
import type { PaperGameItem as Paper, PaperField } from "@/lib/catalog-meta";
import { fields, paperAbstractDisplay } from "@/lib/catalog-meta";
import { LoadError } from "./load-error";
import { ReasonChip, SourceChip } from "./chips";
import { removeSavedPaperId, savePaperId, useSavedPapers } from "./save-button";

type SwipeField = PaperField | "All";
type Action = "save" | "skip";
type SwipeDirection = Action | "details" | null;
type DragStart = { x: number; y: number };
type ReviewRecord = { paperId: string; action: Action };
type VelocitySample = { x: number; t: number };

const dragThreshold = 88;
const mobileDragThreshold = 72;
const detailsDragThreshold = 96;
const flickVelocityThreshold = 0.55;
const maxDrag = 220;
const maxUpwardDrag = 160;
const mobileEdgeGuard = 24;
const exitDistance = 720;
const exitDuration = 240;
const seenStorageKey = "econ-papers-terminal:swipe-seen";
const seenStorageLimit = 5000;

function shufflePapers(papers: Paper[]) {
  const shuffled = [...papers];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}

function parseSeen(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [] as string[];
  }
}

function readSeenSnapshot() {
  if (typeof window === "undefined") {
    return "[]";
  }

  return safeGetItem(seenStorageKey) ?? "[]";
}

function subscribeSeen(callback: () => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  window.addEventListener("storage", callback);
  window.addEventListener("swipe-seen-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("swipe-seen-change", callback);
  };
}

function writeSeenIds(ids: string[]) {
  safeSetItem(seenStorageKey, JSON.stringify(ids.slice(-seenStorageLimit)));
  window.dispatchEvent(new Event("swipe-seen-change"));
}

function addSeenId(paperId: string) {
  writeSeenIds([...parseSeen(readSeenSnapshot()), paperId]);
}

function removeSeenId(paperId: string) {
  writeSeenIds(parseSeen(readSeenSnapshot()).filter((id) => id !== paperId));
}

function clearSeenIds() {
  writeSeenIds([]);
}

const historyStorageKey = "econ-papers-terminal:swipe-history";
const historyStorageLimit = 2000;

type StoredReview = { paperId: string; action: Action; at: string };

function parseStoredHistory(value: string): StoredReview[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter(
          (entry): entry is StoredReview =>
            typeof entry?.paperId === "string" &&
            (entry.action === "save" || entry.action === "skip") &&
            typeof entry.at === "string",
        )
      : [];
  } catch {
    return [];
  }
}

function readHistorySnapshot() {
  if (typeof window === "undefined") {
    return "[]";
  }

  return safeGetItem(historyStorageKey) ?? "[]";
}

function writeStoredHistory(entries: StoredReview[]) {
  safeSetItem(
    historyStorageKey,
    JSON.stringify(entries.slice(-historyStorageLimit)),
  );
  window.dispatchEvent(new Event("swipe-history-change"));
}

function appendStoredReview(paperId: string, action: Action) {
  writeStoredHistory([
    ...parseStoredHistory(readHistorySnapshot()),
    { paperId, action, at: new Date().toISOString() },
  ]);
}

function removeLastStoredReview(paperId: string) {
  const entries = parseStoredHistory(readHistorySnapshot());
  const last = entries.at(-1);
  writeStoredHistory(last && last.paperId === paperId ? entries.slice(0, -1) : entries);
}

const mobileMediaQuery = "(max-width: 639px)";

function subscribeMobileViewport(callback: () => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const query = window.matchMedia(mobileMediaQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function readMobileViewport() {
  return typeof window !== "undefined" && window.matchMedia(mobileMediaQuery).matches;
}

function computeFlickVelocity(samples: VelocitySample[]) {
  const last = samples.at(-1);
  if (!last) {
    return 0;
  }

  const reference = samples.find((sample) => last.t - sample.t <= 120) ?? samples[0];
  const elapsed = last.t - reference.t;
  return elapsed > 0 ? (last.x - reference.x) / elapsed : 0;
}

function vibrate(pattern: number | number[]) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(pattern);
  }
}

function isInteractiveSwipeTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return false;
  }

  const interactive = target.closest("a,button,input,select,textarea,[data-swipe-ignore]");
  // Elements marked data-swipe-allow opt back into the swipe gesture (e.g. the
  // tappable abstract on feed cards).
  return Boolean(interactive) && !interactive?.hasAttribute("data-swipe-allow");
}

export function PaperSwipeGame() {
  const savedIds = useSavedPapers();
  const seenSnapshot = useSyncExternalStore(subscribeSeen, readSeenSnapshot, () => "[]");
  const reviewedIds = useMemo(() => parseSeen(seenSnapshot), [seenSnapshot]);
  const [initialPapers, setInitialPapers] = useState<Paper[]>([]);
  const [paperStatus, setPaperStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [paperOrder, setPaperOrder] = useState<Paper[]>([]);
  const [field, setField] = useState<SwipeField>("All");
  const [dragStart, setDragStart] = useState<DragStart | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [exitAction, setExitAction] = useState<Action | null>(null);
  const [lastAction, setLastAction] = useState<Action | null>(null);
  const [reviewHistory, setReviewHistory] = useState<ReviewRecord[]>([]);
  const [detailsPaper, setDetailsPaper] = useState<Paper | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [restoreAction, setRestoreAction] = useState<Action | null>(null);
  const [rotateSign, setRotateSign] = useState(1);
  const isMobile = useSyncExternalStore(subscribeMobileViewport, readMobileViewport, () => false);
  const [feedVisibleCount, setFeedVisibleCount] = useState(12);
  const [feedExit, setFeedExit] = useState<{ id: string; action: Action } | null>(null);
  const [scrollTarget, setScrollTarget] = useState<{ id: string } | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadPapers() {
      try {
        const [list, abstracts] = await Promise.all([loadList(), loadAbstracts()]);
        const nextPapers: Paper[] = list.map(paper => ({ ...paper, abstract: abstracts[paper.id] ?? "" }));
        if (!ignore) {
          setInitialPapers(nextPapers);
          setPaperOrder(shufflePapers(nextPapers));
          setPaperStatus("ready");
        }
      } catch {
        if (!ignore) setPaperStatus("error");
      }
    }
    void loadPapers();
    return () => {
      ignore = true;
    };
  }, [loadAttempt]);

  const velocitySamples = useRef<VelocitySample[]>([]);
  const feedRef = useRef<HTMLDivElement | null>(null);

  const fieldPapers = useMemo(() => {
    if (field === "All") {
      return paperOrder;
    }
    return paperOrder.filter((paper) => paper.fields.includes(field));
  }, [field, paperOrder]);

  const reviewedSet = useMemo(() => new Set(reviewedIds), [reviewedIds]);
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const papersById = useMemo(
    () => new Map(initialPapers.map((paper) => [paper.id, paper])),
    [initialPapers],
  );
  const queue = fieldPapers.filter((paper) => !reviewedSet.has(paper.id) && !savedSet.has(paper.id));
  const currentPaper = queue[0] ?? null;
  const nextPaper = queue[1] ?? null;
  const thirdPaper = queue[2] ?? null;
  const lastReview = reviewHistory.at(-1) ?? null;

  const fieldTotal = fieldPapers.length;
  const fieldDone = fieldTotal - queue.length;
  const fieldSeen = useMemo(
    () => fieldPapers.filter((paper) => reviewedSet.has(paper.id)).length,
    [fieldPapers, reviewedSet],
  );
  const sessionSaves = reviewHistory.filter((record) => record.action === "save").length;
  const sessionSkips = reviewHistory.length - sessionSaves;

  function clearDragState() {
    setDrag({ x: 0, y: 0 });
    setDragStart(null);
    setExitAction(null);
    velocitySamples.current = [];
  }

  function resetFeedView() {
    setFeedVisibleCount(12);
    setFeedExit(null);
    setScrollTarget(null);
    feedRef.current?.scrollTo({ top: 0 });
  }

  function selectField(nextField: SwipeField) {
    setField(nextField);
    setPaperOrder(shufflePapers(initialPapers));
    setDetailsPaper(null);
    setRestoreAction(null);
    clearDragState();
    resetFeedView();
  }

  function decide(paper: Paper, action: Action) {
    if (reviewedSet.has(paper.id)) {
      return;
    }

    if (action === "save") {
      savePaperId(paper.id);
    }

    setAnnouncement(`${action === "save" ? "Saved" : "Skipped"}: ${paper.title}`);
    setLastAction(action);
    setReviewHistory((history) => [...history, { paperId: paper.id, action }]);
    addSeenId(paper.id);
    appendStoredReview(paper.id, action);
  }

  function advance(action: Action) {
    if (!currentPaper || exitAction) {
      return;
    }

    const advancedPaper = currentPaper;
    vibrate(action === "save" ? 14 : 8);
    setExitAction(action);
    setRestoreAction(null);
    setDragStart(null);
    setDetailsPaper(null);
    velocitySamples.current = [];

    window.setTimeout(() => {
      decide(advancedPaper, action);
      setDrag({ x: 0, y: 0 });
      setExitAction(null);
    }, exitDuration);
  }

  const feedQueue = queue.slice(
    0,
    scrollTarget
      ? Math.max(feedVisibleCount, queue.findIndex((paper) => paper.id === scrollTarget.id) + 3)
      : feedVisibleCount,
  );
  // The snapped-in-view card is derived from scroll position at action time
  // rather than tracked in state, so it can never go stale.
  function getFeedActivePaper() {
    const el = feedRef.current;
    if (!el || queue.length === 0) {
      return queue[0] ?? null;
    }

    const index = Math.round(el.scrollTop / Math.max(1, el.clientHeight));
    return queue[Math.min(Math.max(0, index), queue.length - 1)] ?? null;
  }

  function feedAdvance(action: Action) {
    const paper = getFeedActivePaper();
    if (!paper || feedExit) {
      return;
    }
    vibrate(action === "save" ? 14 : 8);
    setDetailsPaper(null);
    setFeedExit({ id: paper.id, action });
    window.setTimeout(() => {
      decide(paper, action);
      setFeedExit(null);
    }, exitDuration);
  }

  function act(action: Action) {
    if (isMobile) {
      feedAdvance(action);
    } else {
      advance(action);
    }
  }

  function onFeedScroll(event: React.UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    if (el.scrollTop + el.clientHeight * 3 > el.scrollHeight) {
      setFeedVisibleCount((count) =>
        count < queue.length ? Math.min(count + 12, queue.length) : count,
      );
    }
  }

  useEffect(() => {
    if (!scrollTarget || !feedRef.current) {
      return;
    }

    feedRef.current
      .querySelector(`[data-paper-id="${CSS.escape(scrollTarget.id)}"]`)
      ?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [scrollTarget]);

  function resetQueue() {
    // Persisted swipe history is an append-only archive; resetting the queue does not erase it.
    setPaperOrder(shufflePapers(initialPapers));
    clearSeenIds();
    setReviewHistory([]);
    setLastAction(null);
    setDetailsPaper(null);
    setAnnouncement("Queue reset");
    clearDragState();
    resetFeedView();
  }

  function undoLastAction() {
    if (!lastReview || exitAction) {
      return;
    }

    if (lastReview.action === "save") {
      removeSavedPaperId(lastReview.paperId);
    }

    removeSeenId(lastReview.paperId);
    removeLastStoredReview(lastReview.paperId);
    setReviewHistory((history) => history.slice(0, -1));
    setLastAction(reviewHistory.at(-2)?.action ?? null);
    setAnnouncement("Undid last action");
    setDetailsPaper(null);
    setDrag({ x: 0, y: 0 });
    setDragStart(null);
    setExitAction(null);
    velocitySamples.current = [];

    // The restored card flies back in from the side it exited toward; in the
    // mobile feed it instead scrolls back into view.
    setRestoreAction(lastReview.action);
    if (isMobile) {
      setScrollTarget({ id: lastReview.paperId });
    }
  }

  function openDetails(paper: Paper) {
    vibrate(6);
    setDetailsPaper(paper);
    setDrag({ x: 0, y: 0 });
    setDragStart(null);
    velocitySamples.current = [];
  }

  function onPointerDown(event: React.PointerEvent<HTMLElement>) {
    if (!currentPaper || exitAction || isInteractiveSwipeTarget(event.target)) {
      return;
    }

    const isMobileViewport = window.matchMedia("(max-width: 639px)").matches;
    if (
      isMobileViewport &&
      (event.clientX < mobileEdgeGuard || event.clientX > window.innerWidth - mobileEdgeGuard)
    ) {
      return;
    }

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is an enhancement; the gesture still works without it.
    }

    const rect = event.currentTarget.getBoundingClientRect();
    setRotateSign(event.clientY > rect.top + rect.height / 2 ? -1 : 1);
    velocitySamples.current = [{ x: event.clientX, t: event.timeStamp }];
    setDragStart({ x: event.clientX, y: event.clientY });
  }

  function onPointerMove(event: React.PointerEvent<HTMLElement>) {
    if (!dragStart || exitAction) {
      return;
    }

    const nextX = Math.max(-maxDrag, Math.min(maxDrag, event.clientX - dragStart.x));
    const nextY = Math.max(-maxUpwardDrag, Math.min(48, event.clientY - dragStart.y));

    if (Math.abs(nextX) > 4) {
      event.preventDefault();
    }

    velocitySamples.current = [
      ...velocitySamples.current.slice(-5),
      { x: event.clientX, t: event.timeStamp },
    ];
    setDrag({ x: nextX, y: nextY });
  }

  function onPointerUp() {
    if (exitAction) {
      return;
    }

    const threshold = window.matchMedia("(max-width: 639px)").matches
      ? mobileDragThreshold
      : dragThreshold;
    const velocity = computeFlickVelocity(velocitySamples.current);
    const flicked =
      Math.abs(velocity) > flickVelocityThreshold &&
      Math.sign(velocity) === Math.sign(drag.x) &&
      Math.abs(drag.x) > 24;

    if (drag.x > threshold || (flicked && drag.x > 0)) {
      advance("save");
      return;
    }

    if (drag.x < -threshold || (flicked && drag.x < 0)) {
      advance("skip");
      return;
    }

    if (drag.y < -detailsDragThreshold && Math.abs(drag.x) < 64 && currentPaper) {
      openDetails(currentPaper);
      return;
    }

    setDrag({ x: 0, y: 0 });
    setDragStart(null);
    velocitySamples.current = [];
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest("input,textarea,select,[contenteditable='true']")
      ) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) {
        return;
      }

      if (event.key === "Escape" && detailsPaper) {
        event.preventDefault();
        setDetailsPaper(null);
        return;
      }

      if (event.key === "ArrowRight" || event.key.toLowerCase() === "s") {
        event.preventDefault();
        act("save");
      }

      if (event.key === "ArrowLeft" || event.key.toLowerCase() === "x") {
        event.preventDefault();
        act("skip");
      }

      if (event.key === "ArrowUp" || event.key.toLowerCase() === "i") {
        event.preventDefault();
        const focusPaper = isMobile ? getFeedActivePaper() : currentPaper;
        if (detailsPaper) {
          setDetailsPaper(null);
        } else if (focusPaper) {
          setDetailsPaper(focusPaper);
        }
      }

      if (event.key.toLowerCase() === "u" || event.key === "Backspace") {
        event.preventDefault();
        undoLastAction();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const activeX =
    exitAction === "save" ? exitDistance : exitAction === "skip" ? -exitDistance : drag.x;
  const activeY = exitAction ? drag.y - 60 : drag.y;
  const swipeProgress = Math.min(1, Math.abs(activeX) / dragThreshold);
  const detailsProgress = Math.min(1, Math.max(0, -drag.y) / detailsDragThreshold);
  const dragDirection: SwipeDirection =
    activeX > 28
      ? "save"
      : activeX < -28
        ? "skip"
        : drag.y < -40 && !exitAction
          ? "details"
          : null;
  const cardTransform = `translate3d(${activeX}px, ${activeY}px, 0) rotate(${
    (activeX / 22) * rotateSign
  }deg)`;
  const nextCardTransform = `translateY(${10 - swipeProgress * 8}px) scale(${
    0.965 + swipeProgress * 0.025
  })`;
  const thirdCardTransform = `translateY(${20 - swipeProgress * 10}px) scale(${
    0.93 + swipeProgress * 0.03
  })`;
  const cardEnterClass =
    restoreAction === "save"
      ? "swipe-restore-right"
      : restoreAction === "skip"
        ? "swipe-restore-left"
        : "swipe-card-enter";

  if (paperStatus === "error") {
    return <LoadError retry={() => { setPaperStatus("loading"); setLoadAttempt((value) => value + 1); }} />;
  }

  if (paperStatus === "loading") {
    return (
      <div className="px-4 py-6 sm:px-6 sm:py-8">
        <div className="mx-auto max-w-[540px] overflow-hidden rounded-[20px] border border-[color:var(--border)] bg-[color:var(--bg-elevated)] p-5 shadow-[var(--shadow-pop)] sm:rounded-lg">
          <div className="h-3 w-16 animate-pulse rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-3 h-5 w-3/4 animate-pulse rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-4 h-3 w-full animate-pulse rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-2 h-3 w-4/6 animate-pulse rounded bg-[color:var(--chip-default-bg)]" />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div aria-live="polite" role="status" className="sr-only">
        {announcement}
      </div>

      <header className="hidden border-b border-[color:var(--border)] px-4 py-2.5 sm:block sm:px-6 sm:py-5">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)] sm:text-[11px]">
              Review queue
            </div>
            <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-[color:var(--fg)] sm:mt-3 sm:text-[34px]">
              Paper Swipe
            </h1>
            <p className="mt-1.5 max-w-3xl text-[12.5px] leading-5 text-[color:var(--fg-muted)] sm:mt-3 sm:text-[13px] sm:leading-6">
              Browse recent economics papers one card at a time. Save the ones worth returning to;
              skip the rest. Your progress sticks around between visits.
            </p>
          </div>

          <div className="hidden grid-cols-3 overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--border)] font-mono shadow-[var(--shadow-sm)] sm:grid lg:min-w-[300px]">
            <Metric value={queue.length.toString()} label="remaining" />
            <Metric value={fieldSeen.toString()} label="seen" />
            <Metric value={savedIds.length.toString()} label="saved" />
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] shadow-[var(--shadow-sm)] sm:mt-5">
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-2 border-b border-[color:var(--border)] px-3 py-1 sm:min-h-10 sm:py-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Field filter
            </span>
            <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)] sm:hidden">
              {queue.length} left · {savedIds.length} saved
            </span>
            <button
              type="button"
              onClick={resetQueue}
              className="hidden h-6 items-center gap-1 rounded-md border border-[color:var(--border)] px-2 text-[11.5px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] sm:inline-flex"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
          <div className="-mx-px flex gap-1.5 overflow-x-auto px-3 py-2 sm:flex-wrap sm:overflow-visible sm:py-2.5">
            {(["All", ...fields] as SwipeField[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => selectField(option)}
                className={`h-7 shrink-0 rounded-md border px-3 text-[12px] font-medium transition sm:px-2.5 ${
                  field === option
                    ? "border-[color:var(--fg)] bg-[color:var(--fg)] text-[color:var(--fg-on-fill)]"
                    : "border-[color:var(--border)] bg-[color:var(--chip-default-bg)] text-[color:var(--chip-default-fg)] hover:border-[color:var(--border-strong)] hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                }`}
              >
                {option}
              </button>
            ))}
          </div>
          <SwipeProgressBar done={fieldDone} total={fieldTotal} />
        </div>
      </header>

      <section className="px-0 py-0 sm:px-6 sm:py-5">
        <div className="mx-auto grid max-w-[1040px] gap-2 lg:grid-cols-[minmax(0,540px)_minmax(280px,1fr)] lg:items-start lg:gap-5">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-3 pb-1.5 pt-2 sm:hidden">
            {(["All", ...fields] as SwipeField[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => selectField(option)}
                className={`h-7 shrink-0 rounded-full border px-3 text-[12px] font-medium transition ${
                  field === option
                    ? "border-[color:var(--fg)] bg-[color:var(--fg)] text-[color:var(--fg-on-fill)]"
                    : "border-[color:var(--border)] bg-[color:var(--chip-default-bg)] text-[color:var(--chip-default-fg)]"
                }`}
              >
                {option}
              </button>
            ))}
            <span className="ml-auto shrink-0 pl-2 font-mono text-[10.5px] tabular-nums text-[color:var(--fg-faint)]">
              {queue.length} left
            </span>
          </div>

          <div className="grid gap-2 sm:gap-3 lg:gap-4">
            {isMobile ? (
              <div
                ref={feedRef}
                onScroll={onFeedScroll}
                className="swipe-feed mx-3 h-[calc(100dvh-178px)] min-h-[420px] snap-y snap-mandatory overflow-y-auto overscroll-contain"
              >
                {feedQueue.map((paper, index) => (
                  <FeedCard
                    key={paper.id}
                    paper={paper}
                    position={index + 1}
                    total={queue.length}
                    forcedExit={feedExit?.id === paper.id ? feedExit.action : null}
                    onDecide={decide}
                    onOpenDetails={(target) => setDetailsPaper(target)}
                  />
                ))}
                {queue.length === 0 ? (
                  <div className="h-full snap-start py-1.5">
                    <QueueClearedCard saves={sessionSaves} skips={sessionSkips} onReset={resetQueue} />
                  </div>
                ) : null}
              </div>
            ) : (
            <div className="relative mx-3 h-[calc(100dvh-360px)] min-h-[360px] overflow-hidden rounded-[20px] sm:mx-0 sm:h-[540px] sm:min-h-0 sm:overflow-visible sm:rounded-none lg:h-[440px]">
              <SwipeGlow
                action={dragDirection === "details" ? null : dragDirection}
                progress={swipeProgress}
              />
              {thirdPaper ? (
                <PaperGameCard
                  paper={thirdPaper}
                  ghost
                  style={{ transform: thirdCardTransform, opacity: 0.45 }}
                />
              ) : null}
              {nextPaper ? (
                <PaperGameCard paper={nextPaper} ghost style={{ transform: nextCardTransform }} />
              ) : null}

              {currentPaper ? (
                <article
                  key={currentPaper.id}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  className={`absolute inset-0 cursor-grab select-none overflow-hidden rounded-[20px] border border-[color:var(--border)] bg-[color:var(--bg-elevated)] p-4 shadow-[var(--shadow-pop)] will-change-transform active:cursor-grabbing sm:rounded-lg sm:p-5 ${cardEnterClass}`}
                  style={{
                    transform: cardTransform,
                    opacity: exitAction ? 0 : 1,
                    transition: exitAction
                      ? `transform ${exitDuration}ms cubic-bezier(.3,0,.7,.4), opacity ${exitDuration}ms ease-in`
                      : dragStart === null
                        ? "transform 340ms cubic-bezier(.18,.89,.32,1.2)"
                        : "none",
                    touchAction: "none",
                    overscrollBehavior: "contain",
                  }}
                >
                  <SwipeDecisionOverlay
                    action={dragDirection === "details" ? null : dragDirection}
                    progress={swipeProgress}
                  />
                  <SwipeStamp
                    action={dragDirection === "details" ? null : dragDirection}
                    progress={swipeProgress}
                  />
                  <DetailsPullHint active={dragDirection === "details"} progress={detailsProgress} />
                  <PaperGameCard paper={currentPaper} onOpenDetails={() => setDetailsPaper(currentPaper)} />
                </article>
              ) : (
                <QueueClearedCard
                  saves={sessionSaves}
                  skips={sessionSkips}
                  onReset={resetQueue}
                />
              )}
            </div>
            )}

            <ActionBar
              currentPaper={isMobile ? queue[0] ?? null : currentPaper}
              canUndo={Boolean(lastReview)}
              onSkip={() => act("skip")}
              onSave={() => act("save")}
              onUndo={undoLastAction}
              onReset={resetQueue}
            />

            {lastAction ? (
              <div className="hidden text-center font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)] sm:block lg:hidden">
                Last action: {lastAction === "save" ? "saved" : "skipped"}
              </div>
            ) : null}
          </div>

          <SessionPanel
            history={reviewHistory}
            papersById={papersById}
            saves={sessionSaves}
            skips={sessionSkips}
            onUndo={undoLastAction}
            onOpenDetails={(paper) => setDetailsPaper(paper)}
          />
        </div>
      </section>

      <DetailsSheet paper={detailsPaper} onClose={() => setDetailsPaper(null)} />
    </div>
  );
}

function SwipeProgressBar({ done, total }: { done: number; total: number }) {
  const ratio = total > 0 ? Math.min(1, done / total) : 0;

  return (
    <div className="flex items-center gap-2 border-t border-[color:var(--border)] px-3 py-1.5">
      <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--border)]">
        <div
          className="h-full rounded-full bg-[color:var(--fg)] transition-[width] duration-300"
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <span className="shrink-0 font-mono text-[10px] tabular-nums text-[color:var(--fg-faint)]">
        {done}/{total}
      </span>
    </div>
  );
}

function QueueClearedCard({
  saves,
  skips,
  onReset,
}: {
  saves: number;
  skips: number;
  onReset: () => void;
}) {
  return (
    <div className="grid h-full place-items-center rounded-[20px] border border-[color:var(--border)] bg-[color:var(--bg-soft)] px-6 text-center sm:rounded-lg">
      <div className="max-w-sm">
        <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
          Queue cleared
        </div>
        <h2 className="mt-2 text-[20px] font-semibold text-[color:var(--fg)]">
          No more papers in this field.
        </h2>
        <p className="mt-2 text-[13px] leading-6 text-[color:var(--fg-muted)]">
          {saves + skips > 0
            ? `This session: ${saves} saved, ${skips} skipped.`
            : "Reset the queue or choose a different field to keep reviewing."}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[color:var(--border)] px-3 text-[12.5px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset queue
          </button>
          <Link
            href="/saved"
            className="inline-flex h-9 items-center gap-2 rounded-md bg-[color:var(--fg)] px-3 text-[12.5px] font-semibold text-[color:var(--fg-on-fill)] transition hover:opacity-90"
          >
            View saved papers
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-[color:var(--bg)] px-3 py-2.5 sm:py-3">
      <div className="text-[16px] font-semibold leading-none tabular-nums text-[color:var(--fg)] sm:text-[18px]">
        {value}
      </div>
      <div className="mt-1 text-[10.5px] text-[color:var(--fg-faint)]">{label}</div>
    </div>
  );
}

function ActionBar({
  currentPaper,
  canUndo,
  onSkip,
  onSave,
  onUndo,
  onReset,
}: {
  currentPaper: Paper | null;
  canUndo: boolean;
  onSkip: () => void;
  onSave: () => void;
  onUndo: () => void;
  onReset: () => void;
}) {
  return (
    <div className="sticky bottom-0 z-10 grid grid-cols-[1fr_auto_1fr] gap-2 border-t border-[color:var(--border)] bg-[color:var(--bg-translucent)] px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2 shadow-[var(--shadow-pop)] backdrop-blur sm:static sm:grid-cols-[1fr_auto_1fr] sm:rounded-lg sm:border sm:bg-[color:var(--bg)] sm:p-1.5 sm:shadow-[var(--shadow-sm)]">
      <button
        type="button"
        onClick={onSkip}
        disabled={!currentPaper}
        title="Skip"
        className="inline-flex h-12 items-center justify-center gap-2 rounded-[14px] border border-[color:var(--border)] bg-[color:var(--bg)] text-[13px] font-semibold text-[color:var(--fg-muted)] transition active:scale-[0.96] hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] disabled:cursor-not-allowed disabled:opacity-45 sm:h-11 sm:rounded-md sm:border-0 sm:bg-transparent"
      >
        <X className="h-5 w-5 sm:h-4 sm:w-4" />
        Skip
      </button>
      <button
        type="button"
        onClick={canUndo ? onUndo : onReset}
        disabled={!canUndo && !currentPaper}
        className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--fg-muted)] shadow-[var(--shadow-sm)] transition active:scale-[0.92] hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] disabled:cursor-not-allowed disabled:opacity-45"
        aria-label={canUndo ? "Undo last paper swipe" : "Reset paper swipe queue"}
        title={canUndo ? "Undo last action" : "Reset"}
      >
        {canUndo ? <Undo2 className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={!currentPaper}
        title="Save"
        className="inline-flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[color:var(--fg)] text-[13px] font-semibold text-[color:var(--fg-on-fill)] transition active:scale-[0.96] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 sm:h-11 sm:rounded-md"
      >
        <Check className="h-5 w-5 sm:h-4 sm:w-4" />
        Save
      </button>
    </div>
  );
}

function PaperDetailsPanel({ paper, className = "" }: { paper: Paper | null; className?: string }) {
  if (!paper) {
    return (
      <aside
        className={`rounded-lg border border-[color:var(--border)] bg-[color:var(--bg-soft)] p-4 ${className}`}
      >
        <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
          Paper details
        </div>
        <p className="mt-3 text-[13px] leading-6 text-[color:var(--fg-muted)]">
          Choose a field or reset the queue to continue reviewing papers.
        </p>
      </aside>
    );
  }

  const primaryVersion = paper.versions[0];
  const body = paperAbstractDisplay(paper);

  return (
    <aside
      className={`sticky top-14 max-h-[calc(100dvh-72px)] overflow-y-auto rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-4 shadow-[var(--shadow-sm)] ${className}`}
      data-swipe-ignore="true"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceChip source={primaryVersion.source} />
        <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{paper.date}</span>
      </div>
      <h2 className="mt-3 text-[18px] font-semibold leading-snug text-[color:var(--fg)]">
        {paper.title}
      </h2>
      <p className="mt-2 text-[12.5px] leading-5 text-[color:var(--fg-muted)]">
        {paper.authors.join(", ")}
      </p>

      <div className="mt-4 grid gap-3">
        <DetailGroup label="Fields" values={paper.fields} />
        <DetailGroup label="Methods" values={paper.methods} />
        <DetailGroup label="Datasets" values={paper.datasets} />
        <DetailGroup label="JEL" values={paper.jelCodes} />
      </div>

      <section className="mt-4 rounded-md border border-[color:var(--border)] bg-[color:var(--bg-soft)]">
        <div className="border-b border-[color:var(--border)] px-3 py-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
          {body.label}
        </div>
        <p className="px-3 py-3 text-[13px] leading-6 text-[color:var(--fg)]">{body.text}</p>
      </section>

      <section className="mt-4">
        <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
          Source links
        </div>
        <div className="mt-2 grid gap-2">
          {paper.versions.map((version) => (
            <a
              key={`${version.source}-${version.url}`}
              href={version.url}
              target="_blank"
              rel="noreferrer"
              className="flex min-w-0 items-center justify-between gap-2 rounded-md border border-[color:var(--border)] px-3 py-2 text-[12px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
            >
              <span className="min-w-0 truncate">{version.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
            </a>
          ))}
          <Link
            href={`/papers/${encodeURIComponent(paper.id)}`}
            className="flex items-center justify-between gap-2 rounded-md border border-[color:var(--border)] px-3 py-2 text-[12px] font-semibold text-[color:var(--fg)] transition hover:bg-[color:var(--bg-hover)]"
          >
            Full paper page
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </aside>
  );
}

function SessionPanel({
  history,
  papersById,
  saves,
  skips,
  onUndo,
  onOpenDetails,
}: {
  history: ReviewRecord[];
  papersById: Map<string, Paper>;
  saves: number;
  skips: number;
  onUndo: () => void;
  onOpenDetails: (paper: Paper) => void;
}) {
  const recent = history
    .slice(-6)
    .reverse()
    .flatMap((record) => {
      const paper = papersById.get(record.paperId);
      return paper ? [{ record, paper }] : [];
    });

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
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), reviews: rows }, null, 2)],
      { type: "application/json" },
    );
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = "swipe-history.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(href), 0);
  }

  return (
    <aside
      className="sticky top-14 hidden max-h-[calc(100dvh-72px)] overflow-y-auto rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-4 shadow-[var(--shadow-sm)] lg:block"
      data-swipe-ignore="true"
    >
      <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
        This session
      </div>

      <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[color:var(--border)] bg-[color:var(--border)]">
        <div className="bg-[color:var(--bg)] px-3 py-2.5">
          <div className="text-[18px] font-semibold leading-none tabular-nums text-[color:var(--chip-green-fg)]">
            {saves}
          </div>
          <div className="mt-1 text-[10.5px] text-[color:var(--fg-faint)]">saved</div>
        </div>
        <div className="bg-[color:var(--bg)] px-3 py-2.5">
          <div className="text-[18px] font-semibold leading-none tabular-nums text-[color:var(--fg-muted)]">
            {skips}
          </div>
          <div className="mt-1 text-[10.5px] text-[color:var(--fg-faint)]">skipped</div>
        </div>
      </div>

      <section className="mt-4">
        <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
          Recent decisions
        </div>
        {recent.length === 0 ? (
          <p className="mt-2 text-[12.5px] leading-5 text-[color:var(--fg-muted)]">
            Swipe your first card — your decisions show up here so you can undo with confidence.
          </p>
        ) : (
          <div className="-mx-1.5 mt-2 grid gap-0.5">
            {recent.map(({ record, paper }, index) => (
              <div
                key={record.paperId}
                className="group flex items-center gap-2 rounded-md px-1.5 py-1.5 transition hover:bg-[color:var(--bg-hover)]"
              >
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                    record.action === "save"
                      ? "bg-[color:var(--chip-green-bg)] text-[color:var(--chip-green-fg)]"
                      : "bg-[color:var(--chip-red-bg)] text-[color:var(--chip-red-fg)]"
                  }`}
                >
                  {record.action === "save" ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <X className="h-3 w-3" />
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenDetails(paper)}
                  title={paper.title}
                  className="min-w-0 flex-1 truncate text-left text-[12px] leading-5 text-[color:var(--fg-muted)] transition hover:text-[color:var(--fg)]"
                >
                  {paper.title}
                </button>
                {index === 0 ? (
                  <button
                    type="button"
                    onClick={onUndo}
                    aria-label="Undo this decision"
                    title="Undo (U)"
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[color:var(--fg-faint)] opacity-0 transition hover:bg-[color:var(--bg-active)] hover:text-[color:var(--fg)] group-hover:opacity-100"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-4 rounded-md border border-[color:var(--border)] bg-[color:var(--bg-soft)] p-3">
        <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
          Keyboard
        </div>
        <div className="mt-2 grid gap-1.5 text-[12px] leading-5 text-[color:var(--fg-muted)]">
          <KeyboardHint keys="→ or S" label="Save paper" />
          <KeyboardHint keys="← or X" label="Skip paper" />
          <KeyboardHint keys="↑ or I" label="Toggle details" />
          <KeyboardHint keys="Esc" label="Close details" />
          <KeyboardHint keys="U" label="Undo last action" />
        </div>
      </section>

      <div className="mt-4">
        <button
          type="button"
          onClick={exportHistory}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[color:var(--border)] px-2.5 text-[12px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
        >
          <Download className="h-3.5 w-3.5" />
          Export history
        </button>
      </div>
    </aside>
  );
}

function KeyboardHint({ keys, label }: { keys: string; label: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <kbd className="rounded border border-[color:var(--border)] bg-[color:var(--bg)] px-1.5 py-0.5 font-mono text-[10.5px] text-[color:var(--fg-faint)]">
        {keys}
      </kbd>
    </div>
  );
}

function DetailGroup({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) {
    return null;
  }

  return (
    <div>
      <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
        {label}
      </div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {values.map((value) => (
          <ReasonChip key={`${label}-${value}`}>{value}</ReasonChip>
        ))}
      </div>
    </div>
  );
}

function DetailsSheet({
  paper,
  onClose,
}: {
  paper: Paper | null;
  onClose: () => void;
}) {
  const [sheetDragY, setSheetDragY] = useState(0);
  const [sheetDragging, setSheetDragging] = useState(false);
  const sheetDragStart = useRef<number | null>(null);

  if (!paper) {
    return null;
  }

  function onHandlePointerDown(event: React.PointerEvent<HTMLElement>) {
    sheetDragStart.current = event.clientY;
    setSheetDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is an enhancement; the gesture still works without it.
    }
  }

  function onHandlePointerMove(event: React.PointerEvent<HTMLElement>) {
    if (sheetDragStart.current === null) {
      return;
    }
    setSheetDragY(Math.max(0, event.clientY - sheetDragStart.current));
  }

  function onHandlePointerUp() {
    if (sheetDragStart.current === null) {
      return;
    }
    const shouldClose = sheetDragY > 90;
    sheetDragStart.current = null;
    setSheetDragging(false);
    setSheetDragY(0);
    if (shouldClose) {
      onClose();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-end lg:justify-center lg:px-6">
      <button
        type="button"
        className="swipe-backdrop-in absolute inset-0 cursor-default bg-black/25 backdrop-blur-[1px]"
        aria-label="Close paper details"
        onClick={onClose}
      />
      <div
        className="swipe-sheet-in relative flex max-h-[92dvh] w-full max-w-[680px] flex-col overflow-hidden rounded-t-[22px] border border-[color:var(--border)] bg-[color:var(--bg)] shadow-[var(--shadow-pop)] lg:max-h-[82vh] lg:rounded-2xl"
        style={{
          transform: `translateY(${sheetDragY}px)`,
          transition: sheetDragging ? "none" : "transform 220ms cubic-bezier(.2,.85,.25,1)",
        }}
      >
        <div
          className="border-b border-[color:var(--border)] px-4 pb-3 pt-2"
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          onPointerCancel={onHandlePointerUp}
          style={{ touchAction: "none" }}
        >
          <div className="mx-auto h-1 w-10 cursor-grab rounded-full bg-[color:var(--border-strong)]" />
          <div className="mt-2 flex items-center justify-between">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Paper details
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-md text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
              aria-label="Close paper details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <PaperDetailsPanel
            paper={paper}
            className="static max-h-none overflow-visible border-0 p-0 shadow-none"
          />
        </div>
      </div>
    </div>
  );
}

function PaperGameCard({
  paper,
  ghost = false,
  style,
  onOpenDetails,
}: {
  paper: Paper;
  ghost?: boolean;
  style?: React.CSSProperties;
  onOpenDetails?: () => void;
}) {
  const primaryVersion = paper.versions[0];
  const body = paperAbstractDisplay(paper);

  return (
    <div
      style={style}
      className={
        ghost
          ? "absolute inset-x-4 top-5 h-[calc(100%-18px)] rounded-[20px] border border-[color:var(--border)] bg-[color:var(--bg-soft)] opacity-75 shadow-[var(--shadow-sm)] transition-transform duration-150 sm:inset-x-3 sm:top-4 sm:h-[calc(100%-16px)] sm:rounded-lg"
          : "grid h-full grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-3 sm:gap-4"
      }
    >
      {ghost ? null : (
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <SourceChip source={primaryVersion.source} />
            <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">
              {paper.date}
            </span>
            <span className="truncate font-mono text-[11px] text-[color:var(--fg-faint)]">
              {primaryVersion.label}
            </span>
          </div>

          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Worth saving?
            </div>
            <h2 className="mt-2 line-clamp-4 text-[22px] font-semibold leading-tight tracking-tight text-[color:var(--fg)] sm:line-clamp-none sm:text-[28px]">
              {paper.title}
            </h2>
            <p className="mt-3 line-clamp-2 text-[13px] leading-6 text-[color:var(--fg-muted)] sm:line-clamp-none">
              {paper.authors.join(", ")}
            </p>
          </div>

          <div
            data-swipe-ignore="true"
            className="min-h-0 overflow-hidden rounded-[14px] border border-[color:var(--border)] bg-[color:var(--bg-soft)] sm:rounded-md"
          >
            <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              <div className="border-b border-[color:var(--border)] px-3 py-2">{body.label}</div>
            </div>
            <p
              className="max-h-full overflow-y-auto px-3 py-3 text-[13.5px] leading-7 text-[color:var(--fg)] sm:text-[14px]"
              style={{ touchAction: "pan-y", overscrollBehavior: "contain" }}
            >
              {body.text}
            </p>
          </div>

          <div
            data-swipe-ignore="true"
            className="flex flex-col gap-2 border-t border-[color:var(--divider)] pt-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:pt-3"
          >
            <div className="flex min-w-0 flex-wrap gap-1.5 overflow-hidden sm:max-h-none">
              {paper.reasonChips.slice(0, 4).map((chip) => (
                <ReasonChip key={chip}>{chip}</ReasonChip>
              ))}
            </div>
            <button
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onPointerMove={(event) => event.stopPropagation()}
              onPointerUp={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onOpenDetails?.();
              }}
              className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-2 rounded-md border border-[color:var(--border)] px-3 text-[12px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] lg:hidden"
            >
              Open details
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function FeedCard({
  paper,
  position,
  total,
  forcedExit,
  onDecide,
  onOpenDetails,
}: {
  paper: Paper;
  position: number;
  total: number;
  forcedExit: Action | null;
  onDecide: (paper: Paper, action: Action) => void;
  onOpenDetails: (paper: Paper) => void;
}) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [internalExit, setInternalExit] = useState<Action | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);
  const startRef = useRef<DragStart | null>(null);
  const lockRef = useRef<"horizontal" | "vertical" | null>(null);
  const dragXRef = useRef(0);
  const samplesRef = useRef<VelocitySample[]>([]);
  const swallowClickRef = useRef(false);

  const exit = internalExit ?? forcedExit;
  const primaryVersion = paper.versions[0];
  const body = paperAbstractDisplay(paper);

  // touch-action: pan-y lets the browser claim vertical scrolls, but once the
  // gesture is locked horizontal we must block scrolling ourselves or mobile
  // browsers cancel the drag mid-swipe. Only a non-passive native touchmove
  // listener can preventDefault here; React's synthetic handlers are passive.
  useEffect(() => {
    const el = articleRef.current;
    if (!el) {
      return;
    }

    function blockScrollWhileSwiping(event: TouchEvent) {
      if (lockRef.current === "horizontal") {
        event.preventDefault();
      }
    }

    el.addEventListener("touchmove", blockScrollWhileSwiping, { passive: false });
    return () => el.removeEventListener("touchmove", blockScrollWhileSwiping);
  }, []);

  function startExit(action: Action) {
    if (internalExit || forcedExit) {
      return;
    }

    vibrate(action === "save" ? 14 : 8);
    setInternalExit(action);
    window.setTimeout(() => onDecide(paper, action), exitDuration);
  }

  function resetDrag() {
    startRef.current = null;
    lockRef.current = null;
    dragXRef.current = 0;
    samplesRef.current = [];
    setDragX(0);
    setDragging(false);
  }

  function lockHorizontal(event: React.PointerEvent<HTMLElement>) {
    lockRef.current = "horizontal";
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is an enhancement; the gesture still works without it.
    }
  }

  function onPointerDown(event: React.PointerEvent<HTMLElement>) {
    if (exit || isInteractiveSwipeTarget(event.target)) {
      return;
    }

    startRef.current = { x: event.clientX, y: event.clientY };
    lockRef.current = null;
    dragXRef.current = 0;
    swallowClickRef.current = false;
    samplesRef.current = [{ x: event.clientX, t: event.timeStamp }];
  }

  function onPointerMove(event: React.PointerEvent<HTMLElement>) {
    if (!startRef.current || exit) {
      return;
    }

    const dx = event.clientX - startRef.current.x;
    const dy = event.clientY - startRef.current.y;

    if (Math.abs(dx) + Math.abs(dy) > 10) {
      swallowClickRef.current = true;
    }

    if (!lockRef.current) {
      // Real thumb swipes start a few ambiguous pixels; favor horizontal and
      // only concede to the scroller on a clearly vertical pull.
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
        lockHorizontal(event);
      } else if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.5) {
        lockRef.current = "vertical";
      }
    } else if (
      lockRef.current === "vertical" &&
      Math.abs(dx) > 28 &&
      Math.abs(dx) > Math.abs(dy) * 1.2
    ) {
      // The browser never claimed the gesture (no pointercancel), and the
      // movement turned clearly horizontal — let the swipe win after all.
      lockHorizontal(event);
    }

    if (lockRef.current !== "horizontal") {
      return;
    }

    samplesRef.current = [
      ...samplesRef.current.slice(-5),
      { x: event.clientX, t: event.timeStamp },
    ];
    dragXRef.current = Math.max(-maxDrag, Math.min(maxDrag, dx));
    setDragX(dragXRef.current);
    setDragging(true);
  }

  function onPointerUp() {
    if (exit) {
      return;
    }

    if (lockRef.current === "horizontal") {
      swallowClickRef.current = true;
      const releaseX = dragXRef.current;
      const velocity = computeFlickVelocity(samplesRef.current);
      const flicked =
        Math.abs(velocity) > flickVelocityThreshold &&
        Math.sign(velocity) === Math.sign(releaseX) &&
        Math.abs(releaseX) > 24;

      if (releaseX > mobileDragThreshold || (flicked && releaseX > 0)) {
        startRef.current = null;
        setDragging(false);
        startExit("save");
        return;
      }

      if (releaseX < -mobileDragThreshold || (flicked && releaseX < 0)) {
        startRef.current = null;
        setDragging(false);
        startExit("skip");
        return;
      }
    }

    resetDrag();
  }

  function openDetailsFromTap() {
    if (swallowClickRef.current) {
      swallowClickRef.current = false;
      return;
    }
    onOpenDetails(paper);
  }

  const activeX = exit === "save" ? exitDistance : exit === "skip" ? -exitDistance : dragX;
  const progress = Math.min(1, Math.abs(activeX) / mobileDragThreshold);
  const direction: Action | null = activeX > 28 ? "save" : activeX < -28 ? "skip" : null;

  return (
    <div className="h-full snap-start py-1.5" data-paper-id={paper.id}>
      <article
        ref={articleRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={resetDrag}
        className="swipe-card-enter relative grid h-full select-none grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-3 overflow-hidden rounded-[20px] border border-[color:var(--border)] bg-[color:var(--bg-elevated)] p-4 shadow-[var(--shadow-pop)] will-change-transform"
        style={{
          transform: `translate3d(${activeX}px, 0, 0) rotate(${activeX / 26}deg)`,
          opacity: exit ? 0 : 1,
          transition: dragging
            ? "none"
            : exit
              ? `transform ${exitDuration}ms cubic-bezier(.3,0,.7,.4), opacity ${exitDuration}ms ease-in`
              : "transform 340ms cubic-bezier(.18,.89,.32,1.2)",
          touchAction: "pan-y",
        }}
      >
        <SwipeDecisionOverlay action={direction} progress={progress} />
        <SwipeStamp action={direction} progress={progress} />

        <div className="flex min-w-0 items-center gap-1.5">
          <SourceChip source={primaryVersion.source} />
          <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{paper.date}</span>
          <span className="ml-auto shrink-0 font-mono text-[10.5px] tabular-nums text-[color:var(--fg-faint)]">
            {position} / {total}
          </span>
        </div>

        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
            Worth saving?
          </div>
          <h2 className="mt-2 line-clamp-4 text-[23px] font-semibold leading-tight tracking-tight text-[color:var(--fg)]">
            {paper.title}
          </h2>
          <p className="mt-2 line-clamp-2 text-[12.5px] leading-5 text-[color:var(--fg-muted)]">
            {paper.authors.join(", ")}
          </p>
        </div>

        <button
          type="button"
          onClick={openDetailsFromTap}
          className="relative min-h-0 overflow-hidden rounded-[14px] border border-[color:var(--border)] bg-[color:var(--bg-soft)] text-left"
          aria-label="Open paper details"
          data-swipe-allow="true"
        >
          <div className="border-b border-[color:var(--border)] px-3 py-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
            {body.label}
          </div>
          <p className="max-h-full overflow-hidden px-3 py-3 text-[13.5px] leading-7 text-[color:var(--fg)]">
            {body.text}
          </p>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-14 items-end justify-center bg-gradient-to-t from-[var(--bg-soft)] to-transparent pb-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Tap for details
            </span>
          </div>
        </button>

        <div className="flex min-w-0 flex-wrap gap-1.5 border-t border-[color:var(--divider)] pt-2.5">
          {paper.reasonChips.slice(0, 3).map((chip) => (
            <ReasonChip key={chip}>{chip}</ReasonChip>
          ))}
        </div>
      </article>
    </div>
  );
}

function SwipeDecisionOverlay({ action, progress }: { action: Action | null; progress: number }) {
  if (!action) {
    return null;
  }

  const isSave = action === "save";

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-10 rounded-[inherit] transition-opacity ${
        isSave
          ? "bg-[linear-gradient(90deg,transparent_45%,var(--chip-green-bg))]"
          : "bg-[linear-gradient(270deg,transparent_45%,var(--chip-red-bg))]"
      }`}
      style={{ opacity: Math.min(0.55, progress * 0.55) }}
    >
      <div
        className={`absolute top-1/2 flex -translate-y-1/2 items-center gap-2 rounded-full border px-3 py-2 font-mono text-[12px] uppercase tracking-[0.08em] shadow-[var(--shadow-sm)] ${
          isSave
            ? "right-4 border-[color:var(--chip-green-fg)] bg-[color:var(--bg)] text-[color:var(--chip-green-fg)]"
            : "left-4 border-[color:var(--chip-red-fg)] bg-[color:var(--bg)] text-[color:var(--chip-red-fg)]"
        }`}
      >
        {isSave ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
        {isSave ? "Save" : "Skip"}
      </div>
    </div>
  );
}

function SwipeGlow({ action, progress }: { action: Action | null; progress: number }) {
  if (!action) {
    return null;
  }

  return (
    <div
      className={`pointer-events-none absolute inset-[-10px] rounded-[24px] blur-2xl transition-opacity duration-150 sm:hidden ${
        action === "save" ? "bg-[color:var(--chip-green-bg)]" : "bg-[color:var(--chip-red-bg)]"
      }`}
      style={{ opacity: Math.min(0.72, progress * 0.72) }}
    />
  );
}

function SwipeStamp({ action, progress }: { action: Action | null; progress: number }) {
  if (!action) {
    return null;
  }

  return (
    <div
      className={`swipe-stamp-pop pointer-events-none absolute top-4 z-20 inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] shadow-[var(--shadow-sm)] transition-opacity sm:rounded-md sm:px-2 sm:py-1 ${
        action === "save"
          ? "right-4 border-[color:var(--chip-green-fg)] bg-[color:var(--chip-green-bg)] text-[color:var(--chip-green-fg)]"
          : "left-4 border-[color:var(--chip-red-fg)] bg-[color:var(--chip-red-bg)] text-[color:var(--chip-red-fg)]"
      }`}
      style={
        {
          opacity: Math.min(1, Math.max(0.28, progress)),
          transform: `rotate(${action === "save" ? 8 : -8}deg)`,
          "--stamp-tilt": action === "save" ? "8deg" : "-8deg",
        } as React.CSSProperties
      }
    >
      {action === "save" ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
      {action === "save" ? "Save" : "Skip"}
    </div>
  );
}

function DetailsPullHint({ active, progress }: { active: boolean; progress: number }) {
  if (!active) {
    return null;
  }

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center"
      style={{ opacity: Math.min(1, Math.max(0.35, progress)) }}
    >
      <div
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] shadow-[var(--shadow-sm)] ${
          progress >= 1
            ? "border-[color:var(--fg)] bg-[color:var(--fg)] text-[color:var(--fg-on-fill)]"
            : "border-[color:var(--border-strong)] bg-[color:var(--bg)] text-[color:var(--fg-muted)]"
        }`}
      >
        <ArrowUp className="h-3.5 w-3.5" />
        {progress >= 1 ? "Release for details" : "Pull up for details"}
      </div>
    </div>
  );
}
