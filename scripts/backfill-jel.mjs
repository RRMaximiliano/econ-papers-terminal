import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { enrichJel } from './ingest-nber-cepr.mjs';

const path = new URL('../src/generated/catalog.json', import.meta.url);
const catalog = JSON.parse(await readFile(path, 'utf8'));
const result = await enrichJel(catalog.papers, {
  limit: 1500,
  onProgress: (paper, url) => console.log(paper.id, paper.jelCodes.join('; '), url),
});
await writeFile(path, JSON.stringify(catalog));
execFileSync(process.execPath, ['scripts/regenerate-artifacts.mjs'], { stdio: 'inherit' });
console.log(JSON.stringify(result));
console.log('Coverage', catalog.papers.filter(p => p.jelCodes.length).length, '/', catalog.papers.length);
