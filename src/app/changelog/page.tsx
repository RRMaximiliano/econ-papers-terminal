type ChangelogKind = "Added" | "Fixed" | "Improved" | "Removed";

type ChangelogEntry = {
  date: string;
  items: Array<{
    kind: ChangelogKind;
    text: string;
  }>;
};

const entries: ChangelogEntry[] = [
  {
    date: "October 25, 2026",
    items: [
      {
        kind: "Improved",
        text: "Smaller deployments render paper pages on first visit, while slim catalog data and shared loading make browsing faster.",
      },
      {
        kind: "Added",
        text: "Stable paper links preserve old IDs with permanent redirects, and archived papers remain available as stubs and in Saved.",
      },
      {
        kind: "Improved",
        text: "Safer refreshes retain prior papers for failed or empty sources and require review whenever app validation, catalog invariants, or source health checks fail.",
      },
    ],
  },
  {
    date: "June 11, 2026",
    items: [
      {
        kind: "Improved",
        text: "Paper Swipe now loads a slim cacheable catalog, cutting the game page payload from about 3MB to under 50KB.",
      },
      {
        kind: "Improved",
        text: "The sidebar shell now persists across page navigation with a subtle route transition, so moving between Feed, Papers, Sources, and About no longer rebuilds the frame.",
      },
      {
        kind: "Improved",
        text: "Watchlist lenses redesigned to match the terminal idiom, with per-lens paper counts.",
      },
      {
        kind: "Added",
        text: "Brand favicon matching the sidebar mark.",
      },
      {
        kind: "Added",
        text: "Paper Swipe judgments now persist between visits, with a session history export.",
      },
      {
        kind: "Added",
        text: "Saved papers can be exported and imported as JSON for backup or moving between browsers.",
      },
      {
        kind: "Added",
        text: "The catalog refresh is checked daily, runs when the catalog is over 60 hours old or on manual request, and auto-merges behind machine-checked invariant gates.",
      },
      {
        kind: "Fixed",
        text: "A deduplication bug that prevented the first canonical paper group from ever merging duplicate records.",
      },
      {
        kind: "Fixed",
        text: "External source links are now protocol-validated during ingestion.",
      },
    ],
  },
  {
    date: "June 3, 2026",
    items: [
      {
        kind: "Fixed",
        text: "Feed watchlist lenses now combine across field, method, and source groups as intersections, while multiple chips inside one group still behave as alternatives.",
      },
      {
        kind: "Removed",
        text: "Removed the For You feed mode because the project is not using an opaque personalization rank.",
      },
      {
        kind: "Improved",
        text: "Paper Swipe has a smoother mobile card deck, swipe hints, thumb-friendly actions, and better drag feedback.",
      },
      {
        kind: "Fixed",
        text: "Paper Swipe detail links now open reliably without being captured by the swipe gesture layer.",
      },
      {
        kind: "Fixed",
        text: "Missing Crossref abstracts now fall back to a clean summary instead of showing source-system placeholder text.",
      },
    ],
  },
  {
    date: "June 2, 2026",
    items: [
      {
        kind: "Added",
        text: "Added Paper Swipe, a browser-local review queue for quickly saving or skipping papers.",
      },
      {
        kind: "Added",
        text: "Added Review of Economics and Statistics to the curated field-journal source set.",
      },
      {
        kind: "Added",
        text: "Added a light/dark theme toggle using Vercel-style light colors and a restrained dark theme.",
      },
      {
        kind: "Improved",
        text: "Reworked the sidebar into a collapsible terminal rail with mobile navigation support.",
      },
      {
        kind: "Improved",
        text: "Centered the main panel so content stays stable when the sidebar opens or collapses.",
      },
    ],
  },
  {
    date: "June 1, 2026",
    items: [
      {
        kind: "Added",
        text: "Expanded the source set beyond NBER, CEPR, WPS, and top-five journals to include AEA field journals and selected applied economics journals.",
      },
      {
        kind: "Improved",
        text: "Added source pages and catalog summaries so ingestion coverage is visible instead of hidden in generated data.",
      },
      {
        kind: "Fixed",
        text: "Search, source filters, field filters, method filters, dataset filters, JEL filters, and saved-only filters now compose on the full catalog page.",
      },
    ],
  },
];

const kindClass: Record<ChangelogKind, string> = {
  Added: "text-[color:var(--chip-green-fg)]",
  Fixed: "text-[color:var(--chip-blue-fg)]",
  Improved: "text-[color:var(--chip-purple-fg)]",
  Removed: "text-[color:var(--chip-red-fg)]",
};

export default function ChangelogPage() {
  return (
    <div>
      <header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
            <span>Project</span>
            <span className="hidden h-px w-6 bg-[color:var(--border-strong)] sm:block" />
            <span>Release notes</span>
          </div>
          <h1 className="mt-3 max-w-4xl text-[27px] font-semibold leading-tight tracking-tight text-[color:var(--fg)] sm:text-[34px]">
            Changelog
          </h1>
          <p className="mt-3 max-w-3xl text-[13px] leading-6 text-[color:var(--fg-muted)]">
            Notable updates to Econ Papers - new features, fixes, and improvements, newest first.
          </p>
        </header>

        <section className="divide-y divide-[color:var(--divider)]">
          {entries.map((entry) => (
            <article
              key={entry.date}
              className="grid gap-3 px-4 py-5 sm:px-6 lg:grid-cols-[150px_minmax(0,1fr)] lg:gap-8"
            >
              <h2 className="font-mono text-[12px] font-medium leading-7 text-[color:var(--fg)]">
                {entry.date}
              </h2>
              <ul className="grid gap-2.5 text-[13px] leading-6 text-[color:var(--fg-muted)]">
                {entry.items.map((item) => (
                  <li
                    key={`${entry.date}-${item.kind}-${item.text}`}
                    className="grid grid-cols-[76px_minmax(0,1fr)] items-start gap-3"
                  >
                    <span
                      className={`pt-[3px] font-mono text-[10px] font-medium uppercase leading-5 tracking-[0.04em] ${kindClass[item.kind]}`}
                    >
                      {item.kind}
                    </span>
                    <span className="min-w-0 pt-px">{item.text}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      </div>
  );
}
