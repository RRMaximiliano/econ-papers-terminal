import { LIST_KEYS, catalogStats } from "./lib/artifacts.mjs";
import { isDeepStrictEqual } from "node:util";
/**
 * Catalog invariant checker.
 * Reads src/generated/catalog.json and asserts structural invariants.
 * Exits 1 with a clear message on the first fatal violation.
 */

import { paperIdsFromCatalog } from "./lib/paper-ids.mjs";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIN_TOTAL_RATIO = 0.85;
const MIN_SOURCE_RATIO = 0.50;
const MIN_ID_RETENTION = 0.70;
const MIN_BASELINE_SOURCE_COUNT = 10;

function option(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) fail(`Missing path for ${name}`);
  return value;
}

const catalogPath = option('--catalog') ?? join(__dirname, "..", "src", "generated", "catalog.json");

function pass(msg) {
  console.log(`  PASS  ${msg}`);
}

function fail(msg) {
  console.error(`  FAIL  ${msg}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Load catalog
// ---------------------------------------------------------------------------

console.log(`Loading catalog from ${catalogPath}`);
let catalog;
try {
  const raw = await readFile(catalogPath, "utf8");
  catalog = JSON.parse(raw);
} catch (err) {
  fail(`Cannot read/parse catalog.json: ${err.message}`);
}

const { papers, generatedAt } = catalog;
for (const paper of papers ?? []) {
  if (typeof paper.firstSeen !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(paper.firstSeen) || paper.firstSeen > generatedAt.slice(0, 10)) {
    fail(`Invalid firstSeen for ${paper.id}`);
  }
}
pass('Every paper has firstSeen in YYYY-MM-DD format at or before generatedAt');

let comparison;
let baseline;
const baselinePath = option('--baseline');
if (baselinePath) {
  try {
    baseline = JSON.parse(await readFile(baselinePath, 'utf8'));
    if (!Array.isArray(baseline.papers)) throw new Error('papers is not an array');
  } catch (error) {
    fail(`Cannot read/parse baseline: ${error.message}`);
  }
  const countSources = (items) => {
    const counts = new Map();
    for (const paper of items) {
      for (const source of new Set((paper.versions ?? []).map((version) => version.source))) {
        counts.set(source, (counts.get(source) ?? 0) + 1);
      }
    }
    return counts;
  };
  const current = Array.isArray(papers) ? papers : [];
  const currentIds = new Set(current.map((paper) => paper.id));
  const retained = baseline.papers.filter((paper) => currentIds.has(paper.id)).length;
  const currentCounts = countSources(current);
  const sources = [...countSources(baseline.papers)].filter(([, count]) => count >= MIN_BASELINE_SOURCE_COUNT)
    .map(([source, before]) => ({ source, before, after: currentCounts.get(source) ?? 0 }));
  comparison = { before: baseline.papers.length, after: current.length, retained, sources };
  console.log(`Comparison (baseline → current): total ${comparison.before} → ${comparison.after} | retained IDs ${retained}/${comparison.before} | ${sources.map(({ source, before, after }) => `${source} ${before} → ${after}`).join(' | ')}`);
}


// ---------------------------------------------------------------------------
// Check 1: papers is an array with length >= 1000
// ---------------------------------------------------------------------------

if (!Array.isArray(papers)) {
  fail("Check 1: `papers` is not an array");
}
if (papers.length < 1000) {
  fail(`Check 1: papers.length is ${papers.length} (expected >= 1000)`);
}
pass(`Check 1: papers array has ${papers.length} entries (>= 1000)`);

// ---------------------------------------------------------------------------
// Check 2: All paper.id values are unique
// ---------------------------------------------------------------------------

const ids = papers.map((p) => p.id);
const idSet = new Set(ids);
if (idSet.size !== ids.length) {
  const seen = new Set();
  const duplicates = ids.filter((id) => {
    if (seen.has(id)) return true;
    seen.add(id);
    return false;
  });
  fail(`Check 2: duplicate paper IDs found: ${duplicates.slice(0, 5).join(", ")}`);
}
pass(`Check 2: all ${papers.length} paper IDs are unique`);

// ---------------------------------------------------------------------------
// Check 3: Every paper has versions.length >= 1
// ---------------------------------------------------------------------------

const noVersions = papers.filter((p) => !Array.isArray(p.versions) || p.versions.length < 1);
if (noVersions.length > 0) {
  fail(
    `Check 3: ${noVersions.length} paper(s) have no versions — e.g. id="${noVersions[0].id}"`,
  );
}
pass(`Check 3: all papers have at least one version`);

// ---------------------------------------------------------------------------
// Check 4: Every version.url matches /^https?:\/\//i — FATAL
// ---------------------------------------------------------------------------

const badUrlRecords = [];
for (const paper of papers) {
  for (const version of paper.versions) {
    if (version.url && !/^https?:\/\//i.test(version.url)) {
      badUrlRecords.push({ paperId: paper.id, url: version.url });
    }
  }
}
if (badUrlRecords.length > 0) {
  for (const record of badUrlRecords.slice(0, 10)) {
    console.error(`  FAIL    paperId="${record.paperId}"  url="${record.url}"`);
  }
  fail(
    `Check 4: ${badUrlRecords.length} version URL(s) do not start with http(s)://`,
  );
} else {
  pass(`Check 4: all version URLs start with http(s)://`);
}

