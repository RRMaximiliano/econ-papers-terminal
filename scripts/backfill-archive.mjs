import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { paperKeys } from './lib/stable-ids.mjs';
import { updateArchive } from './lib/archive.mjs';
import { writePaperIds } from './lib/paper-ids.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1e9 });
const catalogPath = 'src/generated/catalog.json';
const catalog = JSON.parse(git('show', `HEAD:${catalogPath}`));
const lookup = new Map();
for (const paper of catalog.papers) {
  for (const key of paperKeys(paper)) {
    const ids = lookup.get(key) ?? new Set();
    ids.add(paper.id);
    lookup.set(key, ids);
  }
}
const currentIds = new Set(catalog.papers.map(p => p.id));
const commits = git('rev-list', '--all', '--reverse', '--', catalogPath).trim().split('\n');
const aliases = {};
const history = commits.map(commit => JSON.parse(git('show', `${commit}:${catalogPath}`)));
for (const old of history) {
  for (const paper of old.papers) {
    const matches = [...new Set(paperKeys(paper).flatMap(key => [...(lookup.get(key) ?? [])]))].sort();
    if (matches.length > 1) throw new Error(`STOP: historical id ${paper.id} matches multiple current ids: ${matches.join(', ')}`);
    if (!currentIds.has(paper.id) && matches.length) aliases[paper.id] = matches[0];
  }
}
let archive = { papers: [] };
for (const previousCatalog of history) {
  archive = updateArchive({ previousArchive: archive, previousCatalog, currentPapers: catalog.papers, aliases });
}
const publicArchive = JSON.stringify({ aliases, papers: archive.papers }) + '\n';
const serverArchive = JSON.stringify(archive) + '\n';
if (Buffer.byteLength(publicArchive) >= 500000 || Buffer.byteLength(serverArchive) >= 1000000) {
  throw new Error(`STOP: archive size exceeds limit: public ${Buffer.byteLength(publicArchive)}, server ${Buffer.byteLength(serverArchive)}`);
}
const resolved = new Set([...currentIds, ...Object.keys(aliases), ...archive.papers.map(p => p.id)]);
const missing = new Set(history.flatMap(c => c.papers.map(p => p.id)).filter(id => !resolved.has(id)));
if (missing.size) throw new Error(`STOP: ${missing.size} historical ids unresolved`);
await writeFile(new URL('../src/generated/archive.json', import.meta.url), serverArchive);
await writeFile(new URL('../src/generated/aliases.json', import.meta.url), JSON.stringify(aliases) + '\n');
await writeFile(new URL('../public/generated/archive.json', import.meta.url), publicArchive);
await writePaperIds(catalog, archive, aliases);
console.log(`${commits.length} historical catalogs; ${archive.papers.length} archive entries; ${Object.keys(aliases).length} aliases; ${missing.size} unresolved historical ids`);
