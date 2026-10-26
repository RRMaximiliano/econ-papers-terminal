import test from 'node:test';
import assert from 'node:assert/strict';
import { LIST_KEYS, toListItem, toAbstractsMap, slimSourceStatus, catalogStats } from '../lib/artifacts.mjs';
const paper = { id: 'a', date: '2026-01-01', abstract: 'Text', fields: ['Labor', 'Education'], methods: ['IV'], datasets: ['Z', 'Administrative data'], jelCodes: ['J2'], versions: [{ source: 'NBER' }, { source: 'NBER' }] };
test('list projection preserves exact key order', () => assert.deepEqual(Object.keys(toListItem(paper)), LIST_KEYS));
test('abstracts are keyed by paper id', () => assert.deepEqual(toAbstractsMap([paper]), { a: 'Text' }));
test('slimming retains metadata and counts without mutating sources', () => {
 const sources = { nber: { status: 'ok', records: [1, 2] }, topJournals: { records: { AER: [1] }, journals: { AER: { status: 'ok' } } } };
 assert.deepEqual(slimSourceStatus(sources), { nber: { status: 'ok', rawCount: 2 }, topJournals: { rawCounts: { AER: 1 }, journals: { AER: { status: 'ok' } } } });
 assert.equal(sources.nber.records.length, 2);
});
test('stats match hand-computed fixture', () => {
 const canonicalization = { sourceRecords: 2, canonicalRecords: 1, mergedRecords: 1, mergedGroups: [] };
 assert.deepEqual(catalogStats([paper], canonicalization), { totalPapers: 1, latestDate: '2026-01-01', latestDateCount: 1, lensCounts: { labor: 1, publicFinance: 0, education: 1, did: 0, iv: 1, administrativeData: 1, nber: 1, cepr: 0, wps: 0 }, datasets: ['Administrative data', 'Z'], jelCodes: ['J2'], canonicalization: { sourceRecords: 2, canonicalRecords: 1, mergedRecords: 1 } });
});
