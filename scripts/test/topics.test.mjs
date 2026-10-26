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
test('migration preserves each legacy tag as a topic', async () => {
  const { execFileSync } = await import('node:child_process');
  const previous = JSON.parse(execFileSync('git', ['show', 'b583cc1:src/generated/catalog.json'], {maxBuffer: 20_000_000}));
  const { readFileSync } = await import('node:fs');
  const current = JSON.parse(readFileSync('src/generated/catalog.json'));
  const codes = 'I21 I22 I23 I24 J21 J22 J24 J31 J64 J68 H24 H52 H63 E31 E62 D72 K40'.split(' ');
  for (let i = 0; i < previous.papers.length; i++) {
    assert.equal(current.papers[i].id, previous.papers[i].id);
    assert.deepEqual(current.papers[i].topics, previous.papers[i].jelCodes.map(c => topicRules[codes.indexOf(c)].label));
  }
});
