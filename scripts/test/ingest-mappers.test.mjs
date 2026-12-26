import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileTaggingRules } from "../lib/ingest-core.mjs";
import {
  retagPapers,
  hasInformativeText,
  ingestNber,
  ingestTopJournal,
  mapNberRecord,
  mapTopJournalItem,
  mapWpsDocument,
  dedupeWpsDocuments,
  mapCeprItem,
  isResearchArticleCandidate,
  applyAbstractOverrides,
  preservePreviousAbstracts,
  buildTldr,
  parseCeprTitle,
  parseWorldBankAuthors,
  abstractFromOpenAlexIndex,
} from "../ingest-nber-cepr.mjs";

const fixtures = JSON.parse(readFileSync(new URL("./fixtures/ingest-records.json", import.meta.url), "utf8"));
const rules = compileTaggingRules(
  JSON.parse(readFileSync(new URL("../../data/tagging-rules.json", import.meta.url), "utf8")),
);
const informative = "We study how household income affects educational attainment using detailed administrative records.";
const paper = { id: "paper-1", title: "Education and income", abstract: "", sourceNote: "Metadata.", identifiers: { doi: "10.1234/example" } };
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

test("Crossref fixture preserves identifiers, date, tags, and version", () => {
  const { paper: mapped } = mapTopJournalItem({ ...fixtures.crossref, rules });
  assert.equal(mapped.id, "aer-10-1257-aer-20241596");
  assert.equal(mapped.date, "2026-10-01");
  assert.deepEqual(mapped.fields, ["Labor", "Public Finance"]);
  assert.deepEqual(mapped.methods, ["Descriptive"]);
  assert.deepEqual(mapped.versions[0], {
    source: "AER",
    label: "American Economic Review 116(10):3674-3720",
    date: "2026-10-01",
    url: "https://doi.org/10.1257/aer.20241596",
    sourceId: "10.1257/aer.20241596",
  });
});

test("Crossref Front Matter retains raw metadata but filters paper", () => {
  const result = mapTopJournalItem({
    ...fixtures.crossref,
    item: { ...fixtures.crossref.item, title: ["Front Matter"] },
    rules,
  });
  assert.equal(result.paper, null);
  assert.equal(result.rawRecord.title, "Front Matter");
});

test("journal ingest keeps article mappings and skips abstract lookup for front matter", async (t) => {
  const { item, source, journalTitle } = fixtures.crossref;
  const article = { ...item, abstract: informative };
  const frontMatter = { ...item, title: ["Front Matter"], abstract: undefined };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({
    message: { items: [article, frontMatter], "total-results": 2 },
  }));

  const result = await ingestTopJournal({ source, title: journalTitle, issn: "0002-8282" });

  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(result.papers, [mapTopJournalItem({ item: article, source, journalTitle, abstract: informative, rules }).paper]);
  assert.equal(result.rawRecords[1].title, "Front Matter");
  assert.equal(result.rawRecords[1].abstract, "");
});

test("journal ingest uses a settled abstract by DOI, gives Crossref priority, and refetches at 30 days", async (t) => {
  const [first, second, third] = ["settled", "crossref", "recent"].map((name) => ({
    ...fixtures.crossref.item, DOI: `10.1257/${name}`, abstract: name === "crossref" ? informative : undefined,
  }));
  const previousAbstract = "This earlier study measures the educational outcomes of students with access to a new tutoring program.";
  const previous = {
    byId: new Map([["aer-10-1257-crossref", { firstSeen: daysAgo(31), abstract: previousAbstract }]]),
    byDoi: new Map([
      [first.DOI, { firstSeen: daysAgo(31), abstract: previousAbstract }],
      [third.DOI, { firstSeen: daysAgo(30), abstract: previousAbstract }],
    ]),
  };
  const fetch = t.mock.method(globalThis, "fetch", async (url) => new URL(url).hostname === "api.crossref.org"
    ? Response.json({ message: { items: [first, second, third] } })
    : Response.json({ results: [{
      doi: `https://doi.org/${third.DOI.toUpperCase()}`,
      abstract_inverted_index: Object.fromEntries(informative.split(" ").map((word, index) => [word, [index]])),
    }] }));

  const result = await ingestTopJournal({ source: "AER", title: "American Economic Review", issn: "0002-8282" }, previous);

  assert.deepEqual(result.papers.map(p => p.abstract), [previousAbstract, informative, informative]);
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(new URL(fetch.mock.calls[1].arguments[0]).searchParams.get("filter"), `doi:${third.DOI}`);
});

