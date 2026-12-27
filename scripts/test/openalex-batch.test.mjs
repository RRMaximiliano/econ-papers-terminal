import assert from "node:assert/strict";
import { test } from "node:test";
import { ingestTopJournal } from "../ingest-nber-cepr.mjs";

const journal = { source: "QJE", title: "Quarterly Journal of Economics", issn: "0033-5533" };
const abstract = "The study estimates employment effects using administrative records from several regions.";
const index = Object.fromEntries(abstract.split(" ").map((word, position) => [word, [position]]));
const item = (DOI) => ({ DOI, title: ["Labor policy"], published: { "date-parts": [[2026, 1, 1]] } });

test("OpenAlex batches at most 50 distinct normalized DOIs and shares the per-work cache", async (t) => {
  const dois = Array.from({ length: 51 }, (_, i) => `10.4321/Batch-${i}`);
  dois.push(`HTTPS://DX.DOI.ORG/${dois[0]}`);
  const batches = [];
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    const request = new URL(url);
    if (request.hostname === "api.crossref.org") return Response.json({ message: { items: dois.map(item) } });

    assert.equal(request.pathname, "/works");
    assert.equal(request.searchParams.get("per-page"), "50");
    assert.equal(request.searchParams.get("select"), "doi,abstract_inverted_index");
    const batch = request.searchParams.get("filter").slice(4).split("|");
    batches.push(batch);
    return Response.json({ results: batch.map(doi => ({
      doi: `https://doi.org/${doi.toUpperCase()}`, abstract_inverted_index: index,
    })) });
  });

  const { papers } = await ingestTopJournal(journal);

  assert.equal(fetch.mock.callCount(), 3);
  assert.deepEqual(batches.map(batch => batch.length), [50, 1]);
  assert.deepEqual(batches.flat(), dois.slice(0, 51).map(doi => doi.toLowerCase()));
  assert.equal(papers.length, dois.length);
  assert.ok(papers.every(p => p.abstract === abstract));
});

test("OpenAlex keeps single lookups after batch failure and for DOI filter syntax", async (t) => {
  const ordinary = "10.4321/A-B(1)";
  const special = "10.4321/A:B,C|D+E";
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    const request = new URL(url);
    if (request.hostname === "api.crossref.org") return Response.json({ message: { items: [item(ordinary), item(special)] } });
    if (request.pathname === "/works") return new Response(null, { status: 400 });
    return Response.json({ abstract_inverted_index: index });
  });

  const { papers } = await ingestTopJournal(journal);
  const openAlex = fetch.mock.calls.slice(1).map(call => new URL(call.arguments[0]));

  assert.equal(openAlex[0].searchParams.get("filter"), `doi:${ordinary.toLowerCase()}`);
  assert.deepEqual(openAlex.slice(1).map(url => decodeURIComponent(url.pathname)), [ordinary, special].map(doi => `/works/doi:${doi.toLowerCase()}`));
  assert.deepEqual(papers.map(p => p.abstract), [abstract, abstract]);
});
