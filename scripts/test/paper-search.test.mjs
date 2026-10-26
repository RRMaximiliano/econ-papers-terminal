import assert from "node:assert/strict";
import test from "node:test";
import { matchesQuery, normalizeSearchText, paperSearchText } from "../../src/lib/paper-search.ts";

const paper = {
  title: "Labor markets", authors: ["Pérez"], fields: ["Labor"], methods: ["DiD"],
  topics: ["Employment"], datasets: ["Census"], jelCodes: ["J21"], versions: [{ source: "NBER" }],
};

test("folds accents and normalizes whitespace", () => {
  assert.equal(normalizeSearchText("  PÉREZ\n  Labor  "), "perez labor");
  assert.ok(matchesQuery(paperSearchText(paper), "perez"));
});
test("matches all query tokens in any order", () => {
  assert.ok(matchesQuery(paperSearchText(paper), "labor dId"));
  assert.ok(matchesQuery(paperSearchText(paper), "did labor"));
  assert.equal(matchesQuery(paperSearchText(paper), "labor rct"), false);
});
test("includes optional outcomes", () => {
  assert.ok(matchesQuery(paperSearchText({ ...paper, outcomes: ["Wages"] }), "wages"));
  assert.equal(matchesQuery(paperSearchText(paper), "wages"), false);
});
test("includes version sources", () => {
  assert.ok(matchesQuery(paperSearchText(paper), "nber"));
});
test("empty queries match", () => {
  assert.ok(matchesQuery(paperSearchText(paper), ""));
  assert.ok(matchesQuery("", " \n "));
});

test("search includes topics and real JEL codes", () => {
  assert.ok(matchesQuery(paperSearchText(paper), "employment J21"));
});