test("settled NBER papers reuse their raw detail fields and keep the listing fields current", async (t) => {
  const oldDetails = {
    sourceId: "w20", title: "Detail-page title", authors: ["Detail author"], date: "2026-01-23",
    doi: "10.3386/w20", pdfUrl: "https://www.nber.org/papers/w20.pdf", abstract: informative, detailStatus: "ok",
  };
  const items = ["w20", "w21"].map(sourceId => ({
    url: `/papers/${sourceId}`, title: "Current listing title", authors: ["Current listing author"],
    displaydate: "February 2026", newthisweek: true, abstract: "Current listing abstract",
  }));
  const previous = { papers: [
    { firstSeen: daysAgo(31), versions: [{ source: "NBER", sourceId: "w20" }, { source: "AER" }] },
    { firstSeen: daysAgo(30), versions: [{ source: "NBER", sourceId: "w21" }] },
  ] };
  const fetch = t.mock.method(globalThis, "fetch", async url => url.includes("/api/")
    ? Response.json({ results: items, totalResults: 2 })
    : new Response('<meta name="citation_title" content="Fresh detail-page title">'));

  const { papers, rawRecords } = await ingestNber(previous, [oldDetails, { ...oldDetails, sourceId: "w21" }]);

  assert.equal(fetch.mock.callCount(), 2);
  assert.match(fetch.mock.calls[1].arguments[0], /w21$/);
  assert.deepEqual(rawRecords[0], {
    ...oldDetails, source: "NBER", detailError: null,
    displayDate: "February 2026", url: "https://www.nber.org/papers/w20", newThisWeek: true,
  });
  assert.ok(papers[0].reasonChips.includes("New"));
  assert.ok(papers[0].reasonChips.includes("PDF link"));
  assert.equal(papers[1].title, "Fresh detail-page title");
});

test("NBER fetches at most four details concurrently and returns sequential mapper output", async (t) => {
  const items = Array.from({ length: 5 }, (_, index) => ({
    url: `/papers/w${index}`, title: `Listing ${index}`, authors: ["Listing author"],
    displaydate: "February 2026", abstract: informative,
  }));
  const detailHtml = items.map((_, index) => `<meta name="citation_title" content="Detail ${index}">`);
  const startedFour = Promise.withResolvers();
  const startedFifth = Promise.withResolvers();
  const releases = items.map(() => Promise.withResolvers());
  const started = [];
  let inFlight = 0;
  let maxInFlight = 0;
  t.mock.method(globalThis, "fetch", async url => {
    if (url.includes("/api/")) return Response.json({ results: items, totalResults: items.length });
    const index = Number(url.split("w").at(-1));
    started.push(index);
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    if (started.length === 4) startedFour.resolve();
    if (started.length === 5) startedFifth.resolve();
    await releases[index].promise;
    inFlight--;
    return index === 2 ? new Response(null, { status: 503 }) : new Response(detailHtml[index]);
  });

  const ingest = ingestNber();
  await startedFour.promise;
  assert.deepEqual(started, [0, 1, 2, 3]);
  releases[3].resolve();
  await startedFifth.promise;
  for (const release of releases.toReversed()) release.resolve();
  const { papers, rawRecords } = await ingest;

  const sequential = items.map((item, index) => mapNberRecord({
    item, listingUrl: `https://www.nber.org${item.url}`, sourceId: `w${index}`, rules,
    detailHtml: index === 2 ? "" : detailHtml[index], detailError: index === 2 ? "503 " : null,
  }));
  assert.equal(maxInFlight, 4);
  assert.deepEqual(papers, sequential.map(({ paper }) => paper));
  assert.deepEqual(rawRecords, sequential.map(({ rawRecord }) => rawRecord));
});

