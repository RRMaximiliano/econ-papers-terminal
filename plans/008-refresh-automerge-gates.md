# Plan 008: Gate the daily catalog refresh on invariants and merge it automatically

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 04b7132..HEAD -- .github/workflows/refresh-catalog.yml scripts/validate-catalog.mjs`
> Plan 002 created `scripts/validate-catalog.mjs` — it MUST exist. Compare
> the workflow against the excerpt below before proceeding.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED (changes what ships to production without a human; the gates are the mitigation — do not weaken them to make the pipeline green)
- **Depends on**: plans/002-ingestion-test-baseline.md (validate-catalog.mjs); plans/003-ingestion-hardening.md recommended first (makes the URL gate fatal)
- **Category**: direction / dx
- **Planned at**: commit `04b7132`, 2026-06-11

## Why this matters

The app's pitch is *daily* paper discovery, but freshness currently depends on a human merging a bot PR every day (`automation/refresh-catalog` → manual review → merge). When the maintainer is busy, production serves stale papers; git history shows refresh PRs landing via manual merges. The static-artifact architecture is sound — the missing piece is trust: machine-checkable invariants strong enough that a green refresh can merge itself. Plan 002 built the checker; this plan wires it into CI as a hard gate, adds a freshness check, and merges automatically when (and only when) everything passes. A failing gate leaves the PR open for human review, exactly like today.

## Current state

- `.github/workflows/refresh-catalog.yml` (full relevant body at the planned-at commit):
  ```yaml
  on:
    workflow_dispatch:
    schedule:
      - cron: "17 11 * * *"
  permissions:
    contents: write
    pull-requests: write
  concurrency:
    group: refresh-catalog
    cancel-in-progress: false
  jobs:
    refresh:
      runs-on: ubuntu-latest
      steps:
        - Checkout (actions/checkout@v4)
        - Setup Node (actions/setup-node@v4, node 24, cache npm)
        - npm ci
        - npm run ingest:deep
        - npm run summary
        - npm run validate
        - peter-evans/create-pull-request@v7
            branch: automation/refresh-catalog
            title: "Refresh generated economics paper catalog"
            commit-message: "Refresh generated catalog"
            body: (asks reviewer to check diffs before merging)
  ```
- `scripts/validate-catalog.mjs` (from Plan 002): checks paper count ≥ 1000, unique IDs, ≥1 version each, URL protocols (fatal after Plan 003), date format/not-future, `generatedAt` parses. Deliberately does NOT check freshness (local runs validate stale catalogs legitimately).
- `npm run validate` (after Plans 001/002): lint + typecheck + test + build + validate:catalog.
- Merge-mechanics facts the design must respect:
  - `peter-evans/create-pull-request@v7` exposes outputs `pull-request-number` and `pull-request-operation` (`created` / `updated` / `closed` / `none` — `none` when there's no diff).
  - PRs created with the default `GITHUB_TOKEN` do **not** trigger other workflows (GitHub's recursion guard), so PR-side required checks would never run on this PR. Therefore the gate must run **in this same job, before the merge step** — which is exactly what the step order provides. "Auto-merge on green" here means: this job validated, so this job merges.
  - `gh pr merge` works with `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}` given `contents: write` + `pull-requests: write` (already granted), **unless** branch protection on `main` requires reviews or required status checks — in that case the merge step fails with a clear API error.
- Deploy: no deploy workflow exists in `.github/workflows/` (this is the only workflow); deployment is presumably a Vercel-style Git integration on pushes to `main`, which fires on merges performed by `GITHUB_TOKEN` as well (Vercel uses its own GitHub App). Nothing to change there.

## Commands you will need

| Purpose            | Command                                  | Expected on success |
|--------------------|------------------------------------------|---------------------|
| Workflow lint      | `npx --yes actionlint` (or `actionlint` if installed) | exit 0, no findings on the edited file |
| Catalog check      | `npm run validate:catalog`               | exit 0              |
| Freshness check    | `node scripts/validate-catalog.mjs --require-fresh` | exit 0 only when `generatedAt` is today (UTC) |
| Manual CI run      | `gh workflow run "Refresh catalog"` then `gh run watch` | run completes; PR merged or left open with failure |

## Scope

**In scope**:
- `.github/workflows/refresh-catalog.yml`
- `scripts/validate-catalog.mjs` (add `--require-fresh` flag only)
- `plans/README.md` (status row)

**Out of scope** (do NOT touch):
- Repo settings (branch protection, "allow auto-merge") — observe and report; never change settings.
- The ingestion scripts themselves.
- Splitting the workflow into multiple jobs, SHA-pinning actions, or permissions narrowing — considered; the marginal value doesn't justify churn in this plan. (SHA-pinning is a fine 5-minute follow-up if the maintainer wants it.)
- Any notification integration (Slack/email on failure) — GitHub's default workflow-failure email suffices for now.

## Git workflow

- Branch: `advisor/008-refresh-automerge-gates` off the Plan 002/003 result (or `main` if merged).
- Commit per step; short imperative messages.
- Do NOT push or open a PR unless the operator instructed it. (Note: testing Step 3 end-to-end requires the workflow to exist on the default branch — coordinate with the operator; see Step 4.)

## Steps

### Step 1: Add `--require-fresh` to the catalog validator

In `scripts/validate-catalog.mjs`, when invoked with `--require-fresh` (check `process.argv`), add one check: `catalog.generatedAt` must be the current UTC date (`new Date().toISOString().slice(0, 10) === catalog.generatedAt.slice(0, 10)`), failing with a message like `generatedAt 2026-06-09 is not today — ingest may have reused a stale catalog`. Without the flag, behavior is unchanged.

**Verify**: `npm run validate:catalog` → exit 0 (no flag, committed catalog, regardless of its age); `node scripts/validate-catalog.mjs --require-fresh` → exit **non-zero** locally (the committed catalog predates today) with the clear message. Both outcomes are required.

### Step 2: Add the gate step to the workflow

In `refresh-catalog.yml`, after the "Validate app" step and **before** create-pull-request, insert:

```yaml
      - name: Enforce catalog invariants
        run: node scripts/validate-catalog.mjs --require-fresh
