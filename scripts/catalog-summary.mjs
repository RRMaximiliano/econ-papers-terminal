import catalog from "../src/generated/catalog.json" with { type: "json" };

const sourceCounts = countBy(catalog.papers, (paper) => paper.versions[0]?.source ?? "Unknown");
const fieldCounts = countMany(catalog.papers, (paper) => paper.fields);
const methodCounts = countMany(catalog.papers, (paper) => paper.methods);
const datasetCounts = countMany(catalog.papers, (paper) => paper.datasets);

const topJournalStatus = catalog.sourceStatus.topJournals.journals;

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
console.log(`- NBER: ${catalog.sourceStatus.nber.status}, visible ${sourceCounts.NBER ?? 0}, raw ${catalog.sourceStatus.nber.records.length}`);
console.log(`- WPS: ${catalog.sourceStatus.wps.status}, visible ${sourceCounts.WPS ?? 0}, raw ${catalog.sourceStatus.wps.records.length}`);
console.log(`- CEPR: ${catalog.sourceStatus.cepr.status}, visible ${sourceCounts.CEPR ?? 0}, raw ${catalog.sourceStatus.cepr.records.length}`);

for (const [source, status] of Object.entries(topJournalStatus)) {
  console.log(
    `- ${source}: ${status.status}, visible ${status.visibleRecords}, raw ${catalog.sourceStatus.topJournals.records[source]?.length ?? 0}, group ${status.group}`,
  );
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
