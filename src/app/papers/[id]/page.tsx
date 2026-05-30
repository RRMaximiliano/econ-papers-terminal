import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReasonChip, SourceChip } from "@/components/chips";
import { SaveButton } from "@/components/save-button";
import { AppShell } from "@/components/shell";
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
              <SectionLabel>Abstract</SectionLabel>
              <p className="mt-2 max-w-3xl text-[14px] leading-7 text-[color:var(--fg-muted)]">
                {paper.abstract}
              </p>
            </section>

            <section className="px-4 py-5 sm:px-6">
              <SectionLabel>Versions and source links</SectionLabel>
              <div className="mt-3 divide-y divide-[color:var(--divider)] rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] shadow-[var(--shadow-sm)]">
                {paper.versions.map((version) => (
                  <a
                    key={`${version.source}-${version.sourceId}`}
                    href={version.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-[13px] transition hover:bg-[color:var(--bg-hover)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <SourceChip source={version.source} />
                      <span className="truncate">{version.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-[color:var(--fg-faint)]">
                      {version.date}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </span>
                  </a>
                ))}
              </div>
            </section>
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
              <SectionLabel>Source note</SectionLabel>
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

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">
      {children}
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
        {values.map((value) => (
          <ReasonChip key={value}>{value}</ReasonChip>
        ))}
      </div>
    </div>
  );
}
