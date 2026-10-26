import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { paperIdsFromCatalog } from "../lib/paper-ids.mjs";

test("paperIdsFromCatalog returns sorted unique ids", () => {
  assert.deepEqual(
    paperIdsFromCatalog({ papers: [{ id: "z" }, { id: "a b" }, { id: "z" }] }),
    ["a b", "z"],
  );
});

test("committed paper ids stay in sync with the catalog", () => {
  const catalog = JSON.parse(readFileSync(new URL("../../src/generated/catalog.json", import.meta.url), "utf8"));
  const ids = JSON.parse(readFileSync(new URL("../../src/generated/paper-ids.json", import.meta.url), "utf8"));
  const archive = JSON.parse(readFileSync(new URL("../../src/generated/archive.json", import.meta.url), "utf8"));
  const aliases = JSON.parse(readFileSync(new URL("../../src/generated/aliases.json", import.meta.url), "utf8"));
  assert.deepEqual(ids, paperIdsFromCatalog(catalog, archive, aliases));
});

test("allowlist includes archived ids and alias keys with deduplication", () => {
  assert.deepEqual(paperIdsFromCatalog({ papers: [{ id: "current" }] }, { papers: [{ id: "archived" }] }, { old: "current", archived: "current" }), ["archived", "current", "old"]);
});
