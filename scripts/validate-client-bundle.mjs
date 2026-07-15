/**
 * Prevent the generated catalog from being bundled into browser JavaScript.
 * Run this after `next build` so `.next/static/chunks` contains production output.
 */

import { readFile, readdir } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(scriptDirectory, "..");
const catalogPath = join(projectRoot, "src", "generated", "catalog.json");
const chunksDirectory = join(projectRoot, ".next", "static", "chunks");
const signatureCount = 5;
const matchingSignatureLimit = 3;

async function javascriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? javascriptFiles(path) : [path];
    }),
  );
  return files.flat().filter((path) => extname(path) === ".js");
}

let catalog;
try {
  catalog = JSON.parse(await readFile(catalogPath, "utf8"));
} catch (error) {
  console.error(`FAIL: could not read catalog signatures: ${error.message}`);
  process.exit(1);
}

const signatures = catalog.papers
  ?.slice(0, signatureCount)
  .map((paper) => paper.id)
  .filter((id) => typeof id === "string" && id.length > 0);

if (!signatures || signatures.length < signatureCount) {
  console.error(`FAIL: expected at least ${signatureCount} catalog paper IDs for bundle signatures`);
  process.exit(1);
}

let chunkFiles;
try {
  chunkFiles = await javascriptFiles(chunksDirectory);
} catch (error) {
  console.error(`FAIL: could not inspect production client chunks: ${error.message}`);
  console.error("Run `npm run build` before `npm run validate:bundle`.");
  process.exit(1);
}

if (chunkFiles.length === 0) {
  console.error("FAIL: production build contains no client JavaScript chunks");
  process.exit(1);
}

for (const chunkPath of chunkFiles) {
  const contents = await readFile(chunkPath, "utf8");
  const matches = signatures.filter((signature) => contents.includes(signature));
  if (matches.length >= matchingSignatureLimit) {
    console.error(
      `FAIL: generated catalog data leaked into ${chunkPath} (${matches.length}/${signatures.length} signatures found)`,
    );
    process.exit(1);
  }
}

console.log(
  `PASS: ${chunkFiles.length} client chunks contain fewer than ${matchingSignatureLimit} catalog signatures`,
);
