import { createHash } from 'node:crypto';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { computeRelated } from './related.mjs';
import { paperIdsFromCatalog } from './paper-ids.mjs';

export const LIST_KEYS = ['id', 'title', 'authors', 'year', 'date', 'firstSeen', 'tldr', 'fields', 'methods', 'datasets', 'outcomes', 'topics', 'jelCodes', 'reasonChips', 'versions'];
export const toListItem = paper => Object.fromEntries(LIST_KEYS.map(key => [key, paper[key]]));
export const toAbstractsMap = papers => Object.fromEntries(papers.map(paper => [paper.id, paper.abstract]));

export function slimSourceStatus(sources) {
  return Object.fromEntries(Object.entries(sources).map(([key, value]) => {
    if (Array.isArray(value)) return [key, value];
    if (!value || typeof value !== 'object') return [key, value];
    return [key, Object.fromEntries(Object.entries(value).map(([name, entry]) => {
      if (name === 'records') return Array.isArray(entry)
        ? ['rawCount', entry.length]
        : ['rawCounts', Object.fromEntries(Object.entries(entry).map(([source, records]) => [source, records.length]))];
      return [name, entry && typeof entry === 'object' && !Array.isArray(entry) ? slimSourceStatus({ entry }).entry : entry];
    }))];
  }));
}

export function catalogStats(papers, canonicalization) {
  const latestDate = papers.map(p => p.date).sort((a, b) => b.localeCompare(a))[0] ?? '';
  const lensCounts = { labor: 0, publicFinance: 0, education: 0, did: 0, iv: 0, administrativeData: 0, nber: 0, cepr: 0, wps: 0 };
  const firstSeenCounts = {};
  const facetCounts = { fields: {}, methods: {}, sources: {} };
  for (const p of papers) {
    if (p.firstSeen) firstSeenCounts[p.firstSeen] = (firstSeenCounts[p.firstSeen] ?? 0) + 1;
    for (const [facet, values] of [['fields', p.fields], ['methods', p.methods], ['sources', new Set(p.versions.map(v => v.source))]]) {
      for (const value of values) facetCounts[facet][value] = (facetCounts[facet][value] ?? 0) + 1;
    }
    for (const [key, values, value] of [
      ['labor', p.fields, 'Labor'], ['publicFinance', p.fields, 'Public Finance'], ['education', p.fields, 'Education'],
      ['did', p.methods, 'DiD'], ['iv', p.methods, 'IV'], ['administrativeData', p.datasets, 'Administrative data'],
      ['nber', p.versions.map(v => v.source), 'NBER'], ['cepr', p.versions.map(v => v.source), 'CEPR'], ['wps', p.versions.map(v => v.source), 'WPS'],
    ]) if (values.includes(value)) lensCounts[key]++;
  }
  return {
    totalPapers: papers.length, latestDate, latestDateCount: papers.filter(p => p.date === latestDate).length, lensCounts, facetCounts, firstSeenCounts,
    datasets: [...new Set(papers.flatMap(p => p.datasets))].sort(),
    topics: [...new Set(papers.flatMap(p => p.topics ?? []))].sort(),
    jelPaperCount: papers.filter(p => p.jelCodes.length > 0).length,
    jelCodes: [...new Set(papers.flatMap(p => p.jelCodes))].sort(),
    canonicalization: Object.fromEntries(['sourceRecords', 'canonicalRecords', 'mergedRecords'].map(key => [key, canonicalization[key]])),
  };
}

export async function writeArtifacts({ catalog, snapshot, archive, aliases, root = fileURLToPath(new URL('../../', import.meta.url)) }) {
  const output = { ...catalog, sourceStatus: slimSourceStatus(catalog.sourceStatus) };
  for (const dir of ['src/generated', 'public/generated', 'data/generated']) await mkdir(join(root, dir), { recursive: true });
  const files = {
    'src/generated/catalog.json': output,
    'src/generated/related.json': computeRelated(catalog.papers),
    'src/generated/feed-initial.json': catalog.papers.slice(0, 80).map(toListItem),
    'src/generated/catalog-stats.json': catalogStats(catalog.papers, catalog.canonicalization),
    'data/generated/source-snapshot.json': snapshot,
    'src/generated/archive.json': archive,
    'src/generated/aliases.json': aliases,
    'src/generated/paper-ids.json': paperIdsFromCatalog(catalog, archive, aliases),
  };
  for (const [path, value] of Object.entries(files)) await writeFile(join(root, path), JSON.stringify(value) + (path === 'src/generated/catalog.json' || path === 'data/generated/source-snapshot.json' ? '' : '\n'));
  const publicFiles = {
    'list-catalog': catalog.papers.map(toListItem),
    abstracts: toAbstractsMap(catalog.papers),
    archive: { aliases, papers: archive.papers },
  };
  const assetVersions = {};
  for (const [name, value] of Object.entries(publicFiles)) {
    const bytes = Buffer.from(JSON.stringify(value) + '\n');
    await writeFile(join(root, 'public/generated', `${name}.json`), bytes);
    assetVersions[name] = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  }
  await writeFile(join(root, 'src/generated/asset-versions.json'), JSON.stringify(assetVersions) + '\n');
  for (const name of ['command-catalog.json', 'game-catalog.json', 'source-snapshot.json']) await rm(join(root, 'public/generated', name), { force: true });
}
