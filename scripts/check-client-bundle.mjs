import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const directory = ".next/static/chunks";
async function chunkFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? chunkFiles(file) : entry.name.endsWith(".js") ? [file] : [];
  }));
  return files.flat();
}

try {
  const files = await chunkFiles(directory);
  let largest = { file: "(none)", size: 0 };
  let failed = false;
  for (const file of files) {
    const content = await readFile(file);
    if (content.length > largest.size) largest = { file, size: content.length };
    const reasons = [];
    for (const marker of ["sourceNote", "canonicalization"]) {
      if (content.includes(`"${marker}"`)) reasons.push(`contains "${marker}"`);
    }
    if (content.length > 400_000) reasons.push(`${content.length} bytes exceeds 400000 byte budget`);
    if (reasons.length) {
      console.error(`${file}: ${reasons.join("; ")}`);
      failed = true;
    }
  }
  if (failed) process.exitCode = 1;
  else console.log(`Largest client chunk: ${largest.file} (${largest.size} bytes)`);
} catch (error) {
  console.error(error.code === "ENOENT"
    ? "Client chunks missing: run npm run build first"
    : `Client bundle check failed: ${error.message}`);
  process.exitCode = 1;
}
