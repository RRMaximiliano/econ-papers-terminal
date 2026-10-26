export function carryForwardPapers({ previousCatalog, degradedSources, currentPapers }) {
  const degraded = new Set(degradedSources);
  const present = new Set(currentPapers.map((paper) => paper.id));
  return (previousCatalog?.papers ?? []).filter((paper) => {
    if (!degraded.has(paper.versions[0]?.source) || present.has(paper.id)) return false;
    present.add(paper.id);
    return true;
  });
}

export function degradedSourceEntries(sources, journalSources) {
  const entries = [['NBER', sources.nber], ['WPS', sources.wps], ['CEPR', sources.cepr]];
  for (const { source } of journalSources) {
    const entry = sources.topJournals.journals[source] ?? (sources.topJournals.journals[source] = { status: 'error', visibleRecords: 0 });
    entries.push([source, entry]);
  }
  return entries.filter(([, entry]) => ['error', 'empty'].includes(entry.status));
}
