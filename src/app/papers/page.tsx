import { PapersBrowser } from "@/components/papers-browser";
import { AppShell } from "@/components/shell";
import { allDatasets, allJelCodes, sortedPapers } from "@/lib/catalog";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PapersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const saved = params?.saved === "1";

  return (
    <AppShell>
      <PapersBrowser
        papers={sortedPapers()}
        datasets={allDatasets()}
        jelCodes={allJelCodes()}
        initialSavedOnly={saved}
      />
    </AppShell>
  );
}
