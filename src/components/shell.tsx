import { Suspense } from "react";
import { sortedPapers, sources } from "@/lib/catalog";
import { CollapsibleShell } from "./collapsible-shell";
import { CommandPalette } from "./command-palette";
import { SidebarNav } from "./sidebar-nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const papers = sortedPapers();
  const nberCount = papers.filter((paper) => paper.versions.some((v) => v.source === "NBER")).length;
  const wpsCount = papers.filter((paper) => paper.versions.some((v) => v.source === "WPS")).length;
  const ceprCount = papers.filter((paper) => paper.versions.some((v) => v.source === "CEPR")).length;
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
      metrics={null}
    >
      {children}
    </CollapsibleShell>
  );
}