```

(`npm run validate` already ran `validate:catalog` without the flag if Plan 002 wired it; this step adds freshness and acts as the named, greppable gate. Redundancy is fine — it's one second of runtime.)

**Verify**: `npx --yes actionlint .github/workflows/refresh-catalog.yml` → exit 0.

### Step 3: Add the auto-merge step

Give the create-pull-request step an `id: refresh-pr`, then append:

```yaml
      - name: Merge refresh PR
        if: steps.refresh-pr.outputs.pull-request-operation == 'created' || steps.refresh-pr.outputs.pull-request-operation == 'updated'
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          gh pr merge "${{ steps.refresh-pr.outputs.pull-request-number }}" \
            --squash --delete-branch
  ```

Reaching this step implies every gate above passed (steps run sequentially and the job fails fast), so no extra condition is needed beyond "a PR actually exists". Also update the PR `body:` text: replace "Review generated catalog and source snapshot diffs before merging." with a line stating the PR auto-merges when invariant gates pass and is left open for human review when they fail.

**Verify**: `npx --yes actionlint .github/workflows/refresh-catalog.yml` → exit 0; `grep -c "pull-request-operation" .github/workflows/refresh-catalog.yml` → 2.

### Step 4: Live verification (requires operator coordination)

The schedule/dispatch only picks up the workflow from the default branch. After the operator merges this plan's branch:

1. `gh workflow run "Refresh catalog"` (manual dispatch).
2. `gh run watch` → run goes green.
3. `gh pr list --state merged --search "Refresh generated economics paper catalog" --limit 1` → shows the just-merged PR, merged by `github-actions[bot]`.
4. Failure path check (optional but valuable): temporarily impossible to force without breaking real data — instead verify the logic by reading the run logs: the "Enforce catalog invariants" step ran before the merge step.

If the merge step fails with a branch-protection error (`Base branch policy prohibits the merge` or required-review message): STOP — report that `main` has protection rules; the maintainer must either relax them for the bot or enable repo-level auto-merge and switch the step to `gh pr merge --auto`. Do not change repo settings yourself.

**Verify**: outcomes 2 and 3 above observed, or the documented STOP report delivered.

## Test plan

- Step 1's two-way verification (flag fails locally on stale catalog, passes flagless) is the unit-level test.
- `actionlint` is the static gate for the YAML.
- Step 4 is the integration test, run live once after merge.

## Done criteria

ALL must hold:

- [ ] `node scripts/validate-catalog.mjs --require-fresh` exits non-zero locally with a clear message; flagless invocation still exits 0
- [ ] `actionlint` exits 0 on the workflow
- [ ] Workflow contains, in order: ingest → summary → validate → invariants gate → create PR → merge step
- [ ] Merge step is conditioned on `pull-request-operation` created/updated (no merge attempt when there's no diff)
- [ ] PR body text no longer instructs a human to merge
- [ ] One live dispatched run merged its own PR (or the branch-protection STOP was reported)
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- `scripts/validate-catalog.mjs` doesn't exist (Plan 002 not landed) — hard dependency.
- Branch protection blocks the bot merge (see Step 4) — settings are the maintainer's call.
- The workflow at HEAD differs structurally from the excerpt (e.g. someone split jobs) — the "same job, sequential steps" property is what makes gate-then-merge sound; a multi-job layout needs a different design (artifact handoff + `needs:`), which is a re-plan, not an improvisation.
- You are tempted to lower the 1000-paper threshold or remove a gate to make a failing run pass. The failing run is the system working.

## Maintenance notes

- The gates inherit their strength from `validate-catalog.mjs` — when Plan 003 lands, URL validation becomes fatal here automatically. Future invariants (per-source minimums, e.g. "NBER ≥ 50 visible papers") belong in that script, not in the YAML.
- Reviewer should scrutinize: the `if:` condition on the merge step (an unconditional merge attempt on a no-diff day fails the run for nothing), and the freshness check's UTC arithmetic (the cron runs 11:17 UTC; `TODAY` in the ingest script is also UTC — consistent).
- Failure mode to watch the first weeks: upstream API outages will now leave PRs open (correct behavior) — the maintainer sees them as unmerged `automation/refresh-catalog` PRs plus a failed-run email, same as today's manual flow.
- Explicitly deferred: SHA-pinning the third-party actions; per-step failure breakdown in the PR body; notification webhooks.
