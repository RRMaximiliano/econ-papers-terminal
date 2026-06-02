import catalog from "@/generated/catalog.json";
import { AppShell } from "@/components/shell";
import { fieldJournalSources, sources, topFiveSources } from "@/lib/catalog";

const workingPaperSources = ["NBER", "CEPR", "WPS"];
const fieldScopes = ["Labor", "Public Finance", "Education"];
const nonGoals = [
  "No author prestige score",
  "No hidden paper quality rank",
  "No PDF storage",
  "No uncurated OpenAlex feed in V1",
];

export default function ProjectPage() {
  return (
    <AppShell>
      <div>
        <header className="border-b border-[color:var(--border)] px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
            <span>Project</span>
            <span className="hidden h-px w-6 bg-[color:var(--border-strong)] sm:block" />
            <span>V1 research terminal</span>
          </div>
          <h1 className="mt-3 max-w-4xl text-[27px] font-semibold leading-tight tracking-tight text-[color:var(--fg)] sm:text-[34px]">
            Economics paper discovery for PhD researchers
          </h1>
          <p className="mt-3 max-w-3xl text-[13px] leading-6 text-[color:var(--fg-muted)]">
            This project is a links-first discovery terminal for academic economics papers. It
            surfaces recent work from curated sources and explains why each paper appears through
            deterministic metadata chips, not author prestige or opaque scoring.
          </p>
          <div className="mt-5 grid max-w-3xl grid-cols-2 gap-px overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--border)] sm:grid-cols-4">
            <ProjectMetric
              label="papers"
              value={catalog.canonicalization.canonicalRecords.toString()}
            />
            <ProjectMetric label="sources" value={sources.length.toString()} />
            <ProjectMetric
              label="source records"
              value={catalog.canonicalization.sourceRecords.toString()}
            />
            <ProjectMetric
              label="merged records"
              value={catalog.canonicalization.mergedRecords.toString()}
            />
          </div>
        </header>

        <section className="divide-y divide-[color:var(--divider)]">
          <ProjectSection eyebrow="Scope" title="What the app is for">
            <p>
              The app is tuned for daily scanning in applied microeconomics fields, starting with
              labor, public finance, and education. The interface is meant to make source,
              field, method, dataset, JEL, and version signals visible without turning them into a
              research quality score.
            </p>
            <ChipList items={fieldScopes} />
          </ProjectSection>

          <ProjectSection eyebrow="Sources" title="Curated discovery set">
            <p>
              V1 uses NBER, CEPR, World Bank Policy Research Working Papers, the top-five economics
              journals, AEA field journals, and selected field journals. OpenAlex is intentionally
              left out as a discovery source until it is evaluated for enrichment or deduplication.
            </p>
            <GroupedChips
              groups={[
                { label: "Working papers", items: workingPaperSources },
                { label: "Top five", items: topFiveSources },
                { label: "Field journals", items: fieldJournalSources },
              ]}
            />
          </ProjectSection>

          <ProjectSection eyebrow="Policy" title="What the app does not do">
            <p>
              The project avoids claims that one paper is better than another. Relevance chips are
              deterministic source and metadata labels, and the app stores source links rather than
              downloaded PDFs.
            </p>
            <ChipList items={nonGoals} />
          </ProjectSection>

          <ProjectSection eyebrow="Operations" title="Static catalog workflow">
            <p>
              The current version commits generated catalog artifacts to the repository. Refreshes
              are controlled locally, reviewed through source summaries and diffs, then deployed as
              a static Next.js app.
            </p>
            <div className="mt-4 grid gap-2 font-mono text-[11px] text-[color:var(--fg-muted)]">
              <CommandLine>npm run ingest:deep</CommandLine>
              <CommandLine>npm run summary</CommandLine>
              <CommandLine>npm run validate</CommandLine>
            </div>
          </ProjectSection>
        </section>
      </div>
    </AppShell>
  );
}

function ProjectMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[color:var(--bg)] px-3 py-3">
      <div className="font-mono text-[18px] font-semibold leading-none tabular-nums text-[color:var(--fg)]">
        {value}
      </div>
      <div className="mt-1 font-mono text-[10.5px] text-[color:var(--fg-faint)]">{label}</div>
    </div>
  );
}

function ProjectSection({
  children,
  eyebrow,
  title,
}: {
  children: React.ReactNode;
  eyebrow: string;
  title: string;
}) {
  return (
    <article className="grid gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[180px_minmax(0,1fr)]">
      <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
        {eyebrow}
      </div>
      <div className="max-w-4xl">
        <h2 className="text-[16px] font-medium text-[color:var(--fg)]">{title}</h2>
        <div className="mt-2 text-[13px] leading-6 text-[color:var(--fg-muted)]">{children}</div>
      </div>
    </article>
  );
}

function GroupedChips({
  groups,
}: {
  groups: Array<{ label: string; items: readonly string[] }>;
}) {
  return (
    <div className="mt-4 grid gap-3">
      {groups.map((group) => (
        <div key={group.label} className="grid gap-2 md:grid-cols-[120px_1fr]">
          <div className="pt-1 font-mono text-[10.5px] text-[color:var(--fg-faint)]">
            {group.label}
          </div>
          <ChipList items={group.items} />
        </div>
      ))}
    </div>
  );
}

function ChipList({ items }: { items: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item}
          className="inline-flex h-6 items-center rounded-md bg-[color:var(--chip-default-bg)] px-2 text-[12px] font-medium text-[color:var(--chip-default-fg)]"
        >
          {item}
        </span>
      ))}
    </div>
  );
}

function CommandLine({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-fit rounded-md border border-[color:var(--border)] bg-[color:var(--bg)] px-2 py-1">
      {children}
    </div>
  );
}
