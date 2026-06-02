import { PapersBrowser } from "@/components/papers-browser";
import { AppShell } from "@/components/shell";
import {
  allDatasets,
  allJelCodes,
  catalogSummary,
  fields,
  methods,
  sources,
} from "@/lib/catalog";
import type { PaperField, PaperMethod, PaperSource } from "@/lib/catalog";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PapersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const saved = params?.saved === "1";
  const datasets = allDatasets();
  const jelCodes = allJelCodes();
  const source = valueIn(params?.source, sources) ?? "All";
  const field = valueIn(params?.field, fields) ?? "All";
  const method = valueIn(params?.method, methods) ?? "All";
  const dataset = valueIn(params?.dataset, datasets) ?? "All";
  const jel = valueIn(params?.jel, jelCodes) ?? "All";
  const filterKey = [source, field, method, dataset, jel, saved ? "saved" : "all"].join(":");

  return (
    <AppShell>
      <PapersBrowser
        key={filterKey}
        summary={catalogSummary()}
        datasets={datasets}
        jelCodes={jelCodes}
        initialSavedOnly={saved}
        initialSource={source as PaperSource | "All"}
        initialField={field as PaperField | "All"}
        initialMethod={method as PaperMethod | "All"}
        initialDataset={dataset}
        initialJel={jel}
      />
    </AppShell>
  );
}

function valueIn<T extends string>(value: string | string[] | undefined, allowed: T[]) {
  const candidate = Array.isArray(value) ? value[0] : value;
  return allowed.find((allowedValue) => allowedValue === candidate);
}
