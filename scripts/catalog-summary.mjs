import { writeFile, appendFile } from "node:fs/promises";
import catalog from "../src/generated/catalog.json" with { type: "json" };
import snapshot from "../data/generated/source-snapshot.json" with { type: "json" };

const sourceCounts = countBy(catalog.papers, (paper) => paper.versions[0]?.source ?? "Unknown");
const fieldCounts = countMany(catalog.papers, (paper) => paper.fields);
const methodCounts = countMany(catalog.papers, (paper) => paper.methods);
const datasetCounts = countMany(catalog.papers, (paper) => paper.datasets);

const topJournalStatus = catalog.sourceStatus.topJournals.journals;
const sourceQualityRows = buildSourceQualityRows();
const qualityWarnings = buildQualityWarnings(sourceQualityRows);

const markdownIndex = process.argv.indexOf('--markdown');
const markdownPath = markdownIndex === -1 ? null : process.argv[markdownIndex + 1];
if (markdownIndex !== -1 && (!markdownPath || markdownPath.startsWith('--'))) {
  throw new Error('--markdown requires a path');
}
const escapeCell = (value) => String(value ?? 'n/a').replaceAll('|', '\\|').replace(/\r?\n/g, ' ');
const markdown = [
  '## Catalog summary', '', `Generated: ${catalog.generatedAt}`, '',
  '| Source | Status | Visible | Raw | Latest | Empty abstracts | DOI coverage | Failures |',
  '| --- | --- | ---: | ---: | --- | ---: | --- | ---: |',
  ...sourceQualityRows.map((row) => `| ${[row.source, row.status, row.visible, row.raw, row.latestDate, row.emptyAbstracts, row.doiCoverageLabel, row.failures].map(escapeCell).join(' | ')} |`),
  '', '### Quality warnings', '',
  ...(qualityWarnings.length ? qualityWarnings : ['None']).map((warning) => `- ${warning}`), '',
].join('\n');
if (markdownPath) await writeFile(markdownPath, markdown);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);

console.log(`Generated: ${catalog.generatedAt}`);
console.log(
  `Canonical dossiers: ${catalog.canonicalization.canonicalRecords} from ${catalog.canonicalization.sourceRecords} source records (${catalog.canonicalization.mergedRecords} merged)`,
);
console.log("");
printCounts("Sources", sourceCounts);
printCounts("Fields", fieldCounts);
printCounts("Methods", methodCounts);
printCounts("Datasets", datasetCounts, 12);
console.log("");
console.log("Source status");
console.log(`- NBER: ${catalog.sourceStatus.nber.status}, visible ${sourceCounts.NBER ?? 0}, raw ${snapshot.sources.nber.records.length}`);
console.log(`- WPS: ${catalog.sourceStatus.wps.status}, visible ${sourceCounts.WPS ?? 0}, raw ${snapshot.sources.wps.records.length}`);
console.log(`- CEPR: ${catalog.sourceStatus.cepr.status}, visible ${sourceCounts.CEPR ?? 0}, raw ${snapshot.sources.cepr.records.length}`);

for (const [source, status] of Object.entries(topJournalStatus)) {
  console.log(
    `- ${source}: ${status.status}, visible ${status.visibleRecords}, raw ${snapshot.sources.topJournals.records[source]?.length ?? 0}, group ${status.group}`,
  );
}

console.log("");
console.log("Source quality");
for (const row of sourceQualityRows) {
  console.log(
    `- ${row.source}: latest ${row.latestDate ?? "none"} (${row.ageDays ?? "n/a"} days), visible ${row.visible}, raw ${row.raw}, empty abstracts ${row.emptyAbstracts}, DOI ${row.doiCoverageLabel}, failures ${row.failures}`,
  );
}

console.log("");
console.log("Quality warnings");
if (qualityWarnings.length === 0) {
  console.log("- None");
} else {
  for (const warning of qualityWarnings) {
    console.log(`- ${warning}`);
  }
}

if (catalog.canonicalization.mergedGroups.length > 0) {
  console.log("");
  console.log("Merged dossiers");
  for (const group of catalog.canonicalization.mergedGroups) {
    console.log(`- ${group.title} [${group.sources.join(", ")}]`);
  }
}