test("WPS fixture preserves source metadata and tags", () => {
  const result = mapWpsDocument({ ...fixtures.wps, rules });
  assert.equal(result.paper.id, "wps-wps11488");
  assert.equal(result.paper.date, "2026-10-21");
  assert.deepEqual(result.paper.fields, ["Education", "Labor"]);
  assert.deepEqual(result.paper.methods, ["Descriptive"]);
  assert.equal(result.rawRecord.sourceId, "WPS11488");
  assert.deepEqual(result.paper.authors, ["Bussolo, Maurizio", "Lakner, Christoph", "Nguyen, Minh Cong"]);
});

test("WPS translations sharing a report number collapse to the English record", () => {
  const docs = [
    { id: "1", repnb: "WPS11486", lang: "Portuguese", docdt: "2026-10-27T04:00:00Z" },
    { id: "2", repnb: "WPS11486", lang: "Spanish", docdt: "2026-10-27T04:00:00Z" },
    { id: "3", repnb: "WPS11487", lang: "English", docdt: "2026-10-20T04:00:00Z" },
    { id: "4", repnb: "WPS11486", lang: "English", dois: "10.1596/1813-9450-11486", docdt: "2026-10-15T04:00:00Z" },
    { id: "5", repnb: "WPS11486", lang: "French", docdt: "2026-10-27T04:00:00Z" },
  ];
  assert.deepEqual(dedupeWpsDocuments(docs).map((d) => d.id), ["3", "4"]);
});

test("CEPR fixture retains raw record even when no field matches", () => {
  const result = mapCeprItem({ ...fixtures.cepr, rules });
  assert.deepEqual(result.paper.fields, []);
  assert.equal(result.rawRecord.sourceId, "DP22079");
  assert.equal(result.rawRecord.title, "Learning from Stories, Statistics, and Narratives");
  assert.equal(result.rawRecord.date, "2026-10-23");
  assert.deepEqual(result.rawRecord.authors, ["Christopher Roth", "Thomas Graeber", "Florian Zimmermann"]);
});

test("Front Matter is not a research candidate", () => {
  assert.equal(isResearchArticleCandidate("Front Matter"), false);
});

test("whole-title mastheads are filtered while research titles pass", () => {
  for (const title of ["Recent Referees", "Introduction by the Editor", "Erratum: Education", "Index", "Index to Volume 10"]) {
    assert.equal(isResearchArticleCandidate(title), false, title);
  }
  for (const title of [
    "Insuring Peace: Index-Based Livestock Insurance, Droughts, and Conflict",
    "The Surrogate Index: Combining Short-Term Proxies to Estimate Long-Term Treatment Effects",
    "Disentangling Rent Index Differences",
  ]) {
    assert.equal(isResearchArticleCandidate(title), true, title);
  }
});

test("JPE scraped chrome is not informative abstract text", () => {
  const chrome = readFileSync(new URL("./fixtures/jpe-recent-referees-abstract.txt", import.meta.url), "utf8");
  assert.equal(hasInformativeText(chrome, "Recent Referees"), false);
});

test("abstract override matches id", () => {
  const [result] = applyAbstractOverrides([paper], [{ id: paper.id, abstract: informative }]);
  assert.equal(result.abstract, informative);
  assert.equal(result.sourceNote, "Metadata. Abstract filled from manual abstract override.");
});

