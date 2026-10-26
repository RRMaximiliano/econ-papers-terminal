export function normalizeSearchText(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export type SearchablePaper = {
  title: string;
  authors: string[];
  fields: string[];
  methods: string[];
  datasets: string[];
  topics: string[];
  jelCodes: string[];
  outcomes?: string[];
  versions: { source: string }[];
};

export function paperSearchText(paper: SearchablePaper): string {
  return normalizeSearchText([
    paper.title, ...paper.authors, ...paper.fields, ...paper.methods,
    ...(paper.outcomes ?? []), ...paper.datasets, ...paper.topics, ...paper.jelCodes,
    ...paper.versions.map((version) => version.source),
  ].join(" "));
}

export function matchesQuery(searchText: string, query: string): boolean {
  const normalizedQuery = normalizeSearchText(query);
  return !normalizedQuery || normalizedQuery.split(" ").every((token) => searchText.includes(token));
}
