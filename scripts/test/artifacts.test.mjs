import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LIST_KEYS, toListItem, toAbstractsMap, slimSourceStatus, catalogStats, writeArtifacts } from '../lib/artifacts.mjs';
const paper = { id: 'a', date: '2026-01-01', firstSeen: '2026-10-02', abstract: 'Text', fields: ['Labor', 'Education'], methods: ['IV'], datasets: ['Z', 'Administrative data'], topics: ['Employment'], jelCodes: ['J2'], versions: [{ source: 'NBER' }, { source: 'NBER' }] };
test('list projection preserves exact key order', () => assert.deepEqual(Object.keys(toListItem(paper)), LIST_KEYS));
test('abstracts are keyed by paper id', () => assert.deepEqual(toAbstractsMap([paper]), { a: 'Text' }));
test('slimming retains metadata and counts without mutating sources', () => {
 const sources = { nber: { status: 'ok', records: [1, 2] }, topJournals: { records: { AER: [1] }, journals: { AER: { status: 'ok' } } } };
 assert.deepEqual(slimSourceStatus(sources), { nber: { status: 'ok', rawCount: 2 }, topJournals: { rawCounts: { AER: 1 }, journals: { AER: { status: 'ok' } } } });
 assert.equal(sources.nber.records.length, 2);
});
test('stats match hand-computed fixture', () => {
 const canonicalization = { sourceRecords: 2, canonicalRecords: 1, mergedRecords: 1, mergedGroups: [] };
 assert.deepEqual(catalogStats([paper], canonicalization), { totalPapers: 1, latestDate: '2026-01-01', latestDateCount: 1, lensCounts: { labor: 1, publicFinance: 0, education: 1, did: 0, iv: 1, administrativeData: 1, nber: 1, cepr: 0, wps: 0 }, facetCounts: { fields: { Labor: 1, Education: 1 }, methods: { IV: 1 }, sources: { NBER: 1 } }, firstSeenCounts: { '2026-10-02': 1 }, datasets: ['Administrative data', 'Z'], topics: ['Employment'], jelPaperCount: 1, jelCodes: ['J2'], canonicalization: { sourceRecords: 2, canonicalRecords: 1, mergedRecords: 1 } });
});

test('facet counts include secondary sources once per paper', () => {
 const second = { ...paper, fields: ['Labor'], methods: ['IV', 'DiD'], versions: [{ source: 'CEPR' }, { source: 'NBER' }, { source: 'CEPR' }] };
 assert.deepEqual(catalogStats([paper, second], {}).facetCounts, { fields: { Labor: 2, Education: 1 }, methods: { IV: 2, DiD: 1 }, sources: { NBER: 2, CEPR: 1 } });
});

test('asset versions hash the exact public JSON bytes', async (t) => {
 const root = await mkdtemp(join(tmpdir(), 'artifact-versions-'));
 t.after(() => rm(root, { recursive: true, force: true }));
 await writeArtifacts({
   catalog: { papers: [{ ...paper, abstract: 'Résumé' }], sourceStatus: {}, canonicalization: {} },
   snapshot: {},
   archive: { papers: [] },
   aliases: {},
   root,
 });

 const versions = JSON.parse(await readFile(join(root, 'src/generated/asset-versions.json'), 'utf8'));
 const hashes = {};
 for (const name of ['list-catalog', 'abstracts', 'archive']) {
   const bytes = await readFile(join(root, 'public/generated', `${name}.json`));
   hashes[name] = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
 }
 assert.deepEqual(versions, hashes);
});
