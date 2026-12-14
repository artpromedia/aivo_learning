# Prompt for Claude Code (integration lead): the run 1298 release fix

Hand this whole file to the lead session.

---

You are the integration lead on `artpromedia/aivo_learning`, working on `integration/platform-redteam-2026-12-13`.

**What the owner wants.** Deploy — Staging run 1298 failed on a fixture lease held by a Mobile E2E run it had cancelled. You found the cause and fixed it on the integration branch. The owner wants those fixes on `main`, so the next staging run can certify.

**What the owner approves with this prompt.** Opening one narrow release pull request into `main` with the five commits in item 1. Nothing more: merging it, re-running run 1298, dispatching a workflow that touches staging, and changing a repository variable each need the owner's word.

## Read first

1. `docs/agent-handoff/platform-redteam-2026-12-13/staging-1298/BRIEF.md`
2. Your own record in `lead-status.md` ("The release run")
3. `evidence/aivo-focus.md` ("Run 1298") and `evidence/aivo-focus/ci.md` (FC-7, FC-13)

## Your items

1. **The release branch.**
   - Start a branch from the current `main`, named under your branch rules.
   - Cherry-pick with `-x`, in this order: `43b5b257f` (F10), `657b4ce13` and `e683d35b5` (F7), `1fa8c741d` (the lease line in the summary), `35894415d` (F16).
   - Against `ef4731fa9` the first four applied cleanly in a scratch copy. `35894415d` conflicts in one comment above `ios-turn`. Keep `main`'s first comment line, add the `!cancelled()` paragraph, and drop the sentence about the `pr` family, which `main` does not have.
   - Then check by reading: the five gates (`ios-turn`, `device-turn`, `ios-e2e`, `android-device-e2e`, `ios-device-e2e`) start with `!cancelled() &&`, and `android-e2e-cert`, `ios-e2e-cert` and `mobile-e2e-verdict` keep `always()`.
   - Nothing else from the integration branch goes in.
2. **Tests, on the release branch.**
   - `scripts/ci/__tests__/fixture-family.test.mjs`, `scripts/ci/__tests__/assert-journeys-ran.test.mjs`, `apps/mobile/src/__tests__/e2e-journey-groups.test.ts`, `apps/mobile/src/__tests__/e2e-plan.test.ts`, and `actionlint` on `mobile-e2e.yml`.
   - The F16 test must fail on `main` and pass on the branch. Show both.
   - If a test that passed on the integration branch fails here because `main` lacks something, port the smallest piece that makes it true, and say what and why in the pull request. Do not change the test to pass.
3. **The pull request.**
   - Title it as a release fix for run 1298. In the body give the cause in five lines, the commit map (each commit, its item, its test), what is not proven on a runner, and the merge-timing note from item 4.
   - Do not merge it. Ask the owner to merge, or for approval to merge.
4. **Merge timing.** Mobile E2E runs on `main` every day at 03:37 UTC. #1635 started at 03:48; after the cancel its iOS shards ran until 08:25 and its device lanes until 11:01. A run that started before the merge keeps the old `always()` gates, so a merge while one is in progress can fail the next certification in the same way. Before you ask for the merge, check that no scheduled Mobile E2E run is in progress, and tell the owner.
5. **A proof before merge, only if the owner asks for one.** Dispatch Mobile E2E on the release branch and cancel it while `ios-turn` is waiting. The iOS jobs should end skipped or cancelled, not start. It seeds staging fixtures, and it joins the `staging-fixtures-mutation` concurrency group, where a dispatched run cancels any Mobile E2E run in progress. Get the owner's approval, and run it only when no staging certification and no other Mobile E2E run is in progress.
6. **After the merge.**
   - The merge starts Build & Publish and then Deploy — Staging on the new commit. That is a new candidate's run, not a repeat of run 1298.
   - Read its `journey-evidence`. If `supersede-mobile-e2e` cancelled a Mobile E2E run, read that run's iOS jobs: skipped or cancelled is the first proof of F16 on a runner. Record it either way.
   - If the run fails, do not re-run it to get green. Record the failing alias and its refusal.
   - Production with the D9 waiver needs the owner's approval, as before.
7. **The remaining overlap risks.** After the pull request, record each in `lead-status.md` with a proposal. Build none without the owner.
   - **A dead runner.** A runner that dies keeps its leases until the 135-minute expiry (`e2e/fixtures/required-state.yaml`, `ttlMinutes`; leases are not renewed). Direction: on a refusal, the converge reads the holder's run attempt (the holder id carries the run id and attempt) and, if that attempt has completed, takes the lease over as stale.
   - **Runs that are not cancelled.** `scripts/ci/select-superseded-mobile-e2e-runs.mjs` cancels scheduled runs and release-lane dispatches only. A manual Mobile E2E dispatch on the shared family holds leases the same way.
   - **The shared family.** Even with F10, a `learner-work` lane holds `learner.alpha.progress`, which `brain.approved` needs, so any overlap still blocks the web converge. The scheduled run used `FIXTURE_FAMILY_MODE: shared`. In `split` mode the iOS shards use the `ios` family (`scripts/ci/fixture-family.mjs`), with their own accounts and lease names. Check whether a split run has ever passed. Switching `MOBILE_E2E_FIXTURE_FAMILIES` is the owner's decision, after a dispatched split run is green.
8. **The other agents.** Integrate Antigravity's classification of the iOS `learner-lesson-complete` failure (R4) and, if it goes to Devin, Devin's fix. Check that each fix has a test that fails on the base.
9. **Records.** Update `lead-status.md` (the pull request, the merge, the next staging run). Once F10 and F16 are on `main`, mark them so in `aivo-focus/BRIEF.md` and in `evidence/aivo-focus/ci.md` (FC-7, FC-13).

## Rules

- Do not re-run run 1298.
- No gate is weakened: no journey removed or skipped, no floor lowered, no wait lengthened (the 1,200-second lease wait and the 2,700-second supersede wait stay), no retry added.
- The release pull request carries only the five commits and what item 2 forces.
- The D0, D15, D16 and D17 orders in `lead-status.md` continue after this. Do not take an agent off a release blocker without the owner's word.

## When you report

Say what you did, what you ran and saw, and what is not proven. Give the pull request link, the test results with counts, and the state of each item above.
