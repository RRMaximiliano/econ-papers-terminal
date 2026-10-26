"use client";

import { BookMarked, Check, Clipboard, Download, FileText, Search, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { PaperCard } from "./paper-card";
import { importSavedPaperIds, useSavedPapers } from "./save-button";
import { LoadError } from "./load-error";
import { useListCatalog } from "./use-list-catalog";

export function SavedView() {
  const savedIds = useSavedPapers();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "blocked">("idle");
  const [importState, setImportState] = useState<"idle" | "imported" | "invalid">("idle");
  const importInputRef = useRef<HTMLInputElement>(null);
  const { papers, status, retry } = useListCatalog();
  const loadingPapers = status === "loading";

  const savedPapers = useMemo(
    () => papers.filter((paper) => savedIds.includes(paper.id)),
    [papers, savedIds],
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
          <Metric label="Saved" value={savedPapers.length.toString()} />
          <Metric label="Sources" value={sourceCount.toString()} />
          <Metric label="PDF links" value={pdfLinkCount.toString()} />
        </div>
      </header>

      {loadingPapers ? (
        <LoadingRows />
      ) : status === "error" ? (
        <LoadError retry={retry} />
      ) : savedPapers.length > 0 ? (
        <section>
          {savedPapers.map((paper) => (
            <PaperCard key={paper.id} paper={paper} />
          ))}
        </section>
      ) : (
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
      )}
    </div>
  );
}

function LoadingRows() {
  return (
    <div className="divide-y divide-[color:var(--divider)]">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="px-4 py-4 sm:px-6">
          <div className="h-3 w-16 rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-3 h-4 w-3/4 rounded bg-[color:var(--chip-default-bg)]" />
          <div className="mt-2 h-3 w-1/2 rounded bg-[color:var(--chip-default-bg)]" />
        </div>
      ))}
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
