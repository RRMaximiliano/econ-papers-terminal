import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { firstSeenKeys } from './lib/first-seen.mjs';
import { resolveAlias } from './lib/stable-ids.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1e9 });
const path = new URL('../src/generated/catalog.json', import.meta.url);
const original = JSON.parse(await readFile(path, 'utf8'));
const aliases = JSON.parse(await readFile(new URL('../src/generated/aliases.json', import.meta.url), 'utf8'));
const dates = new Map();
const commits = git('rev-list', '--all', '--reverse', '--', 'src/generated/catalog.json').trim().split('\n');
for (const sha of commits) {
  const date = git('show', '-s', '--format=%cs', sha).trim();
  const historical = JSON.parse(git('show', `${sha}:src/generated/catalog.json`));
  for (const paper of historical.papers) {
    for (const key of [...firstSeenKeys(paper), resolveAlias(paper.id, aliases)]) {
      if (!dates.has(key) || date < dates.get(key)) dates.set(key, date);
    }
  }
}
const updated = { ...original, papers: original.papers.map(paper => {
  const firstSeen = [...firstSeenKeys(paper), resolveAlias(paper.id, aliases)].map(key => dates.get(key)).filter(Boolean).sort()[0];
  if (!firstSeen || firstSeen > original.generatedAt.slice(0, 10)) throw new Error(`STOP: invalid historical date for ${paper.id}`);
  if (Object.hasOwn(paper, 'firstSeen')) throw new Error('STOP: backfill requires papers without firstSeen');
  return { ...paper, firstSeen };
}) };
const stripped = { ...updated, papers: updated.papers.map(({ firstSeen, ...paper }) => paper) };
if (!isDeepStrictEqual(original, stripped)) throw new Error('STOP: backfill changes more than adding firstSeen');
await writeFile(path, JSON.stringify(updated));
console.log(`Backfilled ${updated.papers.length} papers from ${commits.length} historical catalogs; only firstSeen added`);
