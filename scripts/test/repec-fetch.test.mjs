import assert from "node:assert/strict";
import { test } from "node:test";
import { extractIdeasAbstract, fetchRepecPageAbstract } from "../ingest-nber-cepr.mjs";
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
