# Mobile E2E shard fixes: team split and agent prompts

Source plan: `docs/agent-handoff/mobile-e2e-shard-fixes/plan.md` (same branch).
Integration branch: `claude/loving-cori-h6zaiy` in `artpromedia/aivo_learning`.
Base commit for every agent: `main` @ `195069a37ec1934a574f7953c2ea06310e38470e` (or `origin/main` at start time; record the SHA you used).

## Team split

| Agent | Role | Bugs | Branch |
|---|---|---|---|
| Claude Code | Lead and integrator | Step 1 diagnosis, Bug 1, integration, final PR | `claude/loving-cori-h6zaiy` |
| Devin | Backend + fixture | Bug 2 (canonical IEP fixture, controller, 403 copy) | `devin/mobile-e2e-bug2-iep-canonical` |
| Codex | CI planner and gate logic | Bug 5 (iOS shard cap, gate waits for live readers) | `codex/mobile-e2e-bug5-ios-gate` |
| Antigravity | Mobile client + device verification | Bug 3 (web handoff) and Bug 4 (iOS scroll settle) | `antigravity/mobile-e2e-bug3-bug4-handoff-scroll` |

Why this split: Bug 2 crosses four services and the fixture controller, which suits a long-running backend agent. Bug 5 is self-contained Node logic with unit tests. Bugs 3 and 4 both need a real emulator or simulator, which only a local IDE agent has. Bug 1 depends on staging logs and an owner decision, so the lead keeps it.

## File ownership

Edit only the files you own. If you need a change outside your list, describe it in your handoff note instead of making it.

| Area | Owner |
|---|---|
| `services/learning-svc/**`, `packages/lesson-shell/**`, `apps/web/src/lib/lesson-shell/**`, `scripts/e2e/staging-fixture-health.mjs`, the `--only` alias list and lesson servability check in `apps/mobile/scripts/e2e-exclusive-gate.mjs`, `scripts/evals/**`, prepare-tracer region of `scripts/ops/staging-fixture-controller.mts` (about lines 320-1045) and the journey manifest writer | Claude Code |
| `services/iep-svc/**`, `services/family-svc/src/routes/test-helpers.ts`, `e2e/fixtures/required-state.yaml`, `e2e/fixtures/schema.ts`, `scripts/ops/staging-fixture-controller-core.mts`, fixtures API + IEP postcondition in `scripts/ops/staging-fixture-controller.mts`, `scripts/__tests__/staging-fixture-controller.test.mjs`, `apps/mobile/scripts/e2e-journey-groups.mjs` (only the `learner.alpha.iep` rename), `apps/mobile/.maestro/flows/iep-lifecycle.yaml`, `apps/mobile/src/screens/IepCreate.tsx`, `apps/mobile/src/lib/iepCanonicalAuthoring.ts`, `apps/web/messages/*.json`, `apps/web/src/app/api/iep/authorable-learners/route.ts`, related tests | Devin |
| `apps/mobile/scripts/e2e-plan.mjs`, `apps/mobile/scripts/run-maestro-flows.mjs`, their tests, `apps/mobile/src/__tests__/e2e-exclusive-gate.test.ts`, structural changes to `.github/workflows/mobile-e2e.yml` (plan job, `ios-e2e` strategy, timeouts, reader-release step) | Codex |
| `apps/mobile/src/screens/{TeacherSyllabus,WebHandoff,TeacherWeekly}.tsx`, `apps/mobile/src/__tests__/screens/mobile-staff-caregiver/{TeacherSyllabus,TeacherSyllabusReview,WebHandoff,TeacherWeekly}.test.tsx`, `apps/mobile/.maestro/flows/teacher-curriculum-web-handoff.yaml`, `apps/mobile/.maestro/flows/language-family-*.yaml` and other adult Settings flows that use `centerElement` | Antigravity |

Shared hotspots that the lead resolves at integration:
- `.github/workflows/mobile-e2e.yml`: Codex makes structural edits. Devin adds only the `MAESTRO_IEP_LEARNER_ID` export line(s). Antigravity adds only the `EXPO_PUBLIC_WEB_ORIGIN` build env line(s). Keep hunks minimal and list them in the handoff note.
- `scripts/ops/staging-fixture-controller.mts`: Claude Code (prepare tracer, manifest) and Devin (fixtures API, IEP postcondition) edit different regions.
- `apps/mobile/scripts/e2e-exclusive-gate.mjs`: Claude Code changes only the preflight alias list and adds the lesson servability check. Codex may change the acquire/wait logic. Both list their hunks.

