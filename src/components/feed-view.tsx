"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  CatalogSummary,
  PaperField,
  PaperListItem,
  PaperMethod,
  PaperSource,
} from "@/lib/catalog";
import { fields, methods, sources } from "@/lib/catalog";
import { PaperCard } from "./paper-card";

type FeedMode = "latest" | "for-you";

const FEED_PAGE_SIZE = 80;

export function FeedView({ summary }: { summary: CatalogSummary }) {
  const [papers, setPapers] = useState<PaperListItem[]>([]);
  const [loadingPapers, setLoadingPapers] = useState(true);
  const [mode, setMode] = useState<FeedMode>("latest");
  const [query, setQuery] = useState("");
  const [watchedFields, setWatchedFields] = useState<PaperField[]>([]);
  const [watchedMethods, setWatchedMethods] = useState<PaperMethod[]>([]);
  const [watchedSources, setWatchedSources] = useState<PaperSource[]>([]);
  const [visibleLimit, setVisibleLimit] = useState(FEED_PAGE_SIZE);
  const activeWatchlistCount =
    watchedFields.length + watchedMethods.length + watchedSources.length;

  useEffect(() => {
    let ignore = false;

    async function loadPapers() {
      const response = await fetch("/generated/list-catalog.json");
      if (!response.ok) {
        if (!ignore) {
          setLoadingPapers(false);
        }
        return;
      }

      const nextPapers = (await response.json()) as PaperListItem[];
      if (!ignore) {
        setPapers(nextPapers);
        setLoadingPapers(false);
      }
    }

    void loadPapers();

    return () => {
      ignore = true;
    };
  }, []);

  const visiblePapers = useMemo(() => {
    function relevanceScore(paper: PaperListItem) {
      const fieldHits = paper.fields.filter((field) => watchedFields.includes(field)).length;
      const methodHits = paper.methods.filter((method) => watchedMethods.includes(method)).length;
      const sourceHits = paper.versions.filter((version) =>
        watchedSources.includes(version.source),
      ).length;
      const dateBoost = Number(paper.date.replaceAll("-", ""));
      return fieldHits * 20 + methodHits * 12 + sourceHits * 10 + dateBoost / 100000000;
    }

    const normalizedQuery = query.trim().toLowerCase();
    const filtered = papers.filter((paper) => {
      if (activeWatchlistCount > 0) {
        const sourceMatch = paper.versions.some((version) =>
          watchedSources.includes(version.source),
        );
        const fieldMatch = paper.fields.some((field) => watchedFields.includes(field));
        const methodMatch = paper.methods.some((method) => watchedMethods.includes(method));

        if (!sourceMatch && !fieldMatch && !methodMatch) {
          return false;
        }
      }

      if (!normalizedQuery) {
        return true;
      }

      const haystack = [
        paper.title,
        paper.authors.join(" "),
        paper.fields.join(" "),
        paper.methods.join(" "),
        paper.outcomes.join(" "),
        paper.datasets.join(" "),
        paper.jelCodes.join(" "),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });

    if (mode === "latest") {
      return filtered;
    }

    return [...filtered].sort((a, b) => relevanceScore(b) - relevanceScore(a));
  }, [
    activeWatchlistCount,
    mode,
    papers,
    query,
    watchedFields,
    watchedMethods,
    watchedSources,
  ]);
  const renderedPapers = visiblePapers.slice(0, visibleLimit);
  const remainingPapers = visiblePapers.length - renderedPapers.length;

  function clearWatchlistFilters() {
    setWatchedFields([]);
    setWatchedMethods([]);
    setWatchedSources([]);
    setVisibleLimit(FEED_PAGE_SIZE);
  }

  return (
    <div>
      <header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              <span>Daily field radar</span>
              <span className="hidden h-px w-6 bg-[color:var(--border-strong)] sm:block" />
              <span>{summary.latestDate}</span>
            </div>
            <h1 className="mt-3 max-w-4xl text-[27px] font-semibold leading-tight tracking-tight text-[color:var(--fg)] sm:text-[34px]">
              Economics papers worth scanning today
            </h1>
            <p className="mt-3 max-w-3xl text-[13px] leading-6 text-[color:var(--fg-muted)]">
              A links-first feed across NBER, CEPR, World Bank WPS, top-five journals, AEA field
              journals, and selected field journals. Relevance chips are deterministic metadata,
              not prestige scores.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--border)] shadow-[var(--shadow-sm)]">
            <FeedStat value={summary.totalPapers.toString()} label="papers" />
            <FeedStat value={summary.totalSources.toString()} label="sources" />
            <FeedStat value={summary.latestDateCount.toString()} label="latest batch" />
            <FeedStat value="0" label="PDFs stored" />
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-y border-[color:var(--border)] py-3 lg:grid-cols-[minmax(260px,1fr)_auto_auto] lg:items-center">
          <label className="flex h-9 items-center gap-2 rounded-md border border-[color:var(--border-strong)] bg-[color:var(--bg)] px-3 transition focus-within:border-[color:var(--focus-ring)] focus-within:shadow-[0_0_0_2px_#2383e22e]">
            <Search className="h-4 w-4 text-[color:var(--faint)]" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setVisibleLimit(FEED_PAGE_SIZE);
              }}
              placeholder="Search title, author, JEL, method, dataset..."
              className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[color:var(--fg-faint)]"
            />
            <kbd className="hidden h-[18px] items-center rounded-[5px] border border-[color:var(--border)] px-1.5 font-mono text-[10.5px] text-[color:var(--fg-faint)] sm:inline-flex">
              Cmd K
            </kbd>
          </label>

          <div className="flex w-fit rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-1 shadow-[var(--shadow-sm)]">
            <button
              type="button"
              onClick={() => {
                setMode("latest");
                setVisibleLimit(FEED_PAGE_SIZE);
              }}
              className={mode === "latest" ? "segmented-active" : "segmented"}
            >
              Latest
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("for-you");
                setVisibleLimit(FEED_PAGE_SIZE);
              }}
              className={mode === "for-you" ? "segmented-active" : "segmented"}
            >
              For You
            </button>
          </div>

          <div className="font-mono text-[12px] text-[color:var(--fg-faint)] lg:text-right">
            {loadingPapers
              ? "Loading papers"
              : `${visiblePapers.length} of ${summary.totalPapers} visible`}
          </div>
        </div>

        <div className="mt-4 grid gap-2">
          <WatchlistRow label="Fields">
            {fields.map((field) => (
              <ToggleChip
                key={field}
                active={watchedFields.includes(field)}
                onClick={() => {
                  setWatchedFields(toggle(watchedFields, field));
                  setVisibleLimit(FEED_PAGE_SIZE);
                }}
              >
                {field}
              </ToggleChip>
            ))}
          </WatchlistRow>
          <WatchlistRow label="Methods">
            {methods.slice(0, 5).map((method) => (
              <ToggleChip
                key={method}
                active={watchedMethods.includes(method)}
                onClick={() => {
                  setWatchedMethods(toggle(watchedMethods, method));
                  setVisibleLimit(FEED_PAGE_SIZE);
                }}
              >
                {method}
              </ToggleChip>
            ))}
          </WatchlistRow>
          <WatchlistRow label="Sources">
            {sources.map((source) => (
              <ToggleChip
                key={source}
                active={watchedSources.includes(source)}
                onClick={() => {
                  setWatchedSources(toggle(watchedSources, source));
                  setVisibleLimit(FEED_PAGE_SIZE);
                }}
              >
                {source}
              </ToggleChip>
            ))}
          </WatchlistRow>

          <div className="flex min-h-6 flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-[color:var(--fg-faint)]">
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">{activeWatchlistCount} active watchlist filters</span>
            </span>
            {activeWatchlistCount > 0 && (
              <button
                type="button"
                onClick={clearWatchlistFilters}
                className="shrink-0 rounded-md px-1.5 py-0.5 text-[11.5px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </header>

      <section className="divide-y divide-[color:var(--divider)]">
        {loadingPapers ? (
          <LoadingRows />
        ) : visiblePapers.length > 0 ? (
          <>
            {renderedPapers.map((paper) => (
              <PaperCard key={paper.id} paper={paper} />
            ))}
            {remainingPapers > 0 ? (
              <div className="px-4 py-5 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((limit) => limit + FEED_PAGE_SIZE)}
                  className="inline-flex h-8 items-center justify-center rounded-md border border-[color:var(--border)] bg-[color:var(--bg)] px-3 text-[12px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                >
                  Show next {Math.min(FEED_PAGE_SIZE, remainingPapers)} papers
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="px-6 py-16 text-center">
            <p className="text-[13px] text-[color:var(--fg-muted)]">
              No papers match the current watchlist filters.
            </p>
            <button
              type="button"
              onClick={clearWatchlistFilters}
              className="mt-3 rounded-md bg-[color:var(--fg)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--fg-on-fill)]"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function LoadingRows() {
  return (
    <div className="divide-y divide-[color:var(--divider)]">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="px-4 py-4 sm:px-6">
          <div className="h-3 w-16 rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-3 h-4 w-3/4 rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-2 h-3 w-1/2 rounded bg-[color:var(--chip-default-bg)]" />
        </div>
      ))}
    </div>
  );
}

function FeedStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-[color:var(--bg)] px-3 py-3">
      <div className="font-mono text-[18px] font-semibold leading-none tabular-nums text-[color:var(--fg)]">
        {value}
      </div>
      <div className="mt-1 font-mono text-[10.5px] text-[color:var(--fg-faint)]">{label}</div>
    </div>
  );
}

function WatchlistRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 md:grid-cols-[82px_1fr] md:items-start">
      <div className="pt-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
        {label}
      </div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function toggle<T>(values: T[], value: T) {
  return values.includes(value)
    ? values.filter((candidate) => candidate !== value)
    : [...values, value];
}

function ToggleChip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-6 cursor-pointer rounded-md border px-2 text-[12px] font-medium transition ${
        active
          ? "border-[color:var(--chip-yellow-fg)] bg-[color:var(--chip-yellow-bg)] text-[color:var(--chip-yellow-fg)]"
          : "border-transparent bg-[color:var(--chip-default-bg)] text-[color:var(--chip-default-fg)] hover:bg-[color:var(--bg-hover)]"
      }`}
    >
      {children}
    </button>
  );
}
