import { readFile } from 'node:fs/promises';
import { writeArtifacts } from './lib/artifacts.mjs';
const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const catalog = await read('../src/generated/catalog.json');
let snapshot;
try { snapshot = await read('../data/generated/source-snapshot.json'); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  snapshot = await read('../public/generated/source-snapshot.json');
}
await writeArtifacts({
  catalog, snapshot,
  archive: await read('../src/generated/archive.json'),
  aliases: await read('../src/generated/aliases.json'),
});