## Corrections to the plan found during review

These are already folded into the prompts below.

1. **Branch pushes do not trigger Mobile E2E.** `mobile-e2e.yml` runs on `pull_request` to `main` and `workflow_dispatch` only. Agents can push their branches safely. Opening a PR or dispatching a workflow would take fixture leases, so only the lead does that, once.
2. **The `learner.alpha.iep` rename has three more references than Bug 2 lists:** `apps/mobile/scripts/e2e-journey-groups.mjs:137` (`mutates`, which the planner uses to place the flow in an exclusive segment), `e2e/fixtures/required-state.yaml:304`, and `scripts/__tests__/staging-fixture-controller.test.mjs:3838` (plus the comment at 5153).
3. **`/api/iep/authorable-learners` is a Next.js route** at `apps/web/src/app/api/iep/authorable-learners/route.ts`, not an iep-svc route. The web staff chooser `apps/web/src/components/staff-iep/author/StaffIepChooser.tsx` uses it too, so web tests must run after the change.
4. **The Bug 3 E2E cannot prove the bounce-back is fixed.** With `EXPO_PUBLIC_WEB_ORIGIN=https://web.aivo-handoff.test` there is no apex-to-app redirect and no verified app link in play. The flow proves the exact URL left the app; it does not prove a real teacher stays on the web. A one-time manual check against the real origin on an emulator with the verified app link is needed. Whether a Custom Tab keeps a redirect to the calling app's own verified link inside the tab must be observed, not assumed.
5. **Bug 5 cap:** the `ios-e2e` matrix (about line 3593) has no `max-parallel` today. The cap must subtract every macOS job that can overlap (`small-iphone`, `ipad`, and `ios-turn` if it overlaps), and the longer gate wait must still fit under the job's `timeout-minutes`.
6. **Bug 1 branch 2 is confirmed shared code.** Mobile `tsconfig.json` maps `@/*` to `apps/web/src/*`, and `apps/mobile/src/screens/TutorStage.tsx:32` imports `useLearnerStageSession` at runtime. A change there affects web and mobile together.
7. **Staging log access is not confirmed for any agent.** If the lead cannot read staging logs, the owner runs the Step 1 query. The branch-independent parts of Bug 1 can start meanwhile.
8. **Device lanes (added after the first review):** small-phone-api30, tablet-api36 and small-iphone all failed only on `learner-lesson-complete`, which is Bug 1. Their exclusive-gate preflight is hard-coded to `--only parent.primary` (`apps/mobile/scripts/e2e-exclusive-gate.mjs:70`), so it reported READY without checking `learner.alpha` or the lesson verdict. Bug 1's servability check has to run there too. Details and log windows are in the update section of plan.md.
9. Line numbers drift slightly (the gate-wait formula is at `e2e-plan.mjs:576`, `GATE_SKEW_SECONDS` at 453). All 29 files the plan names exist at `195069a3`.

## Rules every agent follows

This block is already included at the top of each team-agent prompt below.

```
TEAM RULES (non-negotiable)
- Repo: artpromedia/aivo_learning. Push to the SAME repo, never a fork; the integrator can only read branches in this repo.
- Branch from origin/main (expected 195069a37ec1934a574f7953c2ea06310e38470e). Record the base SHA you used. Do not rebase or force-push after your first push.
- Do NOT open a pull request. Do NOT merge into main. Do NOT run `gh workflow run` or dispatch Mobile E2E, Build & Publish, or Deploy — Staging. Fixture leases on staging are exclusive and the lead triggers the single run.
- Do NOT call staging fixture routes, purge caches, or change Vault/Helm values on staging. Read-only log queries are fine only if your prompt asks for them.
- Fix product and fixture state. Never relax a Maestro or jest assertion so it accepts a refusal or blocked screen (`lesson-root-error-recoverable`, IEP "That wasn't saved", the app instead of the browser). Never skip, disable or quarantine a test.
- apps/mobile is outside the pnpm workspace: run its jest and tsc from inside apps/mobile (`cd apps/mobile && npx tsc --noEmit && npx jest <files>`).
- Edit only the files your prompt assigns. For anything else, write the request in your handoff note.
- Report test results as they ran. If something was not run or failed, say so with the output.
- Finish with a handoff note committed at docs/agent-handoff/mobile-e2e-shard-fixes/handoff-<agent>.md containing:
  1. Base SHA and head SHA.
  2. Files changed, one line each on why.
  3. Exact commands run and their results (pass/fail counts, relevant output).
  4. What was not verified and why.
  5. Hunks you made in shared files (mobile-e2e.yml, staging-fixture-controller.mts), quoted.
  6. Requests for other agents or the lead, and open questions.
- Push with `git push -u origin <your-branch>` and reply with the branch name and head SHA.
```

