# Plan 003: Validate ingested URLs and stop silent date fallbacks

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 04b7132..HEAD -- scripts/ src/app/papers/`
> Plan 002 is EXPECTED to have changed `scripts/` (extraction into
> `scripts/lib/ingest-core.mjs`). Verify that module exists; for everything
> else, compare the "Current state" excerpts before proceeding.

## Status

- **Priority**: P2
- **Effort**: S–M
- **Risk**: LOW
- **Depends on**: plans/002-ingestion-test-baseline.md (test infra + `ingest-core.mjs` + `validate-catalog.mjs`)
- **Category**: security + correctness
- **Planned at**: commit `04b7132`, 2026-06-11

## Why this matters

Two hardening gaps in the ingestion pipeline. (1) URLs from four external sources (NBER meta tags, Crossref API, World Bank API, CEPR RSS) are stored in the catalog and rendered as `<a href>` with no protocol check — a compromised or spoofed upstream feed could plant a `javascript:` URL that executes when a researcher clicks a paper link. (2) `parseDate` silently substitutes *today's date* when both of its inputs are unparseable, so a malformed upstream date makes an old paper masquerade as new — invisible corruption in an app whose whole point is recency. Both fixes are small; the URL fix also retroactively cleans the committed catalog so the protection doesn't wait for the next ingest.

## Current state

- `scripts/ingest-nber-cepr.mjs` — URLs enter the pipeline at these construction sites (line numbers at the planned-at commit; after Plan 002's extraction they may shift — relocate with the greps given in Step 2):
  - NBER (~line 1463): `const pdfUrl = extractMeta(detailHtml, "citation_pdf_url");` — scraped from NBER page HTML.
  - World Bank (~lines 1571-1573): `url: item.url, pdfUrl: item.pdfurl` — straight from the API response (also stored in `rawRecords` at ~1565).
  - CEPR RSS (~line 1640): `const url = extractXml(item, "link");`
  - Crossref (~line 1737): `url: item.URL` — from the API (also in `rawRecords`).
- `src/app/papers/[id]/page.tsx:253-278` — `ExternalAction` renders `href` unconditionally:
  ```tsx
  function ExternalAction({ compact = false, href, icon: Icon, label }: {...}) {
    return (
      <a href={href} target="_blank" rel="noreferrer" ...>
  ```
- `parseDate` (in `scripts/lib/ingest-core.mjs` after Plan 002; originally `ingest-nber-cepr.mjs:972-984`):
  ```js
  function parseDate(publicationDate, displayDate) {
    if (/^\d{4}\/\d{2}\/\d{2}$/.test(publicationDate)) {
      return publicationDate.replaceAll("/", "-");
    }
    const parsed = Date.parse(`${displayDate} 1`);
    if (!Number.isNaN(parsed)) { /* → YYYY-MM-01 */ }
    return new Date().toISOString().slice(0, 10);  // ← silent fallback
  }
  ```
  `parseRssDate` and `parseWorldBankDate` exist too — check each for a similar silent fallback and instrument identically.
- Committed generated artifacts that already contain ingested URLs: `src/generated/catalog.json`, `public/generated/list-catalog.json`, `public/generated/command-catalog.json`, `public/generated/source-snapshot.json` (and `public/generated/game-catalog.json` if Plan 004 landed first).
- Test infra from Plan 002: `scripts/test/ingest-core.test.mjs` (pattern to extend), `npm test`, `scripts/validate-catalog.mjs` with the URL check possibly downgraded to a warning (see its `TODO(plan-003)` marker).

## Commands you will need

| Purpose       | Command                              | Expected on success |
|---------------|--------------------------------------|---------------------|
| Tests         | `npm test`                           | all pass            |
| Syntax        | `node --check scripts/ingest-nber-cepr.mjs` | exit 0       |
| Catalog check | `npm run validate:catalog`           | exit 0              |
| Typecheck     | `npx tsc --noEmit`                   | exit 0              |
| Build         | `npm run build`                      | exit 0              |

Do not run `npm run ingest*` as a gate (live network). 

## Scope

**In scope**:
- `scripts/lib/ingest-core.mjs` (add `sanitizeExternalUrl`, instrument date parsers)
- `scripts/ingest-nber-cepr.mjs` (apply sanitizer at construction sites)
- `scripts/test/ingest-core.test.mjs` (new cases)
- `scripts/validate-catalog.mjs` (make URL check fatal)
- `src/app/papers/[id]/page.tsx` (`ExternalAction` null-guard only)
- The four/five committed generated JSON files (one-off sanitization pass)
- `plans/README.md` (status row)

**Out of scope** (do NOT touch):
- Other render sites of `version.url` (paper cards link via the same catalog data; the ingestion-side fix covers them — do not add per-component guards beyond `ExternalAction`).
- The regex XML parsing approach itself (rewriting to a real XML parser was considered and rejected: trusted-ish sources, size caps via fetch timeouts; not worth the churn).
- `Retry-After`/backoff tuning in `fetchJson` — separate minor finding, not planned.
- Changing what `parseDate` *returns* (still today-fallback). Only add logging/counting. Changing ordering semantics is a product decision the maintainer hasn't made.

## Git workflow

- Branch: `advisor/003-ingestion-hardening` off `main` (after 002 is merged or atop its branch — ask the operator if 002 is unmerged).
- Commit per step; short imperative messages (repo style, e.g. "Add ingestion fetch timeouts").
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Add `sanitizeExternalUrl` to `ingest-core.mjs` with tests

```js
export function sanitizeExternalUrl(value) {
  if (typeof value !== "string") {
    return "";
  }
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : "";
}
```

Tests (extend `scripts/test/ingest-core.test.mjs`): `https://x.org/a` → unchanged; `http://x.org` → unchanged; `HTTPS://X.ORG` → kept (case-insensitive); `javascript:alert(1)` → `""`; `data:text/html,...` → `""`; `//evil.example` → `""`; `  https://x.org ` → trimmed; `undefined`/`null`/`42` → `""`.

**Verify**: `npm test` → all pass.

### Step 2: Apply the sanitizer at every ingestion construction site

In `scripts/ingest-nber-cepr.mjs`, find every place a fetched value is stored into `url`/`pdfUrl` fields of `papers` entries, `versions`, or `rawRecords`:

```
grep -n "url:" scripts/ingest-nber-cepr.mjs
grep -n "pdfUrl\|pdfurl" scripts/ingest-nber-cepr.mjs
grep -n "citation_pdf_url\|item.URL\|extractXml(item, \"link\")" scripts/ingest-nber-cepr.mjs
```

Wrap each external value: `url: sanitizeExternalUrl(item.url)`, `pdfUrl: sanitizeExternalUrl(item.pdfurl)`, etc. URLs the script *constructs itself* from templates (e.g. `https://www.nber.org/...${id}`) don't need wrapping but wrapping them is harmless — when in doubt, wrap. Where a now-empty `url` would previously have been truthy, leave downstream logic alone (empty string is already falsy for `pdfUrl?` optional fields).

**Verify**: `node --check scripts/ingest-nber-cepr.mjs` → exit 0; `grep -c sanitizeExternalUrl scripts/ingest-nber-cepr.mjs` → ≥ 6.

### Step 3: Instrument the date fallbacks

In `ingest-core.mjs`, give `parseDate` (and `parseRssDate` / `parseWorldBankDate` if they share the pattern) a trailing optional `context = ""` parameter. On reaching the fallback branch, emit `console.warn(`[ingest] unparseable date${context ? ` for ${context}` : ""}; falling back to today`)` before returning. In the main script, pass a short identifier at each call site (paper title or source id, e.g. `parseDate(publicationDate, item.displaydate, item.title)`). Add a test: calling with garbage inputs returns today AND triggers the warn (capture via `mock.method(console, "warn")` from `node:test`'s `mock`, or count via a temporary spy — match the style of existing tests).

**Verify**: `npm test` → all pass, including the new warn-on-fallback case.

### Step 4: Null-guard `ExternalAction`

In `src/app/papers/[id]/page.tsx`, at the top of `ExternalAction`, add:

```tsx
if (!href) {
  return null;
}
```

**Verify**: `npx tsc --noEmit` → exit 0.

### Step 5: One-off sanitization of the committed catalogs

The committed JSON predates the sanitizer. Run a one-off pass (write a small throwaway script or `node -e`) that loads each committed generated JSON, applies the same protocol rule to every `url`/`pdfUrl` string field (recursively over `papers[].versions[]`, `rawRecords` inside `source-snapshot.json`, and the flat list/command/game catalogs), writes the file back **preserving its current formatting** (`catalog.json` and `source-snapshot.json` are pretty-printed with 2 spaces + trailing newline; `list-catalog.json` and `command-catalog.json` are compact + trailing newline — check `git diff` to confirm formatting didn't change wholesale).

Expected outcome: zero or near-zero values actually change (sources are currently honest). The point is the guarantee. If more than ~10 URLs are emptied, STOP — that means real records carry odd-protocol URLs and a human should look.

Then make the URL invariant in `scripts/validate-catalog.mjs` fatal (remove the `TODO(plan-003)` downgrade from Plan 002, if present).

**Verify**: `npm run validate:catalog` → exit 0 with the URL check fatal; `git diff --stat` on the JSON files shows only line-level changes, not full-file rewrites.

## Test plan

- New tests in `scripts/test/ingest-core.test.mjs` (pattern: existing blocks from Plan 002): 8 `sanitizeExternalUrl` cases, 1 warn-on-date-fallback case.
- `npm run validate` end-to-end green.

## Done criteria

ALL must hold:

- [ ] `npm test` exits 0, including ≥ 9 new assertions
- [ ] `grep -c sanitizeExternalUrl scripts/ingest-nber-cepr.mjs` ≥ 6
- [ ] `ExternalAction` returns null for empty href (`grep -A2 "function ExternalAction" -n src/app/papers/[id]/page.tsx` region shows the guard)
- [ ] `npm run validate:catalog` exits 0 with URL check fatal
- [ ] `npm run validate` exits 0
- [ ] Generated JSON diffs are minimal (no formatting rewrite)
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `scripts/lib/ingest-core.mjs` does not exist (Plan 002 not executed) — this plan depends on it.
- The one-off sanitization empties more than ~10 URLs in any committed file.
- You find a render site that receives a `url` from somewhere other than the generated catalogs (would mean an unmodeled data path).
- A date parser's fallback turns out to be *load-bearing* for ordering (e.g. a whole source has no parseable dates and would sink) — report which source.

## Maintenance notes

- Plan 008's CI gate runs `validate-catalog.mjs`; once this plan makes the URL check fatal, a malicious/malformed upstream URL fails the refresh PR instead of shipping.
- Reviewer should scrutinize: that the committed-JSON pass didn't reformat files (repo diffs would balloon), and that no construction site was missed (`grep "url:"` count vs. wrapped count).
- Deferred: making the date fallback return a sentinel (e.g. sink to bottom) instead of today — product decision; the warn-log + the `mergedGroups` summary now give the maintainer the evidence to decide.