// ---------------------------------------------------------------------------
// Check 5: Every paper.date matches YYYY-MM-DD and is not in the future
// ---------------------------------------------------------------------------

const today = new Date().toISOString().slice(0, 10);
const dateFmt = /^\d{4}-\d{2}-\d{2}$/;
const badDates = papers.filter((p) => !dateFmt.test(p.date) || p.date > today);
if (badDates.length > 0) {
  const examples = badDates
    .slice(0, 3)
    .map((p) => `id="${p.id}" date="${p.date}"`)
    .join("; ");
  fail(`Check 5: ${badDates.length} paper(s) have invalid or future dates — e.g. ${examples}`);
}
pass(`Check 5: all paper dates match YYYY-MM-DD and are <= today (${today})`);

// ---------------------------------------------------------------------------
// Check 6: generatedAt parses via Date.parse
// ---------------------------------------------------------------------------

if (!generatedAt || Number.isNaN(Date.parse(generatedAt))) {
  fail(`Check 6: generatedAt="${generatedAt}" does not parse as a valid date`);
}
pass(`Check 6: generatedAt="${generatedAt}" is a valid date`);

// ---------------------------------------------------------------------------
// Check 7 (--require-fresh only): generatedAt must be today's UTC date
// ---------------------------------------------------------------------------

if (process.argv.includes("--require-fresh")) {
  const todayUtc = new Date().toISOString().slice(0, 10);
  const generatedDay = generatedAt.slice(0, 10);
  if (generatedDay !== todayUtc) {
    fail(
      `Check 7: generatedAt ${generatedDay} is not today (${todayUtc}) — ingest may have reused a stale catalog`,
    );
  }
  pass(`Check 7: generatedAt ${generatedDay} matches today (${todayUtc})`);
}

// ---------------------------------------------------------------------------
// Done
// ---------------------------------------------------------------------------

// Check 8: Published papers must have at least one field.
const missingFields = papers.filter((paper) => !Array.isArray(paper.fields) || paper.fields.length === 0);
if (missingFields.length) fail(`Check 8: ${missingFields.length} papers have no fields`);
pass('Check 8: all papers have at least one field');

// Check 9: Every primary version must link to its source.
const missingUrls = papers.filter((paper) => !paper.versions[0].url?.trim());
if (missingUrls.length) fail(`Check 9: ${missingUrls.length} papers have empty primary URLs`);
pass('Check 9: all primary version URLs are non-empty');

// Check 10: Reject implausibly old publication dates.
const oldDates = papers.filter((paper) => paper.date < '2000-01-01');
if (oldDates.length) fail(`Check 10: ${oldDates.length} papers have dates before 2000-01-01`);
pass('Check 10: all paper dates are >= 2000-01-01');

for (const paper of papers) {
  if (!Array.isArray(paper.topics)) fail(`Check 25: topics must be an array for ${paper.id}`);
  if (!Array.isArray(paper.jelCodes) || paper.jelCodes.some(code => typeof code !== 'string' || !/^[A-Z]\d{0,2}$/.test(code))) {
    fail(`Check 26: invalid JEL codes for ${paper.id}`);
  }
  if (paper.jelCodes.length && !paper.jelSource) fail(`Check 27: missing jelSource for ${paper.id}`);
}
pass('Check 25: all papers have topics arrays');
pass('Check 26: all JEL codes match official code format');
pass('Check 27: all papers with JEL codes have jelSource');


if (comparison) {
  const { before, after, retained, sources } = comparison;
  if (after < before * MIN_TOTAL_RATIO) fail(`Check 11: total ${after}/${before} below ${MIN_TOTAL_RATIO * 100}%`);
  pass('Check 11: total paper retention passes');
  const dropped = sources.filter(({ before, after }) => after < before * MIN_SOURCE_RATIO);
  if (dropped.length) fail(`Check 12: source retention below ${MIN_SOURCE_RATIO * 100}%: ${dropped.map(({ source }) => source).join(', ')}`);
  pass('Check 12: per-source retention passes');
  if (retained < before * MIN_ID_RETENTION) fail(`Check 13: retained IDs ${retained}/${before} below ${MIN_ID_RETENTION * 100}%`);
  pass('Check 13: ID retention passes');
}

if (process.argv.includes('--fail-on-degraded')) {
  const entries = Object.entries(catalog.sourceStatus ?? {}).flatMap(([name, entry]) => [
    [name, entry], ...Object.entries(entry.journals ?? {}).map(([journal, value]) => [`${name}.${journal}`, value]),
  ]);
  const degraded = entries.filter(([, entry]) => ['error', 'empty', 'partial', 'fallback'].includes(entry.status));
  if (degraded.length) fail(`Check 14: degraded sources: ${degraded.map(([name, entry]) => `${name} (${entry.status})`).join(', ')}`);
  pass('Check 14: no degraded sources');
}

