import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractIdeasJel, ideasUrlsForPaper } from '../lib/repec-jel.mjs';
import { preservePreviousJel } from '../ingest-nber-cepr.mjs';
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
