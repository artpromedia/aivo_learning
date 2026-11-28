---
status: current
owner: release lead
last_verified: 2026-11-28
---

# Release branches: the staging persona run as a required check

Finding A-11 in `docs/redteam-learner-journeys-2026-11-28/evidence/A-lesson-level.md`:
CI was green on `release/*` while the persona requirements were unmet, because
the live staging run of `.github/workflows/adaptive-persona-release-gate.yml`
was manual and nothing required it.

## What is in the repository

- `.github/workflows/adaptive-persona-release-gate.yml`
  - `adaptive-persona-staging-e2e` runs the persona journeys against staging.
    It runs only on `workflow_dispatch`, because it needs the release SHA
    deployed to staging and a freshly seeded persona cohort.
  - `adaptive-persona-staging-receipt` is the check to require. In a dispatch
    run it passes only if the staging job passed. On a push or pull request to
    `release/*` it passes only if a dispatched run of this workflow for the
    **same head SHA** has a successful `adaptive-persona-staging-e2e` job.
    It never reports "skipped".
- `.github/rulesets/release-persona-gate.json`: the ruleset for
  `refs/heads/release/*`, requiring `adaptive-persona-release-gate` and
  `adaptive-persona-staging-receipt`.
- `scripts/ci/check-branch-protection.mjs` (`RELEASE_REQUIRED_CHECKS`) and
  `scripts/ci/__tests__/release-persona-gate-ruleset.test.mjs` keep the
  ruleset, the list and the workflow job names in step.

Nothing in the repository applies the ruleset. Until an operator applies it,
release branches are not protected by it.

The receipt is also switched off on push and pull request until the repository
variable `AIVO_REQUIRE_STAGING_PERSONA_RECEIPT` is `1`. While it is off, the
receipt job passes with a notice, so pushing `release/*` keeps working the way
it does today. A dispatched run still fails when the staging job fails.

## Apply the ruleset (repository admin)

```sh
gh api -X POST repos/{owner}/{repo}/rulesets --input .github/rulesets/release-persona-gate.json
# verify
gh api repos/{owner}/{repo}/rules/branches/release/completeness \
  --jq '[.[] | select(.type=="required_status_checks") | .parameters.required_status_checks[].context]'
```

The verify command must list both contexts.

In the same change, turn the receipt on:

```sh
gh variable set AIVO_REQUIRE_STAGING_PERSONA_RECEIPT --body 1
```

## Releasing with the ruleset on

GitHub only accepts a commit on a protected branch once its required checks
have passed on that commit, and pushes to `integrate/*` start no workflow. So
the lead runs the gate on the integration commit before pushing `release/*`:

1. Deploy the integration commit to staging:
   `gh workflow run deploy-staging.yml -f git_sha=<sha>`.
2. Reseed the personas (README section "Staging acceptance" in
   `e2e/persona/README.md`), and refresh the `E2E_PERSONA_FIXTURES_JSON`
   secret if sessions changed. Add `--lj` when building fixtures for an LJ
   acceptance run.
3. Run the gate on the integration branch:
   `gh workflow run adaptive-persona-release-gate.yml --ref integrate/lj-<ws> -f lj_acceptance=true`
   (leave `lj_acceptance` false until the LJ WS1 served contract is on staging).
4. When `adaptive-persona-staging-receipt` is green for that SHA, push or
   fast-forward `release/*` to it.

If the receipt is red on a push, the message names the SHA. Run step 3 for
that SHA, then re-run the receipt job.

## Turning on the LJ assertions

The "LJ WS1 Persona 1" block of `e2e/tests/adaptive-persona.spec.ts` runs only
with `AIVO_LJ_ACCEPTANCE=1` (the `lj_acceptance` dispatch input, or the
repository variable `AIVO_LJ_ACCEPTANCE` set to `1`). The release lead sets
the variable once the learning-svc LJ WS1 contract is deployed to staging.
