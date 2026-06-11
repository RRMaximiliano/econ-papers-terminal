import { test, mock } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalizePapers,
  compileTaggingRules,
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

// ---------------------------------------------------------------------------
// 9. Characterization tests for tagging rules
//    TEMPORARY: inline rule copies mirror the rules object in ingest-nber-cepr.mjs.
//    Replaced in Step 3 by loading data/tagging-rules.json via compileTaggingRules.
//    Do NOT edit the expected values — divergence here = transcription bug in Step 3.
// ---------------------------------------------------------------------------

// Inline rule copies (Step 1 temporary — replaced in Step 3)
const _inlineFields = [
  {
    tag: "Education",
    pattern:
      /\b(education|educational|school|schools|schooling|student|students|teacher|teachers|college|university|tuition|degree|degrees|enrollment|classroom|curriculum|test scores?|learning outcomes?|human capital training)\b/i,
  },
  {
    tag: "Labor",
    pattern:
      /\b(labo[u]?r|employment|employed|unemployment|wage|wages|earnings|income|worker|workers|hours worked|work hours|job|jobs|human capital|occupation|occupations|labor supply|labour supply|youth employment|child penalty|monopsony|firm-worker|workforce)\b/i,
  },
  {
    tag: "Public Finance",
    pattern:
      /\b(public finance|tax|taxes|taxation|income tax|corporate tax|fiscal|public debt|government debt|government spending|public spending|budget deficits?|municipal|public services?|public sector|subsidy|subsidies|transfer payments?|cash transfers?|social insurance|social security|medicare|medicaid|unemployment insurance|welfare programs?|pensions?|healthcare markets?|public procurement)\b/i,
  },
];

const _inlineMethods = [
  {
    tag: "DiD",
    pattern:
      /\b(difference[- ]in[- ]differences|diff[- ]in[- ]diff|staggered adoption|staggered design|treated and control|treatment and control|policy rollout|rollout|expanded from|eligibility threshold|pre[- ]post)\b/i,
  },
  {
    tag: "IV",
    pattern: /\b(instrumental variable|instrument|instruments|2sls|two-stage least squares)\b/i,
  },
  {
    tag: "RD",
    pattern: /\b(regression discontinuity|discontinuity|cutoff|threshold)\b/i,
  },
  {
    tag: "RCT",
    pattern:
      /\b(randomized design|randomized controlled|randomized trial|randomised controlled|randomised trial|random assignment|randomly assigned|field experiment|online experiment|incentivized experiment|experimental evaluation|trial)\b/i,
  },
  {
    tag: "Event Study",
    pattern: /\b(event study|dynamic treatment|pre[- ]trend|pretrend)\b/i,
  },
  {
    tag: "Structural",
    pattern:
      /\b(structural|quantitative model|dynamic model|new keynesian|production function|estimate a model|calibrate|calibrated)\b/i,
  },
  {
    tag: "Theory",
    pattern: /\b(theory|theoretical model|model predicts|mechanism design|equilibrium|welfare theorem)\b/i,
  },
];

const _inlineDatasets = [
  { tag: "CPS", pattern: /\b(current population survey|cps)\b/i },
  { tag: "ACS", pattern: /\b(american community survey|acs)\b/i },
  { tag: "IRS", pattern: /\b(irs|tax records?|tax return)\b/i },
  { tag: "LEHD", pattern: /\b(lehd|longitudinal employer-household dynamics)\b/i },
  { tag: "PSID", pattern: /\b(psid|panel study of income dynamics)\b/i },
  { tag: "NLSY", pattern: /\b(nlsy|national longitudinal survey)\b/i },
  { tag: "Survey", pattern: /\b(survey data|surveys|questionnaire|respondents?)\b/i },
  {
    tag: "Experiment",
    pattern: /\b(field experiment|online experiment|randomized|randomised|trial|experimental evaluation)\b/i,
  },
  { tag: "Administrative data", pattern: /\b(administrative|records?|registry|registries|panel of|holdings data)\b/i },
];

const _inlineOutcomes = [
  { tag: "Employment", pattern: /\b(employment|employed|unemployment|jobs?)\b/i },
  { tag: "Wages", pattern: /\b(wage|wages|earnings|income|salary)\b/i },
  { tag: "Hours worked", pattern: /\b(hours worked|work hours|labor supply)\b/i },
  { tag: "College enrollment", pattern: /\b(college enrollment|enrollment)\b/i },
  { tag: "Degrees", pattern: /\b(degree|degrees|attainment|completion)\b/i },
  { tag: "Taxes", pattern: /\b(tax|taxes|taxation)\b/i },
  { tag: "Government debt", pattern: /\b(debt|borrowing costs?|bond spreads?)\b/i },
  { tag: "Inflation measurement", pattern: /\b(inflation|cpi|price index)\b/i },
  { tag: "Regulation", pattern: /\b(regulation|regulating|regulated|regulatory)\b/i },
  { tag: "Fertility", pattern: /\b(fertility|births?)\b/i },
];

const _inlineGeography = [
  { tag: "United States", pattern: /\b(united states|u\.s\.|us |americans?|american)\b/i },
  { tag: "Tennessee", pattern: /\btennessee\b/i },
  { tag: "Chile", pattern: /\bchile\b/i },
  { tag: "Tanzania", pattern: /\btanzania|tanzanian\b/i },
  { tag: "Ukraine", pattern: /\bukraine|ukrainian\b/i },
  { tag: "Brazil", pattern: /\bbrazil|brazilian\b/i },
  { tag: "Africa", pattern: /\bafrica|african|sub-saharan africa\b/i },
  { tag: "East Asia and Pacific", pattern: /\beast asia|pacific\b/i },
  { tag: "South Asia", pattern: /\bsouth asia\b/i },
  { tag: "Cross-country", pattern: /\b(cross-country|countries|around the world|global)\b/i },
];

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
