import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignStableIds } from '../lib/stable-ids.mjs';
const p = (id, source, sourceId, doi = '10.1/test') => ({ id, title: 'Test', identifiers: { doi }, versions: [{ source, sourceId }] });
const nber = p('nber-w1', 'NBER', 'w1');
const aer = p('aer-1', 'AER Insights', '10.1/test');
const run = (papers, old = [nber], aliases = {}) => assignStableIds({ papers, previous: { catalog: { papers: old }, aliases } });
test('published NBER id survives a journal merge with source aliases', () => {
 const result = run([{ ...nber, versions: [...nber.versions, ...aer.versions] }]);
 assert.equal(result.papers[0].id, 'nber-w1');
 assert.equal(result.aliases['aer-insights-10-1-test'], 'nber-w1');
});
test('two published ids merge to smallest and flatten aliases', () => {
 const result = run([{ ...nber, versions: [...nber.versions, ...aer.versions] }], [nber, aer], { older: 'aer-1', oldest: 'older' });
 assert.equal(result.papers[0].id, 'aer-1');
 assert.equal(result.aliases['nber-w1'], 'aer-1');
 assert.equal(result.aliases.oldest, 'aer-1');
});
test('member and previous input order do not change assignment', () => {
 const merged = { ...nber, versions: [...nber.versions, ...aer.versions] };
 const forward = run([merged], [nber, aer]);
 const reverse = run([{ ...merged, versions: [...merged.versions].reverse() }], [aer, nber]);
 assert.deepEqual(forward.aliases, reverse.aliases);
 assert.deepEqual(forward.papers.map(p => p.id), reverse.papers.map(p => p.id));
});
test('new journal id has slugified prefix', () => {
 assert.equal(run([aer], []).papers[0].id, 'aer-insights-10-1-test');
});
