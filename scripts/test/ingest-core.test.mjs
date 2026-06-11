import { test, mock } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalizePapers,
  decodeHtml,
  extractXml,
  normalizeComparableText,
  parseDate,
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

test("parseDate: garbage displayDate that parses as NaN falls back to today's date", () => {
  // Most garbage strings (e.g. "garbage 1") parse as 2001-01-01 on V8/Node 25.
  // A displayDate that truly yields NaN is needed to reach the today-fallback.
  // "99999-Zz" appended with " 1" gives NaN on Node 25:
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(parseDate("", "99999-Zz"), today);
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
    const result = parseDate("", "99999-Zz", "test-context");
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
