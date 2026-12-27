import assert from "node:assert/strict";
import { test } from "node:test";
import { createIngestMetrics } from "../lib/ingest-metrics.mjs";

test("aggregates request attempts, timeouts, status classes and phase time", async () => {
  let now = 0;
  const metrics = createIngestMetrics(() => now);
  const makeRequest = (host, status, retry = false) => metrics.request(`https://${host}/path`, {
    retry,
    fetchResponse: async () => ({ status }),
  });

  await metrics.phase("NBER", async () => {
    now += 500;
    await makeRequest("example.org", 503);
    await makeRequest("example.org", 200, true);
    await makeRequest("other.example.org", 404);
  });

  const timeout = new DOMException("Timed out", "AbortError");
  await assert.rejects(metrics.phase("NBER", async () => {
    now += 750;
    await metrics.request("https://example.org/other-path", {
      fetchResponse: async () => { throw timeout; },
    });
  }), timeout);

  const output = metrics.markdown({ requests: 2, stopped: "Stopped" });
  assert.ok(output.includes("| NBER | 1.25 |"));
  assert.ok(output.includes("| example.org | 3 | 1 | 1 | 0 | 1 | 0 | 0 | 1 |"));
  assert.ok(output.includes("| other.example.org | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |"));
  assert.ok(output.includes("JEL requests: 2 (Stopped)"));
});
