/**
 * Catalog invariant checker.
 * Reads src/generated/catalog.json and asserts structural invariants.
 * Exits 1 with a clear message on the first fatal violation.
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { sourceHealthFailures } from "./lib/catalog-validation.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const catalogPath = join(__dirname, "..", "src", "generated", "catalog.json");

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

  const healthFailures = sourceHealthFailures(catalog);
  if (healthFailures.length > 0) {
    for (const healthFailure of healthFailures.slice(0, 20)) {
      console.error(`  FAIL    ${healthFailure}`);
    }
    fail(
      `Check 8: ${healthFailures.length} required source-health condition(s) failed; fresh catalog cannot auto-merge`,
    );
  }
  pass("Check 8: every required source met its fresh raw and visible record minimums");
}

// ---------------------------------------------------------------------------
// Done
// ---------------------------------------------------------------------------

console.log("\nAll catalog invariants passed.");