const readCompanion = async (name) => {
  const path = join(dirname(catalogPath), `${name}.json`);
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { fail(`Cannot read/parse ${name}.json: ${error.message}`); }
};
const archive = await readCompanion('archive');
const aliases = await readCompanion('aliases');
if (!Array.isArray(archive?.papers)) fail('Check 15: archive papers is not an array');
for (const entry of archive.papers) {
  if (typeof entry.id !== 'string' || !entry.id.trim() || typeof entry.title !== 'string' || !entry.title.trim() || typeof entry.url !== 'string' || !/^https?:\/\//i.test(entry.url)) {
    fail('Check 15: archive entries require non-empty id, title, and http(s) URL');
  }
  if (idSet.has(entry.id)) fail(`Check 16: id appears in catalog and archive: ${entry.id}`);
}
pass('Check 15: archive entries have valid id, title, and URL');
pass('Check 16: catalog and archive ids are disjoint');
const targets = new Set([...idSet, ...archive.papers.map(entry => entry.id)]);
for (const [id, target] of Object.entries(aliases)) {
  if (!targets.has(target)) fail(`Check 17: alias ${id} has missing target ${target}`);
}
pass('Check 17: every alias target exists in catalog or archive');
const paperIds = await readCompanion('paper-ids');
if (JSON.stringify(paperIds) !== JSON.stringify(paperIdsFromCatalog(catalog, archive, aliases))) {
  fail('Check 18: paper-ids does not equal current, alias, and archive union');
}
pass('Check 18: paper-ids equals current, alias, and archive union');
if (baseline) {
  const unresolved = baseline.papers.map(p => p.id).filter(id => !targets.has(id) && !Object.hasOwn(aliases, id));
  if (unresolved.length) fail(`Check 19: unresolved baseline ids: ${unresolved.slice(0, 10).join(', ')}`);
  pass('Check 19: every baseline id resolves');
}

// Custom fixture catalogs keep the same src/generated and public/generated layout.
const root = join(dirname(catalogPath), '../..');
const readArtifact = async path => {
  try { return JSON.parse(await readFile(join(root, path), 'utf8')); }
  catch (error) { fail(`Check 20: Cannot read/parse ${path}: ${error.message}`); }
};
const list = await readArtifact('public/generated/list-catalog.json');
if (!Array.isArray(list) || !isDeepStrictEqual(list.map(p => p.id), ids) ||
    list.some(p => !isDeepStrictEqual(Object.keys(p), LIST_KEYS))) {
  fail('Check 20: list catalog ids/order or keys differ from catalog/LIST_KEYS');
}
pass('Check 20: list catalog ids, order, and keys match');
const initial = await readArtifact('src/generated/feed-initial.json');
if (!isDeepStrictEqual(initial, list.slice(0, 80))) fail('Check 24: initial feed differs from first 80 list items');
pass('Check 24: initial feed matches first 80 list items');
const abstracts = await readArtifact('public/generated/abstracts.json');
if (!isDeepStrictEqual(Object.keys(abstracts).sort(), [...ids].sort())) fail('Check 21: abstracts keys differ from catalog ids');
pass('Check 21: abstracts keys match catalog ids');
const stats = await readArtifact('src/generated/catalog-stats.json');
if (!isDeepStrictEqual(stats, catalogStats(papers, catalog.canonicalization))) fail('Check 22: catalog stats differ from recomputed stats');
pass('Check 22: catalog stats match');
await readArtifact('data/generated/source-snapshot.json');
pass('Check 23: private snapshot parses');
const related = await readCompanion('related');
if (!isDeepStrictEqual(Object.keys(related).sort(), [...ids].sort())) fail('Check 24: related keys differ from catalog ids');
for (const [id, relatedIds] of Object.entries(related)) {
  if (!Array.isArray(relatedIds) || relatedIds.some(target => !idSet.has(target) || target === id)) {
    fail(`Check 24: invalid related ids for ${id}`);
  }
}
pass('Check 24: related keys match catalog ids; targets exist and exclude self');

const assetVersions = await readArtifact('src/generated/asset-versions.json');
const versionedAssets = ['list-catalog', 'abstracts', 'archive'];
if (!isDeepStrictEqual(Object.keys(assetVersions ?? {}).sort(), [...versionedAssets].sort())) {
  fail('Check 28: asset versions must cover exactly the public list, abstracts, and archive');
}
for (const name of versionedAssets) {
  const path = `public/generated/${name}.json`;
  const bytes = await readFile(join(root, path)).catch(error => fail(`Check 28: Cannot read ${path}: ${error.message}`));
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  if (assetVersions[name] !== hash) fail(`Check 28: asset version for ${path} differs from its content hash`);
}
pass('Check 28: asset versions match the public JSON bytes');
console.log("\nAll catalog invariants passed.");
