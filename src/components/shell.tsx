import { Suspense } from "react";
import stats from "@/generated/catalog-stats.json";
import { sources } from "@/lib/catalog-meta";
import { CollapsibleShell } from "./collapsible-shell";
import { CommandPalette } from "./command-palette";
import { SidebarNav, SidebarNavFallback } from "./sidebar-nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const counts = { papers: stats.totalPapers, sources: sources.length, ...stats.lensCounts };

  return (
    <CollapsibleShell
      command={<CommandPalette />}
      nav={
        <Suspense fallback={<SidebarNavFallback counts={counts} />}>
          <SidebarNav counts={counts} />
        </Suspense>
      }
    >
      {children}
    </CollapsibleShell>
  );
}
