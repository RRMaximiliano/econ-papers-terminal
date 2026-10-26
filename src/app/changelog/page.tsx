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
        kind: "Added",
        text: "The feed remembers your field, method, and source lenses, and shows how many papers are new since your last visit, with Show only new and Mark all seen.",
      },
      {
        kind: "Added",
        text: "Keyboard shortcuts on the feed: j and k move, s saves, o opens the source, Enter opens the paper page, / searches, and ? lists the keys.",
      },
      {
        kind: "Added",
        text: "Paper links never break: old IDs redirect to the current paper, and papers that leave the feed stay available as archived pages and in Saved.",
      },
      {
        kind: "Added",
        text: "Journal articles now link to their earlier NBER, CEPR, or World Bank working-paper versions when the title and first author match.",
      },
      {
        kind: "Added",
        text: "Paper pages have their own titles and link previews, and the site publishes a sitemap.",
      },
      {
        kind: "Improved",
        text: "Related papers are chosen by similarity of title and abstract instead of shared tags.",
      },
      {
        kind: "Improved",
        text: "JEL codes now come only from RePEc, starting with NBER and CEPR papers; the former keyword-based codes are shown as plain-language topics with their own filter.",
      },
      {
        kind: "Improved",
        text: "The feed shows the newest papers immediately instead of waiting for the full catalog to download, and browser code is about 85% smaller.",
      },
      {
        kind: "Improved",
        text: "The arrow on each paper card opens the PDF or source directly, and paper pages lead with the paper, keeping record details under About this record.",
      },
      {
        kind: "Improved",
        text: "Search behaves the same on the feed, the catalog, and the command palette, ignores accents, and matches words in any order.",
      },
      {
        kind: "Improved",
        text: "Catalog refreshes run every three days, keep the previous papers for any source that fails, and wait for review instead of publishing a degraded catalog.",
      },
      {
        kind: "Fixed",
        text: "Masthead items such as Recent Referees and corrigenda no longer appear as papers, and real papers with Index in the title are no longer dropped.",
      },
      {
        kind: "Fixed",
        text: "Pages show a clear error with Retry when data fails to load, instead of an empty list, and no longer flash the light theme on load in dark mode.",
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
        text: "The daily catalog refresh now auto-merges behind machine-checked invariant gates.",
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
