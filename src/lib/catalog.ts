import archive from "@/generated/archive.json";
import aliases from "@/generated/aliases.json";
import type { ArchiveEntry } from "./catalog-meta";
import catalog from "@/generated/catalog.json";
import type { CatalogSummary, Paper, PaperCommandItem, PaperListItem } from "./catalog-meta";
import { sources } from "./catalog-meta";

// Client components must import from "./catalog-meta" so the full catalog JSON stays out of browser bundles.
export * from "./catalog-meta";

export const papers = catalog.papers as Paper[];
const sortedPaperList = [...papers].sort((a, b) => b.date.localeCompare(a.date));
const listPaperItems = sortedPaperList.map(toPaperListItem);
const commandPaperItems = sortedPaperList.map(toPaperCommandItem);
const datasetList = Array.from(new Set(papers.flatMap((paper) => paper.datasets))).sort();
const jelCodeList = Array.from(new Set(papers.flatMap((paper) => paper.jelCodes))).sort();

export function getPaper(id: string) {
  return papers.find((paper) => paper.id === id);
}

export function sortedPapers() {
  return sortedPaperList;
}

export function paperListItems() {
  return listPaperItems;
}

export function paperCommandItems() {
  return commandPaperItems;
}

export function catalogSummary(): CatalogSummary {
  const latestDate = sortedPaperList[0]?.date ?? "";
  return {
    totalPapers: sortedPaperList.length,
    totalSources: sources.length,
    latestDate,
    latestDateCount: sortedPaperList.filter((paper) => paper.date === latestDate).length,
  };
}

export function allDatasets() {
  return datasetList;
}

export function allJelCodes() {
  return jelCodeList;
}

function toPaperListItem(paper: Paper): PaperListItem {
  return {
    id: paper.id,
    title: paper.title,
    authors: paper.authors,
    year: paper.year,
    date: paper.date,
    tldr: paper.tldr,
    fields: paper.fields,
    methods: paper.methods,
    datasets: paper.datasets,
    outcomes: paper.outcomes,
    jelCodes: paper.jelCodes,
    reasonChips: paper.reasonChips,
    versions: paper.versions,
  };
}

function toPaperCommandItem(paper: Paper): PaperCommandItem {
  return {
    id: paper.id,
    title: paper.title,
    authors: paper.authors,
    fields: paper.fields,
    methods: paper.methods,
    datasets: paper.datasets,
    jelCodes: paper.jelCodes,
    versions: paper.versions,
  };
}

export function resolvePaper(id: string):
  | { kind: "current"; paper: Paper }
  | { kind: "alias"; targetId: string }
  | { kind: "archived"; entry: ArchiveEntry }
  | null {
  const paper = getPaper(id);
  if (paper) return { kind: "current", paper };
  const targetId = (aliases as Record<string, string>)[id];
  if (targetId) return { kind: "alias", targetId };
  const entry = (archive.papers as ArchiveEntry[]).find(entry => entry.id === id);
  return entry ? { kind: "archived", entry } : null;
}
