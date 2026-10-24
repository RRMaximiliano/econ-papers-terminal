import "server-only";

import catalog from "@/generated/catalog.json";
import {
  sources,
  type CatalogSummary,
  type Paper,
  type PaperCommandItem,
  type PaperListItem,
} from "@/lib/catalog-shared";

export * from "@/lib/catalog-shared";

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
