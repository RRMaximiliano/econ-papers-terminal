import { Suspense } from "react";
import { paperCommandItems, sources } from "@/lib/catalog";
import { CollapsibleShell } from "./collapsible-shell";
import { CommandPalette } from "./command-palette";
import { SidebarNav } from "./sidebar-nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const papers = paperCommandItems();
  const lensCounts = getLensCounts(papers);

  return (
    <CollapsibleShell
      command={<CommandPalette />}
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
    >
      {children}
    </CollapsibleShell>
  );
}

function getLensCounts(papers: ReturnType<typeof paperCommandItems>) {
  const counts = {
    labor: 0,
    publicFinance: 0,
    education: 0,
    did: 0,
    iv: 0,
    administrativeData: 0,
    nber: 0,
    cepr: 0,
    wps: 0,
  };

  for (const paper of papers) {
    if (paper.fields.includes("Labor")) counts.labor += 1;
    if (paper.fields.includes("Public Finance")) counts.publicFinance += 1;
    if (paper.fields.includes("Education")) counts.education += 1;
    if (paper.methods.includes("DiD")) counts.did += 1;
    if (paper.methods.includes("IV")) counts.iv += 1;
    if (paper.datasets.includes("Administrative data")) counts.administrativeData += 1;
    if (paper.versions.some((version) => version.source === "NBER")) counts.nber += 1;
    if (paper.versions.some((version) => version.source === "CEPR")) counts.cepr += 1;
    if (paper.versions.some((version) => version.source === "WPS")) counts.wps += 1;
  }

  return counts;
}
