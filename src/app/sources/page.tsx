import { ExternalLink } from "lucide-react";
import catalog from "@/generated/catalog.json";
import { SourceChip } from "@/components/chips";
import { AppShell } from "@/components/shell";
import type { PaperSource } from "@/lib/catalog";
import { fieldJournalSources, papers, topFiveSources } from "@/lib/catalog";

type SourceRow = {
  key: string;
  label: string;
  status: string;
  visible: number;
  raw: number | string;
  total: number | string;
  endpoint?: string;
  note?: string | null;
  source?: PaperSource;
};

export default function SourcesPage() {
  const status = catalog.sourceStatus;
  const journalStatuses = status.topJournals.journals as Record<
    string,
    {
      endpoint?: string;
      group?: string;
      status?: string;
      title?: string;
      totalResults?: number;
    }
  >;
  const journalRecords = status.topJournals.records as Record<string, unknown[] | undefined>;
  const rows: SourceRow[] = [
    {
      key: "nber",
      label: "NBER Working Papers",
      source: "NBER",
      status: status.nber.status,
      visible: visibleCount("NBER"),
      raw: status.nber.records.length,
      total: status.nber.totalResults,
      endpoint: status.nber.endpoint,
    },
    {
      key: "wps",
      label: "World Bank Policy Research Working Papers",
      source: "WPS",
      status: status.wps.status,
      visible: visibleCount("WPS"),
      raw: status.wps.records.length,
      total: status.wps.totalResults,
      endpoint: status.wps.endpoint,
    },
    {
      key: "cepr",
      label: "CEPR Discussion Papers",
      source: "CEPR",
      status: status.cepr.status,
      visible: visibleCount("CEPR"),
      raw: status.cepr.records.length || status.cepr.fixtureRecords,
      total: status.cepr.status === "fallback" ? "fixture" : status.cepr.totalResults,
      endpoint: status.cepr.endpoint,
      note: status.cepr.reason,
    },
    ...[...topFiveSources, ...fieldJournalSources].map((source) => {
      const journal = journalStatuses[source];
      return {
        key: source,
        label: journal?.title ?? source,
        source,
        status: journal?.status ?? "unknown",
        visible: visibleCount(source),
        raw: journalRecords[source]?.length ?? 0,
        total: journal?.totalResults ?? 0,
        endpoint: journal?.endpoint,
        note: journal?.group,
      };
    }),
  ];

  return (
    <AppShell>
      <div>
        <header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
          <div className="text-[12px] font-medium text-[color:var(--fg-faint)]">
            Source monitor
          </div>
          <h1 className="mt-1.5 text-[24px] font-semibold tracking-tight sm:text-[28px]">
            Ingestion status
          </h1>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--fg-muted)]">
            Shows source reachability, raw records fetched, and visible papers after the field
            filter. Classifications are deterministic app tags, not source quality scores.
          </p>
          <div className="mt-3 font-mono text-[11px] text-[color:var(--fg-faint)]">
            Generated {catalog.generatedAt}
          </div>
          <div className="mt-4 grid max-w-xl grid-cols-3 gap-2 font-mono">
            <Metric label="Source records" value={catalog.canonicalization.sourceRecords.toString()} />
            <Metric
              label="Dossiers"
              value={catalog.canonicalization.canonicalRecords.toString()}
            />
            <Metric label="Merged" value={catalog.canonicalization.mergedRecords.toString()} />
          </div>
        </header>

        <section className="divide-y divide-[color:var(--divider)]">
          {rows.map((row) => (
            <article
              key={row.key}
              className="grid gap-3 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(220px,1fr)_110px_110px_110px_minmax(240px,1.4fr)]"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {row.source ? <SourceChip source={row.source} /> : null}
                  <h2 className="text-[14px] font-medium text-[color:var(--fg)]">
                    {row.label}
                  </h2>
                </div>
                {row.note ? (
                  <p className="mt-2 max-w-2xl text-[12px] leading-5 text-[color:var(--fg-muted)]">
                    {row.note}
                  </p>
                ) : null}
              </div>

              <Metric label="Status" value={row.status} />
              <Metric label="Visible" value={row.visible.toString()} />
              <Metric label="Raw" value={row.raw.toString()} />

              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">
                  Endpoint
                </div>
                {row.endpoint ? (
                  <a
                    href={row.endpoint}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-[color:var(--fg-muted)] transition hover:text-[color:var(--fg)]"
                  >
                    <span className="truncate">{row.endpoint}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : (
                  <div className="mt-1 text-[12px] text-[color:var(--fg-faint)]">None</div>
                )}
                <div className="mt-1 font-mono text-[10.5px] text-[color:var(--fg-faint)]">
                  total: {row.total}
                </div>
              </div>
            </article>
          ))}
        </section>
      </div>
    </AppShell>
  );
}

function visibleCount(source: PaperSource) {
  return papers.filter((paper) => paper.versions.some((version) => version.source === source))
    .length;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">{label}</div>
      <div className="mt-1 font-mono text-[13px] font-medium text-[color:var(--fg)]">
        {value}
      </div>
    </div>
  );
}
