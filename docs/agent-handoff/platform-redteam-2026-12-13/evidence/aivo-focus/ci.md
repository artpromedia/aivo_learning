# FC: why Aivo Focus keeps failing when code is pushed (CI audit, 2026-12-14)

Scope: every CI job, test and gate that exercises Focus, and their runs from 2026-12-10 to 2026-12-14 05:13 UTC.
Code read on the integration branch at f0d3a7ffc (workflow and Focus test files are identical at the later head d43c8baff). `main` is `ef4731fa9` (PR #601, merged 2026-12-14 03:51). Line numbers are for f0d3a7ffc unless a commit is named.
Method: GitHub REST only (`gh api`): 887 workflow runs created since 2026-12-10, the job list of every E2E run (64), the Focus-lane log of all 35 completed lane jobs, the `journey-evidence` logs of Deploy — Staging 1284 to 1297, failed CI and Mobile E2E job logs. Nothing was re-run, dispatched or changed. Artifacts were not downloaded.

## The answer in short

1. **The Focus lock is not what fails.** Every Focus failure after deploy since 2026-12-04 is the lesson the journeys need, not the lock. The five staging Focus journeys last ran on run 1295 (2026-12-12) and all five passed.
2. **Since run 1292 the only red item in `journey-evidence` is Focus.** Core 16/16, contract 5/5 and Clerk 21/21 pass. The fixture converge fails on `lesson.servable`, the five Focus journeys skip, and the fail-closed assert turns that red. So `certify` is skipped, no `staging-certified-<sha>` marker is minted, and Deploy — Production and the exact-release Mobile E2E run cannot start. That is the "Focus failure" the owner sees.
3. **Before merge, Focus is green but flaky.** The hermetic lane `ui-journeys (focus-strict-lock)` is inside the required `api-e2e` check. It passed on all 33 completed runs since 2026-12-10 18:27, but in 11 of the 33 a journey failed once and passed on Playwright's retry. Nothing about Focus has blocked a merge since 2026-12-10.
4. **F-3 of 2026-12-10 is fixed, F-2 is built but fails by name, F-1 is no longer seen.** The native locks are still compiled by no CI job, and no Maestro Focus flow runs anywhere.

## 1. Map: every CI job, test and gate that exercises Focus

Required for merge = one of the 10 live required contexts on `main` (read with `GET /rules/branches/main`: verify, release-gate, cross-platform-status, admin-svc-district-certification, migration-cycle, validate, api-e2e, security-gate, gitleaks, scan; same as `.github/rulesets/main-branch-protection.json`). Required for release = an evidence entry of `scripts/ci/candidate-evidence-policy.json` or a marker Deploy — Production checks.

| # | Gate | Where | Trigger | Required for | What it asserts | Status | Result since 2026-12-10 |
|---|---|---|---|---|---|---|---|
| M1 | `ui-journeys (focus-strict-lock)`, fanned into `api-e2e` | `.github/workflows/e2e.yml:461-463`, flag on for this lane only `:551-553`, fan-in `:615-640`; spec `e2e/tests/ui/focus-strict-lock.ui.spec.ts` | PR to main, push to main, nightly 05:47 UTC, dispatch (`e2e.yml:9-19`) | Merge (`api-e2e`) and release (policy `e2e-api-ui`, phases pre-mutation, post-rollout) | 7 real-browser journeys on the authored `nova` lesson, no model call: strict guard card, 409 `STRICT_LOCKED`, release request throttle, parent release plus reconcile, save-and-exit, same-tab supersede, two tabs | Built; flaky | 33 green, 2 failed (both on PR #573, 2026-12-10), 6 cancelled. 11 of 33 green runs needed a retry (table B) |
| M2 | Staging Focus journeys (5) in the fixture lane | `.github/workflows/deploy-staging.yml:848-873`; `e2e/tests/staging/focus-browser-strict-lock.spec.ts:519-568`; enrolled in `e2e/fixtures/staging-journeys.expected.json:40-44` | After Build & Publish Artifacts on `main` (`deploy-staging.yml:35-43`) | Release: `certify` needs `journey-evidence` (`:1297-1302`); production needs the marker (`deploy-production.yml:6-9`); policy `staging` lists `journey-evidence` | Strict lock on real staging: no save-and-exit, terminal 409, release request notified and throttled, parent Focus Center release, ordinary save-and-exit | Built; behind `AIVO_FEATURE_FOCUS_SESSIONS`, on in staging (`infra/k8s/web/overlays/staging/kustomization.yaml:139`), off in production (`infra/k8s/web/base/feature-flags-configmap.yaml:78`) | Failed or skipped in 7 of 8 completed runs; passed on 1295 (table A) |
| M3 | Converge aliases `lesson.servable` and `focus.entitlement` | `deploy-staging.yml:802-838` (`--only` at `:828`); `scripts/ops/staging-fixture-controller-core.mts:1543-1549` (floor 2), `:1630` (360 s), `:5068-5165` | Same run as M2 | Release (a failed converge fails the job, `:836-838`) | At least 2 reviewed lessons claimable by learner.alpha's next Nova start, after one lesson start and a 360 s wait; Focus entitlement granted | Built | `lesson.servable` failed on 1292, 1294, 1296 (both attempts), 1297; verified on 1288 (counting rule since fixed) and 1295. `focus.entitlement` verified every time |
| M4 | Fixture-lane assert (zero skips, floor 20) | `deploy-staging.yml:875-888`; `scripts/ci/assert-journeys-ran.mjs` | Same run | Release | Every enrolled fixture journey present and passed; a skip is red | Built | Red whenever M3 fails |
| M5 | Flag lockstep test | `scripts/ci/__tests__/staging-focus-flag-lockstep.test.mjs:131-231`; run in verify-static `ci.yml:870` and in the persona gate `adaptive-persona-release-gate.yml:296` | PR, push to main; release branches | Merge (`verify`) | Staging flag on while M2 is enrolled (`:144-162`), device-tier flags off, production off, persona gate default matches | Built | No failure found in any CI run |
| M6 | D8 release-scope test | `scripts/ci/__tests__/check-release-scope-lesson-lock.test.mjs:24-47`; `ci.yml:854` | PR, push to main | Merge (`verify`) | No active lesson-lock module config; no store profile with the switch | Built | No failure found |
| M7 | Scope-decision guard and checker | `scripts/release/__tests__/produce-launch-ledger-block.test.mjs:852`; `scripts/release/__tests__/check-focus-scope-decision.test.mjs:41`; run by `ci.yml:600` (verify-static) | PR, push to main | Merge (`verify`) | A committed `docs/release/focus-scope-decision.json` is complete and its `approvalRef` file is committed | Built (b2d7bc505) | Never failed: the record, approval and guard landed together in `4693c107f`, whose CI run 48865732866 passed |
| M8 | Read-back and certification-ledger tests | `ci.yml:878-879` | PR, push to main | Merge (`verify`) | Read-back is read-only and reports flags; the physical certification ledger fails closed | Built | No failure found |
| M9 | `audit:focus-truth` in the release gate | `ci.yml:2397-2417`; `scripts/run-all-audits.mjs:164` | PR, push to main | Merge (`release-gate`) | No Focus over-claims in copy and code | Built | PASS (for example job 149240636656, PR #573) |
| M10 | Web Focus unit and route tests (vitest) | `verify-web-test` shards in `ci.yml` | PR, push to main | Merge (`verify`) | Hook lifecycle, pagehide beacon in jsdom, leave and presence, supersede, guard card | Built | No Focus test failure found in failed shards 148794365761, 149138617296 |
| M11 | Mobile `validate`: unit tests (incl. `focus-native-control-bytes`) and "First-release scope audit (Focus exclusion)" | `.github/workflows/mobile.yml:139`, `:189-190`, `:245-247`; reached through `cross-platform-status` (`ci.yml:4019-4040`) | PR, push to main (path filter on push) | Merge | Focus stays out of the store build; no control bytes in native sources | Built | All completed Mobile runs green |
| M12 | Maestro `parent-focus-center` (tag `post-v1`) and `learner-lesson-lock` (tag `aivo-pad`) | `apps/mobile/.maestro/flows/parent-focus-center.yaml`; `apps/mobile/scripts/e2e-plan.mjs:55`, `:77`, `:96-97` | none | none | Parent mints a pairing code; Pad lock engages | Dead in CI: excluded from every lane on both platforms; no workflow builds `production-focus-future` (`apps/mobile/eas.json:54-66`) | Never ran |
| M13 | Native Focus code (iOS `modules/aivo-focus`, Android `modules/lesson-lock`) | `apps/mobile/plugins/withLessonLock.js:14-22`; the E2E APK is built without the switch (`mobile-e2e.yml:1816-1828`) | none | none | none | Not compiled by any CI job (2026-12-10 item L-4 not done) | none |
| M14 | Store scope check `check-release-scope.mjs --prebuild --require-native` | `.github/workflows/mobile-release.yml:408-420` | Dispatch | Release (store) | The submitted artifact has no Focus module, entitlement or copy | Built | Last run #20 on 2026-10-24 |
| M15 | Launch ledger `focus` block | `.github/workflows/launch-ledger-blocks.yml:15`, `:35` | Dispatch | Release (certificate input) | Writes `inclusive:false` from the committed decision | Built | Zero runs ever |
| M16 | Production certificate `focus.candidate-certification`; physical importer | `production-certificate.yml:66-67`, `:146-148`; `focus-physical-certification.yml` | After Deploy — Production; dispatch | Release | NOT_APPLICABLE only with a candidate-bound decision; otherwise physical evidence | Built | Certificate runs 25 to 28 (8771b9f1) HOLD 3/24 (log of job 150506398180); the Focus row not confirmed (artifact not read). Importer never run |
| M17 | Persona gate S16 `/focus` public state | `adaptive-persona-release-gate.yml:44-51`, `:166` | Push to `release/*` | Release persona gate | `/focus` shows available or unavailable as declared | Built | Last run 2026-11-29 |

## 2. Failure history

### A. Deploy — Staging (last 30 runs are 1269 to 1298; 1269 to 1282 are from the 2026-12-10 and 2026-12-13 reports, 1284 on read by me)

| Run (id) | Date | Commit | Job / step | Error line from the log | Class |
|---|---|---|---|---|---|
| 1284 (48209544550) | 12-09 | 968c6514 | journey-evidence / 14, 15 | `503 ... lesson_gate_failed failedGates=objective_drift verdict=passed(fresh_review)` after 26 and 29 `preparing` | Lesson gate |
| 1285 (48446152035) | 12-10 | 56e1bd38 | journey-evidence / 14, 15 | same, after 34 and 35 `preparing` | Lesson gate |
| 1286 (48542185869) | 12-10 | 05f14d46 | journey-evidence / 14, 15 | same, `driftFamilies=contract:decimals/lesson:fractions`, 39 and 21 `preparing` | Lesson gate |
| 1288 (48708540036) | 12-11 | 89efd6fb | journey-evidence / 14, 15 (and 18 Clerk) | Converge printed `✓ [reused] lesson.servable — 2 reviewed lesson(s) ready ... (floor 2)`, then: `lesson prerequisite, not the Focus lock: ... 503 ... lesson_generation_unavailable reason=schema_invalid`; retry: `lesson_gate_failed failedGates=objective_drift verdict=none(not_invoked) driftFamilies=contract:decimals/lesson:fractions role=target` | Lesson generation and lesson gate; fixture (the alias counted rows the start could not claim) |
| 1291 (48827833674) | 12-11 | 7cb1f5dc | verify-candidate-ci / 5 | CI for the branch SHA not accepted (the 2026-12-11 F-3 mismatch) | Not Focus |
| 1292 (48853854550) | 12-11 | af0b8e18 | journey-evidence / 13, 15 | `✗ [reset] lesson.servable — ... (objective ccss-math.4.MD.A.1) can claim 0 reviewed lesson(s), below the floor of 2 ... last refusal: lesson_generation_unavailable`; 5 Focus journeys skipped | Lesson generation (fixture convergence failed by name) |
| 1294 (48884033891) | 12-11 | 4693c107 | journey-evidence / 13, 15 | same as 1292 | Lesson generation |
| 1295 (48917717741) | 12-12 | 8771b9f1 | none | `✓ [reused] lesson.servable — 3 reviewed lesson(s) ... can claim`; all five Focus journeys passed | Pass |
| 1296 (49077710190), attempts 1 and 2 | 12-13 | 547ff0b7 | journey-evidence / 13, 15 | `... (objective ccss-math.4.NF.B.3d) can claim 0 ... (2 ready in the reserve, the rest for other cells) ... last refusal: lesson_generation_unavailable reason=ai_unreachable` | Lesson generation |
| 1297 (49121565376) | 12-13 | b0172b18 | journey-evidence / 13, 15 | `... 4.NF.B.3d can claim 0 ... last refusal: none (the lesson start served)`. The fill after it was refused by `deterministic_math` (lead-status, `docs/agent-handoff/platform-redteam-2026-12-13/lead-status.md:97-105`) | Lesson generation (reserve fill) |
| 1298 (49214606556) | 12-14 | ef4731fa (#601) | in progress at 05:13 UTC; `deploy-backend` still running | none | Not confirmed |

Earlier in the window of 30: the Focus spec failed in its setup on 1269, 1270, 1271, 1275, 1281 and 1282 (`docs/agent-handoff/aivo-focus-2026-12-10/README.md` failure table; `docs/agent-handoff/platform-redteam-2026-12-13/evidence/staging-deploy-2026-12-13.md`). Total: 14 of the last 29 completed runs lost the Focus journeys, every one to the lesson prerequisite, and none to a lock assertion.

The assert step then prints the five Focus titles twice and "skipped journeys name an unprovisioned prerequisite: provision it ... and re-run" (job 151122845935), although the first line names `lesson.servable`.

### B. E2E `ui-journeys (focus-strict-lock)` (pre-merge, required)

| Run | Date | Head | Failed journey | Error line | Class |
|---|---|---|---|---|---|
| 48571545740 | 12-10 | PR #573 67552f72 | 4, twice | `expect(locator).toBeVisible() ... focus-browser-session-row ... element(s) not found`; retry: `toHaveURL /\/learner\/stages/ ... Received "…/learner/stage/nova"` | Environment (cold dev compile); fixed by 813fdeb1b |
| 48603095886 | 12-10 | PR #573 2b0a90f0 | 7, twice; 1 flaky | `page.waitForResponse: Timeout 30000ms exceeded`; `expect(newerStart).toBeTruthy()` | Test bug (clock started before the trigger); fixed by 80b4f3164 |
| 11 green runs with a retry: 48608684996, 48654030449, 48669168012, 48844204975 (main), 48862431414 (main), 48865732817 (main), 48931407410, 48935457944, 49057691424, 49098838893, 49115876004 (main) | 12-10 to 12-13 | | 1 (all 11); 4 (once, 48862431414) | 7 runs: `Error: useBrowserFocusSession must POST a browser Focus start ... Received: null` (spec line 179); 4 runs: `Error: the stage's lesson-shell prepare went unanswered for 30000 ms` | Flaky (test bug, FC-3) |

Four of the eight `main` push runs that carry the lane needed the retry.

### C. CI, Mobile and Mobile E2E

- **CI.** I read every failed CI run since 2026-12-10 (48439375250, 48458206075, 48541996696, 48571545653, 48620380774, 48634184404, 48931407796, 49057691428, 49061737594). None failed on a Focus step. Causes were other flags in `flag-change-declared` (for example `AIVO_FEATURE_ADULT_EXPERIENCE_V2`), journey inventory, web shards, DB certification, the hosted-vendor window. `audit:focus-truth` passed in each release-gate log read.
- **Mobile (`mobile.yml`).** Every completed run green.
- **Mobile E2E (last 30, 1606 to 1635).** No Focus flow ran (M12). One Focus-related failure: **1630 (48935457847, PR #597)**, android shard 1 preflight: `[lease] learner.alpha.focus (exclusive) held by .../48925160766/1#ios-shard2 — waiting`, bounded wait expired. Class: fixture lease contention. Runs 1632 (49061737541) and 1634 (49063195683) failed seed-preflight on the same lesson pipeline as M3: `learner.alpha + nova: refused — HTTP 503 lesson_generation_unavailable; reason: ai_unreachable` (1632) and `reason: schema_invalid ... step:s5.activity.content` (1634), plus `roster.transient-bounded`. Mobile E2E is not a required merge check; its exact-release lane is required for production and is dispatched only by `certify` (`deploy-staging.yml:1580-1581`), so it has not run since 1628 (12-12).

## 3. Against the 2026-12-10 investigation and the 2026-12-11 follow-ups

| Item | What changed, and where | Status today |
|---|---|---|
| F-1 objective drift | 93a22edce (bridge and practice lessons state their own skill), 6e34d2ec7 / #568 (families named), 661f6d191 (contract families widened from the bound skill's own texts; generation checks the stated objective for every bound cell). Prompt version later bumped to `lesson-shell/2.5.0` on main (3923b3ed7) | No drift refusal since run 1288. Not closed: the rule is still lexical; L-1 items 2 (stamp the target objective) and 4 (feedback into the recovery attempt, `MAX_GENERATED_GATE_ATTEMPTS = 2` at `services/learning-svc/src/routes/lesson-shell.ts:2886`) were not done. Other refusals replaced it: `deterministic_math` (#600 bc78af82, #601 d2370ece), parser label caps (3923b3ed7) |
| F-2 no convergence for "this learner can open a lesson" | `lesson.servable` alias and depth read (fa23ba2c5, 411dc78da); counts only claimable rows (98a5be593, after run 1288 showed 2 unclaimable rows passing); refusal named (6eeff71e4, 30fc63dd4). On the integration branch only: the controller abandons its prepare (fbcd1abc6); `lesson.pinned_alpha` (e4a0a521c, 1e15fe32d) | Built and honest, but failing: 5 of the last 6 converges. `lesson.pinned_alpha` is selected by no workflow and hardcodes `expectObjectivePrefix: "ccss-math.4.NF."` (`staging-fixture-controller-core.mts:5192`); runs 1292 to 1295 planned `4.MD.A.1` |
| F-3 the lock can only be tested after deploy | Hermetic journeys 608964b3a; required lane 301bc95c4; warm-up 813fdeb1b; journey-7 clocks 80b4f3164. All on main since `89efd6fb7` | Fixed. Residue: journey 1 flaky (FC-3); the leave path has no browser test (FC-5) |
| F-5 native not compiled | D-5 removed the NUL byte (ea67ce7c6); control-byte test runs in `mobile.yml` | L-4 compile job not done (FC-6) |
| 12-11 F-1 scope decision | 8b79e09bb, 21aeab609, b2d7bc505 | Record and guard done. "Done when" not met: the ledger `focus` block was never produced (M15 has zero runs); the certificate's Focus row is not confirmed |
| 12-11 F-2 production read-back | c7be50a5d; runbook `docs/focus/production-readback-runbook.md` on main | Done (PASS) |
| 12-11 F-3 staging gate mismatch | 2447cdaaa (option A) on main | Policy changed; no `claude/**` certification run since, so the "done when" run is not confirmed |

**Is the Focus journey still failing today?** Yes, as of the last completed run (1297, 2026-12-13): the five journeys were skipped because `lesson.servable` could claim 0 reviewed lessons for `4.NF.B.3d`. Run 1298 on the PR #601 merge is the first test of that fix and had not reached `journey-evidence` at 05:13 UTC.

## 4. What blocks what, today

| Blocks | Focus items | Evidence |
|---|---|---|
| A push to a working branch | Nothing. No workflow starts on such a push | `docs/agent-handoff/platform-redteam-2026-12-13/lead-status.md:40` |
| A merge to `main` | Only if M1 fails on both attempts (`api-e2e`), or M5 to M11 fail. None has failed since 2026-12-10 18:27; M1 needs a retry about one run in three | Tables B and C |
| A release | M2 to M4 on every run since 1295. A red `journey-evidence` skips `certify`, so no marker, no Deploy — Production (`deploy-production.yml:6-9`), no exact-release Mobile E2E (`deploy-staging.yml:1580-1581`), so policy evidence `mobile-device-certification` is missing too. M15 never produced | Table A |
| Only after deploy | M2, M3, M4 (and M17 on release branches). These are the only Focus checks that touch staging, and they see a failure only after merge, build and a full deploy | `deploy-staging.yml:35-43` |

## 5. Findings

**FC-1 (P0) Every release is blocked by the Focus journeys' lesson prerequisite, not by the lock.**
What: since run 1292 the only failing item in `journey-evidence` is `lesson.servable`, and its only consumers are the five Focus journeys (`deploy-staging.yml:796-801`; floor sized for "the Focus lane opens two fresh lessons", `staging-fixture-controller-core.mts:1543-1549`). The lock passed on its last real run (1295).
Evidence: table A; jobs 150288203043, 150366172615, 150981462872, 150988017625, 151122845935.
Affects: every release; the owner, who sees Focus named on every red run.
Fix direction: keep `lesson.servable` selected and failing by name (it is a real learner risk), and give the Focus journeys their own reviewed, pinned lesson for learner.alpha's current cell, so the lock's evidence and the lesson pipeline's evidence are two separate red or green results. Nothing is skipped: the job stays red while `lesson.servable` fails.
Lane: Lead (workflow selection), Devin (pinned alias for any cell), Antigravity (spec reads the pinned alias).

**FC-2 (P1) The reserve cannot reach the floor because one rejected draft ends the fill.**
What: `ai_unreachable` is a terminal fill reason (`services/learning-svc/src/services/lesson-reserve.ts:155-162`), and a fill allows two refusals (`:154`). In 1296 the last refusal was `ai_unreachable`; in 1297 the start served and the one fill after it was refused. The reading that an ai-svc validation rejection reaches learning-svc as `ai_unreachable` is the lesson-journey lead's (`docs/agent-handoff/platform-redteam-2026-12-13/evidence/staging-deploy-2026-12-13.md:40-45`); not confirmed without service logs.
Affects: learners on generated-only tenants (empty reserve, slow next lesson); every release through FC-1.
Fix direction: a separate, retryable reason for a draft that ai-svc rejected; do not change the gate. Lane: Devin.

**FC-3 (P1) The required pre-merge Focus lane is flaky.**
What: 11 of 33 green runs needed Playwright's retry (`e2e/playwright.config.ts:64`), always journey 1. Cause in the test: `openFreshLesson` arms a 60 s wait for the Focus start before `goto` (`focus-strict-lock.ui.spec.ts:160-162`), so page load and the first prepare use the window. That first prepare goes through a learning-svc degrade before the local lesson answers (`:47-63`), and the prepare route is not in the warm-up (`:220-252`). 80b4f3164 fixed the same pattern for journey 7 only; journey 6 has it too (`:497`).
Affects: every pull request; a double failure blocks a merge.
Fix direction: start the bound when the lesson shell is visible, with the spec's own `firstResponse(...).within()` (`:84-100`); add the prepare route to the warm-up. No timeout raised. Lane: Antigravity.

**FC-4 (P1) Focus is out of scope for this release, yet its staging journeys remain a release requirement, and nothing records that choice.**
What: the decision record and approval cover production flags and the certificate cap only (`docs/release/focus-scope-decision.json`; `docs/release/focus-scope-approval-2026-12-11.md:22-37`). The journeys stay enrolled (`staging-journeys.expected.json:40-44`) and the lockstep test keeps the staging flag on while they do (`staging-focus-flag-lockstep.test.mjs:144-162`).
Affects: the owner and release planning. Fix direction: an owner decision (question 1); the recommended answer keeps the journeys and applies FC-1. Lane: Lead.

**FC-5 (P1) The leave path that makes the strict copy true has no browser evidence.**
What: strict copy now says the grown-up is told if the learner leaves (A-5). The `pagehide` beacon, `left` route and `focus_learner_left` notice are tested in jsdom and route tests only (`apps/web/src/lib/focus/useBrowserFocusSessionPagehide.test.tsx`, `apps/web/src/server/services/focus/__tests__/browser-session-leave.test.ts`). The hermetic lane only compiles the route (`focus-strict-lock.ui.spec.ts:245`); no staging journey closes a tab.
Affects: parents, if a beacon is dropped in a real browser and the promise is false. Fix direction: an eighth hermetic journey that closes the learner tab and asserts the parent row turns "Left the lesson" and one notice is queued. Lane: Antigravity.

**FC-6 (P1) No CI job compiles or drives native Focus.**
What: the Kotlin and Swift sources are never compiled (`withLessonLock.js:14-22`; M13); L-4 was not done. Both Maestro Focus flows are excluded from every lane (`e2e-plan.mjs:96-97`), and the comments saying they run against `production-focus-future` are untrue: no workflow builds that profile (`e2e-plan.mjs:51-54`, `parent-focus-center.yaml:21-22`).
Affects: iOS and Android Focus, whenever it returns to scope. Fix direction: a non-shipping compile job for both modules on changes under `apps/mobile/modules/**` and `apps/mobile/plugins/**`; correct the two comments. Lane: Lead (job), Antigravity (flows, comments).

**FC-7 (P1) Fixture lease contention on `learner.alpha.focus`.**
What: the mobile `learner-work` group leases `learner.alpha.focus` exclusively (`apps/mobile/scripts/e2e-journey-groups.mjs:191-195`); its only lock-tagged flow, `learner-lesson-lock`, runs in no lane. The web converge needs the same lease for `focus.entitlement`. Run 1630 failed on it; Deploy — Staging #1089 once lost certification to it (`deploy-staging.yml:542-549`). Whether another `learner-work` flow writes Focus state is not confirmed.
Fix direction: lease the Focus domain only when a Focus flow is selected, or give Focus its own fixture learner. Lane: Lead.
Status, 2026-12-14: it caused Deploy — Staging 1298 to fail, together with FC-13. Fixed on the integration branch in `43b5b257f`, and on `main` since 2026-12-14 as `74d11e4ef` (pull request #602); Deploy — Staging 1299 then passed. That commit states that the other nineteen `learner-work` flows reach no lock or Focus surface, and adds a test that fails if one does.

**FC-8 (P1) The launch ledger `focus` block was never produced.**
What: `launch-ledger-blocks.yml` has zero runs, so the certificate cannot record Focus as NOT_APPLICABLE from the committed decision (12-11 F-1 "done when"). Lane: Lead (operator dispatch, question 4).

**FC-9 (P2) The red summary points at Focus and advises a re-run.**
What: job 151122845935 lists ten Focus lines under one `lesson.servable` line and says "provision it ... and re-run", which contradicts the no-retry rule and the cause. Fix direction: when a skipped journey's prerequisite alias failed, name the alias and its refusal as the class. Lane: Lead.

**FC-10 (P2) A retry of the staging serial block opens more fresh lessons than the floor covers.**
What: `staging-fixture-chromium` inherits `retries: 1` (`playwright.config.ts:64`, `:226-234`); runs 1284 to 1288 show the setup opening a second fresh lesson on retry, while the floor of 2 assumes one setup plus the ordinary journey. Fix direction: count the retry in the floor, or have the retry reuse the first session. Lane: Antigravity.

**FC-11 (P2) Drift rule still lexical; two L-1 items open.**
Evidence: section 3, F-1 row. Fix direction: stamp the bound target objective on target-role lessons; pass the refusal into the recovery attempt. Lane: Devin.

**FC-12 (P2) The Focus lane's comment sits on the wrong matrix entry.**
`e2e.yml:453-460`: the Focus comment is above `marketing-gate3`. Lane: Lead.

**FC-13 (P0) A cancelled Mobile E2E run still starts its iOS shards.**
What: at `b0172b18a` the gates of `ios-turn`, `device-turn`, `ios-e2e`, `android-device-e2e` and `ios-device-e2e` begin with `always()` (`.github/workflows/mobile-e2e.yml:3516`, `:3552`, `:3621`, `:2792`, `:4681`). GitHub does not cancel a running job whose condition is still true, so a run cancelled by Deploy — Staging's `supersede-mobile-e2e` keeps going. In Deploy — Staging 1298, `ios-turn` of the cancelled run `49207841560` ended as success a minute after the cancel request, its five iOS shards started, and shard 2 held `learner.alpha.focus` and `learner.alpha.progress` past the web converge's 1,200-second wait (see `../aivo-focus.md`, "Run 1298").
Fix direction: gate device work on `!cancelled()`, which still runs a job after an earlier job failed; keep `always()` only on the jobs that take no lease and must report. Lane: Lead. Status: done on the integration branch in `35894415d`, pinned by `fixture-family.test.mjs`, and on `main` since 2026-12-14 as `e5fefc3c1` (pull request #602). Not yet seen on a cancelled run: Deploy — Staging 1299 cancelled none.

## 6. Smallest set of changes for reliable Focus evidence before merge, without weakening a gate

1. FC-3: fix journey 1's clock and warm the prepare route (one spec file). This removes the retry dependence of the required check.
2. FC-5: add the tab-close journey to the same lane, so every strict promise has pre-merge browser evidence.
3. FC-1: a pinned reviewed lesson alias for the learner's current cell, selected in the web converge; the staging Focus spec reads it instead of `lesson.servable`; `lesson.servable` stays selected and required. Focus evidence after deploy then fails only on the lock.
4. FC-7: stop leasing `learner.alpha.focus` in lanes that run no Focus flow.
5. FC-13: a cancelled Mobile E2E run starts no device work, so it cannot hold a lease the staging converge needs.
6. FC-6: a non-shipping native compile job.
Not recommended: removing the journeys, lowering the floor, longer waits, or re-running failed jobs.

## 7. What must stay

- Zero-skip, fail-closed asserts on every staging lane (`deploy-staging.yml:875-888`).
- The served-lesson gate at fill and at serve; `lesson.servable` failing by name with the refusal.
- The hermetic Focus lane inside `api-e2e`, with the flag on for that lane only (`e2e.yml:551-553`).
- The `lesson prerequisite, not the Focus lock:` prefix (`e2e/utils/focus-staging-prerequisites.ts:14`).
- The flag lockstep test, the scope-decision guard, the D8 manifest check, the Focus exclusion audit and the control-byte test.
- The lead's rule of not re-running a failed staging job to get green.

## 8. Questions for the owner

1. While Focus is out of scope, should the five staging Focus journeys stay required for staging certification? Recommended: yes, with FC-1.
2. Should a reserve that cannot hold 2 claimable lessons for one cell within 360 s block every release? It is a lesson-pipeline question, not a Focus one.
3. May the fixture controller pin one reviewed lesson for learner.alpha's current cell (any objective, not only 4.NF) for the Focus journeys? Each copy is reviewed; no gate is bypassed.
4. Who dispatches `launch-ledger-blocks.yml` with `block=focus`, and with `AIVO_FOCUS_EVIDENCE_JSON` empty?

## 9. Counts

By severity: P0 2, P1 7, P2 4 (13 findings). FC-13 was added on 2026-12-14 from Deploy — Staging 1298.
Map rows by status (17): built 15 (M1 to M11 and M14 to M17; of these M1 is flaky, M2 and M3 are behind a flag that is off in production, and M15 and the M16 importer have never run); dead code in CI 1 (M12); not compiled by any CI job 1 (M13); partial 0; missing 0.
