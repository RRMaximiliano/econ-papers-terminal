"use client";

import { useRouter } from "next/navigation";
import { Search } from "@/components/icons";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type {
  CatalogSummary,
  PaperListItem,
} from "@/lib/catalog-meta";
import { fields, methods, sources } from "@/lib/catalog-meta";
import { useFeedPrefs, useFeedVisit } from "@/lib/feed-prefs";
import { matchesQuery, paperSearchText } from "@/lib/paper-search";
import { FeedShortcutsHelp } from "./feed-shortcuts-help";
import { getSavedPaperIds, savePaperId, removeSavedPaperId } from "./save-button";
import { PaperCard, paperSourceUrl } from "./paper-card";
import { LoadingRows } from "./loading-rows";
import { LoadError } from "./load-error";
import { useListCatalog } from "./use-list-catalog";

const FEED_PAGE_SIZE = 80;

export function FeedView({ summary, initialPapers, facetCounts, firstSeenCounts }: {
  firstSeenCounts: Record<string, number>;
  summary: CatalogSummary;
  initialPapers: PaperListItem[];
  facetCounts: { fields: Record<string, number>; methods: Record<string, number>; sources: Record<string, number> };
}) {
  const [needsFullList, setNeedsFullList] = useState(false);
  const { prefs, setPrefs } = useFeedPrefs();
  const { visit, markAllSeen } = useFeedVisit();
  const watchedFields = prefs.fields;
  const watchedMethods = prefs.methods;
  const watchedSources = prefs.sources;
  const [newOnly, setNewOnly] = useState(false);
  const previousDate = visit?.previous ? new Date(visit.previous).toISOString().slice(0, 10) : null;
  const newCount = previousDate ? Object.entries(firstSeenCounts).reduce(
    (count, [date, total]) => count + (date > previousDate ? total : 0), 0,
  ) : 0;
  const hasStoredLenses = watchedFields.length + watchedMethods.length + watchedSources.length > 0;
  const { papers: fullPapers, status, retry } = useListCatalog({ enabled: needsFullList || hasStoredLenses || newOnly });
  const papers = status === "ready" ? fullPapers : initialPapers;
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [visibleLimit, setVisibleLimit] = useState(FEED_PAGE_SIZE);
  const activeWatchlistCount =
    watchedFields.length + watchedMethods.length + watchedSources.length;

  const hasFilters = activeWatchlistCount > 0 || query.trim().length > 0 || newOnly;
  const loadingPapers = hasFilters && status !== "ready" && status !== "error";
  const lensCounts = {
    fieldCounts: facetCounts.fields,
    methodCounts: facetCounts.methods,
    sourceCounts: facetCounts.sources,
  };

  const searchIndex = useMemo(
    () => new Map(papers.map((paper) => [paper.id, paperSearchText(paper)])),
    [papers],
  );

  const visiblePapers = useMemo(() => {
    return papers.filter((paper) => {
      if (newOnly && previousDate && paper.firstSeen <= previousDate) return false;
      if (
        watchedSources.length > 0 &&
        !paper.versions.some((version) => watchedSources.includes(version.source))
      ) {
        return false;
      }

      if (
        watchedFields.length > 0 &&
        !paper.fields.some((field) => watchedFields.includes(field))
      ) {
        return false;
      }

      if (
        watchedMethods.length > 0 &&
        !paper.methods.some((method) => watchedMethods.includes(method))
      ) {
        return false;
      }

      return matchesQuery(searchIndex.get(paper.id) ?? "", deferredQuery);
    });
  }, [
    papers,
    searchIndex,
    deferredQuery,
    watchedFields,
    watchedMethods,
    watchedSources,
    newOnly,
    previousDate,
  ]);
  const [selectionList, setSelectionList] = useState(visiblePapers);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  if (selectionList !== visiblePapers) {
    setSelectionList(visiblePapers);
    setSelectedIndex(null);
  }
  const renderedPapers = visiblePapers.slice(0, visibleLimit);
  const totalVisible = status === "ready" || hasFilters ? visiblePapers.length : summary.totalPapers;
  const remainingPapers = totalVisible - renderedPapers.length;

  const searchRef = useRef<HTMLInputElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  function showNext() {
    setNeedsFullList(true);
    setVisibleLimit((limit) => limit + FEED_PAGE_SIZE);
  }

  useFeedShortcuts({
    papers: renderedPapers, selectedIndex, setSelectedIndex, searchRef, feedRef,
    showNext, hasMore: remainingPapers > 0, setHelpOpen,
    available: !loadingPapers && status !== "error",
  });

  function clearWatchlistFilters() {
    setPrefs({ fields: [], methods: [], sources: [] });
    setNewOnly(false);
    setVisibleLimit(FEED_PAGE_SIZE);
  }

  return (
    <div ref={feedRef}>
      <header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
        <div className="grid gap-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              <span>Opinionated paper radar</span>
              <span className="hidden h-px w-6 bg-[color:var(--border-strong)] sm:block" />
              <span>{summary.latestDate}</span>
            </div>
            <h1 className="mt-3 max-w-4xl text-[27px] font-semibold leading-tight tracking-tight text-[color:var(--fg)] sm:text-[34px]">
              Economics Paper Feed
            </h1>
            <p className="mt-3 max-w-3xl text-[13px] leading-6 text-[color:var(--fg-muted)]">
              A links-first filter for recent papers from the sources and fields I want to track:
              NBER, CEPR, World Bank WPS, top-five journals, AEA field journals, and selected field
              journals.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-y border-[color:var(--border)] py-3 lg:grid-cols-[minmax(260px,1fr)_auto] lg:items-center">
          <label className="flex h-9 items-center gap-2 rounded-md border border-[color:var(--border-strong)] bg-[color:var(--bg)] px-3 transition focus-within:border-[color:var(--focus-ring)] focus-within:shadow-[0_0_0_2px_#2383e22e]">
            <Search className="h-4 w-4 text-[color:var(--faint)]" />
            <input
              ref={searchRef}
              value={query}
              onFocus={() => setNeedsFullList(true)}
              onChange={(event) => {
                if (event.target.value.length > 0) setNeedsFullList(true);
                setQuery(event.target.value);
                setVisibleLimit(FEED_PAGE_SIZE);
              }}
              placeholder="Search title, author, topic, JEL, method, dataset…"
              className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[color:var(--fg-faint)]"
            />
            <kbd className="hidden h-[18px] items-center rounded-[5px] border border-[color:var(--border)] px-1.5 font-mono text-[10.5px] text-[color:var(--fg-faint)] sm:inline-flex">
              Cmd K
            </kbd>
          </label>

          <div className="font-mono text-[12px] text-[color:var(--fg-faint)] lg:text-right">
            {loadingPapers
              ? "Loading papers"
              : `${totalVisible} of ${summary.totalPapers} visible`}
            <div className="relative mt-1">
              <button type="button" aria-expanded={helpOpen} aria-controls="feed-shortcuts-help" onClick={() => setHelpOpen((open) => !open)} className="cursor-pointer text-[11px] hover:text-[color:var(--fg)]">
                Keyboard shortcuts (?)
              </button>
              {helpOpen && <FeedShortcutsHelp />}
            </div>
          </div>
        </div>

        <div className="mt-4 border-t border-[color:var(--border)]">
          <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-[color:var(--border)] px-3 py-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
              Watchlist lenses
            </span>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[10.5px] tabular-nums uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
                {activeWatchlistCount} active
              </span>
              {activeWatchlistCount > 0 && (
                <button
                  type="button"
                  onClick={clearWatchlistFilters}
                  className="cursor-pointer font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)] transition hover:text-[color:var(--fg)]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[color:var(--divider)]">
            <WatchlistRow label="Field">
              {fields.map((field) => (
                <ToggleChip
                  key={field}
                  active={watchedFields.includes(field)}
                  count={lensCounts.fieldCounts[field]}
                  onClick={() => {
                    setNeedsFullList(true);
                    setPrefs({ ...prefs, fields: toggle(watchedFields, field) });
                    setVisibleLimit(FEED_PAGE_SIZE);
                  }}
                >
                  {field}
                </ToggleChip>
              ))}
            </WatchlistRow>
            <WatchlistRow label="Method">
              {methods.slice(0, 5).map((method) => (
                <ToggleChip
                  key={method}
                  active={watchedMethods.includes(method)}
                  count={lensCounts.methodCounts[method]}
                  onClick={() => {
                    setNeedsFullList(true);
                    setPrefs({ ...prefs, methods: toggle(watchedMethods, method) });
                    setVisibleLimit(FEED_PAGE_SIZE);
                  }}
                >
                  {method}
                </ToggleChip>
              ))}
            </WatchlistRow>
            <WatchlistRow label="Source">
              {sources.map((source) => (
                <ToggleChip
                  key={source}
                  active={watchedSources.includes(source)}
                  count={lensCounts.sourceCounts[source]}
                  onClick={() => {
                    setNeedsFullList(true);
                    setPrefs({ ...prefs, sources: toggle(watchedSources, source) });
                    setVisibleLimit(FEED_PAGE_SIZE);
                  }}
                >
                  {source}
                </ToggleChip>
              ))}
            </WatchlistRow>
          </div>
        </div>
      </header>

      {previousDate && newCount > 0 && (
        <div className="flex flex-wrap items-center gap-4 border-b border-[color:var(--border)] px-4 py-3 text-[12px] text-[color:var(--fg-muted)] sm:px-6">
          <strong>{newCount} new since {new Date(`${previousDate}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</strong>
          <button type="button" aria-pressed={newOnly} className="cursor-pointer underline" onClick={() => {
            setNewOnly(!newOnly);
            setNeedsFullList(true);
            setVisibleLimit(FEED_PAGE_SIZE);
          }}>Show only new{newOnly ? " ✓" : ""}</button>
          <button type="button" className="cursor-pointer underline" onClick={() => {
            markAllSeen();
            setNewOnly(false);
            setVisibleLimit(FEED_PAGE_SIZE);
          }}>Mark all seen</button>
        </div>
      )}

      <section className="divide-y divide-[color:var(--divider)]">
        {loadingPapers ? (
          <LoadingRows />
        ) : status === "error" ? (
          <LoadError retry={retry} />
        ) : visiblePapers.length > 0 ? (
          <>
            {renderedPapers.map((paper, index) => (
              <div key={paper.id}>
                {previousDate && paper.firstSeen > previousDate && (
                  <span className="ml-4 mt-2 inline-block rounded border border-[color:var(--border)] px-1.5 font-mono text-[10px] text-[color:var(--fg-muted)] sm:ml-6">New</span>
                )}
                <PaperCard paper={paper} selected={selectedIndex === index} />
              </div>
            ))}
            {remainingPapers > 0 ? (
              <div className="px-4 py-5 text-center">
                <button
                  type="button"
                  onClick={showNext}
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


function WatchlistRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 px-3 py-2.5 md:grid-cols-[86px_1fr] md:items-start">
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
  count,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-6 cursor-pointer rounded-md border px-2 text-[12px] font-medium transition ${
        active
          ? "border-[color:var(--border-strong)] bg-[color:var(--bg-active)] text-[color:var(--fg)]"
          : "border-transparent bg-transparent text-[color:var(--fg-muted)] hover:border-[color:var(--border)] hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
      }`}
    >
      {children}
      {count !== undefined && (
        <span className="ml-1 font-mono text-[10.5px] tabular-nums text-[color:var(--fg-faint)]">
          {count}
        </span>
      )}
    </button>
  );
}

function useFeedShortcuts({ papers, selectedIndex, setSelectedIndex, searchRef, feedRef, showNext, hasMore, setHelpOpen, available }: {
  papers: PaperListItem[];
  selectedIndex: number | null;
  setSelectedIndex: (index: number) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  feedRef: RefObject<HTMLDivElement | null>;
  showNext: () => void;
  hasMore: boolean;
  setHelpOpen: (update: (open: boolean) => boolean) => void;
  available: boolean;
}) {
  const router = useRouter();
  useEffect(() => {
    if (selectedIndex !== null) {
      feedRef.current?.querySelectorAll("article[data-paper-id]")[selectedIndex]?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex, feedRef]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.closest("input,textarea,select,[contenteditable]:not([contenteditable='false'])"))) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      const key = event.key;
      if (key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (key === "?") {
        event.preventDefault();
        setHelpOpen((open) => !open);
      } else if (key === "Escape") {
        setHelpOpen(() => false);
      } else if (available && (key === "j" || key === "k") && papers.length > 0) {
        event.preventDefault();
        if (selectedIndex === null) setSelectedIndex(0);
        else if (key === "j" && selectedIndex === papers.length - 1) {
          if (hasMore) showNext();
        } else setSelectedIndex(Math.max(0, Math.min(papers.length - 1, selectedIndex + (key === "j" ? 1 : -1))));
      } else if (available && selectedIndex !== null) {
        const paper = papers[selectedIndex];
        if (!paper) return;
        if (key === "s") {
          event.preventDefault();
          if (getSavedPaperIds().includes(paper.id)) removeSavedPaperId(paper.id);
          else savePaperId(paper.id);
        } else if (key === "o") {
          event.preventDefault();
          window.open(paperSourceUrl(paper), "_blank", "noopener,noreferrer");
        } else if (key === "Enter") {
          // Let focused controls retain their native Enter action.
          if (event.target instanceof Element && event.target.closest("button,a,summary")) return;
          event.preventDefault();
          router.push(`/papers/${encodeURIComponent(paper.id)}`);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [papers, selectedIndex, setSelectedIndex, searchRef, showNext, hasMore, setHelpOpen, available, router]);
}
