export const requiredSourceMinimums = {
  nber: { label: "NBER", rawRecords: 50 },
  wps: { label: "WPS", rawRecords: 20 },
  cepr: { label: "CEPR", rawRecords: 10 },
};

export const requiredTopJournals = [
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

export const minimumTopJournalRawRecords = 20;

function recordCount(value) {
  return Array.isArray(value) ? value.length : 0;
}

function visiblePaperCount(papers, source) {
  return papers.filter(
    (paper) =>
      Array.isArray(paper?.versions) &&
      paper.versions.some((version) => version?.source === source),
  ).length;
}

/**
 * Source-health checks used only for a freshly ingested catalog. They are
 * intentionally stricter than the structural validator: a fallback or
 * partially successful run is valid for local inspection but cannot auto-merge.
 */
export function sourceHealthFailures(catalog) {
  const failures = [];
  const papers = Array.isArray(catalog?.papers) ? catalog.papers : [];
  const sourceStatus = catalog?.sourceStatus;

  if (!sourceStatus || typeof sourceStatus !== "object") {
    return ["sourceStatus is missing"];
  }

  for (const [key, minimum] of Object.entries(requiredSourceMinimums)) {
    const status = sourceStatus[key];
    if (status?.status !== "ok") {
      failures.push(`${minimum.label} status is ${JSON.stringify(status?.status ?? "missing")}`);
    }

    const rawRecords = recordCount(status?.records);
    if (rawRecords < minimum.rawRecords) {
      failures.push(
        `${minimum.label} returned ${rawRecords} raw records (minimum ${minimum.rawRecords})`,
      );
    }

    const visibleRecords = visiblePaperCount(papers, minimum.label);
    if (visibleRecords < 1) {
      failures.push(`${minimum.label} produced no visible catalog papers`);
    }
  }

  const topJournals = sourceStatus.topJournals;
  if (topJournals?.status !== "ok") {
    failures.push(
      `top-journal aggregate status is ${JSON.stringify(topJournals?.status ?? "missing")}`,
    );
  }

  for (const source of requiredTopJournals) {
    const journal = topJournals?.journals?.[source];
    if (journal?.status !== "ok") {
      failures.push(`${source} status is ${JSON.stringify(journal?.status ?? "missing")}`);
    }

    const rawRecords = recordCount(topJournals?.records?.[source]);
    if (rawRecords < minimumTopJournalRawRecords) {
      failures.push(
        `${source} returned ${rawRecords} raw records (minimum ${minimumTopJournalRawRecords})`,
      );
    }

    if (!Number.isFinite(journal?.visibleRecords) || journal.visibleRecords < 1) {
      failures.push(`${source} produced no visible journal records`);
    }

    if (visiblePaperCount(papers, source) < 1) {
      failures.push(`${source} produced no visible catalog papers`);
    }
  }

  return failures;
}
