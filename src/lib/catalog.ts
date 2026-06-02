import catalog from "@/generated/catalog.json";

export type PaperSource =
  | "NBER"
  | "CEPR"
  | "WPS"
  | "AER"
  | "QJE"
  | "JPE"
  | "Econometrica"
  | "ReStud"
  | "AEJ Applied"
  | "AEJ Policy"
  | "AEJ Macro"
  | "AEJ Micro"
  | "AER Insights"
  | "JPubE"
  | "JOLE"
  | "EER"
  | "JDE"
  | "EJ";

export type PaperField = "Labor" | "Public Finance" | "Education";

export type PaperMethod =
  | "DiD"
  | "IV"
  | "RD"
  | "RCT"
  | "Event Study"
  | "Structural"
  | "Theory"
  | "Descriptive";

export type PaperVersion = {
  source: PaperSource;
  label: string;
  date: string;
  url: string;
  pdfUrl?: string;
  sourceId?: string;
};

export type PaperIdentifiers = {
  doi?: string;
  titleKey?: string;
  firstAuthorKey?: string;
  sourceIds?: string[];
};

export type Paper = {
  id: string;
  title: string;
  authors: string[];
  year: number;
  date: string;
  abstract: string;
  tldr: string;
  fields: PaperField[];
  methods: PaperMethod[];
  datasets: string[];
  outcomes: string[];
  geography: string[];
  jelCodes: string[];
  reasonChips: string[];
  identifiers?: PaperIdentifiers;
  versions: PaperVersion[];
  sourceNote: string;
};

export const sources: PaperSource[] = [
  "NBER",
  "CEPR",
  "WPS",
  "AER",
  "QJE",
  "JPE",
  "Econometrica",
  "ReStud",
  "AEJ Applied",
  "AEJ Policy",
  "AEJ Macro",
  "AEJ Micro",
  "AER Insights",
  "JPubE",
  "JOLE",
  "EER",
  "JDE",
  "EJ",
];

export const topFiveSources: PaperSource[] = [
  "AER",
  "QJE",
  "JPE",
  "Econometrica",
  "ReStud",
];

export const fieldJournalSources: PaperSource[] = [
  "AEJ Applied",
  "AEJ Policy",
  "AEJ Macro",
  "AEJ Micro",
  "AER Insights",
  "JPubE",
  "JOLE",
  "EER",
  "JDE",
  "EJ",
];

export const methods: PaperMethod[] = [
  "DiD",
  "IV",
  "RD",
  "RCT",
  "Event Study",
  "Structural",
  "Theory",
  "Descriptive",
];

export const fields: PaperField[] = ["Labor", "Public Finance", "Education"];

export const papers = catalog.papers as Paper[];

export function getPaper(id: string) {
  return papers.find((paper) => paper.id === id);
}

export function sortedPapers() {
  return [...papers].sort((a, b) => b.date.localeCompare(a.date));
}

export function allDatasets() {
  return Array.from(new Set(papers.flatMap((paper) => paper.datasets))).sort();
}

export function allJelCodes() {
  return Array.from(new Set(papers.flatMap((paper) => paper.jelCodes))).sort();
}
