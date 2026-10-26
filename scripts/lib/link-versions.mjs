import { titleKey, firstAuthorKey, normalizeComparableText } from './ingest-core.mjs';

const working = source => ['NBER', 'CEPR', 'WPS'].includes(source);
const tokens = title => new Set(normalizeComparableText(title).split(/\s+/).filter(Boolean));
const lastNames = authors => new Set(authors.map(author => firstAuthorKey([author])).filter(Boolean));
const overlap = (a, b) => [...a].filter(value => b.has(value)).length;

export function linkArchivedVersions({ papers, archive, aliases }) {
  const additions = new Map();
  const links = [];
  const nextAliases = { ...aliases };
  for (const entry of [...archive.papers].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!working(entry.source) || !entry.sourceId || !entry.label) continue;
    const candidates = [];
    for (const paper of papers) {
      if (entry.id === paper.id || entry.date > paper.date) continue;
      const sources = paper.versions.map(v => v.source);
      if (!sources.some(source => !working(source)) && !sources.some(source => working(source) && source !== entry.source)) continue;
      const author = firstAuthorKey(entry.authors);
      if (!author || author !== firstAuthorKey(paper.authors)) continue;
      const a = tokens(entry.title), b = tokens(paper.title);
      const shared = overlap(a, b);
      const score = shared / (a.size + b.size - shared);
      let rule;
      if (titleKey(entry.title) && titleKey(entry.title) === titleKey(paper.title)) rule = 'exact-title-author';
      else if (a.size >= 4 && b.size >= 4 && score >= 0.8 &&
        (entry.authors.length < 2 || paper.authors.length < 2 || overlap(lastNames(entry.authors), lastNames(paper.authors)) >= 2)) rule = 'near-title-author';
      if (rule) candidates.push({ paper, rule, score, distance: Date.parse(paper.date) - Date.parse(entry.date) });
    }
    candidates.sort((a, b) => Number(b.rule === 'exact-title-author') - Number(a.rule === 'exact-title-author') || b.score - a.score || a.distance - b.distance || a.paper.id.localeCompare(b.paper.id));
    if (!candidates.length) continue;
    const { paper, rule } = candidates[0];
    additions.set(paper.id, [...(additions.get(paper.id) ?? []), entry]);
    nextAliases[entry.id] = paper.id;
    links.push({ paperId: paper.id, archivedId: entry.id, rule });
  }
  const removed = new Set(links.map(link => link.archivedId));
  return {
    papers: papers.map(paper => {
      const entries = additions.get(paper.id);
      if (!entries) return paper;
      const versions = new Map(paper.versions.map(v => [`${v.source}:${v.sourceId}`, { ...v }]));
      for (const { source, label, date, url, sourceId } of entries) {
        const key = `${source}:${sourceId}`;
        if (!versions.has(key)) versions.set(key, { source, label, date, url, sourceId });
      }
      return { ...paper, versions: [...versions.values()].sort((a, b) => b.date.localeCompare(a.date) || a.source.localeCompare(b.source) || a.sourceId.localeCompare(b.sourceId)),
        identifiers: { ...paper.identifiers, sourceIds: [...new Set([...(paper.identifiers?.sourceIds ?? []), ...entries.map(e => e.sourceId)])] } };
    }),
    archive: { ...archive, papers: archive.papers.filter(entry => !removed.has(entry.id)) },
    aliases: Object.fromEntries(Object.entries(nextAliases).sort(([a], [b]) => a.localeCompare(b))), links,
  };
}
