# Antigravity Follow-Ups Report (`followups-2026-12-11`)

- **Branch:** `integration/followups-2026-12-11`
- **Base commit (after rebasing onto latest `origin/integration/followups-2026-12-11`):** `416444e2390b8447677bb4c23bd4485c37bfbc50` (original cut was `a4ac3d8b659fb809ba9d32d16fca8dc2f697ebf7`)
- **Lane:** Antigravity (A-1, A-2)
- **Guardrails observed:** No PR opened; `scripts/ci/candidate-evidence-policy.json` not edited; no workflow files under `.github/workflows/` edited; no workflows dispatched; neither staging nor production touched.

---

## A-1 — Staging-certification `workflow_dispatch` tests (tests first)

- **Commit SHA:** `38aad6ce499105436081723caadc79aca1c44022`
- **Files changed:**
  - `scripts/ci/__tests__/verify-candidate-evidence.test.mjs` (modified — added `describe("staging-certification branch CI event overrides (F-3 option A)", ...)` with 5 tests covering `requiredEvidence` for `staging-certification`, `requiredEvidence` for the four production phases, `staging-certification` `PHASE_PASS` for `workflow_dispatch` on `claude/x`, `staging-certification` `HOLD` (`identity-event-mismatch`) for `pull_request` on `claude/x`, and `pre-mutation` `HOLD` for `workflow_dispatch` on `main` and `push` on `claude/x`)
- **Fixture helpers:**
  - No changes were required in `scripts/ci/__fixtures__/candidate-evidence/fixtures.mjs`. `F.completeSnapshot(phase, { mutate })`, `F.goodRun`, and `F.evaluatorFor(phase, runId, { ref: "refs/heads/claude/x" })` already express `workflow_dispatch` and `pull_request` runs on `claude/x` without hard-coding any policy digest.
- **Commands run & results:**
  - Baseline (before A-1 edit): `node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs` — **163 passed, 0 failed** across 25 suites (exit `0`).
  - After A-1 edit (on current unedited policy): `node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs` — **166 passed, 2 failed** across 26 suites (exit `1`). Exactly tests 1 and 3 failed as required; tests 2, 4, and 5 passed.
  - Combined 6-file suite (after installing `pyyaml` `6.0.4` into the active pyenv `python3` environment; initial run before installing `pyyaml` failed 37 YAML-parsing tests with `ModuleNotFoundError: No module named 'yaml'`):
    ```bash
    node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs scripts/ci/__tests__/production-mutation-graph.test.mjs scripts/ci/__tests__/migrations-workflow-events.test.mjs scripts/ci/__tests__/journal-on-main.test.mjs scripts/__tests__/check-branch-protection.test.mjs scripts/ci/__tests__/release-dag-seams.test.mjs
    ```
    — **281 passed, 2 failed** across 33 suites (exit `1`): all 115 tests in the other 5 files passed, and only tests 1 and 3 in `verify-candidate-evidence.test.mjs` failed.
  - Extra checks:
    - `node scripts/ci/check-script-tests-run.mjs` — **PASS** (`228 script test file(s): 228 run on changes to main, 0 exempt with a reason`, exit `0`).
    - `node scripts/ci/check-certification-marker-invariants.mjs` — **PASS** (exit `0`).
- **Expected failing output on the current policy (proof tests 1 and 3 check the policy edit):**

