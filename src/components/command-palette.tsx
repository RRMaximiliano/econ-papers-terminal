"use client";

import {
  Activity,
  ArrowUpRight,
  BookMarked,
  Database,
  FileText,
  FlaskConical,
  Gamepad2,
  History,
  Info,
  Library,
  Radio,
  Search,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import type { PaperCommandItem } from "@/lib/catalog-meta";
import { fields, methods, sources } from "@/lib/catalog-meta";

type PaletteItem = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  icon: LucideIcon;
  keywords: string;
  group: "Navigation" | "Filters" | "Papers";
};

const navigationItems: PaletteItem[] = [
  {
    id: "nav-feed",
    title: "Feed",
    subtitle: "Daily field radar",
    href: "/",
    icon: Radio,
    keywords: "home latest feed daily radar",
    group: "Navigation",
  },
  {
    id: "nav-papers",
    title: "Papers",
    subtitle: "Full searchable catalog",
    href: "/papers",
    icon: FileText,
    keywords: "papers catalog search browser",
    group: "Navigation",
  },
  {
    id: "nav-sources",
    title: "Sources",
    subtitle: "Ingestion status and canonicalization",
    href: "/sources",
    icon: Activity,
    keywords: "sources status ingestion canonicalization",
    group: "Navigation",
  },
  {
    id: "nav-saved",
    title: "Saved",
    subtitle: "Browser-local saved papers",
    href: "/saved",
    icon: BookMarked,
    keywords: "saved starred bookmarks",
    group: "Navigation",
  },
  {
    id: "nav-game",
    title: "Paper Swipe",
    subtitle: "Swipe through papers to save or skip",
    href: "/game",
    icon: Gamepad2,
    keywords: "game paper swipe review queue save skip papers",
    group: "Navigation",
  },
  {
    id: "nav-project",
    title: "Project",
    subtitle: "Scope, source policy, and V1 operating model",
    href: "/project",
    icon: Info,
    keywords: "project about scope sources policy deployment ingestion",
    group: "Navigation",
  },
  {
    id: "nav-changelog",
    title: "Changelog",
    subtitle: "Notable updates and fixes",
    href: "/changelog",
    icon: History,
    keywords: "changelog release notes updates fixes improvements",
    group: "Navigation",
  },
];

