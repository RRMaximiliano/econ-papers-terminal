import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchedStatus, journalStatus } from '../lib/source-status.mjs';
test('successful empty fetches and aggregate journal statuses are honest', () => {
  assert.equal(fetchedStatus([]), 'empty');
  assert.equal(fetchedStatus([{}]), 'ok');
  for (const [statuses, expected] of [[[], 'error'], [['error', 'empty'], 'error'], [['ok', 'empty'], 'partial'], [['ok', 'error'], 'partial'], [['ok', 'ok'], 'ok']]) {
    assert.equal(journalStatus(Object.fromEntries(statuses.map((status, i) => [i, { status }]))), expected);
  }
});
