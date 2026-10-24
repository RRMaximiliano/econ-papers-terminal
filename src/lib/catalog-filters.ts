import {
  fields,
  methods,
  sources,
  type PaperField,
  type PaperMethod,
  type PaperSource,
} from "./catalog-shared";

export type CatalogSortKey = "Latest" | "Title A-Z" | "Source" | "Year";

export type CatalogFilters = {
  query: string;
  source: PaperSource | "All";
  field: PaperField | "All";
  method: PaperMethod | "All";
  dataset: string;
  jel: string;
  savedOnly: boolean;
  sort: CatalogSortKey;
};

type SearchParamReader = {
  get(name: string): string | null;
};

export const initialCatalogFilters: CatalogFilters = {
  query: "",
  source: "All",
  field: "All",
  method: "All",
  dataset: "All",
  jel: "All",
  savedOnly: false,
  sort: "Latest",
};

export const catalogSortOptions: CatalogSortKey[] = ["Latest", "Title A-Z", "Source", "Year"];

export function catalogFiltersFromSearch(
  params: SearchParamReader,
  datasets: readonly string[],
  jelCodes: readonly string[],
): CatalogFilters {
  return {
    ...initialCatalogFilters,
    source: valueIn(params.get("source"), sources) ?? "All",
    field: valueIn(params.get("field"), fields) ?? "All",
    method: valueIn(params.get("method"), methods) ?? "All",
    dataset: valueIn(params.get("dataset"), datasets) ?? "All",
    jel: valueIn(params.get("jel"), jelCodes) ?? "All",
    query: params.get("q") ?? "",
    savedOnly: params.get("saved") === "1",
    sort: valueIn(params.get("sort"), catalogSortOptions) ?? "Latest",
  };
}

export function catalogFiltersToSearch(filters: CatalogFilters) {
  const params = new URLSearchParams();

  if (filters.query.trim()) {
    params.set("q", filters.query.trim());
  }
  if (filters.source !== "All") {
    params.set("source", filters.source);
  }
  if (filters.field !== "All") {
    params.set("field", filters.field);
  }
  if (filters.method !== "All") {
    params.set("method", filters.method);
  }
  if (filters.dataset !== "All") {
    params.set("dataset", filters.dataset);
  }
  if (filters.jel !== "All") {
    params.set("jel", filters.jel);
  }
  if (filters.savedOnly) {
    params.set("saved", "1");
  }
  if (filters.sort !== "Latest") {
    params.set("sort", filters.sort);
  }

  const queryString = params.toString();
  return queryString ? `?${queryString}` : "";
}

function valueIn<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  const candidate = value ?? undefined;
  return allowed.find((allowedValue) => allowedValue === candidate);
}
