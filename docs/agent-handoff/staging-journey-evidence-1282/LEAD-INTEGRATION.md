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
| L7 | D3: give the collaboration fixture a recipient that can complete a verified Clerk sign-in. Not a one-line change; design and open points are in section 1a. | see 1a |
| L4 | Done. `flag-change-declared` job: a pull request that changes a deployed flag value must name the key under "## Flag changes" in its description. Replayed over `5d671eff..5a6e60bb` it fails on `AIVO_AUTH_ENTRY_V2`. The owner decides whether to make it a required check. | `scripts/ci/check-flag-change-declared.mjs`, its test, `.github/workflows/ci.yml` |

## 1a. L7 design (found 2026-12-08, not yet built)

What the code shows:

- The recipient address is not a fixture constant. The controller derives it as `<parent>+e2e-collab@<domain>` unless `E2E_STAGING_COLLAB_EMAIL` is set (`scripts/ops/staging-fixture-controller-core.mts:2542`); `deploy-staging.yml` sets neither. The Clerk drivers refuse any address without `+clerk_test` (`e2e/utils/clerk-journey.ts:489-503`).
- The same alias and lease serve the mobile lane through `RESOLVED_MAESTRO_COLLAB_*` (`scripts/ci/collab-credentials.mjs`, `.github/workflows/mobile-e2e.yml`). Changing the default address changes the mobile fixture too.
- A new address has no AIVO account, and `/api/auth/register` answers 410 under v2. The controller must seed it through the staging identity fixture (`api.fixtures.seedAccount`, already used for the device recipient).
- The fixture-lane step has no Clerk environment (`E2E_CLERK_TEST_MODE`, `CLERK_SECRET_KEY`); only the Clerk-lane step has it. The repository's stated policy is that the native lanes stay required when Clerk credentials are absent.
- J8 proves a district identity invitation, not a family collaboration invitation. Acceptance of a collaboration invitation by an existing account is proven nowhere under v2 today.

Plan:

1. Web lane only: when the converge runs for `--platform web` and no explicit `E2E_STAGING_COLLAB_EMAIL` is set, derive `<parent>+e2e-collab+clerk_test@<domain>`, seed the account through the identity fixture, and publish `recipientEmail` and `clerkTestAddress: true` in the manifest entry. The mobile lane keeps its resolved credentials untouched.
2. Pass the Clerk test-mode environment to the fixture-lane step in `deploy-staging.yml`.
3. Devin's accept journeys: with Clerk test mode present, accept through a verified sign-in as the invited address; without it, assert the closed password door without consuming the invitation, as the identity spec does. This keeps the native lane runnable when Clerk is waived.

Open points to settle before building: whether the recipient's tenant accepts a Clerk exchange (the Clerk lane pins its fixture tenant to `dual` first), and whether an existing AIVO account at a new `+clerk_test` address links on first exchange the way J2 does. Both need a staging read or the owner's knowledge.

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

1. **Flag changes carry their journeys.** Add a CI check that fails a pull request which changes a value in `infra/k8s/**/feature-flags-configmap.yaml` or `infra/helm/**/values-staging-*.yaml` unless the change is named in the PR title or body under a fixed heading. Commit `4a1ff0a7` turned account entry v2 on under an unrelated message.
2. **A pre-merge run of the staging specs.** Today the staging projects run only after deploy from `main`. Propose to the owner a manually dispatched workflow that runs the fixture and Clerk lanes against staging from a pull request's test checkout while staging still serves the previous build, for spec-only changes. It needs the fixture lease the lanes already use. This is a proposal for a human decision, not something to build in this pull request.
3. **Failure-time diagnostics.** Devin's D-4 and Antigravity's A-7 make the next failure name its own cause from the job log, without the artifact.
