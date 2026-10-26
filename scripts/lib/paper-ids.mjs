import { writeFile } from "node:fs/promises";

export function paperIdsFromCatalog(catalog, archive = { papers: [] }, aliases = {}) {
  return [...new Set([...catalog.papers.map((paper) => paper.id), ...archive.papers.map((paper) => paper.id), ...Object.keys(aliases)])].sort();
}

export async function writePaperIds(catalog, archive = { papers: [] }, aliases = {}) {
  await writeFile(
    new URL("../../src/generated/paper-ids.json", import.meta.url),
    JSON.stringify(paperIdsFromCatalog(catalog, archive, aliases)) + "\n",
  );
}
