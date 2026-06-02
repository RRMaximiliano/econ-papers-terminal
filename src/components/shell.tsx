import { Suspense } from "react";
import { fieldJournalSources, sortedPapers, sources, topFiveSources } from "@/lib/catalog";
import { CollapsibleShell } from "./collapsible-shell";
import { CommandPalette } from "./command-palette";
import { SidebarNav } from "./sidebar-nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const papers = sortedPapers();
  const nberCount = papers.filter((paper) => paper.versions.some((v) => v.source === "NBER")).length;
  const wpsCount = papers.filter((paper) => paper.versions.some((v) => v.source === "WPS")).length;
  const ceprCount = papers.filter((paper) => paper.versions.some((v) => v.source === "CEPR")).length;
  const topFiveCount = papers.filter((paper) =>
    paper.versions.some((v) => topFiveSources.includes(v.source)),
  ).length;
  const fieldJournalCount = papers.filter((paper) =>
    paper.versions.some((v) => fieldJournalSources.includes(v.source)),
  ).length;
  const lensCounts = {
    labor: papers.filter((paper) => paper.fields.includes("Labor")).length,
    publicFinance: papers.filter((paper) => paper.fields.includes("Public Finance")).length,
    education: papers.filter((paper) => paper.fields.includes("Education")).length,
    did: papers.filter((paper) => paper.methods.includes("DiD")).length,
    iv: papers.filter((paper) => paper.methods.includes("IV")).length,
    administrativeData: papers.filter((paper) => paper.datasets.includes("Administrative data")).length,
    nber: nberCount,
    cepr: ceprCount,
    wps: wpsCount,
  };

  return (
    <CollapsibleShell
      command={<CommandPalette papers={papers} />}
      nav={
        <Suspense fallback={<div className="px-2 py-2" />}>
          <SidebarNav
            counts={{
              papers: papers.length,
              sources: sources.length,
              ...lensCounts,
            }}
          />
        </Suspense>
      }
      metrics={
        <div className="mt-auto border-t border-[color:var(--border)] p-2">
          <div className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] p-3 shadow-[var(--shadow-sm)]">
            <div className="text-[11px] font-medium text-[color:var(--fg-faint)]">
              Corpus slice
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 font-mono">
              <Metric value={papers.length.toString()} label="papers" />
              <Metric value={nberCount.toString()} label="NBER" />
              <Metric value={wpsCount.toString()} label="WPS" />
              <Metric value={topFiveCount.toString()} label="Top 5" />
              <Metric value={fieldJournalCount.toString()} label="Field J" />
              <Metric value={ceprCount.toString()} label="CEPR" />
              <Metric value="0" label="PDFs stored" />
            </div>
          </div>
        </div>
      }
    >
      {children}
    </CollapsibleShell>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-md border border-[color:var(--border)] bg-[color:var(--bg-soft)] px-2 py-1.5">
      <div className="text-[14px] font-semibold tabular-nums text-[color:var(--fg)]">{value}</div>
      <div className="text-[10px] text-[color:var(--fg-faint)]">{label}</div>
    </div>
  );
}
