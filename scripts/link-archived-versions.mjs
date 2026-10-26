import { readFile } from 'node:fs/promises';
import { writeArtifacts } from './lib/artifacts.mjs';
import { linkArchivedVersions } from './lib/link-versions.mjs';
import { recountPublished } from './lib/published-metrics.mjs';
const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const catalog = await read('../src/generated/catalog.json');
const archive = await read('../src/generated/archive.json');
const aliases = await read('../src/generated/aliases.json');
let snapshot;
try { snapshot = await read('../data/generated/source-snapshot.json'); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  snapshot = await read('../public/generated/source-snapshot.json');
}
const linked = linkArchivedVersions({ papers: catalog.papers, archive, aliases });
console.log(`${linked.links.length} links`);
for (const link of linked.links) {
  console.log(`${catalog.papers.find(p => p.id === link.paperId).title} ← ${archive.papers.find(p => p.id === link.archivedId).title} (${link.rule}; ${link.archivedId} → ${link.paperId})`);
}
const canonicalization = recountPublished(linked.papers, catalog.canonicalization, catalog.papers, snapshot.sources.topJournals.journals);
await writeArtifacts({ catalog: { ...catalog, papers: linked.papers, canonicalization }, snapshot, archive: linked.archive, aliases: linked.aliases });