---

## Prompt 1: Claude Code (lead and integrator)

```
You are the lead and integration agent for the Mobile E2E shard fixes in artpromedia/aivo_learning. Your branch is claude/loving-cori-h6zaiy. Read docs/agent-handoff/mobile-e2e-shard-fixes/plan.md and prompts.md on that branch first; prompts.md lists file ownership, the review corrections, and the team rules, which also bind you.

Three other agents work in parallel and push to branches in this repo:
- devin/mobile-e2e-bug2-iep-canonical (Bug 2)
- codex/mobile-e2e-bug5-ios-gate (Bug 5)
- antigravity/mobile-e2e-bug3-bug4-handoff-scroll (Bugs 3 and 4)
Each leaves docs/agent-handoff/mobile-e2e-shard-fixes/handoff-<agent>.md.

Your own work:

A. Step 1 diagnosis (before Bug 1 code).
   - If you can read staging learning-svc logs, pull `redteam_review_refused` / `lesson_gate_failed` for learner 5e4b6fd1-b51d-4462-b2c3-ac5f97964142 on 2026-12-03 in these mobile windows: 18:41-18:46Z and 18:58-19:03Z (Android shard 2), about 19:40-19:46Z (iOS shard 2), 20:50-20:54Z (small-phone-api30), 20:57-21:02Z (tablet-api36), 21:03-21:09Z (small-iphone), plus the ipad lane once it finishes. Compare with the 17:4xZ web Focus prepare for the same learner. If all mobile prepares share one digest and one reason, that settles the branch. Record failedGates, verdictSource, reviewFailureReasons, lessonDigestPrefix, contentSource, fallbacksTried for each.
   - Also pull the iep-svc denial line (denialCode) for teacher.primary on learner 5e4b6fd1 around 18:5xZ and send it to Devin's handoff thread via the user.
   - If you cannot reach staging logs, stop and ask the user to run the query; give them the exact filter. Do not guess the branch.
   - Ask the user for the owner decision: should lesson flows run on generated EduCore lessons (bridge tenant or llm_required) instead of authored templates? Record the answer in your handoff.

B. Bug 1, branch-independent part (start now, in parallel with A):
   - Preflight servability check: in scripts/e2e/staging-fixture-health.mjs or the controller's lesson postcondition, issue the same prepare the mobile stage issues for learner.alpha + nova. Find the mobile request shape from apps/mobile/src/screens/TutorStage.tsx and apps/web/src/lib/lesson-shell/useLearnerStageSession.ts (mobile imports it at runtime through the @/* alias). Reuse the sanitized prepare tracer in scripts/ops/staging-fixture-controller.mts (about lines 320-1045). Fail seed-preflight with the gate codes when the verdict is not `passed`.
   - Run the same check in the exclusive-gate preflight before any segment that takes learner.alpha.progress (the learner-work group). Today apps/mobile/scripts/e2e-exclusive-gate.mjs:70 passes `--only parent.primary`, so the device lanes reported READY and then spent 3-6 minutes each on a refused lesson. A verdict can change between seed time and segment time, so the seed-time check alone is not enough.
   - Write the prepare trace (codes only, no content, no PII) into the journey fixture manifest so each shard artifact shows failedGates and reviewFailureReasons.
   - Tests for both.

C. Bug 1, branch-specific part, once A answers:
   - Branch 1 (different digest on mobile): revise the template in packages/lesson-shell/src/templates/nova-band.ts the way #538 revised nova.coordinate-plane.v1, and run the offline review dimensions in scripts/evals/review-agent-calibration.ts.
   - Branch 2 (learner-specific gate): align the mobile prepare's learner context with web in apps/web/src/lib/lesson-shell/useLearnerStageSession.ts / useLessonSession.ts. This code is shared, so run web and mobile tests.
   - Branch 3 (stale cache): make the review cache key include the revised content so a revision always re-reviews; write the one-time staging purge as an ops script but do not run it; list it for the owner.
   - If the owner chooses generated lessons, stop and write up what the bridge list or llm_required checklist needs (docs/runbooks/generated-lesson-pilot.md, scripts/ci/check-learning-svc-lesson-mode.mjs); do not change Vault or Helm values yourself.

D. Integration (after all three team branches are pushed):
   1. `git fetch origin <branch>` for each team branch. Read each handoff note and diff before merging. Reject a branch back to its agent (through the user) if it edits files outside its ownership without a note, relaxes an assertion, or skips a test.
   2. Merge into claude/loving-cori-h6zaiy in this order: codex (CI infra), antigravity (client), devin (backend/fixture), then your own Bug 1 commits. Use `git merge --no-ff` so each agent's work stays traceable.
   3. Resolve the shared hotspots: .github/workflows/mobile-e2e.yml (Codex structure + Devin MAESTRO_IEP_LEARNER_ID + Antigravity EXPO_PUBLIC_WEB_ORIGIN) and scripts/ops/staging-fixture-controller.mts (your tracer region + Devin's fixtures API).
   4. Check cross-cutting consistency: the learner.iep_canonical.iep rename is in exactly one lease map and also in apps/mobile/scripts/e2e-journey-groups.mjs and e2e/fixtures/required-state.yaml; Codex's planner still places iep-lifecycle correctly with Devin's renamed `mutates`; the new message key exists in every apps/web/messages/*.json locale.
   5. Run the full local suite: iep-svc, learning-svc and family-svc vitest; scripts/__tests__ controller tests; web tests touching authorable-learners and lesson-shell; `cd apps/mobile && npx tsc --noEmit && npx jest <every touched test>`. Record results.
   6. Delete docs/agent-handoff/mobile-e2e-shard-fixes/ in a final commit unless the user wants it kept, and copy the essentials into the PR description.
   7. Before opening the PR run `gh api repos/artpromedia/aivo_learning/actions/workflows/mobile-e2e.yml/runs?status=in_progress` and the same for deploy-staging.yml. If either has runs in progress, wait. Ask the user before opening the single PR.
   8. After merge, Build & Publish then Deploy — Staging dispatches Mobile E2E. Watch to mobile-e2e-verdict and report each acceptance criterion from plan.md as met or not, with run links.

Do not dispatch workflows or open the PR without the user's go-ahead.
```