function countBy(items, keyFn) {
  return items.reduce((counts, item) => {
    const key = keyFn(item);
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function countMany(items, valuesFn) {
  return items.reduce((counts, item) => {
    for (const value of valuesFn(item)) {
      counts[value] = (counts[value] ?? 0) + 1;
    }
    return counts;
  }, {});
}

function printCounts(label, counts, limit) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const visibleEntries = typeof limit === "number" ? entries.slice(0, limit) : entries;

  console.log(label);
  for (const [key, value] of visibleEntries) {
    console.log(`- ${key}: ${value}`);
  }
}

function buildSourceQualityRows() {
  const rows = [
    sourceQualityRow({
      source: "NBER",
      status: catalog.sourceStatus.nber.status,
      records: snapshot.sources.nber.records,
      visible: sourceCounts.NBER ?? 0,
      doiExpected: true,
    }),
    sourceQualityRow({
      source: "WPS",
      status: catalog.sourceStatus.wps.status,
      records: snapshot.sources.wps.records,
      visible: sourceCounts.WPS ?? 0,
      doiExpected: false,
    }),
    sourceQualityRow({
      source: "CEPR",
      status: catalog.sourceStatus.cepr.status,
      records: snapshot.sources.cepr.records,
      visible: sourceCounts.CEPR ?? 0,
      doiExpected: false,
    }),
  ];

  for (const [source, status] of Object.entries(topJournalStatus)) {
    rows.push(
      sourceQualityRow({
        source,
        status: status.status,
        records: snapshot.sources.topJournals.records[source] ?? [],
        visible: sourceCounts[source] ?? 0,
        doiExpected: true,
      }),
    );
  }

  return rows;
}

function sourceQualityRow({ doiExpected, records, source, status, visible }) {
  const raw = records.length;
  const latestDate = latestRecordDate(records);
  const ageDays = latestDate ? daysBetween(latestDate, catalog.generatedAt) : null;
  const emptyAbstracts = records.filter((record) => isEmptyAbstract(record.abstract)).length;
  const doiCount = records.filter((record) => Boolean(normalizeDoi(record.doi))).length;
  const failures =
    status === "error"
      ? 1
      : records.filter((record) => record.detailStatus === "error" || record.error).length;
  const doiCoverage = raw > 0 ? doiCount / raw : null;

  return {
    source,
    status,
    raw,
    visible,
    latestDate,
    ageDays,
    emptyAbstracts,
    doiCount,
    doiCoverage,
    doiCoverageLabel:
      doiCoverage === null ? "n/a" : `${doiCount}/${raw} (${Math.round(doiCoverage * 100)}%)`,
    doiExpected,
    failures,
  };
}

function buildQualityWarnings(rows) {
  const warnings = [];
  const failedRows = rows.filter((row) => row.status === "error");
  const fallbackRows = rows.filter((row) => row.status === "fallback");

  if (failedRows.length > 0) {
    warnings.push(`Source fetch failures: ${failedRows.map((row) => row.source).join(", ")}`);
  }

  if (fallbackRows.length > 0) {
    warnings.push(`Fallback sources active: ${fallbackRows.map((row) => row.source).join(", ")}`);
  }

  for (const row of rows) {
    if (row.raw === 0) {
      warnings.push(`${row.source} returned zero raw records`);
      continue;
    }

    if (row.visible === 0) {
      warnings.push(`${row.source} has zero visible records after field filtering`);
    }

    if (row.ageDays !== null && row.ageDays > 90) {
      warnings.push(`${row.source} latest raw record is ${row.ageDays} days old (${row.latestDate})`);
    }

    if (row.emptyAbstracts / row.raw > 0.5) {
      warnings.push(`${row.source} has ${row.emptyAbstracts}/${row.raw} raw records with empty abstracts`);
    }

    if (row.doiExpected && row.doiCoverage !== null && row.doiCoverage < 0.5) {
      warnings.push(`${row.source} DOI coverage is low: ${row.doiCoverageLabel}`);
    }

    if (row.failures > 0) {
      warnings.push(`${row.source} has ${row.failures} failed record/detail fetches`);
    }
  }

  if (catalog.canonicalization.mergedRecords > 0) {
    warnings.push(
      `Canonicalization merged ${catalog.canonicalization.mergedRecords} duplicate source records across ${catalog.canonicalization.mergedGroups.length} dossiers`,
    );
  }

  return warnings;
}

function latestRecordDate(records) {
  const dates = records
    .map((record) => record.date)
    .filter((date) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date))
    .sort((a, b) => b.localeCompare(a));
  return dates[0] ?? null;
}

function daysBetween(date, generatedAt) {
  const left = Date.parse(`${date}T00:00:00.000Z`);
  const right = Date.parse(generatedAt);
  if (Number.isNaN(left) || Number.isNaN(right)) {
    return null;
  }

  return Math.max(0, Math.floor((right - left) / 86_400_000));
}

function isEmptyAbstract(value) {
  return (
    !value ||
    /^Crossref metadata did not include an abstract/i.test(value) ||
    String(value).trim().length < 20
  );
}

function normalizeDoi(value = "") {
  return String(value)
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .trim()
    .toLowerCase();
}
