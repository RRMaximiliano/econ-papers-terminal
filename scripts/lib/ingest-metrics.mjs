import { appendFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";

export function createIngestMetrics(now = () => performance.now()) {
  const hosts = new Map();
  const phases = new Map();

  return {
    async request(url, { retry = false, fetchResponse }) {
      const host = new URL(url).host;
      if (!hosts.has(host)) {
        hosts.set(host, { requests: 0, retries: 0, timeouts: 0, statuses: [0, 0, 0, 0, 0] });
      }

      const counts = hosts.get(host);
      counts.requests++;
      if (retry) counts.retries++;

      try {
        const response = await fetchResponse();
        const statusClass = Math.floor(response.status / 100);
        if (statusClass >= 1 && statusClass <= 5) counts.statuses[statusClass - 1]++;
        return response;
      } catch (error) {
        if (error?.name === "AbortError") counts.timeouts++;
        throw error;
      }
    },

    async phase(name, run) {
      const start = now();
      try {
        return await run();
      } finally {
        phases.set(name, (phases.get(name) ?? 0) + now() - start);
      }
    },

    markdown({ requests, stopped }) {
      return [
        "## Ingest metrics",
        "",
        "| Phase | Seconds |",
        "| --- | ---: |",
        ...Array.from(phases, ([name, ms]) => `| ${name} | ${(ms / 1000).toFixed(2)} |`),
        "",
        "| Host | Requests | Retries | Timeouts | 1xx | 2xx | 3xx | 4xx | 5xx |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
        ...Array.from(hosts).sort(([a], [b]) => a.localeCompare(b)).map(([host, counts]) =>
          `| ${[host, counts.requests, counts.retries, counts.timeouts, ...counts.statuses].join(" | ")} |`),
        "",
        `JEL requests: ${requests}${stopped ? ` (${stopped})` : ""}`,
      ].join("\n");
    },

    reset() {
      hosts.clear();
      phases.clear();
    },
  };
}

export async function reportIngestMetrics(metrics, jelResult) {
  const markdown = metrics.markdown(jelResult);
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `\n${markdown}\n`);
  }
}
