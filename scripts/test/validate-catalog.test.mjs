import { toListItem, toAbstractsMap, catalogStats } from '../lib/artifacts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const seed = {
 firstSeen: '2026-01-01',
 title: 'Fixture', authors: [], year: 2026, tldr: '', abstract: '',
 methods: [], datasets: [], outcomes: [], topics: [], jelCodes: [], reasonChips: [],
 ...JSON.parse(readFileSync(new URL('./fixtures/validation-paper.json', import.meta.url))),
};
// Expand a minimal fixture to satisfy the existing 1,000-paper invariant.
const makeCatalog = (count = 1200) => ({ generatedAt: new Date().toISOString(), canonicalization: { sourceRecords: count, canonicalRecords: count, mergedRecords: 0 }, sourceStatus: { nber: { status: 'ok' } }, papers: Array.from({ length: count }, (_, i) => ({ ...structuredClone(seed), id: `p${i}`, versions: [{ ...seed.versions[0], source: i < 100 ? 'WPS' : 'NBER' }] })) });
function validate(current, baseline, flags = [], companions = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-test-'));
  try {
    const generated = join(dir, 'src/generated');
    const publicDir = join(dir, 'public/generated');
    const dataDir = join(dir, 'data/generated');
    for (const folder of [generated, publicDir, dataDir]) mkdirSync(folder, { recursive: true });
    const path = join(generated, 'catalog.json');
    const publicFiles = {
      'list-catalog': current.papers.map(toListItem),
      abstracts: toAbstractsMap(current.papers),
      archive: { aliases: companions.aliases ?? {}, papers: companions.archive?.papers ?? [] },
    };
    const assetVersions = {};
    for (const [name, value] of Object.entries(publicFiles)) {
      const bytes = JSON.stringify(value);
      writeFileSync(join(publicDir, `${name}.json`), bytes);
      assetVersions[name] = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    }
    writeFileSync(join(generated, 'asset-versions.json'), JSON.stringify({ ...assetVersions, ...companions.assetVersions }));
    writeFileSync(join(generated, 'feed-initial.json'), JSON.stringify(companions.initial ?? current.papers.slice(0, 80).map(toListItem)));
    writeFileSync(join(generated, 'catalog-stats.json'), JSON.stringify(catalogStats(current.papers, current.canonicalization)));
    writeFileSync(join(dataDir, 'source-snapshot.json'), '{}');
    writeFileSync(path, JSON.stringify(current));
    writeFileSync(join(generated, 'related.json'), JSON.stringify(Object.fromEntries(current.papers.map(p => [p.id, []]))));
    writeFileSync(join(generated, 'archive.json'), JSON.stringify(companions.archive ?? { papers: [] }));
    writeFileSync(join(generated, 'aliases.json'), JSON.stringify(companions.aliases ?? {}));
    writeFileSync(join(generated, 'paper-ids.json'), JSON.stringify(companions.ids ?? current.papers.map(p => p.id).sort()));
    const args = ['scripts/validate-catalog.mjs', '--catalog', path, ...flags];
    if (baseline) {
      const base = join(dir, 'baseline.json');
      writeFileSync(base, JSON.stringify(baseline));
      args.push('--baseline', base);
    }
    const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
test('validator accepts a complete fixture and baseline', () => {
  const catalog = makeCatalog();
  const result = validate(catalog, catalog, ['--require-fresh', '--fail-on-degraded']);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /Comparison.*total 1200 → 1200/);
});
for (const [name, mutate, check] of [
  ['missing topics', (c) => { delete c.papers[0].topics; }, 25],
  ['invalid JEL', (c) => { c.papers[0].jelCodes = ['Wages']; }, 26],
  ['missing JEL source', (c) => { c.papers[0].jelCodes = ['J31']; delete c.papers[0].jelSource; }, 27],
  ['shrink', (c) => { c.papers = c.papers.slice(0, 1000); }, 11],
  ['source drop', (c) => { c.papers = c.papers.filter((p) => p.versions[0].source !== 'WPS'); }, 12],
  ['missing fields', (c) => { c.papers[0].fields = []; }, 8],
  ['missing primary URL', (c) => { c.papers[0].versions[0].url = ''; }, 9],
  ['old date', (c) => { c.papers[0].date = '1999-01-01'; }, 10],
  ['id churn', (c) => { c.papers.forEach((p) => { p.id = `new-${p.id}`; }); }, 13],
]) test(`validator rejects ${name}`, () => {
  const current = makeCatalog();
  mutate(current);
  const result = validate(current, makeCatalog());
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, new RegExp(`FAIL  Check ${check}:`));
  assert.match(result.output, /Comparison/);
});
for (const status of ['error', 'empty', 'partial', 'fallback']) test(`validator rejects degraded ${status} including nested journals`, () => {
  const current = makeCatalog();
  current.sourceStatus.topJournals = { status: 'ok', journals: { AER: { status } } };
  const result = validate(current, null, ['--fail-on-degraded']);
  assert.equal(result.status, 1);
  assert.match(result.output, /Check 14: degraded sources: topJournals.AER/);
});

const archived = { id: 'archived', title: 'Old paper', url: 'https://example.com' };
test('validator accepts aliases to current and archived papers', () => {
 const current = makeCatalog();
 const result = validate(current, null, [], { archive: { papers: [archived] }, aliases: { old: 'p0', older: 'archived' }, ids: [...current.papers.map(p => p.id), 'archived', 'old', 'older'].sort() });
 assert.equal(result.status, 0, result.output);
});
for (const [name, companions, check] of [
 ['missing alias target', { aliases: { old: 'missing' } }, 17],
 ['overlapping archive id', { archive: { papers: [{ ...archived, id: 'p0' }] } }, 16],
 ['empty archive id', { archive: { papers: [{ ...archived, id: '' }] } }, 15],
 ['empty archive title', { archive: { papers: [{ ...archived, title: ' ' }] } }, 15],
 ['unsafe archive URL', { archive: { papers: [{ ...archived, url: 'javascript:alert(1)' }] } }, 15],
 ['incomplete allowlist', { ids: [] }, 18],
]) test(`validator rejects ${name}`, () => {
 const result = validate(makeCatalog(), null, [], companions);
 assert.equal(result.status, 1, result.output);
 assert.match(result.output, new RegExp(`FAIL  Check ${check}:`));
});

test('baseline ids must remain resolvable, including through archive', () => {
 const current = makeCatalog();
 const baseline = structuredClone(current);
 baseline.papers.push({ ...current.papers[0], id: 'archived' });
 const missing = validate(current, baseline);
 assert.equal(missing.status, 1, missing.output);
 assert.match(missing.output, /Check 19: unresolved baseline ids: archived/);
 const kept = validate(current, baseline, [], { archive: { papers: [archived] }, ids: [...current.papers.map(p => p.id), 'archived'].sort() });
 assert.equal(kept.status, 0, kept.output);
});

test('validator rejects an incorrect initial feed', () => {
 const result = validate(makeCatalog(), null, [], { initial: [] });
 assert.equal(result.status, 1, result.output);
 assert.match(result.output, /Check 24:/);
});

test('validator rejects a stale public asset version', () => {
 const result = validate(makeCatalog(), null, [], { assetVersions: { archive: '000000000000' } });
 assert.equal(result.status, 1, result.output);
 assert.match(result.output, /Check 28: asset version for public\/generated\/archive\.json differs/);
});
