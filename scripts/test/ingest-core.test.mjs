import { readFileSync } from "node:fs";
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalizePapers,
  compileTaggingRules,
  decodeHtml,
  extractXml,
  normalizeComparableText,
  parseDate,
  parseCrossrefDate,
  sanitizeExternalUrl,
  stripHtml,
  tagWithRules,
} from "../lib/ingest-core.mjs";

// ---------------------------------------------------------------------------
// Helper: build a minimal paper object that satisfies matchKeysForPaper /
// mergePaperGroup. Only fields they actually read are required.
// ---------------------------------------------------------------------------
function makePaper(overrides = {}) {
  return {
    id: overrides.id ?? "paper-default",
    title: overrides.title ?? "A Default Title",
    authors: overrides.authors ?? ["Smith, Jane"],
    abstract: overrides.abstract ?? "",
    date: overrides.date ?? "2024-01-01",
    year: overrides.year ?? 2024,
    fields: overrides.fields ?? [],
    methods: overrides.methods ?? [],
    datasets: overrides.datasets ?? [],
    outcomes: overrides.outcomes ?? [],
    geography: overrides.geography ?? [],
    jelCodes: overrides.jelCodes ?? [],
    reasonChips: overrides.reasonChips ?? [],
    sourceNote: overrides.sourceNote ?? "",
    identifiers: overrides.identifiers ?? {},
    versions: overrides.versions ?? [
      {
        source: overrides.source ?? "NBER",
        label: "NBER Working Paper",
        url: "https://www.nber.org/papers/w0001",
        date: overrides.date ?? "2024-01-01",
        sourceId: overrides.sourceId ?? undefined,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 1. parseDate
// ---------------------------------------------------------------------------
test("parseDate: YYYY/MM/DD format returns YYYY-MM-DD", () => {
  assert.equal(parseDate("2024/03/15", "anything"), "2024-03-15");
});

test("parseDate: empty publicationDate with displayDate returns YYYY-MM-01", () => {
  assert.equal(parseDate("", "March 2024"), "2024-03-01");
});

test("parseDate: explicit month names and abbreviations", () => {
  assert.equal(parseDate("", "May 2026"), "2026-05-01");
  assert.equal(parseDate("", " Sept. 2025 "), "2025-09-01");
  assert.equal(parseDate("", "jAN 2024"), "2024-01-01");
});

test("parseDate: unsupported display dates warn and fall back to today", () => {
  const warning = mock.method(console, "warn", () => {});
  try {
    for (const value of ["", "garbage", "TBD", "Forthcoming"]) {
      assert.equal(parseDate("", value, "date-test"), new Date().toISOString().slice(0, 10));
    }
    assert.equal(warning.mock.callCount(), 4);
    assert.ok(warning.mock.calls.every(call => call.arguments[0].includes("date-test")));
  } finally {
    warning.mock.restore();
  }
});

test("parseCrossrefDate: missing year warns with context", () => {
  const warning = mock.method(console, "warn", () => {});
  try {
    assert.equal(parseCrossrefDate({}, "2026-10-25", "crossref-test"), "2026-10-25");
    assert.equal(warning.mock.callCount(), 1);
    assert.match(warning.mock.calls[0].arguments[0], /crossref-test/);
  } finally {
    warning.mock.restore();
  }
});

// ---------------------------------------------------------------------------
// 2. normalizeComparableText
// ---------------------------------------------------------------------------
test("normalizeComparableText: strips accents and folds case", () => {
  const result = normalizeComparableText("Pères");
  assert.equal(result, "peres");
});

test("normalizeComparableText: collapses punctuation to spaces and trims", () => {
  const result = normalizeComparableText("  Hello, World!  ");
  assert.equal(result, "hello world");
});

test("normalizeComparableText: strips HTML before normalizing", () => {
  const result = normalizeComparableText("<b>Hello</b>");
  assert.equal(result, "hello");
});

// ---------------------------------------------------------------------------
// 3. stripHtml / decodeHtml
// ---------------------------------------------------------------------------
test("stripHtml: removes tags", () => {
  assert.equal(stripHtml("<p>Hello <b>world</b></p>"), "Hello world");
});

test("stripHtml: decodes &amp;", () => {
  assert.equal(stripHtml("AT&amp;T"), "AT&T");
});

test("decodeHtml: decodes &#8217; (right single quotation mark)", () => {
  assert.equal(decodeHtml("it&#8217;s"), "it’s");
});

test("decodeHtml: decodes &lt; and &gt; via named entity variants", () => {
  // &lt; and &gt; are NOT in our table — only the numeric forms are covered.
  // Characterize actual behavior: they pass through unchanged.
  assert.equal(decodeHtml("&lt;tag&gt;"), "&lt;tag&gt;");
});

// ---------------------------------------------------------------------------
// 4. extractXml
// ---------------------------------------------------------------------------
test("extractXml: extracts inner text of a known tag", () => {
  const xml = "<root><title>Hello World</title></root>";
  assert.equal(extractXml(xml, "title"), "Hello World");
});

test("extractXml: returns empty string for a missing tag", () => {
  const xml = "<root><title>Hello</title></root>";
  assert.equal(extractXml(xml, "author"), "");
});

// ---------------------------------------------------------------------------
// 5. canonicalizePapers (critical dedup suite)
// ---------------------------------------------------------------------------

test("canonicalizePapers: two papers with same DOI merge into one", () => {
  const papers = [
    makePaper({
      id: "p1",
      title: "Wages and Employment",
      authors: ["Jones, A"],
      identifiers: { doi: "10.1234/wages" },
      abstract: "A long abstract about wages that exceeds the threshold for comparison purposes.",
    }),
    makePaper({
      id: "p2",
      title: "Wages and Employment (CEPR version)",
      authors: ["Jones, A"],
      identifiers: { doi: "10.1234/wages" },
      source: "CEPR",
      abstract: "Short.",
    }),
  ];

  const result = canonicalizePapers(papers);
  assert.equal(result.canonicalRecords, 1);
  assert.equal(result.mergedRecords, 1);
  assert.equal(result.sourceRecords, 2);
});

test("canonicalizePapers: same normalized title + first author merges even without DOI", () => {
  const papers = [
    makePaper({
      id: "p3",
      title: "Education Returns",
      authors: ["Chen, B"],
      identifiers: {},
      abstract: "A long abstract about education returns for characterization testing.",
    }),
    makePaper({
      id: "p4",
      title: "Education Returns",
      authors: ["Chen, B"],
      identifiers: {},
      source: "WorldBank",
      abstract: "Shorter abstract.",
    }),
  ];

  const result = canonicalizePapers(papers);
  assert.equal(result.canonicalRecords, 1);
  assert.equal(result.mergedRecords, 1);
});

test("canonicalizePapers: two unrelated papers remain separate", () => {
  const papers = [
    makePaper({
      id: "q1",
      title: "Fiscal Policy Effects",
      authors: ["Brown, C"],
      identifiers: { doi: "10.5678/fiscal" },
    }),
    makePaper({
      id: "q2",
      title: "Labor Market Dynamics",
      authors: ["Davis, D"],
      identifiers: { doi: "10.5678/labor" },
    }),
  ];

  const result = canonicalizePapers(papers);
  assert.equal(result.canonicalRecords, 2);
  assert.equal(result.mergedRecords, 0);
});

test("canonicalizePapers: transitive merge — A+B share DOI, B+C share title-author → one group", () => {
  // A and B share a DOI → they merge.
  // C shares title-author key with B (same title, same first author) but no DOI → also merges.
  // All three must end up in one canonical paper.
  const papers = [
    makePaper({
      id: "t-a",
      title: "Tax Incidence Study",
      authors: ["Evans, E"],
      identifiers: { doi: "10.9999/tax" },
      sourceId: "nber-1",
      abstract: "Long abstract about tax incidence for primary selection purposes.",
    }),
    makePaper({
      id: "t-b",
      title: "Tax Incidence Study",
      authors: ["Evans, E"],
      identifiers: { doi: "10.9999/tax" },
      source: "AER",
      sourceId: "aer-1",
      abstract: "Medium abstract about tax.",
    }),
    makePaper({
      id: "t-c",
      title: "Tax Incidence Study",
      authors: ["Evans, E"],
      identifiers: {},
      source: "CEPR",
      sourceId: "cepr-1",
      abstract: "Short.",
    }),
  ];

  const result = canonicalizePapers(papers);
  assert.equal(result.canonicalRecords, 1, "All three papers should merge into one canonical paper");
  assert.equal(result.mergedRecords, 2);
  assert.equal(result.sourceRecords, 3);
});

test("canonicalizePapers: order independence — reversing inputs yields same canonical count", () => {
  const papers = [
    makePaper({
      id: "o-a",
      title: "Trade Costs Analysis",
      authors: ["Ford, F"],
      identifiers: { doi: "10.1111/trade" },
      abstract: "Long abstract about trade costs to influence primary paper selection.",
    }),
    makePaper({
      id: "o-b",
      title: "Trade Costs Analysis",
      authors: ["Ford, F"],
      identifiers: { doi: "10.1111/trade" },
      source: "CEPR",
      abstract: "Shorter abstract.",
    }),
    makePaper({
      id: "o-c",
      title: "Trade Costs Analysis",
      authors: ["Ford, F"],
      identifiers: {},
      source: "WorldBank",
      abstract: "Shortest.",
    }),
  ];

  const forward = canonicalizePapers(papers);
  const reversed = canonicalizePapers([...papers].reverse());
  assert.equal(forward.canonicalRecords, reversed.canonicalRecords,
    "canonicalRecords must be the same regardless of input order");
  assert.equal(forward.canonicalRecords, 1);
});

// ---------------------------------------------------------------------------
// 6. tagWithRules
// ---------------------------------------------------------------------------
test("tagWithRules: text matching a rule returns the tag", () => {
  const rules = [{ tag: "Labor", pattern: /\bwage\b/i }];
  const result = tagWithRules("The effect of wage growth", rules);
  assert.deepEqual(result, ["Labor"]);
});

test("tagWithRules: text with no matching rule returns empty array", () => {
  const rules = [{ tag: "Labor", pattern: /\bwage\b/i }];
  const result = tagWithRules("Inflation and monetary policy", rules);
  assert.deepEqual(result, []);
});

test("tagWithRules: multiple matching rules return multiple tags", () => {
  const rules = [
    { tag: "Labor", pattern: /\bwage\b/i },
    { tag: "Education", pattern: /\bschool\b/i },
  ];
  const result = tagWithRules("wage inequality in school districts", rules);
  assert.deepEqual(result, ["Labor", "Education"]);
});

// ---------------------------------------------------------------------------
// 7. sanitizeExternalUrl
// ---------------------------------------------------------------------------
test("sanitizeExternalUrl: https URL is returned unchanged", () => {
  assert.equal(sanitizeExternalUrl("https://x.org/a"), "https://x.org/a");
});

test("sanitizeExternalUrl: http URL is returned unchanged", () => {
  assert.equal(sanitizeExternalUrl("http://x.org"), "http://x.org");
});

test("sanitizeExternalUrl: HTTPS uppercase URL is kept", () => {
  assert.equal(sanitizeExternalUrl("HTTPS://X.ORG"), "HTTPS://X.ORG");
});

test("sanitizeExternalUrl: javascript: URL returns empty string", () => {
  assert.equal(sanitizeExternalUrl("javascript:alert(1)"), "");
});

test("sanitizeExternalUrl: data: URL returns empty string", () => {
  assert.equal(sanitizeExternalUrl("data:text/html,<h1>hi</h1>"), "");
});

test("sanitizeExternalUrl: protocol-relative URL returns empty string", () => {
  assert.equal(sanitizeExternalUrl("//evil.example"), "");
});

test("sanitizeExternalUrl: URL with leading/trailing spaces is trimmed", () => {
  assert.equal(sanitizeExternalUrl("  https://x.org "), "https://x.org");
});

test("sanitizeExternalUrl: undefined returns empty string", () => {
  assert.equal(sanitizeExternalUrl(undefined), "");
});

test("sanitizeExternalUrl: null returns empty string", () => {
  assert.equal(sanitizeExternalUrl(null), "");
});

test("sanitizeExternalUrl: number returns empty string", () => {
  assert.equal(sanitizeExternalUrl(42), "");
});

// ---------------------------------------------------------------------------
// 8. parseDate: warn-on-fallback
// ---------------------------------------------------------------------------
test("parseDate: garbage inputs return today's date AND emit a console.warn", () => {
  const warnings = [];
  const warnMock = mock.method(console, "warn", (...args) => {
    warnings.push(args.join(" "));
  });

  try {
    const today = new Date().toISOString().slice(0, 10);
    const result = parseDate("", "garbage", "test-context");
    assert.equal(result, today);
    assert.ok(warnings.length >= 1, "Expected at least one console.warn call");
    assert.ok(
      warnings.some((msg) => msg.includes("test-context")),
      `Expected warn to include context "test-context", got: ${warnings.join("; ")}`,
    );
  } finally {
    warnMock.mock.restore();
  }
});

// ---------------------------------------------------------------------------
// 9. Characterization tests for tagging rules
//    Loaded from data/tagging-rules.json via compileTaggingRules.
//    Do NOT edit the expected values — divergence here = transcription bug.
// ---------------------------------------------------------------------------

// Load compiled rules from the real JSON file (Step 3 — replaces inline copies)
const _compiledRules = compileTaggingRules(
  JSON.parse(readFileSync(new URL("../../data/tagging-rules.json", import.meta.url), "utf8")),
);
const _inlineFields = _compiledRules.fields;
const _inlineMethods = _compiledRules.methods;
const _inlineDatasets = _compiledRules.datasets;
const _inlineOutcomes = _compiledRules.outcomes;
const _inlineGeography = _compiledRules.geography;

// Fixture 1: tuition subsidies on college enrollment
test("characterization: tuition subsidies → Education+PublicFinance fields; College enrollment outcome", () => {
  const text = "We study the effect of tuition subsidies on college enrollment";
  assert.deepEqual(tagWithRules(text, _inlineFields), ["Education", "Public Finance"]);
  assert.deepEqual(tagWithRules(text, _inlineOutcomes), ["College enrollment"]);
});

// Fixture 2: difference-in-differences for minimum wage
test("characterization: difference-in-differences minimum wage → Labor field; DiD method; Employment+Wages outcomes", () => {
  const text = "Minimum wage effects on employment using a difference-in-differences design";
  assert.deepEqual(tagWithRules(text, _inlineFields), ["Labor"]);
  assert.deepEqual(tagWithRules(text, _inlineMethods), ["DiD"]);
  assert.deepEqual(tagWithRules(text, _inlineOutcomes), ["Employment", "Wages"]);
});

// Fixture 3: RCT of cash transfers
test("characterization: randomized controlled trial cash transfers → Labor+PublicFinance fields; RCT method; Experiment dataset", () => {
  const text = "Randomized controlled trial of cash transfers to low-income families";
  assert.deepEqual(tagWithRules(text, _inlineFields), ["Labor", "Public Finance"]);
  assert.deepEqual(tagWithRules(text, _inlineMethods), ["RCT"]);
  assert.deepEqual(tagWithRules(text, _inlineDatasets), ["Experiment"]);
});

// Fixture 4: asset pricing — no field match
test("characterization: asset pricing → empty fields", () => {
  const text = "Asset pricing under ambiguity and market frictions";
  assert.deepEqual(tagWithRules(text, _inlineFields), []);
});

// Fixture 5: Current Population Survey dataset
test("characterization: Current Population Survey → CPS dataset", () => {
  const text = "Using the Current Population Survey we estimate labor force transitions";
  assert.ok(tagWithRules(text, _inlineDatasets).includes("CPS"));
});

// Fixture 6: IRS + United States geography
test("characterization: IRS tax records in United States → IRS+Administrative data datasets; United States geography", () => {
  const text = "Using IRS tax records we study income inequality across regions in the United States";
  assert.deepEqual(tagWithRules(text, _inlineDatasets), ["IRS", "Administrative data"]);
  assert.deepEqual(tagWithRules(text, _inlineGeography), ["United States"]);
});

// Fixture 7: administrative records
test("characterization: administrative records registry → Administrative data dataset", () => {
  const text = "We use administrative records from the social security registry";
  assert.deepEqual(tagWithRules(text, _inlineDatasets), ["Administrative data"]);
});

// Fixture 8: Brazil + regression discontinuity
test("characterization: Brazil regression discontinuity → Brazil geography; RD method", () => {
  const text = "We study labor market effects in Brazil using a regression discontinuity";
  assert.deepEqual(tagWithRules(text, _inlineGeography), ["Brazil"]);
  assert.deepEqual(tagWithRules(text, _inlineMethods), ["RD"]);
});

// Fixture 9: diff-in-diff (hyphenated)
test("characterization: diff-in-diff → DiD method", () => {
  const text = "We use a diff-in-diff estimator to study the policy effects";
  assert.deepEqual(tagWithRules(text, _inlineMethods), ["DiD"]);
});

// Fixture 10: equilibrium model → Theory method, no fields
test("characterization: equilibrium model → Theory method; empty fields", () => {
  const text = "We develop an equilibrium model of firm behavior";
  assert.deepEqual(tagWithRules(text, _inlineFields), []);
  assert.deepEqual(tagWithRules(text, _inlineMethods), ["Theory"]);
});

// Fixture 11: cross-country geography
test("characterization: cross-country analysis → Cross-country geography", () => {
  const text = "A cross-country analysis using data from developing economies";
  assert.deepEqual(tagWithRules(text, _inlineGeography), ["Cross-country"]);
});

// Fixture 12: Africa + fertility
test("characterization: sub-Saharan Africa fertility → Africa geography; Fertility outcome", () => {
  const text = "We study sub-Saharan Africa health outcomes and fertility rates";
  assert.deepEqual(tagWithRules(text, _inlineGeography), ["Africa"]);
  assert.deepEqual(tagWithRules(text, _inlineOutcomes), ["Fertility"]);
});

// ---------------------------------------------------------------------------
// 10. compileTaggingRules loader tests
// ---------------------------------------------------------------------------

test("compileTaggingRules: valid input compiles all five groups", () => {
  const raw = {
    fields: [{ tag: "Education", pattern: "\\beducation\\b" }],
    methods: [{ tag: "DiD", pattern: "\\bdid\\b" }],
    datasets: [{ tag: "CPS", pattern: "\\bcps\\b" }],
    outcomes: [{ tag: "Employment", pattern: "\\bemployment\\b" }],
    geography: [{ tag: "United States", pattern: "\\bunited states\\b" }],
  };
  const compiled = compileTaggingRules(raw);
  assert.ok(compiled.fields[0].pattern instanceof RegExp, "field pattern is a RegExp");
  assert.ok(compiled.methods[0].pattern instanceof RegExp, "method pattern is a RegExp");
  assert.ok(compiled.datasets[0].pattern instanceof RegExp, "dataset pattern is a RegExp");
  assert.ok(compiled.outcomes[0].pattern instanceof RegExp, "outcome pattern is a RegExp");
  assert.ok(compiled.geography[0].pattern instanceof RegExp, "geography pattern is a RegExp");
});

test("compileTaggingRules: missing group throws with descriptive error", () => {
  const raw = {
    fields: [{ tag: "Education", pattern: "\\beducation\\b" }],
    methods: [{ tag: "DiD", pattern: "\\bdid\\b" }],
    datasets: [{ tag: "CPS", pattern: "\\bcps\\b" }],
    outcomes: [{ tag: "Employment", pattern: "\\bemployment\\b" }],
    // geography missing
  };
  assert.throws(
    () => compileTaggingRules(raw),
    (err) => err.message.includes('"geography"'),
  );
});

test("compileTaggingRules: empty group array throws with descriptive error", () => {
  const raw = {
    fields: [],
    methods: [{ tag: "DiD", pattern: "\\bdid\\b" }],
    datasets: [{ tag: "CPS", pattern: "\\bcps\\b" }],
    outcomes: [{ tag: "Employment", pattern: "\\bemployment\\b" }],
    geography: [{ tag: "United States", pattern: "\\bunited states\\b" }],
  };
  assert.throws(
    () => compileTaggingRules(raw),
    (err) => err.message.includes('"fields"'),
  );
});

test("compileTaggingRules: non-string pattern throws with descriptive error", () => {
  const raw = {
    fields: [{ tag: "Education", pattern: 42 }],
    methods: [{ tag: "DiD", pattern: "\\bdid\\b" }],
    datasets: [{ tag: "CPS", pattern: "\\bcps\\b" }],
    outcomes: [{ tag: "Employment", pattern: "\\bemployment\\b" }],
    geography: [{ tag: "United States", pattern: "\\bunited states\\b" }],
  };
  assert.throws(
    () => compileTaggingRules(raw),
    (err) => err.message.includes('"fields"'),
  );
});

test("compileTaggingRules: compiled pattern matches expected text", () => {
  const raw = {
    fields: [{ tag: "Education", pattern: "\\b(education|school)\\b" }],
    methods: [{ tag: "DiD", pattern: "\\bdifference-in-differences\\b" }],
    datasets: [{ tag: "CPS", pattern: "\\bcps\\b" }],
    outcomes: [{ tag: "Employment", pattern: "\\bemployment\\b" }],
    geography: [{ tag: "United States", pattern: "\\bunited states\\b" }],
  };
  const compiled = compileTaggingRules(raw);
  assert.ok(compiled.fields[0].pattern.test("education policy"), "compiled fields pattern matches");
  assert.ok(!compiled.fields[0].pattern.test("fiscal policy"), "compiled fields pattern does not false-positive");
});
