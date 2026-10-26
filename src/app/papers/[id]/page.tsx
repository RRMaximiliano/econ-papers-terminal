import {
  ArrowLeft,
  CalendarDays,
  ExternalLink,
  FileText,
  Fingerprint,
  Info,
  Link as LinkIcon,
  Tags,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { PaperCard } from "@/components/paper-card";
import { ReasonChip, SourceChip } from "@/components/chips";
import { SaveButton } from "@/components/save-button";
import type { Paper } from "@/lib/catalog";
import { getPaper, getRelatedIds, resolvePaper, paperAbstractDisplay, papers } from "@/lib/catalog";

type PageProps = {
  params: Promise<{ id: string }>;
};

// Render paper pages on first visit and cache them, instead of prebuilding all of them.
// Prebuilding ~1,350 pages stored ~300 MB per deployment and exhausted Vercel deployment storage.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const result = resolvePaper(decodeURIComponent(id));
  if (!result) notFound();
  if (result.kind === "alias") permanentRedirect(`/papers/${encodeURIComponent(result.targetId)}`);
  if (result.kind === "archived") return { title: result.entry.title };
  const paper = result.paper;

  const abstract = paper.abstract?.trim();
  const description = paper.tldr?.trim() || (abstract
    ? abstract.slice(0, 200).trimEnd() + (abstract.length > 200 ? "…" : "")
    : undefined);
  const canonical = `/papers/${encodeURIComponent(paper.id)}`;

  return {
    title: paper.title,
    description,
    alternates: { canonical },
    openGraph: {
      title: paper.title,
      description,
      type: "article",
      url: canonical,
    },
  };
}

