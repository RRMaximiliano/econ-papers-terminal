import assert from "node:assert/strict";
import test from "node:test";
import {
  minimumTopJournalRawRecords,
  requiredSourceMinimums,
  requiredTopJournals,
  sourceHealthFailures,
} from "../lib/catalog-validation.mjs";

function records(length) {
  return Array.from({ length }, (_, index) => ({ id: index }));
}

function healthyCatalog() {
  const papers = [];
  const sourceStatus = {};

  for (const [key, minimum] of Object.entries(requiredSourceMinimums)) {
    sourceStatus[key] = {
      status: "ok",
      records: records(minimum.rawRecords),
    };
    papers.push({ id: key, versions: [{ source: minimum.label }] });
  }

  sourceStatus.topJournals = {
    status: "ok",
    journals: {},
    records: {},
  };
  for (const source of requiredTopJournals) {
    sourceStatus.topJournals.journals[source] = { status: "ok", visibleRecords: 1 };
    sourceStatus.topJournals.records[source] = records(minimumTopJournalRawRecords);
    papers.push({ id: source, versions: [{ source }] });
  }

  return { papers, sourceStatus };
}

test("fresh source health accepts a complete healthy ingest", () => {
  assert.deepEqual(sourceHealthFailures(healthyCatalog()), []);
});

test("fresh source health rejects a failed NBER ingest", () => {
  const catalog = healthyCatalog();
  catalog.sourceStatus.nber.status = "error";
  catalog.sourceStatus.nber.records = [];

  const failures = sourceHealthFailures(catalog);
  assert.ok(failures.some((failure) => failure.includes("NBER status")));
  assert.ok(failures.some((failure) => failure.includes("NBER returned 0 raw records")));
});

test("fresh source health rejects CEPR fixture fallback", () => {
  const catalog = healthyCatalog();
  catalog.sourceStatus.cepr.status = "fallback";

  assert.ok(
    sourceHealthFailures(catalog).some((failure) => failure.includes("CEPR status is \"fallback\"")),
  );
});

test("fresh source health rejects a missing top-journal slice", () => {
  const catalog = healthyCatalog();
  catalog.sourceStatus.topJournals.journals.QJE = {
    status: "error",
    visibleRecords: 0,
  };
  catalog.sourceStatus.topJournals.records.QJE = [];
  catalog.papers = catalog.papers.filter((paper) => paper.id !== "QJE");

  const failures = sourceHealthFailures(catalog);
  assert.ok(failures.some((failure) => failure.includes("QJE status")));
  assert.ok(failures.some((failure) => failure.includes("QJE returned 0 raw records")));
  assert.ok(failures.some((failure) => failure.includes("QJE produced no visible catalog papers")));
});

test("structural validation can remain separate from fresh source health", () => {
  assert.deepEqual(sourceHealthFailures({ papers: [] }), ["sourceStatus is missing"]);
});
