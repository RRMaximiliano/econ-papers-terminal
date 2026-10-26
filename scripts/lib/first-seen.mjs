import { paperKeys, resolveAlias } from './stable-ids.mjs';

export const firstSeenKeys = paper => [paper.id, ...(paper.identifiers?.sourceIds ?? []), ...paperKeys(paper)];

export function assignFirstSeen(papers, previousCatalog, generatedAt) {
  const aliases = previousCatalog?.aliases ?? {};
  const lookup = new Map();
  for (const paper of previousCatalog?.papers ?? []) {
    if (!paper.firstSeen) continue;
    for (const key of [...firstSeenKeys(paper), resolveAlias(paper.id, aliases)]) {
      const old = lookup.get(key);
      if (!old || paper.firstSeen < old) lookup.set(key, paper.firstSeen);
    }
  }
  return papers.map(paper => ({ ...paper, firstSeen: [...firstSeenKeys(paper), resolveAlias(paper.id, aliases)]
    .map(key => lookup.get(key)).filter(Boolean).sort()[0] ?? generatedAt.slice(0, 10) }));
}