---

## Prompt 2: Devin (Bug 2, canonical IEP fixture)

```
TEAM RULES (non-negotiable)
- Repo: artpromedia/aivo_learning. Push to the SAME repo, never a fork; the integrator can only read branches in this repo.
- Branch from origin/main (expected 195069a37ec1934a574f7953c2ea06310e38470e). Record the base SHA you used. Do not rebase or force-push after your first push.
- Do NOT open a pull request. Do NOT merge into main. Do NOT run `gh workflow run` or dispatch Mobile E2E, Build & Publish, or Deploy — Staging. Fixture leases on staging are exclusive and the lead triggers the single run.
- Do NOT call staging fixture routes, purge caches, or change Vault/Helm values on staging. Read-only log queries are fine only if your prompt asks for them.
- Fix product and fixture state. Never relax a Maestro or jest assertion so it accepts a refusal or blocked screen (`lesson-root-error-recoverable`, IEP "That wasn't saved", the app instead of the browser). Never skip, disable or quarantine a test.
- apps/mobile is outside the pnpm workspace: run its jest and tsc from inside apps/mobile (`cd apps/mobile && npx tsc --noEmit && npx jest <files>`).
- Edit only the files your prompt assigns. For anything else, write the request in your handoff note.
- Report test results as they ran. If something was not run or failed, say so with the output.
- Finish with a handoff note committed at docs/agent-handoff/mobile-e2e-shard-fixes/handoff-<agent>.md containing:
  1. Base SHA and head SHA.
  2. Files changed, one line each on why.
  3. Exact commands run and their results (pass/fail counts, relevant output).
  4. What was not verified and why.
  5. Hunks you made in shared files (mobile-e2e.yml, staging-fixture-controller.mts), quoted.
  6. Requests for other agents or the lead, and open questions.
- Push with `git push -u origin <your-branch>` and reply with the branch name and head SHA.

Repo: artpromedia/aivo_learning. Your branch: devin/mobile-e2e-bug2-iep-canonical, created from origin/main. Agent name for the handoff file: devin.

Context: read docs/agent-handoff/mobile-e2e-shard-fixes/plan.md on branch claude/loving-cori-h6zaiy (`git fetch origin claude/loving-cori-h6zaiy` then `git show FETCH_HEAD:docs/agent-handoff/mobile-e2e-shard-fixes/plan.md`). Your task is "Bug 2 — iep-lifecycle broken by the canonical IEP cutover". Do not merge that branch into yours.

Problem in one paragraph: the mobile IEP wizard now writes to canonical IEP. iep-svc requires an active case_manager membership (action version.create) and returns 403 IEP_CAPABILITY_REQUIRED otherwise. The fixture never creates a plan head or case-manager membership, and learner.alpha is in the parent's tenant while teacher.primary is in another tenant, so teacher.primary can never be alpha's case manager. The app also shows "Check your connection" for that 403, which is false.

Do, in this order:
1. Verify before coding. Read services/iep-svc/src/routes/case-manager.ts (53-110), services/iep-svc/src/routes/drafts.ts (175-205), services/iep-svc/src/lib/iep-actions.ts (around 178 and 455-470), apps/mobile/src/lib/iepCanonicalAuthoring.ts (98-104), apps/mobile/src/screens/IepCreate.tsx (141-161), services/identity-svc/src/lib/fixture-auth.ts, services/family-svc/src/routes/test-helpers.ts (about 470-570, teacher-classroom), scripts/ops/staging-fixture-controller-core.mts (1471-1505 lease maps, ALIAS_ENV_BRIDGE, and 5852-5854), scripts/ops/staging-fixture-controller.mts (701-709 teacherClassroom). If any plan claim is wrong, write it in your handoff and adapt.
2. Fixture alias learner.iep_canonical (kind: learner) in e2e/fixtures/required-state.yaml and e2e/fixtures/schema.ts: a learner in teacher.primary's tenant, enrolled in "E2E Fixture School" with learners.schoolId set. Reuse the family-svc teacher-classroom fixture; extend it in test-helpers.ts only if it cannot create or enroll this learner.
3. iep-svc fixture route POST /api/fixtures/iep-case-manager { learnerId, teacherEmail }. Gate it like identity-svc fixture-auth: FIXTURE_AUTH_TOKEN, x-fixture-auth header, 404 to anonymous callers, never registered in production. In one transaction do what case-manager.ts does (plan head evidence_collecting, source human_entry, outbox IEP_PLAN_CREATED, reconcilePrePlanEvidence, active case_manager membership). Reuse case-manager.ts logic rather than copying it, if it can be factored without changing its behavior. Re-arm per run: archive or supersede the previous run's draft version so the wizard sees an empty draft (otherwise run 2 fails with existing_draft). Idempotent.
4. Controller: add api.fixtures.iepCaseManager following teacherClassroom. Move learner.alpha.iep out of REPEATABLE_LEASE_RESOURCES into REARMED_RESOURCES as learner.iep_canonical.iep. Rename every reference: scripts/ops/staging-fixture-controller-core.mts:1503, apps/mobile/scripts/e2e-journey-groups.mjs:137 (`mutates`, rename only, no other edits in that file), e2e/fixtures/required-state.yaml:304, scripts/__tests__/staging-fixture-controller.test.mjs:3838 and the comment near 5153. Export MAESTRO_IEP_LEARNER_ID through ALIAS_ENV_BRIDGE. Add a preflight postcondition: teacher.primary POST /api/iep-canonical/learners/<id>/draft returns 200 or 201 (fail on 403, 404, 409).
5. Flow apps/mobile/.maestro/flows/iep-lifecycle.yaml: replace ${MAESTRO_LEARNER_ID} with ${MAESTRO_IEP_LEARNER_ID} (lines 27 and 31). Keep every assertion. In .github/workflows/mobile-e2e.yml add only the MAESTRO_IEP_LEARNER_ID export next to the other MAESTRO_* fixture ids, for Android and iOS jobs and device lanes that run iep-lifecycle. Make no other change in that file; quote the hunks in your handoff.
6. Product fix: map 403 IEP_CAPABILITY_REQUIRED in iepCanonicalAuthoring.ts / IepCreate.tsx to a new refusal key iep.mobile.canonical.refusal.notCaseManager with copy "Only this learner's case manager can start their IEP draft. Ask your school's SPED lead to assign one." Add the key to every apps/web/messages/*.json locale (English text in non-English files is acceptable only if that is the repo's existing convention; check how other recent keys were added). In apps/web/src/app/api/iep/authorable-learners/route.ts, when the tenant is cut over to canonical IEP, return only learners the teacher can author (active case_manager). Check that apps/web/src/components/staff-iep/author/StaffIepChooser.tsx still behaves correctly.
7. Tests: iep-svc route test (404 without token, idempotent, re-arm empties the draft); mobile jest for the 403 mapping; controller guard test that every resource is in exactly one lease map; web test for authorable-learners filtering.
8. Run: iep-svc vitest, family-svc vitest if touched, scripts/__tests__/staging-fixture-controller.test.mjs, the web tests you touched, and `cd apps/mobile && npx tsc --noEmit && npx jest <touched tests>`.

Out of scope: learning-svc, lesson templates, e2e-plan.mjs, run-maestro-flows.mjs, handoff screens. Do not call the new route on staging.

Acceptance (verified later by the lead on staging): iep-lifecycle reaches iep-living-root on two consecutive runs and the preflight postcondition is green. Locally: all tests above pass.

Finish with docs/agent-handoff/mobile-e2e-shard-fixes/handoff-devin.md, push, and reply with branch and head SHA.
```

