import { existsSync, readFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REQUIRED_GENERATED_FILES = [
  "src/generated/catalog.json",
  "src/generated/paper-ids.json",
  "public/generated/list-catalog.json",
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function parseNodeMajor(version) {
  if (typeof version !== "string") return null;
  const match = version.trim().match(/^v?(\d+)(?:\.\d+)*$/);
  return match ? Number.parseInt(match[1], 10) : null;
}

export function checkNodeVersion(currentVersion, nvmrcContent) {
  const expectedMajor = parseNodeMajor(nvmrcContent);
  if (expectedMajor === null) {
    return {
      status: "fail",
      message: ".nvmrc is missing or unreadable",
      hint: "restore .nvmrc (expected Node 24)",
    };
  }

  const currentMajor = parseNodeMajor(currentVersion);
  const cleanCurrent = typeof currentVersion === "string" ? currentVersion.trim().replace(/^v/, "") : String(currentVersion);
  if (currentMajor !== expectedMajor) {
    return {
      status: "fail",
      message: `Node v${cleanCurrent} does not match .nvmrc (expected ${expectedMajor})`,
      hint: `run \`nvm use\` or install Node ${expectedMajor}`,
    };
  }

  return {
    status: "ok",
    message: `Node v${cleanCurrent} matches .nvmrc (${expectedMajor})`,
  };
}

function parseSemver(version) {
  if (typeof version !== "string") return null;
  const match = version.trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [
    Number.parseInt(match[1], 10),
    Number.parseInt(match[2], 10),
    Number.parseInt(match[3], 10),
  ];
}

function compareSemver(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

export function matchesVersionSpec(installed, spec) {
  if (typeof installed !== "string" || typeof spec !== "string") return false;
  const trimmedInstalled = installed.trim();
  const trimmedSpec = spec.trim();
  if (!trimmedInstalled || !trimmedSpec) return false;

  if (!trimmedSpec.startsWith("^") && !trimmedSpec.startsWith("~")) {
    return trimmedInstalled === trimmedSpec;
  }

  const installedTuple = parseSemver(trimmedInstalled);
  const specTuple = parseSemver(trimmedSpec.slice(1));
  if (!installedTuple || !specTuple) return false;

  if (compareSemver(installedTuple, specTuple) < 0) return false;

  if (trimmedSpec.startsWith("~")) {
    return installedTuple[0] === specTuple[0] && installedTuple[1] === specTuple[1];
  }

  // Caret range (^)
  if (specTuple[0] > 0) return installedTuple[0] === specTuple[0];
  if (specTuple[1] > 0) {
    return installedTuple[0] === 0 && installedTuple[1] === specTuple[1];
  }
  return compareSemver(installedTuple, specTuple) === 0;
}

export function checkDependencies({ hasNodeModules, expectedNext, installedNext }) {
  if (!hasNodeModules) {
    return {
      status: "fail",
      message: "node_modules is missing",
      hint: "run `npm ci`",
    };
  }
  if (!expectedNext) {
    return {
      status: "fail",
      message: "next version missing from package.json",
      hint: "restore package.json",
    };
  }
  if (!installedNext) {
    return {
      status: "fail",
      message: "next is not installed in node_modules",
      hint: "run `npm ci`",
    };
  }
  if (!matchesVersionSpec(installedNext, expectedNext)) {
    return {
      status: "fail",
      message: `installed next@${installedNext} does not match package.json (${expectedNext})`,
      hint: "run `npm ci`",
    };
  }
  return {
    status: "ok",
    message: `node_modules present (next@${installedNext} matches package.json)`,
  };
}

export function evaluateGeneratedFiles(entries) {
  const broken = entries.filter((entry) => !entry.exists || !entry.validJson);
  if (broken.length > 0) {
    const details = broken
      .map((entry) => `${entry.file} (${!entry.exists ? "missing" : "invalid JSON"})`)
      .join(", ");
    const catalogBroken = broken.some((entry) => entry.file === "src/generated/catalog.json");
    const hint = catalogBroken
      ? "restore committed files with `git checkout -- src/generated public/generated` or run `npm run refresh`"
      : "run `node scripts/regenerate-artifacts.mjs` or restore with `git checkout -- src/generated public/generated`";
    return {
      status: "fail",
      message: `required generated files missing or invalid: ${details}`,
      hint,
    };
  }

  return {
    status: "ok",
    message: `required generated files exist and parse (${entries.length}/${entries.length})`,
  };
}

export function checkCatalogAge(generatedAt, nowMs = Date.now(), maxAgeDays = 7) {
  if (typeof generatedAt !== "string" || !generatedAt.trim()) {
    return {
      status: "warn",
      message: "catalog.json has no generatedAt timestamp",
      hint: "run `git pull` to fetch the latest committed catalog",
    };
  }

  const parsedMs = Date.parse(generatedAt);
  if (Number.isNaN(parsedMs)) {
    return {
      status: "warn",
      message: `catalog.json generatedAt is not a valid date (${generatedAt})`,
      hint: "run `git pull` to fetch the latest committed catalog",
    };
  }

  const ageDays = (nowMs - parsedMs) / MS_PER_DAY;
  if (ageDays > maxAgeDays) {
    return {
      status: "warn",
      message: `catalog is ${Math.floor(ageDays)} days old (generated ${generatedAt})`,
      hint: "run `git pull` to get the latest committed catalog",
    };
  }

  const ageLabel = ageDays < 1 ? "<1 day old" : `${ageDays.toFixed(1)} days old`;
  return {
    status: "ok",
    message: `catalog is fresh (${ageLabel}, generated ${generatedAt})`,
  };
}

export function checkPortFree(port = 3000) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();

    server.once("error", (err) => {
      if (err && err.code === "EADDRINUSE") {
        resolve({
          status: "warn",
          message: `port ${port} is already in use`,
          hint: `stop the process on port ${port} or run \`npx next dev -p 3001\``,
        });
        return;
      }
      resolve({
        status: "warn",
        message: `could not check port ${port} (${err?.code ?? err?.message ?? "unknown error"})`,
        hint: `verify port ${port} is free before running \`npm run dev\``,
      });
    });

    server.once("listening", () => {
      server.close(() => {
        resolve({
          status: "ok",
          message: `port ${port} is free`,
        });
      });
    });

    server.listen(port);
  });
}

