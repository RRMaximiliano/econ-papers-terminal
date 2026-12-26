import test from "node:test";
import assert from "node:assert/strict";
import {
  parseNodeMajor,
  checkNodeVersion,
  matchesVersionSpec,
  checkDependencies,
  evaluateGeneratedFiles,
  checkCatalogAge,
  formatCheckLine,
  hasHardFailures,
} from "../doctor.mjs";

test("parseNodeMajor parses plain major, semver, and v-prefixed strings", () => {
  assert.equal(parseNodeMajor("24"), 24);
  assert.equal(parseNodeMajor("24\n"), 24);
  assert.equal(parseNodeMajor("v24.19.2"), 24);
  assert.equal(parseNodeMajor("26.13.0"), 26);
  assert.equal(parseNodeMajor(""), null);
  assert.equal(parseNodeMajor("lts/*"), null);
  assert.equal(parseNodeMajor(null), null);
});

test("checkNodeVersion passes when major matches and fails on mismatch or missing .nvmrc", () => {
  const ok = checkNodeVersion("24.19.2", "24\n");
  assert.equal(ok.status, "ok");

  const mismatch = checkNodeVersion("26.13.0", "24");
  assert.equal(mismatch.status, "fail");
  assert.match(mismatch.message, /26\.13\.0/);
  assert.match(mismatch.hint, /nvm use/);

  const missing = checkNodeVersion("24.0.0", null);
  assert.equal(missing.status, "fail");
});

test("matchesVersionSpec supports exact, caret, and tilde version specs", () => {
  assert.equal(matchesVersionSpec("16.4.3", "16.4.3"), true);
  assert.equal(matchesVersionSpec("16.4.4", "16.4.3"), false);
  assert.equal(matchesVersionSpec("16.5.0", "^16.4.3"), true);
  assert.equal(matchesVersionSpec("17.0.0", "^16.4.3"), false);
  assert.equal(matchesVersionSpec("16.4.9", "~16.4.3"), true);
  assert.equal(matchesVersionSpec("16.5.0", "~16.4.3"), false);
  assert.equal(matchesVersionSpec("16.4.2", "~16.4.3"), false);
});

test("checkDependencies validates node_modules and next version", () => {
  assert.equal(
    checkDependencies({ hasNodeModules: true, expectedNext: "16.4.3", installedNext: "16.4.3" }).status,
    "ok",
  );
  assert.equal(
    checkDependencies({ hasNodeModules: false, expectedNext: "16.4.3", installedNext: null }).status,
    "fail",
  );
  assert.equal(
    checkDependencies({ hasNodeModules: true, expectedNext: "16.4.3", installedNext: null }).status,
    "fail",
  );
  const mismatch = checkDependencies({
    hasNodeModules: true,
    expectedNext: "16.4.3",
    installedNext: "15.0.0",
  });
  assert.equal(mismatch.status, "fail");
  assert.match(mismatch.hint, /npm ci/);
});

test("evaluateGeneratedFiles reports ok when all exist and parse, and fails with details otherwise", () => {
  const ok = evaluateGeneratedFiles([
    { file: "src/generated/catalog.json", exists: true, validJson: true },
    { file: "src/generated/paper-ids.json", exists: true, validJson: true },
    { file: "public/generated/list-catalog.json", exists: true, validJson: true },
  ]);
  assert.equal(ok.status, "ok");

  const missingDerived = evaluateGeneratedFiles([
    { file: "src/generated/catalog.json", exists: true, validJson: true },
    { file: "src/generated/paper-ids.json", exists: false, validJson: false },
    { file: "public/generated/list-catalog.json", exists: true, validJson: false },
  ]);
  assert.equal(missingDerived.status, "fail");
  assert.match(missingDerived.message, /paper-ids\.json \(missing\)/);
  assert.match(missingDerived.message, /list-catalog\.json \(invalid JSON\)/);
  assert.match(missingDerived.hint, /regenerate-artifacts/);
});

test("checkCatalogAge marks fresh catalogs ok and warns when older than 7 days", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");

  const fresh = checkCatalogAge("2026-12-25T12:00:00Z", now);
  assert.equal(fresh.status, "ok");

  const boundary = checkCatalogAge("2026-12-19T12:00:00Z", now);
  assert.equal(boundary.status, "ok");

  const stale = checkCatalogAge("2026-12-18T11:59:59Z", now);
  assert.equal(stale.status, "warn");
  assert.match(stale.hint, /git pull/);

  const invalid = checkCatalogAge("not-a-date", now);
  assert.equal(invalid.status, "warn");
});

test("formatCheckLine and hasHardFailures distinguish ok, warn, and fail", () => {
  assert.equal(formatCheckLine({ status: "ok", message: "all good" }), "✓ all good");
  assert.equal(
    formatCheckLine({ status: "warn", message: "stale", hint: "git pull" }),
    "⚠ stale — git pull",
  );
  assert.equal(
    formatCheckLine({ status: "fail", message: "missing", hint: "npm ci" }),
    "✗ missing — npm ci",
  );

  assert.equal(hasHardFailures([{ status: "ok" }, { status: "warn" }]), false);
  assert.equal(hasHardFailures([{ status: "ok" }, { status: "fail" }]), true);
});
