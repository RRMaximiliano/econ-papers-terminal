import { writeFile } from "node:fs/promises";

export function paperIdsFromCatalog(catalog) {
  return [...new Set(catalog.papers.map((paper) => paper.id))].sort();
}

export async function writePaperIds(catalog) {
  await writeFile(
    new URL("../../src/generated/paper-ids.json", import.meta.url),
    JSON.stringify(paperIdsFromCatalog(catalog)) + "\n",
  );
}