export function formatCheckLine(result) {
  const symbol = result.status === "ok" ? "✓" : result.status === "warn" ? "⚠" : "✗";
  return result.hint
    ? `${symbol} ${result.message} — ${result.hint}`
    : `${symbol} ${result.message}`;
}

export function hasHardFailures(results) {
  return results.some((result) => result.status === "fail");
}

function readJsonFile(filePath) {
  if (!existsSync(filePath)) {
    return { exists: false, validJson: false, data: null };
  }
  try {
    const data = JSON.parse(readFileSync(filePath, "utf8"));
    return { exists: true, validJson: true, data };
  } catch {
    return { exists: true, validJson: false, data: null };
  }
}

export async function runDoctor(rootDir = process.cwd()) {
  const results = [];

  const nvmrcPath = path.join(rootDir, ".nvmrc");
  const nvmrcContent = existsSync(nvmrcPath) ? readFileSync(nvmrcPath, "utf8") : null;
  results.push(checkNodeVersion(process.versions.node, nvmrcContent));

  const pkg = readJsonFile(path.join(rootDir, "package.json"));
  const hasNodeModules = existsSync(path.join(rootDir, "node_modules"));
  const nextPkg = readJsonFile(path.join(rootDir, "node_modules", "next", "package.json"));
  results.push(
    checkDependencies({
      hasNodeModules,
      expectedNext: pkg.data?.dependencies?.next ?? null,
      installedNext: nextPkg.data?.version ?? null,
    }),
  );

  const generatedEntries = REQUIRED_GENERATED_FILES.map((file) => {
    const parsed = readJsonFile(path.join(rootDir, file));
    return { file, exists: parsed.exists, validJson: parsed.validJson, data: parsed.data };
  });
  results.push(evaluateGeneratedFiles(generatedEntries));

  const catalogEntry = generatedEntries.find((entry) => entry.file === "src/generated/catalog.json");
  if (catalogEntry?.validJson) {
    results.push(checkCatalogAge(catalogEntry.data?.generatedAt));
  } else {
    results.push({
      status: "warn",
      message: "skipped catalog age check because src/generated/catalog.json could not be parsed",
      hint: "restore src/generated/catalog.json first",
    });
  }

  results.push(await checkPortFree(3000));
  return results;
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const results = await runDoctor();
  for (const result of results) {
    console.log(formatCheckLine(result));
  }
  if (hasHardFailures(results)) {
    process.exitCode = 1;
  }
}
