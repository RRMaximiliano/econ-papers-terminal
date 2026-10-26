import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferTopics, topicRules } from '../lib/ingest-core.mjs';
import { LIST_KEYS } from '../lib/artifacts.mjs';
test('keyword patterns emit plain-language topics', () => {
  assert.deepEqual(inferTopics('wages and employment'), ['Employment', 'Wages']);
  assert.equal(topicRules.length, 17);
  assert.equal(new Set(topicRules.map(r => r.label)).size, 17);
  assert.equal(LIST_KEYS[LIST_KEYS.indexOf('outcomes') + 1], 'topics');
});
test('each legacy code maps to its plain-language topic', () => {
  const codes = 'I21 I22 I23 I24 J21 J22 J24 J31 J64 J68 H24 H52 H63 E31 E62 D72 K40'.split(' ');
  const papers = [
    {
      jelCodes: ['I21', 'I22', 'I23', 'I24', 'J21', 'J22'],
      topics: ['Schools', 'Educational attainment', 'Higher education', 'Education inequality', 'Employment', 'Labor supply'],
    },
    {
      jelCodes: ['J24', 'J31', 'J64', 'J68', 'H24', 'H52'],
      topics: ['Human capital', 'Wages', 'Unemployment', 'Labor policy', 'Income taxes', 'Education spending'],
    },
    {
      jelCodes: ['H63', 'E31', 'E62', 'D72', 'K40'],
      topics: ['Public debt', 'Inflation', 'Fiscal policy', 'Political economy', 'Law and regulation'],
    },
  ];
  assert.deepEqual(papers.flatMap(paper => paper.jelCodes), codes);
  for (const paper of papers) {
    assert.deepEqual(
      paper.jelCodes.map(code => topicRules[codes.indexOf(code)].label),
      paper.topics,
    );
  }
});
