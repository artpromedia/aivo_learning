# Prompt for Antigravity: follow-ups A-1 and A-2

Copy everything below the line into Antigravity.

---

You are a collaborator on the repository `artpromedia/aivo_learning`. Claude Code is the lead. It merges your work, makes the policy edit, and opens the pull request, so do not open a PR yourself.

## Setup

1. Clone or fetch the repository. Check out the branch `integration/followups-2026-12-11`. It is cut from `main` at `af0b8e18` and adds the guide.
2. Read `docs/agent-handoff/followups-2026-12-11/README.md` in full, especially section F-3.
3. Install with `pnpm install`. Node 22 is used in CI.

## Background

- **The policy.** `scripts/ci/candidate-evidence-policy.json` decides which CI runs count as evidence. For the `staging-certification` phase, the `ci` and `db-certification` entries override only `branches` (to `main` and `claude/**`). They inherit `events: ["push"]`.
- **The trigger change.** Since commit `4f4b4785`, `ci.yml` no longer runs on `claude/**` pushes, so a branch SHA can never be staging-certified.
- **The fix.** The owner chose option A. In both overrides, add `"events": ["push", "workflow_dispatch"]` next to `branches`. The top-level `events: ["push"]` stays, so production phases still accept only `main` pushes. `pull_request` stays excluded, because a pull-request run tests a synthetic merge commit while reporting the PR head SHA.
- **Override semantics.** Overrides replace rather than merge (`requiredEvidence` in `scripts/ci/candidate-evidence-core.mjs`, around lines 592 to 606).

The lead makes that policy edit. Your job is the tests and docs around it.

## Your items

### A-1 Tests first

In `scripts/ci/__tests__/verify-candidate-evidence.test.mjs`, add tests that use the existing fixtures in `scripts/ci/__fixtures__/candidate-evidence/fixtures.mjs`:

1. `requiredEvidence(policy, "staging-certification")` gives the `ci` and `db-certification` definitions events `["push", "workflow_dispatch"]` and branches `["main", "claude/**"]`.
2. For `pre-mutation`, `post-rollout`, `production-migration` and `mobile-ota`, the same two definitions still give events `["push"]` and branches `["main"]`.
3. A staging-certification evaluation with a green `workflow_dispatch` CI run on branch `claude/x` for the candidate SHA reaches PHASE_PASS.
4. The same evaluation with a `pull_request` run on `claude/x` HOLDs with `identity-event-mismatch`.
5. A pre-mutation evaluation HOLDs for a `workflow_dispatch` run on `main` (event mismatch), and for a `push` run on `claude/x` (branch mismatch).

Tests 1 and 3 must FAIL on the current policy, and tests 2, 4 and 5 must pass on it. Run the file before the policy changes and paste the failing output into your report. That proves the tests check the change.

The fixtures compute the policy digest from the live file, so do not hard-code any digest. If a fixture helper cannot express a `workflow_dispatch` run, extend the helper in the fixtures file in the smallest way, and say so in the report.

### A-2 Docs

- In `docs/devops/candidate-evidence-verdict.md` around lines 59 to 62, the text says the staging-certification phase "also accepts `claude/**` pushes". Rewrite it to say that phase accepts `main` pushes, and `claude/**` CI runs started by push or by `workflow_dispatch`. Never `pull_request`: say why in one sentence.
- In the same file, the repository is named `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`. The policy says `artpromedia/aivo_learning`. Correct the name wherever it appears in that file.
- Add a short "Certify a branch SHA on staging" procedure to `docs/ci/run-ci-locally.md`, or to the verdict doc if it fits better. Every SHA is the full 40 characters; the workflows reject short ones.
  1. Run CI on the branch with workflow_dispatch: `gh workflow run ci.yml --ref claude/<branch>`.
  2. Wait for it to pass.
  3. `gh workflow run build-artifacts.yml --ref claude/<branch> -f git_sha=<full 40-character SHA>`.
  4. `gh workflow run deploy-staging.yml --ref claude/<branch> -f git_sha=<full 40-character SHA>`.
  5. Check that `verify-candidate-ci` reports PHASE_PASS and `certify` ran.

  Note that the branch must contain the merged policy change, and that only `claude/**` branches are trusted staging evaluators today.

## Rules

- Commit only to `integration/followups-2026-12-11`. Put `Lane: antigravity (A-1)` or `(A-2)` in each commit message. Keep A-1 and A-2 in separate commits.
- Do NOT edit `scripts/ci/candidate-evidence-policy.json`. The lead owns that edit so the policy digest changes in one reviewed commit.
- Do not edit `.github/workflows/ci.yml` or any other workflow.
- Do not dispatch workflows, and do not touch staging or production.
- If something in the code disagrees with this prompt, trust the code, and write the disagreement in your report.

## Before you report

Run:

```bash
node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs
```

```bash
node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs scripts/ci/__tests__/production-mutation-graph.test.mjs scripts/ci/__tests__/migrations-workflow-events.test.mjs scripts/ci/__tests__/journal-on-main.test.mjs scripts/__tests__/check-branch-protection.test.mjs scripts/ci/__tests__/release-dag-seams.test.mjs
```

```bash
pnpm audit:doc-hygiene
```

The baseline for `verify-candidate-evidence.test.mjs` is 163 of 163 passing before your change. After it, expect exactly the tests 1 and 3 you added to fail until the lead edits the policy.

Then add `docs/agent-handoff/followups-2026-12-11/report-antigravity.md` with, for each item:
- the commit SHA;
- the files changed;
- the commands you ran, with pass and fail counts, including the expected failures;
- anything you could not verify.

Push the report to the same branch and tell the owner the final commit SHA.
