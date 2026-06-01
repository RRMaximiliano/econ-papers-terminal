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
import Link from "next/link";
import { notFound } from "next/navigation";
import { PaperCard } from "@/components/paper-card";
import { ReasonChip, SourceChip } from "@/components/chips";
import { SaveButton } from "@/components/save-button";
import { AppShell } from "@/components/shell";
import type { Paper } from "@/lib/catalog";
import { getPaper, papers } from "@/lib/catalog";

type PageProps = {
  params: Promise<{ id: string }>;
};

export function generateStaticParams() {
  return papers.map((paper) => ({ id: paper.id }));
}

export default async function PaperPage({ params }: PageProps) {
  const { id } = await params;
  const paper = getPaper(id);

  if (!paper) {
    notFound();
  }

  const primaryVersion = paper.versions[0];
  const relatedPapers = getRelatedPapers(paper);

  return (
    <AppShell>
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
                <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">
                  {paper.year}
                </span>
              </div>
              <h1 className="mt-3 max-w-4xl text-[26px] font-semibold leading-tight tracking-tight sm:text-[32px]">
                {paper.title}
              </h1>
              <p className="mt-3 text-[13px] leading-relaxed text-[color:var(--fg-muted)]">
                {paper.authors.join(", ")}
              </p>
            </div>

            <SaveButton paperId={paper.id} />
          </div>

          <div className="mt-5 grid gap-2 sm:grid-cols-3 lg:max-w-3xl">
            <HeaderMetric label="Source versions" value={paper.versions.length.toString()} />
            <HeaderMetric label="Latest record" value={paper.date} />
            <HeaderMetric label="Primary source" value={primaryVersion.source} />
          </div>
        </header>

        <div className="grid gap-0 lg:grid-cols-[1fr_340px]">
          <main className="min-w-0 border-b border-[color:var(--border)] lg:border-b-0 lg:border-r lg:border-[color:var(--border)]">
            <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
              <SectionLabel>TL;DR</SectionLabel>
              <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-[color:var(--fg)]">
                {paper.tldr}
              </p>
              <div className="mt-4 flex flex-wrap gap-1">
                {paper.reasonChips.map((chip) => (
                  <ReasonChip key={chip}>{chip}</ReasonChip>
                ))}
              </div>
            </section>

            <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
              <SectionLabel icon={Tags}>Why this appears</SectionLabel>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <ChipGroup
                  label="Source"
                  values={paper.versions.map((version) => version.source)}
                  source
                />
                <ChipGroup label="Field" values={paper.fields} />
                <ChipGroup label="Method and data" values={[...paper.methods, ...paper.datasets]} />
              </div>
              <p className="mt-3 max-w-3xl text-[12.5px] leading-5 text-[color:var(--fg-muted)]">
                This is a source-and-tag match. It is not ranked by author affiliation, citation
                count, or hidden quality score.
              </p>
            </section>

            <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
              <SectionLabel icon={FileText}>Abstract</SectionLabel>
              <p className="mt-2 max-w-3xl text-[14px] leading-7 text-[color:var(--fg-muted)]">
                {paper.abstract}
              </p>
            </section>

            <section className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
              <SectionLabel icon={CalendarDays}>Versions and source links</SectionLabel>
              <div className="mt-3 divide-y divide-[color:var(--divider)] rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] shadow-[var(--shadow-sm)]">
                {paper.versions.map((version) => (
                  <div
                    key={`${version.source}-${version.sourceId}`}
                    className="grid gap-2 px-3 py-3 text-[13px] sm:grid-cols-[1fr_auto]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <SourceChip source={version.source} />
                        <span className="min-w-0 truncate font-medium text-[color:var(--fg)]">
                          {version.label}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10.5px] text-[color:var(--fg-faint)]">
                        <span>{version.date}</span>
                        {version.sourceId ? <span>{version.sourceId}</span> : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 sm:justify-end">
                      {version.pdfUrl ? (
                        <SourceLink href={version.pdfUrl} label="PDF" />
                      ) : null}
                      <SourceLink href={version.url} label="Source" />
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

          <aside className="px-4 py-5 sm:px-6">
            <SectionLabel>Properties</SectionLabel>
            <div className="mt-3 space-y-4">
              <Property label="Fields" values={paper.fields} />
              <Property label="Methods" values={paper.methods} />
              <Property label="Datasets" values={paper.datasets} />
              <Property label="Outcomes" values={paper.outcomes} />
              <Property label="Geography" values={paper.geography} />
              <Property label="JEL" values={paper.jelCodes} />
            </div>

            <div className="mt-6 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-3 shadow-[var(--shadow-sm)]">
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

            <div className="mt-6 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-3 shadow-[var(--shadow-sm)]">
              <SectionLabel icon={Info}>Source note</SectionLabel>
              <p className="mt-2 text-[12.5px] leading-5 text-[color:var(--fg-muted)]">
                {paper.sourceNote}
              </p>
            </div>
          </aside>
        </div>
      </article>
    </AppShell>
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

function SourceLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[color:var(--border)] px-2 text-[12px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
    >
      {label}
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}

function ChipGroup({
  label,
  source = false,
  values,
}: {
  label: string;
  source?: boolean;
  values: string[];
}) {
  return (
    <div className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-3 shadow-[var(--shadow-sm)]">
      <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">{label}</div>
      <div className="mt-2 flex flex-wrap gap-1">
        {values.map((value) =>
          source ? (
            <SourceChip key={value} source={value as Paper["versions"][number]["source"]} />
          ) : (
            <ReasonChip key={value}>{value}</ReasonChip>
          ),
        )}
      </div>
    </div>
  );
}

function Property({ label, values }: { label: string; values: string[] }) {
  return (
    <div>
      <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">
        {label}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {values.length > 0 ? (
          values.map((value) => <ReasonChip key={value}>{value}</ReasonChip>)
        ) : (
          <span className="text-[12px] text-[color:var(--fg-faint)]">None tagged</span>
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
        overlap(candidate.jelCodes, paper.jelCodes) * 2 +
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
