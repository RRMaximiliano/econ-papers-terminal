import { resolveAlias } from './stable-ids.mjs';

export function updateArchive({ previousArchive, previousCatalog, currentPapers, aliases }) {
  const current = new Set(currentPapers.map(p => p.id));
  const entries = new Map();
  for (const paper of [...(previousArchive?.papers ?? []), ...(previousCatalog?.papers ?? [])]) {
    if (current.has(resolveAlias(paper.id, aliases)) || aliases[paper.id]) continue;
    const version = paper.versions?.[0];
    entries.set(paper.id, {
      id: paper.id, title: paper.title, authors: paper.authors, date: paper.date,
      source: version?.source ?? paper.source, url: version?.url ?? paper.url,
      label: version?.label ?? paper.label, sourceId: version?.sourceId ?? paper.sourceId,
      doi: paper.identifiers?.doi ?? paper.doi,
    });
  }
  return { papers: [...entries.values()].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)).slice(0, 5000) };
}