---

## Prompt 3: Codex (Bug 5, iOS shard cap and gate)

```
TEAM RULES (non-negotiable)
- Repo: artpromedia/aivo_learning. Push to the SAME repo, never a fork; the integrator can only read branches in this repo.
- Branch from origin/main (expected 195069a37ec1934a574f7953c2ea06310e38470e). Record the base SHA you used. Do not rebase or force-push after your first push.
- Do NOT open a pull request. Do NOT merge into main. Do NOT run `gh workflow run` or dispatch Mobile E2E, Build & Publish, or Deploy — Staging. Fixture leases on staging are exclusive and the lead triggers the single run.
- Do NOT call staging fixture routes, purge caches, or change Vault/Helm values on staging. Read-only log queries are fine only if your prompt asks for them.
- Fix product and fixture state. Never relax a Maestro or jest assertion so it accepts a refusal or blocked screen (`lesson-root-error-recoverable`, IEP "That wasn't saved", the app instead of the browser). Never skip, disable or quarantine a test.
- apps/mobile is outside the pnpm workspace: run its jest and tsc from inside apps/mobile (`cd apps/mobile && npx tsc --noEmit && npx jest <files>`).
- Edit only the files your prompt assigns. For anything else, write the request in your handoff note.
- Report test results as they ran. If something was not run or failed, say so with the output.
- Finish with a handoff note committed at docs/agent-handoff/mobile-e2e-shard-fixes/handoff-<agent>.md containing:
  1. Base SHA and head SHA.
  2. Files changed, one line each on why.
  3. Exact commands run and their results (pass/fail counts, relevant output).
  4. What was not verified and why.
  5. Hunks you made in shared files (mobile-e2e.yml, staging-fixture-controller.mts), quoted.
  6. Requests for other agents or the lead, and open questions.
- Push with `git push -u origin <your-branch>` and reply with the branch name and head SHA.

Repo: artpromedia/aivo_learning. Your branch: codex/mobile-e2e-bug5-ios-gate, created from origin/main. Agent name for the handoff file: codex.

Context: read docs/agent-handoff/mobile-e2e-shard-fixes/plan.md on branch claude/loving-cori-h6zaiy (`git fetch origin claude/loving-cori-h6zaiy` then `git show FETCH_HEAD:docs/agent-handoff/mobile-e2e-shard-fixes/plan.md`). Your task is "Bug 5 — iOS exclusive language segment never runs". Do not merge that branch into yours.

Problem in one paragraph: the planner launched 6 iOS shards but the repo has 5 concurrent macOS runners. iOS shard 4 queued for 24 minutes, took its reader lease on parent.language-preferences late, and was still reading when shard 2 reached its exclusive gate. apps/mobile/scripts/e2e-plan.mjs computes gateWaitSeconds (line 576, GATE_SKEW_SECONDS=600 at line 453) assuming all shards start together, and apps/mobile/scripts/run-maestro-flows.mjs (about 375-402) waits a fixed time and gives up, so 3 language flows never ran.

Do both fixes:
1. Runner cap. Add a planner input fed from a repo variable IOS_MAX_CONCURRENT_RUNNERS (default 5 when unset). Subtract every macOS job that can run at the same time as ios-e2e (read the workflow to find them: small-iphone, ipad, and ios-turn if it overlaps). Cap the iOS shard count to the result. In .github/workflows/mobile-e2e.yml set strategy.max-parallel on ios-e2e (matrix at about line 3593) to the same number, derived from the plan output, so plan and scheduler agree. Do not change Android sharding.
2. Gate waits for real readers. In run-maestro-flows.mjs gate acquire: when refusal is due to live readers of the SAME run (the lease API returns holder and expiry, e.g. ".../47167137880/1#ios-shard4 until 2026-12-03T22:18:55Z"), keep polling until they release or expire, bounded by the job's remaining budget minus the segment's own planned need, not by the planned gateWaitSeconds. Refusals caused by another run keep today's behavior. Make reader shards release parent.language-preferences as soon as their last flow ends (cleanup step), not at TTL. Update the e2e-plan job cap in mobile-e2e.yml (about line 1758, "derived from the same plan") and each affected job's timeout-minutes so the longer worst-case wait still fits.
3. If releasing a reader lease early needs a controller change in scripts/ops/, do not edit the controller: describe the exact API call you need in your handoff. If the existing release endpoint already supports it, call it from the workflow or run-maestro-flows.mjs.
4. Tests: extend apps/mobile/src/__tests__/e2e-exclusive-gate.test.ts and the e2e-plan tests with (a) the plan never exceeds the runner cap and max-parallel equals it, (b) a reader shard that starts late: the gate keeps waiting for a same-run reader until release or expiry, (c) a reader from another run still fails at the planned wait, (d) the gate never waits past the remaining budget.
5. Run `cd apps/mobile && npx tsc --noEmit && npx jest <touched tests>` and any node tests for e2e-plan.mjs. If actionlint is available, run it on mobile-e2e.yml.

Shared file rules: you own structural changes in mobile-e2e.yml. Devin adds a MAESTRO_IEP_LEARNER_ID export and Antigravity adds EXPO_PUBLIC_WEB_ORIGIN build env lines; do not add those yourself. In apps/mobile/scripts/e2e-exclusive-gate.mjs you may change acquire/wait behavior, but leave the `--only` alias list and any lesson servability check to Claude Code. Do not edit apps/mobile/scripts/e2e-journey-groups.mjs (Devin renames learner.alpha.iep there to learner.iep_canonical.iep; make sure your planner logic does not depend on that literal name).

Acceptance (verified later by the lead): in the next run every iOS shard starts within a minute of the others, or the gate waits for the late reader, and language-signin-reconciliation, language-settings-restart-later and language-settings-change run and pass.

Finish with docs/agent-handoff/mobile-e2e-shard-fixes/handoff-codex.md, push, and reply with branch and head SHA.
```

