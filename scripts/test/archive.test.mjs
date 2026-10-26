import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateArchive } from '../lib/archive.mjs';
const paper = { id: 'old', title: 'Title', authors: ['Author'], date: '2020-01-01', versions: [{ source: 'NBER', url: 'https://example.com' }] };
const run = (options = {}) => updateArchive({ previousArchive: { papers: [] }, previousCatalog: { papers: [paper] }, currentPapers: [], aliases: {}, ...options });
test('departing paper becomes a slim archive entry', () => {
 const entry = run().papers[0];
 assert.equal(entry.id, paper.id);
 assert.equal(entry.url, paper.versions[0].url);
 assert.equal(entry.versions, undefined);
});
test('returning papers are removed', () => {
 assert.deepEqual(run({ previousArchive: run(), currentPapers: [paper] }).papers, []);
});
test('aliased ids are not archived', () => {
 assert.deepEqual(run({ aliases: { old: 'current' }, currentPapers: [{ id: 'current' }] }).papers, []);
});
test('cap drops oldest entries', () => {
 const papers = Array.from({ length: 5001 }, (_, i) => ({ ...paper, id: `id-${i}`, date: i ? '2021-01-01' : '2000-01-01' }));
 const result = run({ previousCatalog: { papers } });
 assert.equal(result.papers.length, 5000);
 assert.ok(!result.papers.some(p => p.id === 'id-0'));
});

test('previously published paper dropped by retagging is archived', () => {
 const stablePapers = [{ ...paper, fields: [] }];
 const retaggedPapers = stablePapers.filter(p => p.fields.length);
 assert.equal(run({ currentPapers: retaggedPapers }).papers[0].id, paper.id);
});
