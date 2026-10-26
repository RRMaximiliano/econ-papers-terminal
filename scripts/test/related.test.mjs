import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeRelated } from '../lib/related.mjs';
const paper = (id, title, extra = {}) => ({ id, title, abstract: '', date: '2026-01-01', fields: [], methods: [], jelCodes: [], datasets: [], ...extra });
test('topic similarity ranks above unrelated documents and excludes self', () => {
  const papers = [paper('a', 'School education teachers'), paper('b', 'School education classrooms'), paper('c', 'Banking liquidity deposits')];
  const related = computeRelated(papers, { k: 1 });
  assert.deepEqual(related.a, ['b']);
  for (const [id, ids] of Object.entries(related)) assert.ok(!ids.includes(id));
});
test('output is deterministic across input order including ties', () => {
  const papers = [paper('c', 'School teachers'), paper('b', 'School teachers'), paper('a', 'School teachers')];
  assert.equal(JSON.stringify(computeRelated(papers)), JSON.stringify(computeRelated([...papers].reverse())));
  assert.deepEqual(computeRelated(papers, { k: 1 }).c, ['a']);
});
test('fallback fills k using tags then date', () => {
  const papers = [paper('a', 'Apples', { fields: ['Labor'] }), paper('b', 'Bananas', { fields: ['Labor'] }), paper('c', 'Cherries', { date: '2026-02-01' }), paper('d', 'Durian'), paper('e', 'Elderberry')];
  assert.deepEqual(computeRelated(papers).a, ['b', 'c', 'd', 'e']);
});
test('stopwords and accents do not alter similarity', () => {
  const papers = [paper('a', 'Café school'), paper('b', 'Cafe school'), paper('c', 'Bank deposits')];
  const decorated = papers.map(p => ({ ...p, abstract: 'the paper study findings results effects evidence using data model analysis impact show' }));
  assert.deepEqual(computeRelated(papers), computeRelated(decorated));
});