export default async function PaperPage({ params }: PageProps) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);
  const result = resolvePaper(decodedId);
  if (!result) notFound();
  if (result.kind === "alias") permanentRedirect(`/papers/${encodeURIComponent(result.targetId)}`);
  if (result.kind === "archived") {
    const entry = result.entry;
    return <article><header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
      <Link href="/papers" className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--fg-muted)]"><ArrowLeft className="h-3.5 w-3.5" />Papers</Link>
      <div className="mt-4"><SourceChip source={entry.source} /></div>
      <h1 className="mt-3 max-w-4xl text-[26px] font-semibold leading-tight tracking-tight sm:text-[32px]">{entry.title}</h1>
      <p className="mt-3 text-[13px] text-[color:var(--fg-muted)]">{entry.authors.join(", ")}</p>
      <p className="mt-3 text-[13px] text-[color:var(--fg-muted)]">{entry.date}</p>
      <p className="my-5 text-[14px]">This paper is no longer in the current feed.</p>
      <ExternalAction href={entry.url} label="Open at source" icon={LinkIcon} />
    </header></article>;
  }
  const paper = result.paper;

  const primaryVersion = paper.versions[0];
  const workingVersions = paper.versions.filter(version => isWorkingPaper(version.source));
  const hasPublished = paper.versions.some(version => !isWorkingPaper(version.source));
  const relatedIds = getRelatedIds(paper.id);
  const relatedPapers = relatedIds.length
    ? relatedIds.map(getPaper).filter((candidate): candidate is Paper => candidate !== undefined)
    : getRelatedPapers(paper);
  const abstractDisplay = paperAbstractDisplay(paper);
  const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
  const tldrIsLead = normalize(paper.abstract ?? "").startsWith(
    normalize(paper.tldr.replace(/(\.\.\.|…)$/, "")),
  );

  return (
    <article>
        <header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
          <Link
            href="/papers"
            className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-[12px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Papers
          </Link>

          <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-4xl">
              <div className="flex flex-wrap items-center gap-1.5">
                {paper.versions.map((version) => (
                  <SourceChip key={`${version.source}-${version.sourceId}`} source={version.source} />
                ))}
                <span className="inline-flex h-[18px] items-center rounded-[3px] bg-[color:var(--chip-default-bg)] px-[5px] font-mono text-[11px] leading-none text-[color:var(--chip-default-fg)]">
                  {paper.year}
                </span>
              </div>
              <h1 className="mt-3 max-w-4xl text-[26px] font-semibold leading-tight tracking-tight sm:text-[32px]">
                {paper.title}
              </h1>
              {hasPublished && workingVersions.length > 0 ? (
                <p className="mt-2 text-[13px] text-[color:var(--fg-muted)]">
                  Also circulated as {workingVersions.map(version => `${version.source} ${(version.sourceId ?? version.label).replace(/^(?:nber-|cepr-|wps-)?(?:wps|dp|w)/i, "")} (${version.date.slice(0, 4)})`).join(", ")}
                </p>
              ) : null}
              <p className="mt-3 text-[13px] leading-relaxed text-[color:var(--fg-muted)]">
                {paper.authors.join(", ")}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:justify-end">
              {primaryVersion.pdfUrl ? (
                <ExternalAction href={primaryVersion.pdfUrl} label="PDF" icon={FileText} />
              ) : null}
              <ExternalAction href={primaryVersion.url} label="Source" icon={LinkIcon} />
              <SaveButton paperId={paper.id} />
            </div>
          </div>

          <div className="mt-5 grid gap-2 sm:grid-cols-3 lg:max-w-3xl">
            <HeaderMetric label="Source versions" value={paper.versions.length.toString()} />
            <HeaderMetric label="Latest record" value={paper.date} />
            <HeaderMetric label="Primary source" value={primaryVersion.source} />
          </div>
        </header>

        <div className="grid gap-0 lg:grid-cols-[1fr_340px]">
          <main className="min-w-0 border-b border-[color:var(--border)] lg:border-b-0 lg:border-r lg:border-[color:var(--border)]">
            {paper.tldr && !tldrIsLead ? (
              <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
                <SectionLabel>Summary</SectionLabel>
                <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-[color:var(--fg)]">
                  {paper.tldr}
                </p>
                <div className="mt-4 flex flex-wrap gap-1">
                  {paper.reasonChips.map((chip) => (
                    <ReasonChip key={chip}>{chip}</ReasonChip>
                  ))}
                </div>
              </section>
            ) : (
              <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
                <div className="flex flex-wrap gap-1">
                  {paper.reasonChips.map((chip) => (
                    <ReasonChip key={chip}>{chip}</ReasonChip>
                  ))}
                </div>
              </section>
            )}

            <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
              <SectionLabel icon={Tags}>Metadata matches</SectionLabel>
              <div className="mt-3 grid gap-px overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--border)] shadow-[var(--shadow-sm)] md:grid-cols-3">
                <MetadataSummary
                  label="Sources"
                  values={paper.versions.map((version) => version.source)}
                  source
                />
                <MetadataSummary label="Fields" values={paper.fields} />
                <MetadataSummary
                  label="Methods and data"
                  values={[...paper.methods, ...paper.datasets]}
                />
              </div>
            </section>

            <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
              <SectionLabel icon={FileText}>{abstractDisplay.label}</SectionLabel>
              <p className="mt-2 max-w-3xl text-[14px] leading-7 text-[color:var(--fg-muted)]">
                {abstractDisplay.text}
              </p>
            </section>

            <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
              <SectionLabel icon={CalendarDays}>Source versions</SectionLabel>
              <div className="mt-3 overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] shadow-[var(--shadow-sm)]">
                <div className="hidden grid-cols-[92px_minmax(0,1fr)_92px_154px] border-b border-[color:var(--divider)] bg-[color:var(--bg-soft)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)] md:grid">
                  <span>Source</span>
                  <span>Record</span>
                  <span>Date</span>
                  <span className="text-right">Links</span>
                </div>
                {paper.versions.map((version) => (
                  <div
                    key={`${version.source}-${version.sourceId}`}
                    className="grid gap-3 border-b border-[color:var(--divider)] px-3 py-3 text-[13px] last:border-b-0 md:grid-cols-[92px_minmax(0,1fr)_92px_154px] md:items-center"
                  >
                    <div className="flex items-center gap-2">
                      <SourceChip source={version.source} />
                      <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)] md:hidden">
                        {version.date}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium leading-snug text-[color:var(--fg)]">
                        {isWorkingPaper(version.source) ? "Working paper" : "Published"} · {version.label}
                      </div>
                      {version.sourceId ? (
                        <div className="mt-0.5 truncate font-mono text-[10.5px] text-[color:var(--fg-faint)]">
                          {version.sourceId}
                        </div>
                      ) : null}
                    </div>
                    <div className="hidden font-mono text-[11px] text-[color:var(--fg-muted)] md:block">
                      {version.date}
                    </div>
                    <div className="flex items-center gap-1.5 md:justify-end">
                      {version.pdfUrl ? (
                        <ExternalAction href={version.pdfUrl} label="PDF" icon={FileText} compact />
                      ) : null}
                      <ExternalAction href={version.url} label="Source" icon={LinkIcon} compact />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {relatedPapers.length > 0 ? (
              <section className="px-4 py-5 sm:px-6">
                <SectionLabel icon={LinkIcon}>Related papers</SectionLabel>
                <div className="mt-3 overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] shadow-[var(--shadow-sm)]">
                  {relatedPapers.map((relatedPaper) => (
                    <PaperCard key={relatedPaper.id} paper={relatedPaper} compact />
                  ))}
                </div>
              </section>
            ) : null}
          </main>

          <aside className="space-y-4 px-4 py-5 sm:px-6">
            <MetadataPanel title="Research tags">
              <Property label="Fields" values={paper.fields} />
              <Property label="Methods" values={paper.methods} />
              <Property label="Datasets" values={paper.datasets} />
            </MetadataPanel>

            <MetadataPanel title="Classification">
              <Property label="Outcomes" values={paper.outcomes} />
              <Property label="Geography" values={paper.geography} />
              <Property label="Topics" values={paper.topics} />
              <Property label="JEL" values={paper.jelCodes} emptyText="Not available" />
              {paper.jelCodes.length > 0 ? (
                <p className="text-[11px] text-[color:var(--fg-faint)]">via RePEc</p>
              ) : null}
            </MetadataPanel>

            <div className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-3 shadow-[var(--shadow-sm)]">
              <SectionLabel icon={Fingerprint}>Canonical identifiers</SectionLabel>
              <div className="mt-3 space-y-2">
                <Identifier label="Dossier ID" value={paper.id} />
                <Identifier label="DOI" value={paper.identifiers?.doi} />
                <Identifier label="Title key" value={paper.identifiers?.titleKey} />
                <Identifier
                  label="Source IDs"
                  value={paper.identifiers?.sourceIds?.join(", ")}
                />
              </div>
            </div>

            <div className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-3 shadow-[var(--shadow-sm)]">
              <SectionLabel icon={Info}>Source note</SectionLabel>
              <p className="mt-2 text-[12.5px] leading-5 text-[color:var(--fg-muted)]">
                {paper.sourceNote}
              </p>
            </div>
          </aside>
        </div>
      </article>
  );
}

function SectionLabel({
  children,
  icon: Icon,
}: {
  children: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--fg-faint)]">
      {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
      {children}
    </div>
  );
}

function HeaderMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-3 py-2 shadow-[var(--shadow-sm)]">
      <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">{label}</div>
      <div className="mt-1 truncate font-mono text-[12px] text-[color:var(--fg)]">{value}</div>
    </div>
  );
}

function ExternalAction({
  compact = false,
  href,
  icon: Icon,
  label,
}: {
  compact?: boolean;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  if (!href) {
    return null;
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1.5 rounded-md border border-[color:var(--border)] bg-[color:var(--bg)] text-[12px] font-medium text-[color:var(--fg-muted)] transition hover:border-[color:var(--border-strong)] hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] ${
        compact ? "h-7 px-2" : "h-8 px-2.5"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
      <ExternalLink className="h-3 w-3 opacity-70" />
    </a>
  );
}

function MetadataSummary({
  label,
  source = false,
  values,
}: {
  label: string;
  source?: boolean;
  values: string[];
}) {
  return (
    <div className="bg-[color:var(--bg)] p-3">
      <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
        {label}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {values.length > 0 ? (
          values.map((value) =>
            source ? (
              <SourceChip key={value} source={value as Paper["versions"][number]["source"]} />
            ) : (
              <ReasonChip key={value}>{value}</ReasonChip>
            ),
          )
        ) : (
          <span className="text-[12px] text-[color:var(--fg-faint)]">None tagged</span>
        )}
      </div>
    </div>
  );
}

function MetadataPanel({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <div className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-3 shadow-[var(--shadow-sm)]">
      <SectionLabel>{title}</SectionLabel>
      <div className="mt-3 space-y-4">{children}</div>
    </div>
  );
}

function Property({ label, values, emptyText = "None tagged" }: { label: string; values: string[]; emptyText?: string }) {
  return (
    <div>
      <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">
        {label}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {values.length > 0 ? (
          values.map((value) => <ReasonChip key={value}>{value}</ReasonChip>)
        ) : (
          <span className="text-[12px] text-[color:var(--fg-faint)]">{emptyText}</span>
        )}
      </div>
    </div>
  );
}

function Identifier({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">{label}</div>
      <div className="mt-0.5 break-words font-mono text-[11px] leading-5 text-[color:var(--fg-muted)]">
        {value || "None"}
      </div>
    </div>
  );
}

function getRelatedPapers(paper: Paper) {
  return papers
    .filter((candidate) => candidate.id !== paper.id)
    .map((candidate) => ({
      paper: candidate,
      score:
        overlap(candidate.fields, paper.fields) * 6 +
        overlap(candidate.methods, paper.methods) * 4 +
        overlap(candidate.topics, paper.topics) * 2 +
        overlap(candidate.datasets, paper.datasets),
    }))
    .filter((candidate) => candidate.score > 0)
    .sort((a, b) => b.score - a.score || b.paper.date.localeCompare(a.paper.date))
    .slice(0, 4)
    .map((candidate) => candidate.paper);
}

function overlap(left: string[], right: string[]) {
  return left.filter((value) => right.includes(value)).length;
}

function isWorkingPaper(source: string) {
  return ["NBER", "CEPR", "WPS"].includes(source);
}
