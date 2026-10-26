import test from 'node:test';
import assert from 'node:assert/strict';
import { carryForwardPapers, degradedSourceEntries } from '../lib/carry-forward.mjs';
const paper = (id, source) => ({ id, versions: [{ source }] });
test('carries only degraded primary sources and skips existing ids', () => {
  const retained = paper('a', 'NBER');
  const args = { previousCatalog: { papers: [retained, paper('b', 'WPS'), paper('c', 'NBER')] }, degradedSources: ['NBER'], currentPapers: [paper('c', 'NBER')] };
  assert.deepEqual(carryForwardPapers(args), [retained]);
  assert.deepEqual(carryForwardPapers({ ...args, previousCatalog: null }), []);
});
test('maps degraded sources and supplies journal entries after group failure', () => {
  const sources = { nber: { status: 'empty' }, wps: { status: 'ok' }, cepr: { status: 'error' }, topJournals: { journals: {} } };
  assert.deepEqual(degradedSourceEntries(sources, [{ source: 'AER' }]).map(([source]) => source), ['NBER', 'CEPR', 'AER']);
});
