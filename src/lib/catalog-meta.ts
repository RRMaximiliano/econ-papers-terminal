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
  | "EJ"
  | "ReStat";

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

export type PaperListItem = Pick<
  Paper,
  | "id"
  | "title"
  | "authors"
  | "year"
  | "date"
  | "tldr"
  | "fields"
  | "methods"
  | "datasets"
  | "outcomes"
  | "jelCodes"
  | "reasonChips"
  | "versions"
>;

export type PaperGameItem = PaperListItem & Pick<Paper, "abstract">;

export type PaperCommandItem = Pick<
  Paper,
  "id" | "title" | "authors" | "fields" | "methods" | "datasets" | "jelCodes" | "versions"
>;

export type CatalogSummary = {
  totalPapers: number;
  totalSources: number;
  latestDate: string;
  latestDateCount: number;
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
  "ReStat",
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
  "ReStat",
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

const missingCrossrefAbstractPattern = /^Crossref metadata did not include an abstract/i;
const missingAbstractText = "Abstract not available from source metadata yet.";

function normalizeComparableText(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function hasInformativeText(text: string, title = "") {
  const value = text.trim();

  if (value.length < 40 || missingCrossrefAbstractPattern.test(value)) {
    return false;
  }

  if (title && normalizeComparableText(value) === normalizeComparableText(title)) {
    return false;
  }

  return true;
}

export function hasUsableAbstract(paper: Pick<Paper, "abstract" | "title">) {
  return hasInformativeText(paper.abstract, paper.title);
}

export function paperAbstractDisplay(paper: Pick<Paper, "abstract" | "tldr" | "title">) {
  if (hasUsableAbstract(paper)) {
    return {
      label: "Abstract",
      text: paper.abstract.trim(),
      hasAbstract: true,
    };
  }

  if (hasInformativeText(paper.tldr, paper.title)) {
    return {
      label: "Summary",
      text: paper.tldr.trim(),
      hasAbstract: false,
    };
  }

  return {
    label: "Abstract",
    text: missingAbstractText,
    hasAbstract: false,
  };
}

export type ArchiveEntry = {
  id: string; title: string; authors: string[]; date: string;
  source: PaperSource; url: string; doi?: string;
};
