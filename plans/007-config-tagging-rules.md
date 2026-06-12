# Plan 007: Move tagging rules from code to data/tagging-rules.json

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 04b7132..HEAD -- scripts/ data/`
> Plans 002/003 are EXPECTED to have changed `scripts/`. The `rules` object
> this plan moves should still be in `scripts/ingest-nber-cepr.mjs` — locate
> with `grep -n "^const rules" scripts/ingest-nber-cepr.mjs` and compare the
> excerpt before proceeding.

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: MED (a regex transcription slip silently changes which papers appear — the characterization test in Step 1 is the safety net; do not skip it)
- **Depends on**: plans/002-ingestion-test-baseline.md (test infra; `tagWithRules` exported from `ingest-core.mjs`)
- **Category**: direction
- **Planned at**: commit `04b7132`, 2026-06-11

## Why this matters

The deterministic relevance tags (fields, methods, datasets, outcomes, geography) are the product's editorial spine, but the rules are hard-coded regex literals inside a 2,000-line fetch script. Extending coverage — say adding a "Development" field, which the README's scope statement currently excludes — means editing ingestion code. Moving the rules to `data/tagging-rules.json` makes tag vocabulary a data change: reviewable as a diff of patterns, editable without touching fetch logic, and one step from user-facing tag preferences later. The repo already has the precedent: `data/abstract-overrides.json` is loaded the same way.

## Current state

- `scripts/ingest-nber-cepr.mjs` — `const rules = { ... }` starts at line 263 (at the planned-at commit) with five rule lists: `fields` (3 entries: Education, Labor, Public Finance), `methods` (8: DiD, IV, RD, RCT, Event Study, Structural(?), Theory, Descriptive-by-default — verify exact list), `datasets` (CPS, ACS, IRS, LEHD, PSID, NLSY, Survey, Experimental(?), Administrative data, …), `outcomes` (Employment, Wages, Hours worked, College enrollment, Degrees, Taxes, Government debt, Inflation measurement, …), `geography`. Every entry has the shape:
  ```js
  { tag: "Education", pattern: /\b(education|educational|school|...)\b/i }
  ```
  All observed patterns use only the `i` flag.
- Rule application: `tagWithRules(text, rules.fields)` etc. at each source's processing site (NBER ~line 1468, WPS, CEPR ~1644, Crossref ~1725). After Plan 002, `tagWithRules` lives in `scripts/lib/ingest-core.mjs`.
- JEL inference (`inferJelCodes`) is a SEPARATE mechanism — not part of `rules`, not in scope.
- Existing data-file precedent — `scripts/ingest-nber-cepr.mjs:36-40`:
  ```js
  try {
    abstractOverrides = JSON.parse(await readFile("data/abstract-overrides.json", "utf8"));
  } catch {
    abstractOverrides = [];
  }
  ```
  **Difference for this plan**: a missing/corrupt overrides file degrades gracefully; missing RULES must be a HARD failure (a catalog tagged with zero rules is garbage that filters everything out).
- Why fields can't be fully config-driven yet: `src/lib/catalog.ts:24` hard-codes `export type PaperField = "Labor" | "Public Finance" | "Education"` and `fields` array (line 156); the UI filter chips derive from it. Adding a NEW field is therefore: JSON edit + union/array edit. Document, don't fight, this — see Step 4.
- Test infra from Plan 002: `scripts/test/ingest-core.test.mjs`, `npm test`.

## Commands you will need

| Purpose      | Command                                      | Expected on success |
|--------------|----------------------------------------------|---------------------|
| Tests        | `npm test`                                   | all pass            |
| Syntax       | `node --check scripts/ingest-nber-cepr.mjs`  | exit 0              |
| JSON sanity  | `node -e "JSON.parse(require('fs').readFileSync('data/tagging-rules.json','utf8')); console.log('ok')"` | `ok` |
| Build        | `npm run build`                              | exit 0              |

Do not run `npm run ingest*` as a gate (live network; optional final smoke only).

## Scope

**In scope**:
- `data/tagging-rules.json` (create)
- `scripts/lib/ingest-core.mjs` (add `compileTaggingRules`)
- `scripts/ingest-nber-cepr.mjs` (replace inline `rules` with loader)
- `scripts/test/ingest-core.test.mjs` (characterization + loader tests)
- `README.md` (short "Tagging rules" subsection)
- `plans/README.md` (status row)

**Out of scope** (do NOT touch):
- Adding/removing/altering any actual pattern or tag — byte-identical regex sources only. Vocabulary changes are the maintainer's editorial act, made cheap BY this plan.
- `inferJelCodes` and the JEL dictionary.
- `src/lib/catalog.ts` types and UI filter chips.
- A user-facing tag-preferences UI (future direction step).

## Git workflow

- Branch: `advisor/007-config-tagging-rules` off the Plan 002 result (or `main` if merged).
- Commit per step; short imperative messages.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Characterization test FIRST (against the inline rules)

Before moving anything, capture current behavior. In `scripts/test/ingest-core.test.mjs`, add a fixture block of ~12 short texts with known expected tags, e.g.:

- `"We study the effect of tuition subsidies on college enrollment"` → fields include `Education` and `Public Finance`; outcomes include `College enrollment`.
- `"Minimum wage effects on employment using a difference-in-differences design"` → fields `Labor`; methods `DiD`; outcomes `Employment`, `Wages`.
- `"Randomized controlled trial of cash transfers"` → methods `RCT`; fields `Public Finance`.
- `"Asset pricing under ambiguity"` → fields `[]` (no match).
- …plus one text per dataset family you want pinned (CPS, IRS, Administrative data) and one geography case.

To run these you need the rule lists themselves importable. Since the inline `rules` still lives in the main script (which can't be imported — top-level fetches), TEMPORARILY duplicate the 3-4 entries you assert against inside the test file, asserting via `tagWithRules(text, inlineCopy)`. Mark them clearly: these get replaced in Step 3 by loading the JSON. The duplication exists for exactly one commit.

**Verify**: `npm test` → all pass.

### Step 2: Create `data/tagging-rules.json` and the compiler

Transcribe EVERY entry of the `rules` object into JSON, preserving regex **source strings byte-for-byte** (mind JSON escaping: every `\b` in the literal becomes `\\b` in JSON; there are no `/` escapes to unwrap; no pattern uses flags other than `i`):

```json
{
  "fields": [
    { "tag": "Education", "pattern": "\\b(education|educational|school|schools|schooling|student|students|teacher|teachers|college|university|tuition|degree|degrees|enrollment|classroom|curriculum|test scores?|learning outcomes?|human capital training)\\b" },
    ...
  ],
  "methods": [ ... ],
  "datasets": [ ... ],
  "outcomes": [ ... ],
  "geography": [ ... ]
}
```

Mechanical transcription rule: for each `{ tag: "X", pattern: /SRC/i }` write `{ "tag": "X", "pattern": "<SRC with every backslash doubled>" }`. The most reliable method is programmatic — run a throwaway node script that imports nothing, pastes the rules object, and prints `JSON.stringify` of `{ tag, pattern: r.pattern.source }` per entry. Do that rather than hand-escaping.

In `scripts/lib/ingest-core.mjs`, add:

```js
export function compileTaggingRules(raw) {
  const required = ["fields", "methods", "datasets", "outcomes", "geography"];
  for (const key of required) {
    if (!Array.isArray(raw?.[key]) || raw[key].length === 0) {
      throw new Error(`tagging-rules.json: missing or empty "${key}"`);
    }
  }
  return Object.fromEntries(
    required.map((key) => [
      key,
      raw[key].map(({ tag, pattern }) => {
        if (typeof tag !== "string" || typeof pattern !== "string") {
          throw new Error(`tagging-rules.json: bad entry in "${key}"`);
        }
        return { tag, pattern: new RegExp(pattern, "i") };
      }),
    ]),
  );
}
```

Loader tests: valid JSON compiles; missing group throws; non-string pattern throws; a compiled pattern actually matches (`compileTaggingRules({fields:[{tag:"T",pattern:"\\bx\\b"}], ...}).fields[0].pattern.test("an x here")`).

**Verify**: `npm test` → all pass (loader cases green; characterization still on inline copies).

### Step 3: Swap the ingest script to the JSON rules

In `scripts/ingest-nber-cepr.mjs`: delete the entire inline `const rules = {...}` block and replace with a hard-fail load (NO try/catch — contrast with abstract-overrides):

```js
import { compileTaggingRules } from "./lib/ingest-core.mjs";
const rules = compileTaggingRules(
  JSON.parse(await readFile("data/tagging-rules.json", "utf8")),
);
```

Update the characterization tests to load the real JSON (`readFile` + `compileTaggingRules`) instead of the temporary inline copies, and delete those copies. The SAME assertions must pass unchanged — that is the parity proof.

Belt-and-braces parity check (run once, not committed): print sorted `tag` lists per group from the JSON and compare with `git show 04b7132:scripts/ingest-nber-cepr.mjs | grep -o 'tag: "[^"]*"'` counts — entry counts per group must match the original.

**Verify**: `npm test` → all pass with zero assertion edits between Step 1 and Step 3 (check `git diff` of the test expectations); `node --check scripts/ingest-nber-cepr.mjs` → exit 0; `npm run build` → exit 0.

### Step 4: Document the extension path

Add a short "Tagging rules" subsection to `README.md` under Ingestion: rules live in `data/tagging-rules.json`; patterns are case-insensitive regex sources; **adding a new field tag additionally requires** updating `PaperField` and the `fields` array in `src/lib/catalog.ts` (UI filter chips) and re-running `npm run ingest`; methods/datasets/outcomes/geography tags need a matching type/array update in `src/lib/catalog.ts` only where a corresponding union exists (`PaperMethod` does; datasets/outcomes are open strings — state which after checking lines 26-34).

**Verify**: `grep -c "tagging-rules" README.md` ≥ 1.

### Step 5 (optional, network): live smoke

If network is available: `npm run ingest:quick`, then `git diff --stat src/generated public/generated` — tag distributions should shift only by the usual daily drift, and `npm run summary` prints field/method counts in the normal ranges (Fields roughly: Labor > Public Finance > Education; compare against the committed catalog's counts via `npm run summary` before the run). A large swing (>20% in any field count holding inputs constant) means a transcription error: STOP and binary-search the JSON against the old literals.

## Test plan

- Step 1 characterization fixtures (≥ 12 texts) — written against inline rules, passing unchanged against JSON rules after Step 3. This is the core regression net.
- Step 2 loader tests (≥ 4 cases).
- `npm run validate` end-to-end green.

## Done criteria

ALL must hold:

- [ ] `grep -c "const rules = {" scripts/ingest-nber-cepr.mjs` → 0 (inline block gone)
- [ ] `data/tagging-rules.json` parses; entry counts per group equal the original inline counts (record both numbers in the PR/commit message)
- [ ] `npm test` exits 0; characterization assertions unchanged between Step 1 and Step 3 commits
- [ ] Missing-file behavior is fatal: `mv data/tagging-rules.json /tmp/ && node --input-type=module -e "..."` — simplest check: temporarily rename the file and confirm `node scripts/ingest-nber-cepr.mjs` exits non-zero immediately (it will try network next, so kill after the throw; the throw happens first). Restore the file.
- [ ] `npm run build` exits 0
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- Any inline pattern uses a flag other than `i`, or contains a construct that changes meaning through `RegExp(source)` round-tripping — list the offenders instead of adapting them.
- Plan 002 hasn't landed (`scripts/lib/ingest-core.mjs` or `npm test` missing).
- The characterization tests pass in Step 1 but fail in Step 3 — that IS the transcription bug this plan is designed to catch; report the failing fixture and the two pattern strings rather than "fixing" the expectation.
- You feel the urge to improve a regex while transcribing. Byte-identical or stop.

## Maintenance notes

- This unlocks the cheap follow-ups the maintainer asked about: new fields (Development, Macro) become a JSON + two-line type change; and a user-facing "tag preferences" UI can later read the same JSON (ship it in `public/` or import it) — both deferred.
- Reviewer should scrutinize: the JSON escaping (eyeball 3-4 of the longest patterns against `git show 04b7132:scripts/ingest-nber-cepr.mjs`), and that rules loading is fail-hard while abstract-overrides stays fail-soft.
- The daily CI refresh exercises this for real the night it merges — watch that run's `npm run summary` output (Plan 008 adds hard gates).
