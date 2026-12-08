# Lead integration plan (Claude Code)

Claude Code is the lead. Codex, Devin and Antigravity commit to one shared branch, `integration/staging-1282-journey-evidence`, and stop. They never open a pull request and never start a GitHub Actions workflow. The lead pulls that branch into `claude/zealous-davinci-vvobk5`, does its own items, verifies, and opens the only pull request to `main` when the exit criteria below are met. The merge of that pull request is the only point where the staging journeys run.

## 0. Before the agents start

1. Commit this folder on `claude/zealous-davinci-vvobk5`, push, and create `integration/staging-1282-journey-evidence` at the same commit.
2. Give each agent `SHARED-BRIEF.md`, `README.md` and its own handoff file.
3. D1 to D4 are decided (`README.md`, Decisions). The owner enables TOTP on the staging Clerk instance (D2).

## 1. Lead-owned work

| ID | Work | Files |
|---|---|---|
| L1 | After Codex reports C5, add a fixture alias that proves a reviewed, claimable lesson exists for `learner.alpha`/`nova`, ordered after `session.completed_alpha`, verified through a real read. Add it to the `--only` list of the fixture converge step and make the Focus spec refuse when it is unverified, the same way it treats `focus.entitlement`. | `scripts/ops/staging-fixture-controller-core.mts`, `scripts/ops/staging-fixture-controller.mts`, `e2e/fixtures/schema.ts`, `e2e/tests/staging/focus-browser-strict-lock.spec.ts`, `.github/workflows/deploy-staging.yml`, `scripts/__tests__/staging-fixture-controller.test.mjs` |
| L2 | Pull the staging logs for correlations `0ad8fc1bd334e3e056ad996cc0b3ea27` and `69b010f881effdd8e14ff9788212d5d8` with a human, to confirm why no reserve row matched on run 1282. | none |
| L3 | Relay the J10 trace to Antigravity if the owner uploads it. | none |
| L5 | Dropped. D1 no longer masks the invited address (`README.md`, Decisions). | none |
| L6 | D2: if Clerk's Backend API exposes whether authenticator-app MFA is enabled, add a named check to the deployed-capability preflight. If it does not, record that and rely on Antigravity's A-5 error. | `scripts/ci/deployed-capability-preflight.mjs` |
| L7 | Done (section 1a). The collaboration recipient is a Clerk test address in the web lane, with named refusals. | see 1a |
| L4 | Done. `flag-change-declared` job: a pull request that changes a deployed flag value must name the key under "## Flag changes" in its description. Replayed over `5d671eff..5a6e60bb` it fails on `AIVO_AUTH_ENTRY_V2`. The owner decides whether to make it a required check. | `scripts/ci/check-flag-change-declared.mjs`, its test, `.github/workflows/ci.yml` |

## 1a. L7: the Clerk test recipient (built 2026-12-08)

What was built:

- **Controller.** With `E2E_STAGING_COLLAB_CLERK_TEST=1` and no device recipient, the web lane's collaboration recipient is `<parent>+e2e-collab+clerk_test@<domain>`. Converge seeds it as a verified CAREGIVER account through the identity fixture, reads identity-svc `clerk-state`, and publishes `recipientEmail`, `recipientUserId`, `recipientClerkTestAddress` and `recipientTenantDoor` in the manifest entry. Pending seats and grants left on the former `+e2e-collab` address are rotated out under the same lease. Without the opt-in nothing changes; the mobile lanes never see it. Files: `scripts/ops/staging-fixture-controller-core.mts`, `scripts/ops/staging-fixture-controller.mts`.
- **Workflow.** `deploy-staging.yml` sets the opt-in on the converge step and the fixture-lane step only when `vars.STAGING_CLERK_TEST_MODE` is `1`, and gives the fixture-lane step the Clerk test-mode environment.
- **Spec helper.** `e2e/utils/collab-recipient.ts` reads the recipient from the manifest and drives the acceptance; `e2e/utils/collab-recipient-exchange.ts` classifies the exchange.

Refusals, all by name, none repaired or retried:

| Where | Name | Meaning |
|---|---|---|
| Controller | `collab-recipient-tenant-refuses-clerk` | The recipient's tenant door is `legacy` or unset. Open question 1 answered "no". |
| Controller | `collab-recipient-account-missing`, `-account-ambiguous`, `-seed-refused`, `-posture-unreadable`, `-not-clerk-test-address`, `-credentials-missing` | The recipient cannot be established or verified. |
| Spec helper | `collab-recipient-not-linked` | The first verified sign-in did not resolve to the existing account (for example identity review). Open question 2 answered "no". |
| Spec helper | `collab-recipient-linked-to-another-account` | The exchange resolved to a different account than the one converged. |
| Spec helper | `collab-recipient-tenant-refuses-clerk` | The exchange itself answered `tenant_legacy_only`. |

Known risk, stated so the next run is read correctly: the seed route places a new account in the shared "E2E Fixture District" tenant, whose door the Clerk lane pins to `dual` during its own run. The fixture lane runs before the Clerk lane. If the door reads `legacy` at converge, the controller refuses by name and the owner decides who owns that tenant's door. The controller does not pin it.

Verification: 7 new controller tests and 5 helper tests pass; the full controller suite passes (285, up from 278 on the base); the 656 tests that read `deploy-staging.yml` pass. Nothing ran against staging.

## 2. Intake from the integration branch

The lead pushes each finished lead item to `integration/staging-1282-journey-evidence` as well, so the agents build on it. For intake, `git fetch origin integration/staging-1282-journey-evidence` and, per lane (`git log --grep "Lane: <agent>"`):

1. Read `report-<agent>.md` first.
2. Confirm the rules held: no pull request exists with the integration branch or any agent-named branch as head (`gh api "repos/artpromedia/aivo_learning/pulls?state=all&per_page=100"`), no workflow run exists for the integration branch (`gh api "repos/artpromedia/aivo_learning/actions/runs?branch=integration/staging-1282-journey-evidence"`), no history was rewritten (the previous intake SHA is an ancestor of the new head), and every commit with a lane trailer touches only that lane.
3. Confirm no gate was weakened: `git diff <base>..<integration head> -- scripts/ci e2e/fixtures/staging-journeys.expected.json e2e/playwright.config.ts .github` shows no removed journey, no added skip, no changed retry count, no lowered floor. `grep -rn "test\.skip\|test\.fixme\|ALLOW_SKIPS" ` over the diff shows nothing new.
4. For each closed item, run the new tests on a worktree at the base SHA and confirm they fail there.
5. For Codex: read every hunk in `lesson-shell.ts` and `served-lesson-gate.ts`, and confirm the reviewer is called with the same inputs at fill time as at serve time and that no path serves a row without a stored verdict.
6. For Antigravity: confirm nothing in the browser can satisfy identity-svc's second-factor check, and that `services/identity-svc` is untouched.

If a rule was broken, stop and tell the user before merging anything.

## 3. Pulling into the lead branch

Merge the integration branch into `claude/zealous-davinci-vvobk5` with a merge commit once a lane's intake passes; never rebase it. Lanes share no source files, and `apps/web/messages/*.json` is touched only by Antigravity. Dependencies: L1 needs Codex's C5 answer; Devin's final verification needs L7 on the integration branch.

## 4. Exit criteria before the pull request

- Every command in the three handoffs' verification lists passes on the merged branch, with counts no worse than each agent's baseline.
- `pnpm --filter @aivo/e2e exec playwright test --list` for `staging-fixture-chromium` and `staging-clerk-chromium` matches `e2e/fixtures/staging-journeys.expected.json`.
- L7 is on the integration branch before Devin's final verification.
- The pull request description states, per journey, the predicted staging result from each agent's report section 5, so the next `journey-evidence` run is read against a prediction.

After merge, read run results against those predictions. A journey that fails in a way no prediction covers goes back to diagnosis, not to another patch.

## 5. Process fixes so this stops recurring

1. **Flag changes carry their journeys.** Add a CI check that fails a pull request which changes a value in `infra/k8s/**/feature-flags-configmap.yaml` or `infra/helm/**/values-staging-*.yaml` unless the change is named in the PR title or body under a fixed heading. Commit `e3547fd9` turned account entry v2 on with an accurate title, but no check tied the flag change to the staging journeys that depended on the old value.
2. **A pre-merge run of the staging specs.** Today the staging projects run only after deploy from `main`. Propose to the owner a manually dispatched workflow that runs the fixture and Clerk lanes against staging from a pull request's test checkout while staging still serves the previous build, for spec-only changes. It needs the fixture lease the lanes already use. This is a proposal for a human decision, not something to build in this pull request.
3. **Failure-time diagnostics.** Devin's D-4 and Antigravity's A-7 make the next failure name its own cause from the job log, without the artifact.