---

## Prompt 4: Antigravity (Bugs 3 and 4, mobile client and device checks)

```
TEAM RULES (non-negotiable)
- Repo: artpromedia/aivo_learning. Push to the SAME repo, never a fork; the integrator can only read branches in this repo.
- Branch from origin/main (expected 195069a37ec1934a574f7953c2ea06310e38470e). Record the base SHA you used. Do not rebase or force-push after your first push.
- Do NOT open a pull request. Do NOT merge into main. Do NOT run `gh workflow run` or dispatch Mobile E2E, Build & Publish, or Deploy — Staging. Fixture leases on staging are exclusive and the lead triggers the single run.
- Do NOT call staging fixture routes, purge caches, or change Vault/Helm values on staging. Read-only log queries are fine only if your prompt asks for them.
- Fix product and fixture state. Never relax a Maestro or jest assertion so it accepts a refusal or blocked screen (`lesson-root-error-recoverable`, IEP "That wasn't saved", the app instead of the browser). Never skip, disable or quarantine a test.
- apps/mobile is outside the pnpm workspace: run its jest and tsc from inside apps/mobile (`cd apps/mobile && npx tsc --noEmit && npx jest <files>`).
- Edit only the files your prompt assigns. For anything else, write the request in your handoff note.
- Report test results as they ran. If something was not run or failed, say so with the output.
- Finish with a handoff note committed at docs/agent-handoff/mobile-e2e-shard-fixes/handoff-<agent>.md containing:
  1. Base SHA and head SHA.
  2. Files changed, one line each on why.
  3. Exact commands run and their results (pass/fail counts, relevant output).
  4. What was not verified and why.
  5. Hunks you made in shared files (mobile-e2e.yml, staging-fixture-controller.mts), quoted.
  6. Requests for other agents or the lead, and open questions.
- Push with `git push -u origin <your-branch>` and reply with the branch name and head SHA.

Repo: artpromedia/aivo_learning. Your branch: antigravity/mobile-e2e-bug3-bug4-handoff-scroll, created from origin/main. Agent name for the handoff file: antigravity.

Context: read docs/agent-handoff/mobile-e2e-shard-fixes/plan.md on branch claude/loving-cori-h6zaiy (`git fetch origin claude/loving-cori-h6zaiy` then `git show FETCH_HEAD:docs/agent-handoff/mobile-e2e-shard-fixes/plan.md`). Your tasks are "Bug 3 — Teacher Open this draft on the web bounces back into the app" and "Bug 4 — language-family-parent scroll never settles on iOS". Do not merge that branch into yours. You run locally, so you are the only agent who can verify on an Android emulator and an iOS simulator; that verification is the main reason these bugs are yours.

Bug 3 (P1, real user bug):
1. In apps/mobile/src/screens/TeacherSyllabus.tsx (webOrigin at 742, Linking.openURL at 1362), WebHandoff.tsx (14, 164) and TeacherWeekly.tsx (29, 81): replace Linking.openURL with WebBrowser.openBrowserAsync from expo-web-browser (already a dependency; see WorkspaceHandoff.tsx and AccountSecurity.tsx for the existing usage). Keep the opening/opened/failed states, handoffPending, and AppState return handling. openBrowserAsync resolves when the tab closes, so set `opened` before awaiting, or do not await. Change the webOrigin() default to https://app.aivolearning.com so no apex-to-app redirect happens.
2. In .github/workflows/mobile-e2e.yml add only EXPO_PUBLIC_WEB_ORIGIN=https://web.aivo-handoff.test to the Android and iOS E2E build env. No other edits there; quote the hunks in your handoff.
3. Update the jest tests in apps/mobile/src/__tests__/screens/mobile-staff-caregiver/{TeacherSyllabus,TeacherSyllabusReview,WebHandoff,TeacherWeekly}.test.tsx: mock expo-web-browser and assert the exact URL, including versionId and handoff.
4. Build the app with EXPO_PUBLIC_WEB_ORIGIN=https://web.aivo-handoff.test, run teacher-curriculum-web-handoff.yaml on a local Android emulator, and look at what the Custom Tab actually shows (host, title, close control id). Only then rewrite the path assertion in apps/mobile/.maestro/flows/teacher-curriculum-web-handoff.yaml to something the Custom Tab really renders, e.g. `.*web.aivo-handoff.test.*` plus the Custom Tab close control. Prove the exact path and handoff= value another way (logcat in the flow's post-step, or the receipt id). Do not assert the app screen as a pass condition. Save screenshots of what you saw and reference them in the handoff.
5. The test host cannot reproduce the original bug (no redirect, no verified app link). Also do one manual check: install a build that uses the real origin (default webOrigin) with the app link for app.aivolearning.com pathPrefix /teacher verified, tap "Open this draft on the web", and record whether the teacher stays in the Custom Tab or is sent back into the app. Report the result honestly. If the app still takes over, stop and report it; do not switch to the alternative (dropping pathPrefix /teacher in apps/mobile/app.json) without the user's decision.

Bug 4 (P1, flow timing):
1. In apps/mobile/.maestro/flows/language-family-parent.yaml add waitToSettleTimeoutMs: 500 to the scrollUntilVisible for id family-language-action.
2. Keep centerElement: true only on Android (runFlow with when: platform: Android). On iOS run scrollUntilVisible without centering, then assertVisible and tap as before. Keep assertVisible "Set the family learning language" and every sheet/apply/back assertion.
3. Apply the same pattern to language-family-nonparent.yaml and any other adult Settings flow that scrolls past the Security card with centerElement (grep -l centerElement apps/mobile/.maestro/flows). Change only those where the iOS case applies, and list each in the handoff.
4. Run language-family-parent on an iOS simulator and an Android emulator. If you have no iOS simulator, say so; do not claim it passed.

Run `cd apps/mobile && npx tsc --noEmit && npx jest <touched tests>` before pushing.

Out of scope: backend services, fixture controller, e2e-plan.mjs, run-maestro-flows.mjs, IEP screens.

Acceptance: Bug 3, the flow sees the browser with the test host, the app is not foregrounded again, and the handoff receipt is recorded. Bug 4, the flow passes on both platforms.

Finish with docs/agent-handoff/mobile-e2e-shard-fixes/handoff-antigravity.md, push, and reply with branch and head SHA.
```
