import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkArchivedVersions } from '../lib/link-versions.mjs';
const title = 'Education investment and labor market outcomes';
const entry = { id: 'old', title, authors: ['Jane Smith', 'John Jones'], date: '2020-01-01', source: 'NBER', label: 'Working Paper 1', sourceId: '1', url: 'https://example.com/1' };
const paper = { id: 'current', title, authors: entry.authors, date: '2025-01-01', versions: [{ source: 'AER', sourceId: '2', date: '2025-01-01' }], identifiers: { sourceIds: ['2'] } };
const run = (p = paper, e = entry) => linkArchivedVersions({ papers: [p], archive: { papers: [e] }, aliases: {} });
test('exact match links without mutating inputs and is idempotent', () => {
  const before = JSON.stringify([paper, entry]); const result = run();
  assert.equal(result.links[0].rule, 'exact-title-author');
  assert.equal(result.aliases.old, 'current'); assert.equal(result.archive.papers.length, 0);
  assert.deepEqual(result.papers[0].identifiers.sourceIds, ['2', '1']);
  assert.equal(result.papers[0].versions[1].sourceId, '1');
  assert.equal(JSON.stringify([paper, entry]), before);
  assert.equal(linkArchivedVersions(result).links.length, 0);
});
test('near title match links', () => assert.equal(run({ ...paper, title: `${title} revisited` }).links[0].rule, 'near-title-author'));
test('different first author does not link', () => assert.equal(run({ ...paper, authors: ['Other Person', 'John Jones'] }).links.length, 0));
test('near title requires shared coauthor', () => assert.equal(run({ ...paper, title: `${title} revisited`, authors: ['Jane Smith', 'Other Person'] }).links.length, 0));
test('journal to journal does not link', () => assert.equal(run(paper, { ...entry, source: 'QJE' }).links.length, 0));
test('later archive date does not link', () => assert.equal(run(paper, { ...entry, date: '2026-01-01' }).links.length, 0));
test('different working series links; same series does not', () => {
 assert.equal(run({ ...paper, versions: [{ ...paper.versions[0], source: 'CEPR' }] }).links.length, 1);
 assert.equal(run({ ...paper, versions: [{ ...paper.versions[0], source: 'NBER' }] }).links.length, 0);
});
test('deterministic winner uses closest date after score', () => {
 const other = { ...paper, id: 'other', date: '2024-01-01' };
 const input = { papers: [paper, other], archive: { papers: [entry] }, aliases: {} };
 assert.equal(linkArchivedVersions(input).links[0].paperId, 'other');
 assert.deepEqual(linkArchivedVersions(input).links, linkArchivedVersions({ ...input, papers: [other, paper] }).links);
});