export function CommandPalette() {
  const router = useRouter();
  const [paperStatus, setPaperStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [papers, setPapers] = useState<PaperCommandItem[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filterItems = useMemo<PaletteItem[]>(
    () => [
      ...fields.map((field) => ({
        id: `field-${field}`,
        title: field,
        subtitle: "Filter catalog by field",
        href: `/papers?field=${encodeURIComponent(field)}`,
        icon: Library,
        keywords: `field ${field}`,
        group: "Filters" as const,
      })),
      ...methods.slice(0, 7).map((method) => ({
        id: `method-${method}`,
        title: method,
        subtitle: "Filter catalog by method",
        href: `/papers?method=${encodeURIComponent(method)}`,
        icon: FlaskConical,
        keywords: `method ${method}`,
        group: "Filters" as const,
      })),
      ...sources.map((source) => ({
        id: `source-${source}`,
        title: source,
        subtitle: "Filter catalog by source",
        href: `/papers?source=${encodeURIComponent(source)}`,
        icon: Database,
        keywords: `source journal working paper ${source}`,
        group: "Filters" as const,
      })),
    ],
    [],
  );

  const items = useMemo(() => {
    if (!open) {
      return [];
    }

    const normalizedQuery = normalize(query);
    const paperItems = papers.map((paper) => ({
      id: `paper-${paper.id}`,
      title: paper.title,
      subtitle: `${paper.versions.map((version) => version.source).join(", ")} - ${paper.authors.slice(0, 3).join(", ")}`,
      href: `/papers/${encodeURIComponent(paper.id)}`,
      icon: ArrowUpRight,
      keywords: [
        paper.title,
        paper.authors.join(" "),
        paper.fields.join(" "),
        paper.methods.join(" "),
        paper.datasets.join(" "),
        paper.jelCodes.join(" "),
        paper.versions.map((version) => version.source).join(" "),
      ].join(" "),
      group: "Papers" as const,
    }));
    const allItems = [...navigationItems, ...filterItems, ...paperItems];

    if (!normalizedQuery) {
      return [...navigationItems, ...filterItems.slice(0, 8), ...paperItems.slice(0, 8)];
    }

    return allItems
      .map((item) => ({
        item,
        score: scoreItem(item, normalizedQuery),
      }))
      .filter((result) => result.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 14)
      .map((result) => result.item);
  }, [filterItems, open, papers, query]);

  const loadPaperCommands = useCallback(async () => {
    if (paperStatus === "ready" || paperStatus === "loading") return;
    setPaperStatus("loading");
    try {
      const response = await fetch("/generated/command-catalog.json");
      if (!response.ok) throw new Error("Catalog request failed");
      setPapers((await response.json()) as PaperCommandItem[]);
      setPaperStatus("ready");
    } catch {
      setPaperStatus("error");
    }
  }, [paperStatus]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        resetSearch();
        if (!open) {
          void loadPaperCommands();
        }
        setOpen(!open);
      }

      if (event.key === "Escape") {
        resetSearch();
        setOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loadPaperCommands, open]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  function resetSearch() {
    setQuery("");
    setActiveIndex(0);
  }

  function openPalette() {
    resetSearch();
    setOpen(true);
    void loadPaperCommands();
  }

  function closePalette() {
    resetSearch();
    setOpen(false);
  }

  function navigate(item: PaletteItem) {
    closePalette();
    router.push(item.href);
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, items.length - 1));
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    }

    if (event.key === "Enter" && items[activeIndex]) {
      event.preventDefault();
      navigate(items[activeIndex]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openPalette}
        className="flex h-7 w-full items-center justify-between gap-2 rounded-md border border-[color:var(--border)] bg-[color:var(--bg)] pl-2 pr-1 text-[12px] text-[color:var(--fg-faint)] transition-colors hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Search className="h-3.5 w-3.5 text-[color:var(--fg-faint)]" />
          <span className="truncate">Search...</span>
        </span>
        <kbd className="rounded-[4px] border border-[color:var(--border)] px-1.5 font-mono text-[10px] text-[color:var(--fg-faint)]">
          Cmd K
        </kbd>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 px-3 py-16 sm:px-6"
          style={{ backgroundColor: "var(--overlay)" }}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closePalette();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Command search"
            className="mx-auto max-w-2xl overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--bg-elevated)] shadow-[var(--shadow-pop)]"
          >
            <label className="flex h-12 items-center gap-2 border-b border-[color:var(--border)] px-3">
              <Search className="h-4 w-4 text-[color:var(--fg-faint)]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder="Search papers, sources, fields, methods..."
                className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[color:var(--fg-faint)]"
              />
            </label>

            <div className="max-h-[min(620px,70dvh)] overflow-y-auto p-1.5">
              {items.length > 0 ? (
                <div className="space-y-1">
                  {items.map((item, index) => {
                    const Icon = item.icon;
                    const active = index === activeIndex;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => navigate(item)}
                        className={`grid w-full grid-cols-[24px_1fr_auto] items-center gap-2 rounded-md px-2 py-2 text-left transition ${
                          active
                            ? "bg-[color:var(--bg-active)] text-[color:var(--fg)]"
                            : "text-[color:var(--fg-muted)] hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                        }`}
                      >
                        <span className="grid h-6 w-6 place-items-center rounded-md bg-[color:var(--chip-default-bg)]">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium">
                            {item.title}
                          </span>
                          <span className="mt-0.5 block truncate text-[11.5px] text-[color:var(--fg-faint)]">
                            {item.subtitle}
                          </span>
                        </span>
                        <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">
                          {item.group}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="px-4 py-12 text-center text-[13px] text-[color:var(--fg-muted)]">
                  {paperStatus === "ready" ? "No matching command or paper." : null}
                </div>
              )}
              {paperStatus === "loading" || paperStatus === "error" ? (
                <div role="status" className="px-4 py-3 text-[13px] text-[color:var(--fg-muted)]">
                  {paperStatus === "loading" ? "Loading papers…" : "Couldn't load papers"}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function normalize(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function scoreItem(item: PaletteItem, query: string) {
  const title = normalize(item.title);
  const keywords = normalize(item.keywords);
  const subtitle = normalize(item.subtitle);
  const haystack = `${title} ${keywords} ${subtitle}`;
  const tokens = query.split(/\s+/).filter(Boolean);

  if (title === query) {
    return 100;
  }

  if (title.startsWith(query)) {
    return 80;
  }

  if (title.includes(query)) {
    return 60;
  }

  if (keywords.includes(query)) {
    return 35;
  }

  if (subtitle.includes(query)) {
    return 20;
  }

  if (tokens.length > 1 && tokens.every((token) => haystack.includes(token))) {
    const titleHits = tokens.filter((token) => title.includes(token)).length;
    return 25 + titleHits * 6;
  }

  return 0;
}
