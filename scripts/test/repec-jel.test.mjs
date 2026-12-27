import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractIdeasJel, ideasUrlsForPaper } from '../lib/repec-jel.mjs';
import { enrichJel, preservePreviousJel } from '../ingest-nber-cepr.mjs';
test('extract real JEL meta tags, case insensitive attributes, valid codes only', () => {
  assert.deepEqual(extractIdeasJel('<META NAME="jel_code" CONTENT="C26; C41; G01, D; E2; bad; J123; C26">'), ['C26','C41','G01','D','E2']);
  assert.deepEqual(extractIdeasJel("<meta content='J31' name='JEL_CODE'>"), ['J31']);
  assert.deepEqual(extractIdeasJel(''), []);
});
test('verified working-paper URL formats', () => {
  assert.deepEqual(ideasUrlsForPaper({versions: [{source:'NBER',sourceId:'w35899'},{source:'CEPR',sourceId:'DP22034'},{source:'WPS',sourceId:'WPS11488'}]}), [
    'https://ideas.repec.org/p/nbr/nberwo/35899.html', 'https://ideas.repec.org/p/cpr/ceprdp/22034.html','https://ideas.repec.org/p/wbk/wbrwps/11488.html']);
  assert.deepEqual(ideasUrlsForPaper({versions:[{source:'QJE',sourceId:'10.1/x'}]}), []);
});
test('carry real JEL by id or DOI, never unverified guesses', () => {
 const old = {papers:[{id:'a',identifiers:{doi:'10.1234/x'},jelCodes:['J31'],jelSource:'repec'}]};
 assert.equal(preservePreviousJel([{id:'b',identifiers:{doi:'10.1234/x'}}],old)[0].jelSource,'repec');
 assert.deepEqual(preservePreviousJel([{id:'a'}],{papers:[{id:'a',jelCodes:['J31']}]}),[{id:'a'}]);
});

const paper = (id, number, date = '2026-11-01') => ({
  id, date, jelCodes: [], versions: [{ source: 'NBER', sourceId: `w${number}` }],
});

test('JEL checks rotate by last check and publication date within the request limit', async (t) => {
  const recent = paper('recent', 1, '2026-11-30');
  const boundary = paper('boundary', 2);
  const oldest = paper('oldest', 3);
  const newPaper = paper('new-paper', 4, '2026-11-25');
  const unseen = paper('unseen', 5);
  const covered = { ...paper('covered', 6), jelCodes: ['D31'] };
  const checks = { recent: '2026-11-20', boundary: '2026-11-17', oldest: '2026-10-01', departed: '2026-11-01', covered: '2026-11-01' };
  const fetch = t.mock.method(globalThis, 'fetch', async (url) => new Response(
    url.endsWith('/3.html') ? '<meta name="jel_code" content="D31">' : '<html></html>',
  ));

  const result = await enrichJel([recent, boundary, oldest, unseen, newPaper, covered], {
    checks, today: '2026-12-01', limit: 4,
  });

  assert.deepEqual(result, { requests: 4, stopped: '' });
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [url] }) => url.split('/').at(-1)), ['4.html', '5.html', '3.html', '2.html']);
  assert.deepEqual(oldest.jelCodes, ['D31']);
  assert.deepEqual(checks, { recent: '2026-11-20', boundary: '2026-12-01', 'new-paper': '2026-12-01', unseen: '2026-12-01' });
});

test('JEL checks record definitive misses and leave incomplete checks eligible', async (t) => {
  const notFound = paper('missing', 11, '2026-11-04');
  const blocked = paper('blocked', 12, '2026-11-03');
  const incomplete = paper('incomplete', 13, '2026-11-02');
  incomplete.versions.push({ source: 'CEPR', sourceId: 'DP14' });
  const checks = { blocked: '2026-10-01' };
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/11.html')) return new Response(null, { status: 404 });
    if (url.endsWith('/12.html')) return new Response(null, { status: 403 });
    return new Response('<html></html>');
  });

  await enrichJel([notFound, incomplete], { checks, today: '2026-12-01', limit: 2 });
  assert.deepEqual(checks, { missing: '2026-12-01' });
  checks.blocked = '2026-10-01';
  await enrichJel([notFound, blocked], { checks, today: '2026-12-01' });
  assert.deepEqual(checks, { blocked: '2026-10-01', missing: '2026-12-01' });
});

test('exhausted IDEAS rate-limit or network retries do not create negative entries', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }));
  t.mock.method(console, 'warn', () => {});
  const checks = {};

  const result = await enrichJel([paper('throttled', 21)], { checks, today: '2026-12-01' });
  assert.match(result.stopped, /429/);
  assert.equal(fetch.mock.callCount(), 2);

  fetch.mock.mockImplementation(async () => { throw new TypeError('network unavailable'); });
  await enrichJel([paper('network', 22)], { checks, today: '2026-12-01' });
  assert.deepEqual(checks, {});
});
