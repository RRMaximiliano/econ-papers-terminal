import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

const srcDir = new URL("../../src/", import.meta.url).pathname;

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

// Importing a runtime value from "@/lib/catalog" pulls the full catalog JSON
// (several MB) into every page's client bundle. Use "@/lib/catalog-meta".
test("client components do not import the full catalog", () => {
  const offenders = sourceFiles(srcDir).filter((path) => {
    const source = readFileSync(path, "utf8");
    if (!/^["']use client["'];?/m.test(source)) return false;
    return /^import\s+(?!type\b)[^;]*from\s+["'](@\/lib\/catalog|@\/generated\/catalog\.json)["']/m.test(
      source,
    );
  });

  assert.deepEqual(offenders, []);
});
