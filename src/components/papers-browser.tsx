"use client";

import { Check, ChevronDown, Filter, Search, X } from "@/components/icons";
import { usePathname, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type {
  CatalogSummary,
  PaperField,
  PaperListItem,
  PaperMethod,
  PaperSource,
} from "@/lib/catalog-meta";
import { fields, methods, sources } from "@/lib/catalog-meta";
import { matchesQuery, paperSearchText } from "@/lib/paper-search";
import { PaperCard } from "./paper-card";
import { useSavedPapers } from "./save-button";
import { LoadingRows } from "./loading-rows";
import { LoadError } from "./load-error";
import { useListCatalog } from "./use-list-catalog";

type Filters = {
  query: string;
  source: PaperSource | "All";
  field: PaperField | "All";
  method: PaperMethod | "All";
  dataset: string;
  topic: string;
  jel: string;
  savedOnly: boolean;
  sort: SortKey;
};

type BrowserState = {
  filters: Filters;
  urlKey: string;
  visibleLimit: number;
};

type SortKey = "Latest" | "Title A-Z" | "Source" | "Year";

const initialFilters: Filters = {
  query: "",
  source: "All",
  field: "All",
  method: "All",
  dataset: "All",
  topic: "All",
  jel: "All",
  savedOnly: false,
  sort: "Latest",
};

const CATALOG_PAGE_SIZE = 80;
const sortOptions: SortKey[] = ["Latest", "Title A-Z", "Source", "Year"];

export function PapersBrowser({
  summary,
  datasets,
  jelCodes,
  topics,
  jelPaperCount,
}: {
  summary: CatalogSummary;
  datasets: string[];
  jelCodes: string[];
  topics: string[];
  jelPaperCount: number;
}) {
  const pathname = usePathname();
  const rawParams = useSearchParams();
  const savedIds = useSavedPapers();
  const { papers, status, retry } = useListCatalog();
  const loadingPapers = status === "loading";
  const incomingFilters: Filters = {
    ...initialFilters,
    source: valueIn(rawParams.get("source"), sources) ?? "All",
    field: valueIn(rawParams.get("field"), fields) ?? "All",
    method: valueIn(rawParams.get("method"), methods) ?? "All",
    dataset: valueIn(rawParams.get("dataset"), datasets) ?? "All",
    topic: valueIn(rawParams.get("topic"), topics) ?? "All",
    jel: valueIn(rawParams.get("jel"), jelCodes) ?? "All",
    query: stringValue(rawParams.get("q")) ?? "",
    savedOnly: rawParams.get("saved") === "1",
    sort: valueIn(rawParams.get("sort"), sortOptions) ?? "Latest",
  };
  const incomingUrlKey = filtersToSearch(incomingFilters);
  const [browserState, setBrowserState] = useState<BrowserState>({
    filters: incomingFilters,
    urlKey: incomingUrlKey,
    visibleLimit: CATALOG_PAGE_SIZE,
  });

  if (browserState.urlKey !== incomingUrlKey) {
    setBrowserState({
      filters: incomingFilters,
      urlKey: incomingUrlKey,
      visibleLimit: CATALOG_PAGE_SIZE,
    });
  }

  const { filters, visibleLimit } = browserState;
  const deferredQuery = useDeferredValue(filters.query);

  const searchIndex = useMemo(
    () => new Map(papers.map((paper) => [paper.id, paperSearchText(paper)])),
    [papers],
  );

  const visiblePapers = useMemo(() => {
    const filteredPapers = papers.filter((paper) => {
      if (filters.savedOnly && !savedIds.includes(paper.id)) {
        return false;
      }

      if (
        filters.source !== "All" &&
        !paper.versions.some((version) => version.source === filters.source)
      ) {
        return false;
      }

      if (filters.field !== "All" && !paper.fields.includes(filters.field)) {
        return false;
      }

      if (filters.method !== "All" && !paper.methods.includes(filters.method)) {
        return false;
      }

      if (filters.dataset !== "All" && !paper.datasets.includes(filters.dataset)) {
        return false;
      }

      if (filters.topic !== "All" && !paper.topics.includes(filters.topic)) {
        return false;
      }

      if (filters.jel !== "All" && !paper.jelCodes.includes(filters.jel)) {
        return false;
      }

      return matchesQuery(searchIndex.get(paper.id) ?? "", deferredQuery);
    });

    return [...filteredPapers].sort((left, right) => comparePapers(left, right, filters.sort));
  }, [filters, deferredQuery, papers, savedIds, searchIndex]);
  const view = getCatalogView(filters);
  const renderedPapers = visiblePapers.slice(0, visibleLimit);
  const remainingPapers = visiblePapers.length - renderedPapers.length;
  const activeFilters = (
    [
    filters.query.trim()
      ? { key: "query", label: `Search: ${filters.query.trim()}`, next: { query: "" } }
      : null,
    filters.source !== "All"
      ? { key: "source", label: `Source: ${filters.source}`, next: { source: "All" } }
      : null,
    filters.field !== "All"
      ? { key: "field", label: `Field: ${filters.field}`, next: { field: "All" } }
      : null,
    filters.method !== "All"
      ? { key: "method", label: `Method: ${filters.method}`, next: { method: "All" } }
      : null,
    filters.dataset !== "All"
      ? { key: "dataset", label: `Dataset: ${filters.dataset}`, next: { dataset: "All" } }
      : null,
    filters.topic !== "All" ? { key: "topic", label: `Topic: ${filters.topic}`, next: { topic: "All" } } : null,
    filters.jel !== "All" ? { key: "jel", label: `JEL (RePEc): ${filters.jel}`, next: { jel: "All" } } : null,
    filters.savedOnly ? { key: "saved", label: "Saved only", next: { savedOnly: false } } : null,
    filters.sort !== "Latest"
      ? { key: "sort", label: `Sort: ${filters.sort}`, next: { sort: "Latest" } }
      : null,
  ] as Array<ActiveFilter | null>
  ).filter((filter): filter is ActiveFilter => Boolean(filter));

  function updateFilters(nextFilters: Partial<Filters>, options: { syncUrl?: boolean } = {}) {
    const syncUrl = options.syncUrl ?? true;
    const updatedFilters = { ...filters, ...nextFilters };
    const updatedUrlKey = filtersToSearch(updatedFilters);
    setBrowserState({
      filters: updatedFilters,
      urlKey: updatedUrlKey,
      visibleLimit: CATALOG_PAGE_SIZE,
    });
    if (syncUrl) {
      window.history.replaceState(null, "", `${pathname}${updatedUrlKey}`);
    }
  }

  function clearFilters() {
    updateFilters(initialFilters);
  }

  return (
    <div>
      <header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-[12px] font-medium text-[color:var(--fg-faint)]">
              {view.eyebrow}
            </div>
            <h1 className="mt-1.5 text-[24px] font-semibold tracking-tight sm:text-[28px]">
              {view.title}
            </h1>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--fg-muted)]">
              {view.description}
            </p>
            {activeFilters.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {activeFilters.map((filter) => (
                  <button
                    key={filter.key}
                    type="button"
                    onClick={() => updateFilters(filter.next)}
                    className="inline-flex h-6 items-center gap-1 rounded-[4px] bg-[color:var(--chip-default-bg)] px-2 font-mono text-[10.5px] text-[color:var(--chip-default-fg)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                    aria-label={`Remove ${filter.label} filter`}
                  >
                    {filter.label}
                    <X className="h-3 w-3" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex h-6 items-center rounded-[4px] border border-[color:var(--border)] px-2 text-[11px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                >
                  Clear filters
                </button>
              </div>
            ) : null}
          </div>

          <div className="font-mono text-[12px] text-[color:var(--fg-faint)]">
            {loadingPapers
              ? "Loading papers"
              : `${visiblePapers.length} of ${summary.totalPapers} visible`}
          </div>
        </div>

        <div className="mt-5 grid gap-3">
          <label className="flex h-9 items-center gap-2 rounded-md border border-[color:var(--border-strong)] bg-[color:var(--bg)] px-3 transition focus-within:border-[color:var(--focus-ring)] focus-within:shadow-[0_0_0_2px_#2383e22e]">
            <Search className="h-4 w-4 text-[color:var(--fg-faint)]" />
            <input
              value={filters.query}
              onChange={(event) => updateFilters({ query: event.target.value })}
              placeholder="Search title, author, topic, JEL, method, dataset…"
              className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[color:var(--fg-faint)]"
            />
          </label>

          <div className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-2.5 shadow-[var(--shadow-sm)]">
            <div className="mb-2 flex items-center gap-2 px-1 text-[11px] font-medium text-[color:var(--fg-faint)]">
              <Filter className="h-3.5 w-3.5" />
              Filters
            </div>
            <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-4">
              <Select
                label="Sort"
                value={filters.sort}
                onChange={(value) => updateFilters({ sort: value as SortKey })}
                options={sortOptions}
              />
              <Select
                label="Source"
                value={filters.source}
                onChange={(value) =>
                  updateFilters({ source: value as PaperSource | "All" })
                }
                options={["All", ...sources]}
              />
              <Select
                label="Field"
                value={filters.field}
                onChange={(value) =>
                  updateFilters({ field: value as PaperField | "All" })
                }
                options={["All", ...fields]}
              />
              <Select
                label="Method"
                value={filters.method}
                onChange={(value) =>
                  updateFilters({ method: value as PaperMethod | "All" })
                }
                options={["All", ...methods]}
              />
              <Select
                label="Dataset"
                value={filters.dataset}
                onChange={(value) => updateFilters({ dataset: value })}
                options={["All", ...datasets]}
              />
              <Select
                label="Topic"
                value={filters.topic}
                onChange={(value) => updateFilters({ topic: value })}
                options={["All", ...topics]}
              />
              <div>
              <Select
                label={`JEL (RePEc · ${jelPaperCount} papers)`}
                value={filters.jel}
                onChange={(value) => updateFilters({ jel: value })}
                options={["All", ...jelCodes]}
              />
              <p className="mt-1 text-[11px] leading-4 text-[color:var(--fg-faint)]">
                Official JEL codes from RePEc; available mainly for NBER and CEPR papers.
              </p>
              </div>
              <button
                type="button"
                onClick={() => updateFilters({ savedOnly: !filters.savedOnly })}
                className={`group min-w-0 rounded-md border px-2.5 py-2 text-left transition ${
                  filters.savedOnly
                    ? "border-[color:var(--chip-yellow-fg)] bg-[color:var(--chip-yellow-bg)]"
                    : "border-[color:var(--border)] bg-[color:var(--bg)] hover:border-[color:var(--border-strong)] hover:bg-[color:var(--bg-hover)]"
                }`}
              >
                <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
                  Saved
                </span>
                <span
                  className={`mt-1 block truncate text-[12.5px] font-medium ${
                    filters.savedOnly
                      ? "text-[color:var(--chip-yellow-fg)]"
                      : "text-[color:var(--fg)]"
                  }`}
                >
                  {filters.savedOnly ? "Saved only" : "All papers"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <section>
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
                  onClick={() =>
                    setBrowserState((state) => ({
                      ...state,
                      visibleLimit: state.visibleLimit + CATALOG_PAGE_SIZE,
                    }))
                  }
                  className="inline-flex h-8 items-center justify-center rounded-md border border-[color:var(--border)] bg-[color:var(--bg)] px-3 text-[12px] font-medium text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                >
                  Show next {Math.min(CATALOG_PAGE_SIZE, remainingPapers)} papers
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="px-6 py-16 text-center text-[13px] text-[color:var(--muted)]">
            No papers match the current filters.
          </div>
        )}
      </section>
    </div>
  );
}

type ActiveFilter = {
  key: string;
  label: string;
  next: Partial<Filters>;
};

function comparePapers(left: PaperListItem, right: PaperListItem, sort: SortKey) {
  if (sort === "Title A-Z") {
    return left.title.localeCompare(right.title) || right.date.localeCompare(left.date);
  }

  if (sort === "Source") {
    return (
      (left.versions[0]?.source ?? "").localeCompare(right.versions[0]?.source ?? "") ||
      right.date.localeCompare(left.date)
    );
  }

  if (sort === "Year") {
    return right.year - left.year || right.date.localeCompare(left.date);
  }

  return right.date.localeCompare(left.date) || left.title.localeCompare(right.title);
}

function filtersToSearch(filters: Filters) {
  const params = new URLSearchParams();

  if (filters.query.trim()) {
    params.set("q", filters.query.trim());
  }
  if (filters.source !== "All") {
    params.set("source", filters.source);
  }
  if (filters.field !== "All") {
    params.set("field", filters.field);
  }
  if (filters.method !== "All") {
    params.set("method", filters.method);
  }
  if (filters.dataset !== "All") {
    params.set("dataset", filters.dataset);
  }
  if (filters.topic !== "All") {
    params.set("topic", filters.topic);
  }
  if (filters.jel !== "All") {
    params.set("jel", filters.jel);
  }
  if (filters.savedOnly) {
    params.set("saved", "1");
  }
  if (filters.sort !== "Latest") {
    params.set("sort", filters.sort);
  }

  const queryString = params.toString();
  return queryString ? `?${queryString}` : "";
}


function getCatalogView(filters: Filters) {
  if (filters.savedOnly) {
    return {
      eyebrow: "Reading queue",
      title: "Saved papers",
      description:
        "Browser-local saved papers. Use this as a lightweight reading queue without storing PDFs.",
    };
  }

  if (filters.field !== "All") {
    return {
      eyebrow: "Field lens",
      title: `${filters.field} papers`,
      description:
        "A focused catalog view for this field, still searchable by source, method, dataset, and topics and real JEL codes.",
    };
  }

  if (filters.method !== "All") {
    return {
      eyebrow: "Method lens",
      title: `${filters.method} papers`,
      description:
        "A focused catalog view for papers tagged with this empirical or theoretical method.",
    };
  }

  if (filters.dataset !== "All") {
    return {
      eyebrow: "Dataset lens",
      title: `${filters.dataset} papers`,
      description:
        "A focused catalog view for papers tagged with this data source or data family.",
    };
  }

  if (filters.source !== "All") {
    return {
      eyebrow: "Source lens",
      title: `${filters.source} papers`,
      description:
        "A focused catalog view for this source. Source labels are provenance filters, not quality scores.",
    };
  }

  if (filters.topic !== "All") {
    return {
      eyebrow: "Topic lens",
      title: `${filters.topic} papers`,
      description: "A focused catalog view for papers matched to this topic by keyword rules.",
    };
  }

  if (filters.jel !== "All") {
    return {
      eyebrow: "JEL lens",
      title: `${filters.jel} papers`,
      description:
        "A focused catalog view for papers tagged with this official JEL code from RePEc.",
    };
  }

  return {
    eyebrow: "Catalog",
    title: "Papers",
    description:
      "Search and filter canonical papers by source, field, method, dataset, year, and topics and real JEL codes. Saved papers are local to this browser.",
  };
}

function valueIn<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  const candidate = value ?? undefined;
  return allowed.find((allowedValue) => allowedValue === candidate);
}

