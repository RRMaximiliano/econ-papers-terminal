import test from 'node:test';
import assert from 'node:assert/strict';
import { recountPublished } from '../lib/published-metrics.mjs';
import { isResearchArticleCandidate } from '../ingest-nber-cepr.mjs';

test('recounts published versions, groups, and journal visibility', () => {
  const papers = [{ id: 'a', versions: [{ source: 'AER', sourceId: 'x' }, { source: 'NBER', sourceId: 'y' }] }];
  const journals = { AER: {}, QJE: {} };
  const kept = { ids: ['a', 'b'] };
  assert.deepEqual(recountPublished(papers, { mergedGroups: [kept, { ids: ['c'] }] }, [...papers, { id: 'b', versions: [{ sourceId: 'y' }] }], journals), {
    sourceRecords: 2, canonicalRecords: 1, mergedRecords: 1, mergedGroups: [kept],
  });
  assert.equal(journals.AER.visibleRecords, 1);
  assert.equal(journals.QJE.visibleRecords, 0);
});

test('research titles beginning with index or referees survive', () => {
  for (const title of ['Index Insurance and Drought Risk', 'Referees and Gender Gaps in Peer Review']) assert.equal(isResearchArticleCandidate(title), true);
  for (const title of ['Recent Referees', 'Index', 'Index to Volume 134']) assert.equal(isResearchArticleCandidate(title), false);
});