test("abstract override matches normalized DOI", () => {
  const [result] = applyAbstractOverrides([paper], [{ doi: "https://doi.org/10.1234/EXAMPLE", abstract: informative }]);
  assert.equal(result.abstract, informative);
});

test("uninformative override is ignored", () => {
  assert.equal(applyAbstractOverrides([paper], [{ id: paper.id, abstract: "Short" }])[0], paper);
});

test("previous informative abstract is preserved by id", () => {
  const [result] = preservePreviousAbstracts([paper], { papers: [{ ...paper, abstract: informative }] });
  assert.equal(result.abstract, informative);
  assert.equal(result.tldr, informative);
});

test("previous abstract is preserved by DOI", () => {
  const [result] = preservePreviousAbstracts([paper], { papers: [{ ...paper, id: "old-id", abstract: informative }] });
  assert.equal(result.abstract, informative);
});

test("current informative abstract is retained", () => {
  const current = { ...paper, abstract: informative };
  assert.equal(preservePreviousAbstracts([current], { papers: [{ ...paper, abstract: informative + " Earlier." }] })[0], current);
});

test("uninformative previous abstract is ignored", () => {
  assert.equal(preservePreviousAbstracts([paper], { papers: [{ ...paper, abstract: "Short" }] })[0], paper);
});

test("buildTldr selects first informative sentence", () => {
  assert.equal(buildTldr(informative + " We report further results."), informative);
});

test("buildTldr returns empty for missing text", () => {
  assert.equal(buildTldr(""), "");
});

test("parseCeprTitle strips discussion paper prefix and HTML", () => {
  assert.equal(parseCeprTitle("<b>DP123 Education</b>", "DP123"), "Education");
});

test("parseCeprTitle preserves title without prefix", () => {
  assert.equal(parseCeprTitle("Education", "DP123"), "Education");
});

test("parseWorldBankAuthors strips HTML and drops absent authors", () => {
  assert.deepEqual(parseWorldBankAuthors({ 0: { author: "<b>Jane Doe</b>" }, 1: {} }), ["Jane Doe"]);
});

test("parseWorldBankAuthors handles missing authors", () => {
  assert.deepEqual(parseWorldBankAuthors(undefined), []);
});

test("OpenAlex inverted index restores repeated words in order", () => {
  assert.equal(abstractFromOpenAlexIndex({ evidence: [1], More: [0, 2] }), "More evidence More");
});

test("OpenAlex absent index returns empty", () => {
  assert.equal(abstractFromOpenAlexIndex(null), "");
});


test("retagPapers rescues override text, unions tags and chips, and preserves shape", () => {
  const { paper: mapped } = mapCeprItem({ ...fixtures.cepr, rules });
  const original = {
    ...mapped,
    fields: [],
    methods: ["Custom method"],
    datasets: ["Custom dataset"],
    outcomes: ["Custom outcome"],
    geography: ["Custom place"],
    jelCodes: ["Z99"],
    reasonChips: ["CEPR", "New", "PDF link", "Custom chip"],
  };
  const [overridden] = applyAbstractOverrides([original], [{ id: original.id, abstract: informative }]);
  const [result] = retagPapers([overridden], rules);
  assert.ok(result.fields.includes("Education"));
  for (const key of ["methods", "datasets", "outcomes", "geography", "jelCodes", "reasonChips"]) {
    for (const tag of original[key]) assert.ok(result[key].includes(tag), `${key}: ${tag}`);
  }
  assert.deepEqual(Object.keys(result).sort(), Object.keys(original).sort());
  assert.deepEqual(original.fields, []);
});

test("retagPapers drops final text with no field but preserves existing fields", () => {
  const { paper: mapped } = mapCeprItem({ ...fixtures.cepr, rules });
  assert.deepEqual(retagPapers([mapped], rules), []);
  assert.deepEqual(retagPapers([{ ...mapped, fields: ["Existing field"] }], rules)[0].fields, ["Existing field"]);
});
