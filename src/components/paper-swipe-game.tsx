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

const dragThreshold = 96;

function shufflePapers(papers: Paper[]) {
  const shuffled = [...papers];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}

export function PaperSwipeGame({ initialPapers }: { initialPapers: Paper[] }) {
  const savedIds = useSavedPapers();
  const [paperOrder, setPaperOrder] = useState(initialPapers);
  const [field, setField] = useState<SwipeField>("All");
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);
  const [dragStartX, setDragStartX] = useState<number | null>(null);
  const [dragX, setDragX] = useState(0);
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
    setDragX(0);
    setDragStartX(null);
    setLastAction(null);
  }

  function advance(action: Action) {
    if (!currentPaper) {
      return;
    }

    if (action === "save") {
      savePaperId(currentPaper.id);
    }

    setLastAction(action);
    setReviewedIds((ids) => [...ids, currentPaper.id]);
    setDragX(0);
    setDragStartX(null);
  }

  function resetQueue() {
    setPaperOrder(shufflePapers(initialPapers));
    setReviewedIds([]);
    setDragX(0);
    setDragStartX(null);
    setLastAction(null);
  }

  function onPointerDown(event: React.PointerEvent<HTMLElement>) {
    if (!currentPaper) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    setDragStartX(event.clientX);
  }

  function onPointerMove(event: React.PointerEvent<HTMLElement>) {
    if (dragStartX === null) {
      return;
    }

    setDragX(Math.max(-140, Math.min(140, event.clientX - dragStartX)));
  }

  function onPointerUp() {
    if (dragX > dragThreshold) {
      advance("save");
      return;
    }

    if (dragX < -dragThreshold) {
      advance("skip");
      return;
    }

    setDragX(0);
    setDragStartX(null);
  }

  const dragDirection = dragX > 28 ? "save" : dragX < -28 ? "skip" : null;

  return (
    <div>
      <header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Review game
            </div>
            <h1 className="mt-3 text-[27px] font-semibold leading-tight tracking-tight text-[color:var(--fg)] sm:text-[34px]">
              Paper swipe queue
            </h1>
            <p className="mt-3 max-w-3xl text-[13px] leading-6 text-[color:var(--fg-muted)]">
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
          <div className="flex flex-wrap gap-1.5 px-3 py-2.5">
            {(["All", ...fields] as SwipeField[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => selectField(option)}
                className={`h-7 rounded-md border px-2.5 text-[12px] font-medium transition ${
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

      <section className="px-4 py-5 sm:px-6">
        <div className="mx-auto grid max-w-[720px] gap-4">
          <div className="relative h-[560px] touch-pan-y sm:h-[600px]">
            {nextPaper ? <PaperGameCard paper={nextPaper} ghost /> : null}

            {currentPaper ? (
              <article
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                className="absolute inset-0 cursor-grab select-none overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--bg-elevated)] p-4 shadow-[var(--shadow-pop)] active:cursor-grabbing sm:p-5"
                style={{
                  transform: `translateX(${dragX}px) rotate(${dragX / 24}deg)`,
                  transition: dragStartX === null ? "transform 160ms ease" : "none",
                  touchAction: "pan-y",
                }}
              >
                <SwipeStamp action={dragDirection} />
                <PaperGameCard paper={currentPaper} />
              </article>
            ) : (
              <div className="grid h-full place-items-center rounded-lg border border-[color:var(--border)] bg-[color:var(--bg-soft)] px-6 text-center">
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

          <div className="grid grid-cols-2 gap-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-1.5 shadow-[var(--shadow-sm)]">
            <button
              type="button"
              onClick={() => advance("skip")}
              disabled={!currentPaper}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md text-[13px] font-semibold text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <X className="h-4 w-4" />
              Skip
            </button>
            <button
              type="button"
              onClick={() => advance("save")}
              disabled={!currentPaper}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[color:var(--fg)] text-[13px] font-semibold text-[color:var(--fg-on-fill)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Check className="h-4 w-4" />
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
    <div className="bg-[color:var(--bg)] px-3 py-3">
      <div className="text-[18px] font-semibold leading-none tabular-nums text-[color:var(--fg)]">
        {value}
      </div>
      <div className="mt-1 text-[10.5px] text-[color:var(--fg-faint)]">{label}</div>
    </div>
  );
}

function PaperGameCard({ paper, ghost = false }: { paper: Paper; ghost?: boolean }) {
  const primaryVersion = paper.versions[0];
  const body = paperAbstractDisplay(paper);

  return (
    <div
      className={
        ghost
          ? "absolute inset-x-3 top-4 h-[calc(100%-16px)] rounded-lg border border-[color:var(--border)] bg-[color:var(--bg-soft)] opacity-70"
          : "grid h-full grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-4"
      }
    >
      {ghost ? null : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <SourceChip source={primaryVersion.source} />
            <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">
              {paper.date}
            </span>
            <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">
              {primaryVersion.label}
            </span>
          </div>

          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Worth saving?
            </div>
            <h2 className="mt-2 text-[22px] font-semibold leading-tight tracking-tight text-[color:var(--fg)] sm:text-[28px]">
              {paper.title}
            </h2>
            <p className="mt-3 text-[13px] leading-6 text-[color:var(--fg-muted)]">
              {paper.authors.join(", ")}
            </p>
          </div>

          <div className="min-h-0 overflow-hidden rounded-md border border-[color:var(--border)] bg-[color:var(--bg-soft)]">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              <div className="border-b border-[color:var(--border)] px-3 py-2">{body.label}</div>
            </div>
            <p className="max-h-full overflow-y-auto px-3 py-3 text-[14px] leading-7 text-[color:var(--fg)]">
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

function SwipeStamp({ action }: { action: Action | null }) {
  if (!action) {
    return null;
  }

  return (
    <div
      className={`pointer-events-none absolute right-4 top-4 z-10 rounded-md border px-2 py-1 font-mono text-[11px] uppercase tracking-[0.08em] ${
        action === "save"
          ? "border-[color:var(--chip-green-fg)] bg-[color:var(--chip-green-bg)] text-[color:var(--chip-green-fg)]"
          : "border-[color:var(--chip-red-fg)] bg-[color:var(--chip-red-bg)] text-[color:var(--chip-red-fg)]"
      }`}
    >
      {action === "save" ? "Save" : "Skip"}
    </div>
  );
}
