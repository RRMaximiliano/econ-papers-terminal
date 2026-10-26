/** Recount only records represented in the published, field-filtered catalog. */
export function recountPublished(papers, canonicalization, sourcePapers, journals) {
  const publishedIds = new Set(papers.map((paper) => paper.id));
  const sourceIds = new Set(papers.flatMap((paper) => [
    ...(paper.identifiers?.sourceIds ?? []),
    ...paper.versions.map((version) => version.sourceId),
  ]).filter(Boolean));
  const retainedIds = new Set(sourcePapers.filter((paper) =>
    publishedIds.has(paper.id) || paper.versions.some((version) => sourceIds.has(version.sourceId)),
  ).map((paper) => paper.id));
  for (const [source, entry] of Object.entries(journals)) {
    entry.visibleRecords = papers.filter((paper) => paper.versions.some((version) => version.source === source)).length;
  }
  const sourceRecords = papers.reduce((total, paper) => total + paper.versions.length, 0);
  return {
    sourceRecords,
    canonicalRecords: papers.length,
    mergedRecords: sourceRecords - papers.length,
    mergedGroups: canonicalization.mergedGroups.filter((group) => group.ids.some((id) => retainedIds.has(id))),
  };
}