```text
# Subtest: staging-certification branch CI event overrides (F-3 option A)
    # Subtest: requiredEvidence(policy, 'staging-certification') gives ci and db-certification events [push, workflow_dispatch] and branches [main, claude/**]
    not ok 1 - requiredEvidence(policy, 'staging-certification') gives ci and db-certification events [push, workflow_dispatch] and branches [main, claude/**]
      ---
      duration_ms: 2.382233
      type: 'test'
      location: '/home/antigravity/artpromedia/aivo_learning/scripts/ci/__tests__/verify-candidate-evidence.test.mjs:3273:3'
      failureType: 'testCodeFailure'
      error: |-
        ci events
        + actual - expected
        
          [
            'push',
        -   'workflow_dispatch'
          ]
        
      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected:
        0: 'push'
        1: 'workflow_dispatch'
      actual:
        0: 'push'
      operator: 'deepStrictEqual'
      ...
    # Subtest: production phases keep ci and db-certification restricted to push on main
    ok 2 - production phases keep ci and db-certification restricted to push on main
      ---
      duration_ms: 3.499893
      type: 'test'
      ...
    # Subtest: staging-certification reaches PHASE_PASS for a green workflow_dispatch CI run on claude/x
    not ok 3 - staging-certification reaches PHASE_PASS for a green workflow_dispatch CI run on claude/x
      ---
      duration_ms: 6.774087
      type: 'test'
      location: '/home/antigravity/artpromedia/aivo_learning/scripts/ci/__tests__/verify-candidate-evidence.test.mjs:3295:3'
      failureType: 'testCodeFailure'
      error: |-
        [
          {
            "evidenceId": "ci",
            "code": "evidence-missing",
            "detail": "no .github/workflows/ci.yml run satisfies the identity policy for 3f2a9c1d3f2a9c1d3f2a9c1d3f2a9c1d3f2a9c1d"
          },
          {
            "evidenceId": "ci",
            "code": "identity-event-mismatch",
            "detail": "1 run(s) rejected"
          },
          {
            "evidenceId": "db-certification",
            "code": "evidence-missing",
            "detail": "no .github/workflows/ci.yml run satisfies the identity policy for 3f2a9c1d3f2a9c1d3f2a9c1d3f2a9c1d3f2a9c1d"
          },
          {
            "evidenceId": "db-certification",
            "code": "identity-event-mismatch",
            "detail": "1 run(s) rejected"
          }
        ]
        + actual - expected
        
        + 'HOLD'
        - 'PHASE_PASS'
        
      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected: 'PHASE_PASS'
      actual: 'HOLD'
      operator: 'strictEqual'
      ...
    # Subtest: staging-certification HOLDs with identity-event-mismatch for a pull_request run on claude/x
    ok 4 - staging-certification HOLDs with identity-event-mismatch for a pull_request run on claude/x
      ---
      duration_ms: 6.469002
      type: 'test'
      ...
    # Subtest: pre-mutation HOLDs for a workflow_dispatch CI run on main (event mismatch) and for a push CI run on claude/x (branch mismatch)
    ok 5 - pre-mutation HOLDs for a workflow_dispatch CI run on main (event mismatch) and for a push CI run on claude/x (branch mismatch)
      ---
      duration_ms: 23.381323
      type: 'test'
      ...
    1..5
not ok 24 - staging-certification branch CI event overrides (F-3 option A)
1..24
# tests 168
# suites 26
# pass 166
# fail 2
# cancelled 0
# skipped 0
# todo 0
```

- **Not verified / skipped:**
  - Re-running `verify-candidate-evidence.test.mjs` with the option A edit applied to `scripts/ci/candidate-evidence-policy.json` (prohibited by A-3; belongs to lead task L-F3).

---

## A-2 — Candidate-evidence verdict documentation updates

- **Commit SHA:** `5bbfdf26d9e99c5ab69069437e82deb261b0a47a`
- **Files changed:**
  - `docs/devops/candidate-evidence-verdict.md` (modified):
    - Rewrote the identity rules around lines 59–69 to document that `staging-certification` accepts `main` pushes and `claude/**` CI runs started by `push` or `workflow_dispatch` (plus `workflow_dispatch` on `main` under the same phase override), and added a one-sentence explanation of why `pull_request` runs are never accepted as evidence.
    - Corrected all 3 occurrences of `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` (lines 20, 22, and 60) to `artpromedia/aivo_learning`.
    - Added the `### Certify a branch SHA on staging` procedure under `## Operator flow` with the 5 `gh workflow run` / verification steps, the full 40-character SHA requirement, and notes that the branch must contain the merged policy change and that only `claude/**` branches (in addition to `main`) are trusted staging evaluators today.
- **Commands run & results:**
  - `pnpm audit:doc-hygiene` — **PASS** (`check-doc-hygiene — 21 governed canonical docs checked`, `PASS — 0 findings (P0:0 P1:0 P2:0 P3:0)`, exit `0`).
  - `rg -ni "AIVO-LEARNING-ENTERPRISE-READY" docs/devops/candidate-evidence-verdict.md` — **0 matches** (exit `1`, no stale repo name remaining).
  - `node --test scripts/ci/__tests__/ci-check-map.test.mjs` — **5 passed, 0 failed** (exit `0`).
- **Not verified / skipped:**
  - Running the 5-step branch staging certification procedure live against GitHub Actions / staging (prohibited; verified statically against `.github/workflows/ci.yml`, `.github/workflows/build-artifacts.yml`, and `.github/workflows/deploy-staging.yml`).

---

## Notes on code vs. prompt nuances

1. **`staging-certification` override scope (`candidate-evidence-core.mjs`):** `requiredEvidence` applies `phaseOverrides["staging-certification"]` as independent `events` (`["push", "workflow_dispatch"]`) and `branches` (`["main", "claude/**"]`) arrays, so `workflow_dispatch` on `main` is also matched alongside `push` on `main` and `push`/`workflow_dispatch` on `claude/**`. The updated text in `docs/devops/candidate-evidence-verdict.md` reflects this accurately.
2. **40-character SHA validation in workflows:** `build-artifacts.yml` explicitly validates `git_sha` against `^[0-9a-f]{40}$` (lines 160, 293, 597) and fails immediately on short SHAs. `deploy-staging.yml` (`resolve` → `Pick SHA`) does not perform an upfront regex check on `inputs.git_sha`, but passes it directly to `gh run list --commit`, GHCR `sha-<sha>` lookups, and `verify-candidate-evidence.mjs --sha`, which reject short SHAs in turn.