function stringValue(value: string | null): string | undefined {
  return value ?? undefined;
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function selectOption(option: string) {
    onChange(option);
    setOpen(false);
    requestAnimationFrame(() => buttonRef.current?.focus());
  }

  return (
    <div className="relative min-w-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((currentOpen) => !currentOpen)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`group block w-full min-w-0 rounded-md border bg-[color:var(--bg)] px-2.5 py-2 text-left transition hover:border-[color:var(--border-strong)] hover:bg-[color:var(--bg-hover)] ${
          open
            ? "border-[color:var(--focus-ring)] shadow-[0_0_0_2px_var(--accent-soft)]"
            : "border-[color:var(--border)]"
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
          {label}
        </span>
        <span className="mt-1 flex min-w-0 items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[color:var(--fg)]">
            {value}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-[color:var(--fg-faint)] transition group-hover:text-[color:var(--fg)] ${
              open ? "rotate-180 text-[color:var(--fg)]" : ""
            }`}
          />
        </span>
      </button>

      {open ? (
        <div
          ref={menuRef}
          role="listbox"
          aria-label={label}
          className="absolute left-0 top-full z-50 mt-1 max-h-72 min-w-full overflow-y-auto rounded-md border border-[color:var(--border-strong)] bg-[color:var(--bg-elevated)] p-1 shadow-[var(--shadow-pop)]"
        >
          {options.map((option) => {
            const selected = option === value;

            return (
              <button
                key={option}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => selectOption(option)}
                className={`flex h-8 w-full min-w-40 items-center gap-2 rounded-[4px] px-2 text-left text-[12.5px] transition ${
                  selected
                    ? "bg-[color:var(--bg-active)] text-[color:var(--fg)]"
                    : "text-[color:var(--fg-muted)] hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{option}</span>
                {selected ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[color:var(--accent)]" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
