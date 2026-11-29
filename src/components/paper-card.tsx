import { ArrowUpRight, CalendarDays, FileText } from "@/components/icons";
import Link from "next/link";
import type { PaperListItem } from "@/lib/catalog";
import { ReasonChip, SourceChip } from "./chips";
import { SaveButton } from "./save-button";

export function paperSourceUrl(paper: PaperListItem) {
  const primaryVersion = paper.versions[0];
  return primaryVersion.pdfUrl ?? primaryVersion.url;
}

export function PaperCard({
  paper,
  compact = false,
  selected = false,
}: {
  paper: PaperListItem;
  compact?: boolean;
  selected?: boolean;
}) {
  const primaryVersion = paper.versions[0];
  const sourceUrl = paperSourceUrl(paper);
  const paperHref = `/papers/${encodeURIComponent(paper.id)}`;

  return (
    <article data-paper-id={paper.id} aria-current={selected ? "true" : undefined} className={`group border-b border-[color:var(--divider)] px-3 py-3 transition hover:bg-[color:var(--bg-hover)] sm:px-4 ${selected ? "bg-[color:var(--bg-active)] shadow-[inset_3px_0_0_var(--focus-ring)]" : ""}`}>
      <div className="flex items-start gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <SourceChip source={primaryVersion.source} />
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[color:var(--faint)]">
              <CalendarDays className="h-3 w-3 opacity-70" />
              {paper.date}
            </span>
            <span className="font-mono text-[11px] text-[color:var(--faint)]">
              {primaryVersion.label}
            </span>
          </div>

          <Link href={paperHref} prefetch={false} className="mt-2 block">
            <h2 className="line-clamp-2 text-[14px] font-medium leading-snug text-[color:var(--fg)] transition group-hover:text-[color:var(--fg)]">
              {paper.title}
            </h2>
          </Link>

          <p className="mt-1 truncate text-[12px] text-[color:var(--fg-muted)]">
            {paper.authors.join(", ")}
          </p>

          {!compact && paper.tldr ? (
            <p className="mt-1.5 line-clamp-2 max-w-3xl text-[12.5px] leading-relaxed text-[color:var(--fg-muted)]">
              {paper.tldr}
            </p>
          ) : null}

          <div className="mt-2 flex flex-wrap gap-1">
            {paper.reasonChips.slice(0, compact ? 4 : 7).map((chip) => (
              <ReasonChip key={chip}>{chip}</ReasonChip>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <SaveButton paperId={paper.id} />
          {sourceUrl ? (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--fg-faint)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
              aria-label={`Open at ${primaryVersion.source}: ${paper.title}`}
              title={primaryVersion.pdfUrl ? "Open PDF" : `Open at ${primaryVersion.source}`}
            >
              {primaryVersion.pdfUrl ? (
                <FileText className="h-3.5 w-3.5" />
              ) : (
                <ArrowUpRight className="h-3.5 w-3.5" />
              )}
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}
