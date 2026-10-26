"use client";

import { Search } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import type {
  CatalogSummary,
  PaperField,
  PaperMethod,
  PaperSource,
} from "@/lib/catalog-meta";
import { fields, methods, sources } from "@/lib/catalog-meta";
import { PaperCard } from "./paper-card";
import { LoadError } from "./load-error";
import { useListCatalog } from "./use-list-catalog";

const FEED_PAGE_SIZE = 80;

export function FeedView({ summary }: { summary: CatalogSummary }) {
  const { papers, status, retry } = useListCatalog();
  const loadingPapers = status === "loading";
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [watchedFields, setWatchedFields] = useState<PaperField[]>([]);
  const [watchedMethods, setWatchedMethods] = useState<PaperMethod[]>([]);
  const [watchedSources, setWatchedSources] = useState<PaperSource[]>([]);
  const [visibleLimit, setVisibleLimit] = useState(FEED_PAGE_SIZE);
  const activeWatchlistCount =
    watchedFields.length + watchedMethods.length + watchedSources.length;

  const lensCounts = useMemo(() => {
    const fieldCounts: Record<string, number> = {};
    const methodCounts: Record<string, number> = {};
    const sourceCounts: Record<string, number> = {};
    for (const paper of papers) {
      for (const f of paper.fields) {
        fieldCounts[f] = (fieldCounts[f] ?? 0) + 1;
      }
      for (const m of paper.methods) {
        methodCounts[m] = (methodCounts[m] ?? 0) + 1;
      }
      const seen = new Set<string>();
      for (const v of paper.versions) {
        if (!seen.has(v.source)) {
          seen.add(v.source);
          sourceCounts[v.source] = (sourceCounts[v.source] ?? 0) + 1;
        }
      }
    }
    return { fieldCounts, methodCounts, sourceCounts };
  }, [papers]);

  const visiblePapers = useMemo(() => {
    const normalizedQuery = deferredQuery.trim().toLowerCase();
    return papers.filter((paper) => {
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
  }, [
    papers,
    deferredQuery,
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

          <div className="font-mono text-[12px] text-[color:var(--fg-faint)] lg:text-right">
            {loadingPapers
              ? "Loading papers"
              : `${visiblePapers.length} of ${summary.totalPapers} visible`}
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
                  count={loadingPapers ? undefined : lensCounts.fieldCounts[field]}
                  onClick={() => {
                    setWatchedFields(toggle(watchedFields, field));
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
                  count={loadingPapers ? undefined : lensCounts.methodCounts[method]}
                  onClick={() => {
                    setWatchedMethods(toggle(watchedMethods, method));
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
                  count={loadingPapers ? undefined : lensCounts.sourceCounts[source]}
                  onClick={() => {
                    setWatchedSources(toggle(watchedSources, source));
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

      <section className="divide-y divide-[color:var(--divider)]">
        {loadingPapers ? (
          <LoadingRows />
        ) : status === "error" ? (
          <LoadError retry={retry} />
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
