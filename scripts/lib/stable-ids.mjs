import { normalizeDoi, slugify } from './ingest-core.mjs';

export function resolveAlias(id, aliases) {
  const seen = new Set();
  while (aliases[id]) {
    if (seen.has(id)) throw new Error(`Alias cycle: ${id}`);
    seen.add(id);
    id = aliases[id];
  }
  return id;
}

export function paperKeys(paper) {
  const keys = [];
  const doi = normalizeDoi(paper.identifiers?.doi ?? paper.doi ?? '');
  if (doi) keys.push(`doi:${doi}`);
  for (const version of paper.versions ?? []) {
    if (!version.sourceId) continue;
    keys.push(`src:${version.source}:${version.sourceId}`);
    const value = normalizeDoi(version.sourceId);
    if (/^10\.\d+\//.test(value)) keys.push(`doi:${value}`);
  }
  return [...new Set(keys)];
}

export function sourceLevelIds(paper) {
  return (paper.versions ?? []).filter(v => v.sourceId).map(v => {
    const value = normalizeDoi(v.sourceId);
    if (/^10\.\d+\//.test(value)) return `${slugify(v.source)}-${slugify(value)}`;
    const prefix = slugify(v.source);
    return v.sourceId.startsWith(`${prefix}-`) ? v.sourceId : `${prefix}-${slugify(v.sourceId)}`;
  });
}

export function assignStableIds({ papers, previous }) {
  const aliases = { ...(previous.aliases ?? {}) };
  const oldPapers = [...(previous.catalog?.papers ?? []), ...(previous.archive?.papers ?? [])];
  const lookup = new Map();
  for (const paper of oldPapers) {
    for (const key of paperKeys(paper)) {
      const ids = lookup.get(key) ?? new Set();
      ids.add(resolveAlias(paper.id, aliases));
      lookup.set(key, ids);
    }
  }
  const assigned = papers.map(paper => {
    const matches = [...new Set(paperKeys(paper).flatMap(key => [...(lookup.get(key) ?? [])]))].sort();
    const members = sourceLevelIds(paper).sort();
    const id = matches[0] ?? members[0];
    if (!id) throw new Error(`No source id for ${paper.title}`);
    for (const other of [...matches, ...members]) if (other !== id) aliases[other] = id;
    return { ...paper, id };
  });
  const current = new Set(assigned.map(p => p.id));
  if (current.size !== assigned.length) {
    const seen = new Set();
    const duplicates = [...new Set(assigned.map(p => p.id).filter(id => seen.has(id) || !seen.add(id)))];
    const details = duplicates.map(id => `${id}: ${assigned.filter(p => p.id === id).map(p => JSON.stringify(p.title)).join(' | ')}`);
    throw new Error(`Stable id collision between current papers:\n${details.join('\n')}`);
  }
  const valid = new Set([...current, ...oldPapers.map(p => p.id)]);
  for (const id of Object.keys(aliases)) {
    const target = resolveAlias(id, aliases);
    if (id === target || current.has(id) || !valid.has(target)) delete aliases[id];
    else aliases[id] = target;
  }
  return { papers: assigned, aliases: Object.fromEntries(Object.entries(aliases).sort(([a], [b]) => a.localeCompare(b))) };
}
