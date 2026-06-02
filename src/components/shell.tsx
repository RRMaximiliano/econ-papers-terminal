import {
  Activity,
  BookMarked,
  Database,
  FileText,
  FlaskConical,
  Library,
  Radio,
  Search,
} from "lucide-react";
import Link from "next/link";
import { fieldJournalSources, sortedPapers, topFiveSources } from "@/lib/catalog";
import { CommandPalette } from "./command-palette";

const nav = [
  { href: "/", label: "Feed", icon: Radio },
  { href: "/papers", label: "Papers", icon: FileText },
  { href: "/papers?field=Labor", label: "Fields", icon: Library },
  { href: "/papers?method=DiD", label: "Methods", icon: FlaskConical },
  { href: "/papers?dataset=Administrative%20data", label: "Datasets", icon: Database },
  { href: "/sources", label: "Sources", icon: Activity },
  { href: "/saved", label: "Saved", icon: BookMarked },
];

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

  return (
    <div className="min-h-dvh bg-[color:var(--bg)] text-[color:var(--fg)]">
      <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[248px_1fr]">
        <aside className="hidden border-r border-[color:var(--border)] bg-[color:var(--sidebar)] lg:block">
          <div className="sticky top-0 flex h-dvh flex-col">
            <div className="border-b border-[color:var(--border)] px-3 py-3">
              <Link href="/" className="flex items-center gap-2">
                <span className="grid h-[26px] w-[26px] place-items-center rounded-md bg-[color:var(--fg)] font-mono text-[12px] font-bold text-[color:var(--fg-on-fill)]">
                  E
                </span>
                <span>
                  <span className="block text-[14px] font-semibold leading-none tracking-tight">Econ Papers</span>
                  <span className="mt-0.5 block text-[11px] text-[color:var(--fg-faint)]">
                    Research terminal
                  </span>
                </span>
              </Link>
            </div>

            <div className="border-b border-[color:var(--border)] px-2 py-2">
              <CommandPalette papers={papers} />
            </div>

            <nav className="space-y-0.5 px-2 py-2">
              {nav.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                  >
                    <Icon className="h-3.5 w-3.5 text-[color:var(--fg-faint)]" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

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
          </div>
        </aside>

        <main className="min-w-0">
          <div className="sticky top-0 z-20 border-b border-[color:var(--border)] bg-[color:var(--bg-translucent)] px-3 py-2 backdrop-blur lg:hidden">
            <div className="flex items-center justify-between">
              <Link href="/" className="flex items-center gap-2 text-[14px] font-semibold">
                <span className="grid h-7 w-7 place-items-center rounded-md bg-[color:var(--fg)] font-mono text-[12px] font-bold text-[color:var(--fg-on-fill)]">
                  E
                </span>
                Econ Papers
              </Link>
              <Link
                href="/papers"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[color:var(--border)]"
                aria-label="Search papers"
              >
                <Search className="h-4 w-4" />
              </Link>
            </div>
          </div>
          {children}
        </main>
      </div>
    </div>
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
