import assert from "node:assert/strict";
import { test } from "node:test";
import { enrichJel, extractIdeasAbstract, fetchRepecPageAbstract, ingestTopJournal } from "../ingest-nber-cepr.mjs";
import { extractIdeasJel } from "../lib/repec-jel.mjs";

const url = "https://ideas.repec.org/a/fixture/article/paper.html";

test("RePEc stops on a successful page with no extractable abstract or JEL codes", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("<html></html>"));

  for (const [index, extract] of [extractIdeasAbstract, extractIdeasJel].entries()) {
    assert.equal(await fetchRepecPageAbstract(`${url}?extract=${index}`, extract), "");
    assert.equal(fetch.mock.callCount(), index + 1);
  }
});

test("RePEc retries a transient HTTP error and reads the successful response", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response('<meta name="jel_code" content="C21">'));
  fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 503 }));
  const statuses = [];

  assert.deepEqual(await fetchRepecPageAbstract(`${url}?retry`, extractIdeasJel, status => statuses.push(status)), ["C21"]);
  assert.deepEqual(statuses, [503, 200]);
  assert.equal(fetch.mock.callCount(), 2);
});

test("JEL enrichment reuses the IDEAS page already fetched for a journal abstract", async (t) => {
  const doi = "10.1086/repec-fixture";
  const abstract = "We study how household income affects educational attainment using detailed administrative records.";
  const item = { DOI: doi, title: ["Education and income"], published: { "date-parts": [[2026, 1, 1]] } };
  const requests = [];
  t.mock.method(globalThis, "fetch", async (fetchUrl) => {
    const { hostname } = new URL(fetchUrl);
    requests.push(hostname);
    if (hostname === "api.crossref.org") return Response.json({ message: { items: [item] } });
    if (hostname === "api.openalex.org") return Response.json({ results: [{ doi, abstract_inverted_index: null }] });
    return new Response(`<meta name="jel_code" content="I26"><div id="abstract-body">${abstract}</div>`);
  });

  const { papers } = await ingestTopJournal({ source: "JPE", title: "Journal of Political Economy", issn: "0022-3808" });
  assert.equal(papers[0].abstract, abstract);
  assert.deepEqual(await enrichJel(papers, { limit: 0 }), { requests: 0, stopped: "" });
  assert.deepEqual(papers[0].jelCodes, ["I26"]);
  assert.deepEqual(requests, ["api.crossref.org", "api.openalex.org", "ideas.repec.org"]);
});
