"use client";

import { ArrowUpRight, Check, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Paper, PaperField } from "@/lib/catalog";
import { fields, paperAbstractDisplay } from "@/lib/catalog";
import { ReasonChip, SourceChip } from "./chips";
import { savePaperId, useSavedPapers } from "./save-button";

type SwipeField = PaperField | "All";
type Action = "save" | "skip";

const dragThreshold = 88;
const maxDrag = 190;
const exitDistance = 720;
const exitDuration = 180;

function shufflePapers(papers: Paper[]) {
  const shuffled = [...papers];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}

function isInteractiveSwipeTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("a,button,input,select,textarea"));
}

export function PaperSwipeGame({ initialPapers }: { initialPapers: Paper[] }) {
  const savedIds = useSavedPapers();
  const [paperOrder, setPaperOrder] = useState(initialPapers);
  const [field, setField] = useState<SwipeField>("All");
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [exitAction, setExitAction] = useState<Action | null>(null);
  const [lastAction, setLastAction] = useState<Action | null>(null);

  const fieldPapers = useMemo(() => {
    if (field === "All") {
      return paperOrder;
    }
    return paperOrder.filter((paper) => paper.fields.includes(field));
  }, [field, paperOrder]);

  const reviewedSet = useMemo(() => new Set(reviewedIds), [reviewedIds]);
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const queue = fieldPapers.filter((paper) => !reviewedSet.has(paper.id) && !savedSet.has(paper.id));
  const currentPaper = queue[0] ?? null;
  const nextPaper = queue[1] ?? null;

  function selectField(nextField: SwipeField) {
    setField(nextField);
    setPaperOrder(shufflePapers(initialPapers));
    setReviewedIds([]);
    setDrag({ x: 0, y: 0 });
    setDragStart(null);
    setExitAction(null);
    setLastAction(null);
  }

  function advance(action: Action) {
    if (!currentPaper || exitAction) {
      return;
    }

    if (action === "save") {
      savePaperId(currentPaper.id);
    }

    setLastAction(action);
    setExitAction(action);
    setDragStart(null);

    window.setTimeout(() => {
      setReviewedIds((ids) => [...ids, currentPaper.id]);
      setDrag({ x: 0, y: 0 });
      setExitAction(null);
    }, exitDuration);
  }

  function resetQueue() {
    setPaperOrder(shufflePapers(initialPapers));
    setReviewedIds([]);
    setDrag({ x: 0, y: 0 });
    setDragStart(null);
    setExitAction(null);
    setLastAction(null);
  }

  function onPointerDown(event: React.PointerEvent<HTMLElement>) {
    if (!currentPaper || exitAction || isInteractiveSwipeTarget(event.target)) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    setDragStart({ x: event.clientX, y: event.clientY });
  }

  function onPointerMove(event: React.PointerEvent<HTMLElement>) {
    if (!dragStart || exitAction) {
      return;
    }

    const nextX = Math.max(-maxDrag, Math.min(maxDrag, event.clientX - dragStart.x));
    const nextY = Math.max(-48, Math.min(48, event.clientY - dragStart.y));
    setDrag({ x: nextX, y: nextY });
  }

  function onPointerUp() {
    if (exitAction) {
      return;
    }

    if (drag.x > dragThreshold) {
      advance("save");
      return;
    }

    if (drag.x < -dragThreshold) {
      advance("skip");
      return;
    }

    setDrag({ x: 0, y: 0 });
    setDragStart(null);
  }

  const activeX =
    exitAction === "save" ? exitDistance : exitAction === "skip" ? -exitDistance : drag.x;
  const activeY = exitAction ? drag.y - 60 : drag.y;
  const swipeProgress = Math.min(1, Math.abs(activeX) / dragThreshold);
  const dragDirection = activeX > 28 ? "save" : activeX < -28 ? "skip" : null;
  const cardTransform = `translate3d(${activeX}px, ${activeY}px, 0) rotate(${activeX / 20}deg)`;
  const nextCardTransform = `translateY(${10 - swipeProgress * 8}px) scale(${
    0.965 + swipeProgress * 0.025
  })`;

  return (
    <div>
      <header className="border-b border-[color:var(--border)] px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Review queue
            </div>
            <h1 className="mt-2 text-[25px] font-semibold leading-tight tracking-tight text-[color:var(--fg)] sm:mt-3 sm:text-[34px]">
              Paper Swipe
            </h1>
            <p className="mt-2 max-w-3xl text-[13px] leading-6 text-[color:var(--fg-muted)] sm:mt-3">
              Browse recent economics papers one card at a time. Save the ones worth returning to;
              skip the rest.
            </p>
          </div>

          <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--border)] font-mono shadow-[var(--shadow-sm)] lg:min-w-[300px]">
            <Metric value={queue.length.toString()} label="remaining" />
            <Metric value={reviewedIds.length.toString()} label="seen" />
            <Metric value={savedIds.length.toString()} label="saved" />
          </div>
        </div>

        <div className="mt-5 overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] shadow-[var(--shadow-sm)]">
          <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-[color:var(--border)] px-3 py-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Field filter
            </span>
            <button
              type="button"
              onClick={resetQueue}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-[color:var(--border)] px-2 text-[11.5px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
          <div className="-mx-px flex gap-1.5 overflow-x-auto px-3 py-2.5 sm:flex-wrap sm:overflow-visible">
            {(["All", ...fields] as SwipeField[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => selectField(option)}
                className={`h-8 shrink-0 rounded-md border px-3 text-[12px] font-medium transition sm:h-7 sm:px-2.5 ${
                  field === option
                    ? "border-[color:var(--fg)] bg-[color:var(--fg)] text-[color:var(--fg-on-fill)]"
                    : "border-[color:var(--border)] bg-[color:var(--chip-default-bg)] text-[color:var(--chip-default-fg)] hover:border-[color:var(--border-strong)] hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className="px-3 py-4 sm:px-6 sm:py-5">
        <div className="mx-auto grid max-w-[720px] gap-3 sm:gap-4">
          <div className="flex items-center justify-between px-1 text-[12px] text-[color:var(--fg-faint)] sm:hidden">
            <span>Swipe left to skip</span>
            <span>Swipe right to save</span>
          </div>

          <div className="relative h-[min(610px,calc(100dvh-265px))] min-h-[430px] touch-pan-y sm:h-[600px] sm:min-h-0">
            <SwipeGlow action={dragDirection} progress={swipeProgress} />
            {nextPaper ? (
              <PaperGameCard paper={nextPaper} ghost style={{ transform: nextCardTransform }} />
            ) : null}

            {currentPaper ? (
              <article
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                className="absolute inset-0 cursor-grab select-none overflow-hidden rounded-[14px] border border-[color:var(--border)] bg-[color:var(--bg-elevated)] p-4 shadow-[var(--shadow-pop)] will-change-transform active:cursor-grabbing sm:rounded-lg sm:p-5"
                style={{
                  transform: cardTransform,
                  transition:
                    dragStart === null || exitAction
                      ? `transform ${exitAction ? exitDuration : 180}ms cubic-bezier(.2,.85,.25,1)`
                      : "none",
                  touchAction: "pan-y",
                }}
              >
                <SwipeStamp action={dragDirection} progress={swipeProgress} />
                <PaperGameCard paper={currentPaper} />
              </article>
            ) : (
              <div className="grid h-full place-items-center rounded-[14px] border border-[color:var(--border)] bg-[color:var(--bg-soft)] px-6 text-center sm:rounded-lg">
                <div className="max-w-sm">
                  <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
                    Queue cleared
                  </div>
                  <h2 className="mt-2 text-[20px] font-semibold text-[color:var(--fg)]">
                    No more papers in this field.
                  </h2>
                  <p className="mt-2 text-[13px] leading-6 text-[color:var(--fg-muted)]">
                    Reset the queue or choose a different field to keep reviewing.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="sticky bottom-3 z-10 grid grid-cols-2 gap-2 rounded-[16px] border border-[color:var(--border)] bg-[color:var(--bg-translucent)] p-1.5 shadow-[var(--shadow-pop)] backdrop-blur sm:static sm:rounded-lg sm:bg-[color:var(--bg)] sm:shadow-[var(--shadow-sm)]">
            <button
              type="button"
              onClick={() => advance("skip")}
              disabled={!currentPaper}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-[12px] text-[13px] font-semibold text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] disabled:cursor-not-allowed disabled:opacity-45 sm:h-11 sm:rounded-md"
            >
              <X className="h-5 w-5 sm:h-4 sm:w-4" />
              Skip
            </button>
            <button
              type="button"
              onClick={() => advance("save")}
              disabled={!currentPaper}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-[12px] bg-[color:var(--fg)] text-[13px] font-semibold text-[color:var(--fg-on-fill)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 sm:h-11 sm:rounded-md"
            >
              <Check className="h-5 w-5 sm:h-4 sm:w-4" />
              Save
            </button>
          </div>

          {lastAction ? (
            <div className="text-center font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Last action: {lastAction === "save" ? "saved" : "skipped"}
            </div>
          ) : null}
        </div>
      </section>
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

function PaperGameCard({
  paper,
  ghost = false,
  style,
}: {
  paper: Paper;
  ghost?: boolean;
  style?: React.CSSProperties;
}) {
  const primaryVersion = paper.versions[0];
  const body = paperAbstractDisplay(paper);

  return (
    <div
      style={style}
      className={
        ghost
          ? "absolute inset-x-4 top-5 h-[calc(100%-18px)] rounded-[14px] border border-[color:var(--border)] bg-[color:var(--bg-soft)] opacity-75 shadow-[var(--shadow-sm)] transition-transform duration-150 sm:inset-x-3 sm:top-4 sm:h-[calc(100%-16px)] sm:rounded-lg"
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

          <div className="min-h-0 overflow-hidden rounded-[10px] border border-[color:var(--border)] bg-[color:var(--bg-soft)] sm:rounded-md">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              <div className="border-b border-[color:var(--border)] px-3 py-2">{body.label}</div>
            </div>
            <p className="max-h-full overflow-y-auto px-3 py-3 text-[13.5px] leading-7 text-[color:var(--fg)] sm:text-[14px]">
              {body.text}
            </p>
          </div>

          <div className="flex flex-col gap-3 border-t border-[color:var(--divider)] pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {paper.reasonChips.slice(0, 6).map((chip) => (
                <ReasonChip key={chip}>{chip}</ReasonChip>
              ))}
            </div>
            <Link
              href={`/papers/${encodeURIComponent(paper.id)}`}
              onPointerDown={(event) => event.stopPropagation()}
              onPointerMove={(event) => event.stopPropagation()}
              onPointerUp={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
              draggable={false}
              className="inline-flex h-8 w-fit shrink-0 items-center gap-2 rounded-md border border-[color:var(--border)] px-3 text-[12px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
            >
              Open details
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </>
      )}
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
      className={`pointer-events-none absolute top-4 z-10 rounded-full border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] shadow-[var(--shadow-sm)] transition-opacity sm:rounded-md sm:px-2 sm:py-1 ${
        action === "save"
          ? "right-4 border-[color:var(--chip-green-fg)] bg-[color:var(--chip-green-bg)] text-[color:var(--chip-green-fg)]"
          : "left-4 border-[color:var(--chip-red-fg)] bg-[color:var(--chip-red-bg)] text-[color:var(--chip-red-fg)]"
      }`}
      style={{ opacity: Math.min(1, Math.max(0.28, progress)) }}
    >
      {action === "save" ? "Save" : "Skip"}
    </div>
  );
}
