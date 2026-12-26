"use client";

import { BookMarked, Check, Clipboard, Download, FileText, Search, Upload } from "@/components/icons";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { loadArchive } from "@/lib/client-data";
import type { ArchiveEntry } from "@/lib/catalog-meta";
import { PaperCard } from "./paper-card";
import { importSavedPaperIds, migrateSavedPaperAliases, removeSavedPaperId, useSavedPapers } from "./save-button";
import { LoadingRows } from "./loading-rows";
import { LoadError } from "./load-error";
import { useListCatalog } from "./use-list-catalog";

const subscribeHydration = () => () => undefined;

export function SavedView() {
  const savedIds = useSavedPapers();
  const hydrated = useSyncExternalStore(subscribeHydration, () => true, () => false);
  const enabled = hydrated && savedIds.length > 0;
  const [copyState, setCopyState] = useState<"idle" | "copied" | "blocked">("idle");
  const [importState, setImportState] = useState<"idle" | "imported" | "invalid">("idle");
  const importInputRef = useRef<HTMLInputElement>(null);
  const { papers, status, retry } = useListCatalog({ enabled });
  const { archive, status: archiveStatus, retry: retryArchive } = useSavedArchive({ enabled });
  const loadingPapers = !hydrated || status === "loading" || archiveStatus === "loading";
  const ready = status === "ready" && archiveStatus === "ready";
  const resolvedIds = useMemo(() => new Set(savedIds.map(id => archive.aliases[id] ?? id)), [savedIds, archive.aliases]);
  useEffect(() => {
    if (ready) migrateSavedPaperAliases(archive.aliases);
  }, [ready, archive.aliases, savedIds]);
  const archivedPapers = archive.papers.filter(entry => resolvedIds.has(entry.id));
  const knownIds = new Set([...papers.map(paper => paper.id), ...archive.papers.map(entry => entry.id)]);
  const missingIds = [...resolvedIds].filter(id => !knownIds.has(id));

  const savedPapers = useMemo(
    () => papers.filter((paper) => resolvedIds.has(paper.id)),
    [papers, resolvedIds],
  );
  const sourceCount = new Set(savedPapers.flatMap((paper) => paper.versions.map((v) => v.source)))
    .size;
  const pdfLinkCount = savedPapers.filter((paper) =>
    paper.versions.some((version) => version.pdfUrl),
  ).length;

  async function copySourceLinks() {
    const text = savedPapers
      .map((paper) => {
        const primary = paper.versions[0];
        return `${paper.title}\n${paper.authors.join(", ")}\n${primary.url}`;
      })
      .join("\n\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
    } catch {
      setCopyState("blocked");
    }

    window.setTimeout(() => setCopyState("idle"), 1600);
  }

  function exportSaved() {
    const payload = {
      exportedAt: new Date().toISOString(),
      source: "econ-papers-terminal",
      papers: savedPapers.map((paper) => ({
        id: paper.id,
        title: paper.title,
        authors: paper.authors,
        url: paper.versions[0]?.url ?? null,
      })),
      // IDs whose papers dropped out of the current catalog still travel:
      ids: savedIds,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = "saved-papers.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(href), 0);
  }

  async function onImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const ids = Array.isArray(parsed)
        ? parsed // bare array of id strings
        : [
            ...(Array.isArray(parsed?.ids) ? parsed.ids : []),
            ...(Array.isArray(parsed?.papers)
              ? parsed.papers.map((p: { id?: unknown }) => p?.id)
              : []),
          ];
      const valid = ids.filter((id: unknown): id is string => typeof id === "string" && id.trim() !== "");
      if (valid.length === 0) {
        setImportState("invalid");
      } else {
        importSavedPaperIds(valid);
        setImportState("imported");
      }
    } catch {
      setImportState("invalid");
    }
    window.setTimeout(() => setImportState("idle"), 1600);
  }

  return (
    <div>
      <header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-[12px] font-medium text-[color:var(--fg-faint)]">
              Saved desk
            </div>
            <h1 className="mt-1.5 text-[24px] font-semibold tracking-tight sm:text-[28px]">
              Saved papers
            </h1>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--fg-muted)]">
              A browser-local reading queue. No account, no server sync, no PDF storage.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/papers"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[color:var(--border)] px-2.5 text-[12px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
            >
              <Search className="h-3.5 w-3.5" />
              Browse catalog
            </Link>
            <button
              type="button"
              onClick={copySourceLinks}
              disabled={savedPapers.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[color:var(--border)] px-2.5 text-[12px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {copyState === "copied" ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Clipboard className="h-3.5 w-3.5" />
              )}
              {copyState === "copied"
                ? "Copied"
                : copyState === "blocked"
                  ? "Copy blocked"
                  : "Copy links"}
            </button>
            <button
              type="button"
              onClick={exportSaved}
              disabled={savedIds.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[color:var(--border)] px-2.5 text-[12px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={onImportFile}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[color:var(--border)] px-2.5 text-[12px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Upload className="h-3.5 w-3.5" />
              {importState === "imported"
                ? "Imported"
                : importState === "invalid"
                  ? "Invalid file"
                  : "Import"}
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-2 sm:grid-cols-3 lg:max-w-2xl">
          <Metric label="Saved" value={savedIds.length.toString()} />
          <Metric label="Sources" value={sourceCount.toString()} />
          <Metric label="PDF links" value={pdfLinkCount.toString()} />
        </div>
      </header>

      {loadingPapers ? (
        <LoadingRows />
      ) : status === "error" || archiveStatus === "error" ? (
        <LoadError retry={() => { retry(); retryArchive(); }} />
      ) : savedPapers.length > 0 ? (
        <section>
          {savedPapers.map((paper) => (
            <PaperCard key={paper.id} paper={paper} />
          ))}
        </section>
      ) : savedIds.length === 0 ? (
        <section className="grid min-h-[420px] place-items-center px-6 py-16 text-center">
          <div className="max-w-sm">
            <div className="mx-auto grid h-10 w-10 place-items-center rounded-lg border border-[color:var(--border)] bg-[color:var(--bg-soft)]">
              <BookMarked className="h-4 w-4 text-[color:var(--fg-faint)]" />
            </div>
            <h2 className="mt-4 text-[15px] font-medium text-[color:var(--fg)]">
              No saved papers yet
            </h2>
            <p className="mt-2 text-[13px] leading-6 text-[color:var(--fg-muted)]">
              Use the star on any paper row or dossier to build a local reading queue.
            </p>
            <Link
              href="/papers"
              className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md bg-[color:var(--fg)] px-3 text-[12px] font-medium text-[color:var(--fg-on-fill)]"
            >
              <FileText className="h-3.5 w-3.5" />
              Open papers
            </Link>
          </div>
        </section>
      ) : null}
      {ready && archivedPapers.length > 0 ? <section className="border-t border-[color:var(--border)] px-4 py-5 sm:px-6">
        <h2 className="text-[15px] font-medium">No longer in the current feed ({archivedPapers.length})</h2>
        {archivedPapers.map(entry => <div key={entry.id} className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-4">
          <div><a href={entry.url} target="_blank" rel="noreferrer" className="text-[14px] font-medium hover:underline">{entry.title}</a>
            <p className="mt-1 text-[12px] text-[color:var(--fg-muted)]">{entry.authors.join(", ")}</p>
            <p className="mt-1 text-[12px] text-[color:var(--fg-faint)]">{entry.date}</p></div>
          <button type="button" className="text-[12px] text-[color:var(--fg-muted)] hover:underline" onClick={() => removeSavedPaperId(entry.id)}>Remove</button>
        </div>)}
      </section> : null}
      {ready && missingIds.length > 0 ? <div className="border-t border-[color:var(--border)] px-4 py-5 text-[13px] sm:px-6">
        {missingIds.length} saved {missingIds.length === 1 ? "id" : "ids"} could not be found{" "}
        <button type="button" className="underline" onClick={() => missingIds.forEach(removeSavedPaperId)}>Remove</button>
      </div> : null}
    </div>
  );
}


function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-3 py-2 shadow-[var(--shadow-sm)]">
      <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">{label}</div>
      <div className="mt-1 font-mono text-[14px] font-medium text-[color:var(--fg)]">
        {value}
      </div>
    </div>
  );
}

function useSavedArchive({ enabled = true }: { enabled?: boolean } = {}) {
  const [archive, setArchive] = useState<{ aliases: Record<string, string>; papers: ArchiveEntry[] }>({ aliases: {}, papers: [] });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setStatus("loading"); setAttempt(value => value + 1); }, []);
  useEffect(() => {
    if (!enabled) return;
    let ignore = false;
    async function load() {
      try {
        const next = await loadArchive();
        if (!ignore) { setArchive(next); setStatus("ready"); }
      } catch { if (!ignore) setStatus("error"); }
    }
    void load();
    return () => { ignore = true; };
  }, [attempt, enabled]);
  return { archive, status: enabled ? status : "idle", retry };
}
