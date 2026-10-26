import test from 'node:test';
import assert from 'node:assert/strict';
import { assignFirstSeen } from '../lib/first-seen.mjs';
import { catalogStats } from '../lib/artifacts.mjs';

test('firstSeen preserves ids, source identities and aliases, and dates new papers', () => {
  const previous = { papers: [{ id: 'old', firstSeen: '2026-01-01', identifiers: { sourceIds: ['source'] } }], aliases: { alias: 'old' } };
  const papers = [{ id: 'old' }, { id: 'alias' }, { id: 'changed', identifiers: { sourceIds: ['source'] } }, { id: 'new' }];
  assert.deepEqual(assignFirstSeen(papers, previous, '2026-10-25T12:00:00Z').map(p => p.firstSeen), ['2026-01-01', '2026-01-01', '2026-01-01', '2026-10-25']);
  assert.equal(papers[0].firstSeen, undefined);
  assert.equal(assignFirstSeen([{ id: 'new' }], null, '2026-10-25T00:00:00Z')[0].firstSeen, '2026-10-25');
});

test('stats count all arrivals independently of publication date', () => {
  const paper = { date: '2020-01-01', fields: [], methods: [], versions: [], datasets: [], topics: [], jelCodes: [], firstSeen: '2026-10-25' };
  assert.deepEqual(catalogStats([paper, paper, { ...paper, firstSeen: '2026-10-24' }], {}).firstSeenCounts, { '2026-10-25': 2, '2026-10-24': 1 });
});
