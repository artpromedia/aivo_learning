# Mobile E2E shard fixes: round 2 prompts (owner direction 2026-12-03)

Source plan: `docs/agent-handoff/mobile-e2e-shard-fixes/plan.md` (v2, on `claude/loving-cori-h6zaiy`). `plan-v1.md` and `prompts.md` are the first round.

## What changed since round 1

1. **Bug 1 is now a product change, not template work.** Lessons must be generated. Phase A (now to Dec 15) keeps `llm_test_bridge` on hosted models but removes the authored-template fallback behind a flag. Phase B (from Dec 15) moves staging to `llm_required` on self-hosted models. The Nova template branches in plan v1 are dropped.
2. **Two PRs instead of one, in a fixed order.** Backend changes must be live on staging before the mobile/web/CI PR's Mobile E2E run, because a PR lane tests against main's staging backend.
   - **PR 1, backend and fixtures:** learning-svc Phase A, generation fix, Helm, iep-svc fixture route, family-svc, fixture controller, `e2e/fixtures`, preflight, and the BFF fixture allowlist (the controller reaches iep-svc through it, so it must be deployed).
   - **PR 2, mobile, web and CI:** Bug 3, Bug 4, Bug 5, the IEP flow and env, mobile and web IEP copy, the IEP caseload narrowing, the exclusive-gate lesson check, web refusal tests.
   - **PR 3, Phase B prep:** separate, owner-gated, not on the path to green.
3. **All four device lanes failed only on `learner-lesson-complete`** (iPad: 21:15-21:25Z). No device-specific bug.

## Owner decisions (answers received 2026-12-03)

1. **Reserve depth is a product rule:** every learner always has generated lessons ready for 3 to 5 learning sessions (refill below 3, fill up to 5). This replaces Decision D5 (`RESERVE_TARGET_LESSONS = 3`, `RESERVE_MIN_LESSONS = 2`, `RESERVE_EXPIRY_DAYS = 7` in `services/learning-svc/src/services/lesson-reserve.ts:90-98`), which counts lessons per tutor, not sessions.
2. **Antigravity runs on the owner's Mac**, so the Android emulator and iOS simulator checks are required this round.
3. **Best practice for the remaining process calls.** The lead applies these:
   - The authored-fallback flag goes to staging in PR 1. Production gets its own small PR only after staging shows generated lessons passing and every active staging learner's reserve at 3 or more sessions, with no drop below that for at least 48 hours. This is a staged rollout, not a change to the owner's target.
   - PR 1's Mobile E2E PR lane runs to completion (no cancelling CI). PR 1 merges only after it finishes, so the post-deploy run does not stack on its fixture leases. Its failures on known bugs are listed in the PR as expected.
   - The generated-lesson promotion record is **not** waived. Phase B produces it (runbook section 4).
   - The second integration branch `claude/loving-cori-h6zaiy-pr2` is approved.
4. **Anthropic only** for Phase A. No OpenAI provider.

## Where each agent stands (from the round-1 handoffs)

| Agent | Branch, head | State | Open items |
|---|---|---|---|
| Devin | `devin/mobile-e2e-bug2-iep-canonical` @ `756d5cf1` | Bug 2 done in one branch, 272/272 controller tests, iep-svc/family-svc/web/mobile tests pass | Mixes PR 1 and PR 2 files; must be split. Never ran against staging. |
| Codex | `codex/mobile-e2e-bug5-ios-gate` @ `cd504724` | Bug 5 done, 161 + 397 node tests pass, actionlint clean | Recovery timeout mismatch (720 s vs 180 s) left to the lead. |
| Antigravity | `antigravity/mobile-e2e-bug3-bug4-handoff-scroll` @ `82d0fc94` | Bugs 3 and 4 coded, 47/47 owned jest tests pass | Ran in a Linux VM with no emulator or simulator, so no device check was done. 4 tests outside its ownership now fail. |
| Claude Code | `claude/loving-cori-h6zaiy` | Docs only | Step 0 diagnosis and all Bug 1 work not started. |

Mobile E2E is not a required check on `main` (required: `verify`, `release-gate`, `cross-platform-status`, `admin-svc-district-certification`, `migration-cycle`, `validate`, `api-e2e`, `security-gate`, `gitleaks`, `scan`). PR 1 can merge without a green Mobile E2E lane.

## Team rules, round 2

Included at the top of each team-agent prompt below.

```
TEAM RULES, ROUND 2 (non-negotiable)
- Repo: artpromedia/aivo_learning. Push to the SAME repo, never a fork.
- Do NOT open a pull request, merge into main, or run `gh workflow run` (Mobile E2E, Build & Publish, Deploy — Staging, content-certification). The lead opens PRs and triggers runs. Staging fixture leases are exclusive.
- Do NOT call staging fixture routes, purge caches, run evals against staging, or change Vault, Helm-deployed state or Kubernetes Secrets. Editing Helm values files in the repo is fine when your prompt asks for it.
- Never relax a Maestro, jest or node assertion so it accepts a refusal, a blocked screen, the typed "preparing" lesson state, or the app instead of the browser. Never skip, disable or quarantine a test. Updating a test to match intended new behavior is fine if it still asserts the exact outcome.
- PR 1 (backend) branches must not touch apps/mobile/**, apps/web/messages/** or .github/workflows/mobile-e2e.yml. apps/web/src/** only where your prompt says so.
- apps/mobile is outside the pnpm workspace: run its jest and tsc from inside apps/mobile. Use NODE_OPTIONS=--max-old-space-size=8192 for tsc if it runs out of memory.
- Report test results as they ran. Say plainly what you did not run or could not verify, and why.
- Finish with docs/agent-handoff/mobile-e2e-shard-fixes/handoff-<agent>-r2.md on each branch you push: base SHA, head SHA, files changed (one line each), commands and results, not verified, shared-file hunks quoted, requests and open questions.
- Push with `git push -u origin <branch>` and reply with each branch name and head SHA.
```

---

## Follow-up 1: Claude Code (lead and integrator)

```
Round 2 of the Mobile E2E shard fixes in artpromedia/aivo_learning. You are the lead and integrator. Read docs/agent-handoff/mobile-e2e-shard-fixes/plan.md (v2) and followups.md on claude/loving-cori-h6zaiy, then the round-1 handoffs on each team branch:
- devin/mobile-e2e-bug2-iep-canonical @ 756d5cf1 (handoff-devin.md)
- codex/mobile-e2e-bug5-ios-gate @ cd504724 (handoff-codex.md)
- antigravity/mobile-e2e-bug3-bug4-handoff-scroll @ 82d0fc94 (handoff-antigravity.md)
The team rules in followups.md bind you too, except that you open the PRs and trigger runs after asking the user.

The owner decided that lessons are always generated, never authored templates. Phase A (now to Dec 15): keep llm_test_bridge on hosted models and remove the authored fallback. Phase B (from Dec 15): llm_required on self-hosted models. Work ships as two PRs in order: PR 1 backend and fixtures, deployed to staging, then PR 2 mobile, web and CI.

A. Step 0 diagnosis (before Bug 1 code)
1. From staging learning-svc and ai-svc logs for learner 5e4b6fd1-b51d-4462-b2c3-ac5f97964142 on 2026-12-03, record contentSource, fallbackReason, failedGates, verdictSource, reviewFailureReasons, lessonDigestPrefix, and the ai-svc generation error (bridge refusal, consent, model admission limit, kill switch, timeout, schema or gate rejection) for each mobile lesson attempt:
   - 18:41-18:46Z and 18:58-19:03Z: Android shard 2
   - 19:40-19:46Z: iOS shard 2
   - 20:50-20:54Z: small-phone-api30
   - 20:57-21:02Z: tablet-api36
   - 21:03-21:09Z: small-iphone
   - 21:15-21:25Z: ipad
   Compare with the passing 17:4xZ web Focus prepare.
2. Confirm the inference in plan v2: the learner was on the bridge, generation failed, and learning-svc fell back to nova.coordinate-plane.v1. Read the Vault bridge list (AIVO_TEST_BRIDGE_TENANTS) if you can.
3. For Devin's work: check that teacher.primary's staging tenant has iepCanonicalCutover on, and get the iep-svc denialCode for teacher.primary on 5e4b6fd1 around 18:5xZ.
4. If you cannot reach staging logs or Vault, stop and give the user the exact queries. Do not guess the generation error.

B. Bug 1 Phase A code on claude/loving-cori-h6zaiy (goes into PR 1)
1. learning-svc: add AIVO_TEST_BRIDGE_AUTHORED_FALLBACK (default false). When false, a bridge tenant whose generation fails gets the learner's reserve of earlier generated lessons, then the typed 503 lesson_generation_unavailable, the same as llm_required. Never an authored template. Update the operator-facing strings in services/learning-svc/src/services/lesson-script-mode.ts (around lines 205-218 and 378-382) and the prepare path that applies "reserve, then authored". Unit tests for both flag values.
2. Helm: set the flag to false in staging values in PR 1. Production is a separate small PR after staging evidence (generated lessons passing, every active staging learner's reserve at 3 or more sessions, no drop below that for at least 48 hours). Production also runs llm_test_bridge (values-production-learning-svc.yaml:42-48), and its hosted window says "revert by 2026-12-16" to authored_only. Reverting to authored_only would serve authored templates, which the owner has ruled out. Raise this with the user before Dec 15 so production has a generated path after Dec 16.
3. Fix the generation error Step 0 found, so a prepare for learner.alpha + nova returns contentSource "generated" and passes the served-lesson gate. Anthropic is the only provider (owner decision); do not add OpenAI.
4. Reserve depth, a product rule for every learner: generated lessons ready for 3 to 5 learning sessions (refill when below 3, fill up to 5). This replaces Decision D5 in services/learning-svc/src/services/lesson-reserve.ts:90-98 (3 lessons per tutor, refill below 2, 7-day expiry), and lesson-studio-reserve.ts fills by upcoming school days.
   - First work out from the code how many lessons one learning session uses (one tutor or several, one lesson or more). If the code does not settle it, ask the user before changing numbers.
   - Express min and target in sessions. Keep fill per tutor where the schedule needs it.
   - Check the 7-day expiry: a learner with few sessions a week could have reserve lessons expire before they are used. Make expiry and refill keep the 3-session floor; say how.
   - Refill after each completed session and on the existing scheduled trigger, never under authored_only, never for an unentitled tutor (keep the rules in fillStudioReserve).
   - Add a reserve-depth metric or log per learner (in sessions) and an alert or health check when any active learner drops below 3. Unit tests for refill below 3, fill to 5, expiry and the paused state.
   - Update the operator docs and any spec that cites D5.
   - E2E: one full run uses about 10 lesson prepares on learner.alpha (Codex's round-2 handoff gives the exact count), more than a 5-session reserve may hold. Do not raise the product numbers for the fixture. Have the fixture controller top up learner.alpha's reserve before each lesson segment to cover that run's planned prepares, and fail preflight if it cannot.
5. Preflight: replace the lesson_tutor.content_qualified authored-pack check with a real prepare for learner.alpha + nova, the same request the mobile stage sends (TutorStage.tsx with useLearnerStageSession from apps/web/src/lib/lesson-shell). It must return contentSource "generated" and gate passed, otherwise fail seed-preflight with the codes. Put the trace (codes only) in the journey fixture manifest. Files: scripts/e2e/staging-fixture-health.mjs and scripts/ops/staging-fixture-controller.mts (tracer region around lines 320-1045). Devin's PR 1 branch edits other regions of the same controller files.

C. Integrate and ship PR 1
1. Merge devin/e2e-pr1-iep-backend (Devin creates it in round 2) into your branch with --no-ff. Check it touches no apps/mobile/**, apps/web/messages/** or mobile-e2e.yml, and only the BFF fixture-allowlist files under apps/web/src.
2. Check that main's current mobile code still works with the PR 1 controller. main's e2e-journey-groups.mjs still says learner.alpha.iep, so Devin keeps that resource valid until PR 2. Run the controller tests and apps/mobile's e2e-plan and e2e-journey-groups node tests against main's apps/mobile files.
3. Run learning-svc, iep-svc and family-svc tests; scripts/__tests__ controller tests; check-journey-manifest; the BFF allowlist web tests; check-learning-svc-lesson-mode.mjs and the rendered-Helm test.
4. Remove docs/agent-handoff/ from the PR 1 diff (keep the folder on a separate branch or ask the user).
5. Check `gh api "repos/artpromedia/aivo_learning/actions/workflows/mobile-e2e.yml/runs?status=in_progress"` and the same for deploy-staging.yml. Ask the user before opening PR 1. The BFF allowlist edit is under apps/web/src, so PR 1 starts a Mobile E2E PR lane. That lane runs against main's old backend and will fail on the known bugs; it is not a required check. Let it run to completion (owner decision: no cancelling CI). List its expected failures in the PR. Merge PR 1 only after it finishes, so the post-deploy run does not stack on its leases.
6. After merge: Build & Publish, then Deploy — Staging. Deploy dispatches Mobile E2E on main automatically, so do not start anything else while it runs. From that run, report whether preflight showed a generated, passed prepare, whether the lesson flows passed, and whether iep-svc pods carry IEP_TEST_MODE=1 and FIXTURE_AUTH_TOKEN. iep-lifecycle still fails on main until PR 2.

D. Integrate and ship PR 2 (only after PR 1 is live on staging)
1. Create claude/loving-cori-h6zaiy-pr2 from the new main (approved by the user).
2. Merge in this order with --no-ff: codex/mobile-e2e-bug5-ios-gate (plus any round-2 commits), antigravity/mobile-e2e-bug3-bug4-handoff-scroll (plus round 2), devin/e2e-pr2-iep-client.
3. Add your own change: the lesson servability check in apps/mobile/scripts/e2e-exclusive-gate.mjs before any segment that takes learner.alpha.progress. Codex already added retry and deadline logic to that file; keep it.
4. Resolve .github/workflows/mobile-e2e.yml: Codex's structure, Devin's MAESTRO_IEP_LEARNER_ID hunks, Antigravity's EXPO_PUBLIC_WEB_ORIGIN and logcat post-step.
5. Reconcile e2e/journeys/journey-manifest.yaml fixtureRevision and required-state.yaml so the revision is bumped once.
6. Run `cd apps/mobile && npx tsc --noEmit`, the jest suites every agent touched (including the 4 tests Antigravity fixes in round 2), the mobile node tests (e2e-plan, e2e-exclusive-gate, run-maestro-flows, e2e-flow-contracts, e2e-coverage, e2e-journey-groups), the web tests touched, and actionlint on mobile-e2e.yml.
7. Check for in-progress runs, ask the user, and open PR 2. Its PR lane is the acceptance run. If it passes, merge, deploy, and watch the dispatched run to mobile-e2e-verdict. Then, with the user's OK, dispatch one full run with all 4 device lanes (plan v2, device-lane follow-up 3).
8. Report each acceptance criterion in plan v2 as met or not, with run links.

E. Phase B and owner decisions
- Codex prepares PR 3 (re-seal automation, staging model-serving limits and kill switch, eval coverage) and a draft pin-flip branch. You run content-certification.yml only with the owner's go-ahead.
- Owner decisions already made: Anthropic only; the promotion record (scripts/release/generated-lesson-promotion.mjs) is not waived, so Phase B produces it; Phase B means self-hosted models, option (a) in plan v2. Record them in the PR descriptions.
- Production after Dec 16: raise with the user that the production hosted window's planned revert to authored_only conflicts with "never serve authored templates". Production needs Phase B evidence by then or an extended, owner-approved hosted window.
- Devin asked whether archived IEP fixture plans may pile up (one per run per platform). Accept that for now and note it as a follow-up.
```

---

## Follow-up 2: Devin (split Bug 2 for deploy order, add web IEP copy)

```
TEAM RULES, ROUND 2 (non-negotiable)
- Repo: artpromedia/aivo_learning. Push to the SAME repo, never a fork.
- Do NOT open a pull request, merge into main, or run `gh workflow run` (Mobile E2E, Build & Publish, Deploy — Staging, content-certification). The lead opens PRs and triggers runs. Staging fixture leases are exclusive.
- Do NOT call staging fixture routes, purge caches, run evals against staging, or change Vault, Helm-deployed state or Kubernetes Secrets. Editing Helm values files in the repo is fine when your prompt asks for it.
- Never relax a Maestro, jest or node assertion so it accepts a refusal, a blocked screen, the typed "preparing" lesson state, or the app instead of the browser. Never skip, disable or quarantine a test. Updating a test to match intended new behavior is fine if it still asserts the exact outcome.
- PR 1 (backend) branches must not touch apps/mobile/**, apps/web/messages/** or .github/workflows/mobile-e2e.yml. apps/web/src/** only where your prompt says so.
- apps/mobile is outside the pnpm workspace: run its jest and tsc from inside apps/mobile. Use NODE_OPTIONS=--max-old-space-size=8192 for tsc if it runs out of memory.
- Report test results as they ran. Say plainly what you did not run or could not verify, and why.
- Finish with docs/agent-handoff/mobile-e2e-shard-fixes/handoff-<agent>-r2.md on each branch you push: base SHA, head SHA, files changed (one line each), commands and results, not verified, shared-file hunks quoted, requests and open questions.
- Push with `git push -u origin <branch>` and reply with each branch name and head SHA.

Agent name for handoff files: devin.

Your round-1 branch devin/mobile-e2e-bug2-iep-canonical @ 756d5cf1 is accepted on substance. Leave it untouched as the reference. Read the updated plan first: `git fetch origin claude/loving-cori-h6zaiy && git show FETCH_HEAD:docs/agent-handoff/mobile-e2e-shard-fixes/plan.md`, especially "Deploy order" and the Bug 2 row of "Web app and backend impact".

Why the split: the owner wants backend changes merged and live on staging before the mobile/web/CI PR's Mobile E2E run, because a PR lane tests against main's staging backend. Your branch mixes both.

1. Create devin/e2e-pr1-iep-backend from origin/main. It contains:
   - services/iep-svc/** (fixture-auth, plan-head-bootstrap, case-manager refactor and caseload route, schemas, test-helpers, index, tests)
   - services/family-svc/src/routes/test-helpers.ts and its test
   - infra/helm/aivo-service/values-staging.yaml and values-production.yaml (IEP_TEST_MODE)
   - e2e/fixtures/** and e2e/journeys/journey-manifest.yaml
   - scripts/ops/staging-fixture-controller*.mts, scripts/__tests__/staging-fixture-controller.test.mjs, scripts/e2e/__tests__/adopt-fixture-manifest.test.mjs
   - apps/web/src/lib/services/bff-allowlist.ts, apps/web/src/app/api/bff/[svc]/[...path]/route.ts and apps/web/src/server/__tests__/bff-allowlist.test.ts. These are the only apps/web/src files allowed, because the controller reaches iep-svc through the BFF and that must be deployed.
   Rebuild the commits cleanly; do not cherry-pick commits that also carry client files.

2. Make PR 1 safe while main still has the old client code:
   - main's apps/mobile/scripts/e2e-journey-groups.mjs still has `mutates: ["learner.alpha.iep"]` until PR 2. Keep learner.alpha.iep valid in PR 1: leave it in REPEATABLE_LEASE_RESOURCES with a comment that PR 2 removes it, and add learner.iep_canonical.iep to REARMED_RESOURCES. Each resource stays in exactly one map, and the guard test must pass.
   - main's mobile-e2e.yml seed-preflight has a presence case list of MAESTRO_* vars. Check whether it accepts a new MAESTRO_IEP_LEARNER_ID output from the controller. If not, the PR 1 controller must not emit it until PR 2 adds the case; describe what you chose.
   - Check that the teacher draft-open postcondition fails only lanes that run iep-lifecycle, not seed-preflight for the whole run. If the teacher tenant is not cut over on staging, a run-wide failure would block every flow after PR 1 deploys. Show the code path in the handoff.
   - Run the controller tests, check-journey-manifest, and apps/mobile's node tests (e2e-plan, e2e-journey-groups, e2e-flow-contracts) with main's apps/mobile files and your PR 1 scripts together.

3. Create devin/e2e-pr2-iep-client from origin/main. It contains:
   - apps/mobile/.maestro/flows/iep-lifecycle.yaml
   - apps/mobile/scripts/e2e-journey-groups.mjs (the rename)
   - your .github/workflows/mobile-e2e.yml hunks
   - removal of the transitional learner.alpha.iep entry from the controller and its tests
   - apps/mobile IEP 403 mapping (iepCanonicalAuthoring.ts, IepCreate.tsx, IepImport.tsx, test)
   - apps/web/messages/*.json
   - apps/web/src/server/services/iep/canonical-caseload.ts, its test, and apps/web/src/app/api/iep/authorable-learners/route.ts (they call the caseload route PR 1 deploys)
   The lead rebases this onto main after PR 1 merges. Note in the handoff any file that only compiles or passes with PR 1 applied, and test it with PR 1 merged locally (do not push that merge).

4. New on the PR 2 branch, web IEP copy (same root bug as mobile). apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx (around line 202) maps only version_not_draft. Map these to their own next-intl messages in every apps/web/messages/*.json locale, following how you translated notCaseManager:
   - 404 no_plan_head, which tells the user a school admin or SPED lead must assign a case manager first
   - plan_in_force
   - draft_under_review
   - 403 not authorized (IEP_CAPABILITY_REQUIRED)
   Confirm the exact codes in services/iep-svc/src/routes/drafts.ts and iep-actions.ts before writing copy. Add component tests for each, and check StaffIepChooser.tsx still works with the narrowed authorable list.

5. Answers to your round-1 questions: no non-mobile consumer of learner.alpha.iep is expected. Archived fixture plans may pile up for now; do not build a cleanup verb, just note it in the handoff. The lead checks the staging cutover flag and the deployed IEP_TEST_MODE/FIXTURE_AUTH_TOKEN.

Run iep-svc and family-svc tests (the full suites this time, not only touched files, if the database setup allows; otherwise say which you ran), the web tests touched plus web tsc, `cd apps/mobile && npx tsc --noEmit && npx jest <touched tests>`, and the node tests above. Write handoff-devin-r2.md on both branches, push both, and reply with branch names and head SHAs.
```

---

## Follow-up 3: Codex (Bug 5 follow-ups, then Phase B prep)

```
TEAM RULES, ROUND 2 (non-negotiable)
- Repo: artpromedia/aivo_learning. Push to the SAME repo, never a fork.
- Do NOT open a pull request, merge into main, or run `gh workflow run` (Mobile E2E, Build & Publish, Deploy — Staging, content-certification). The lead opens PRs and triggers runs. Staging fixture leases are exclusive.
- Do NOT call staging fixture routes, purge caches, run evals against staging, or change Vault, Helm-deployed state or Kubernetes Secrets. Editing Helm values files in the repo is fine when your prompt asks for it.
- Never relax a Maestro, jest or node assertion so it accepts a refusal, a blocked screen, the typed "preparing" lesson state, or the app instead of the browser. Never skip, disable or quarantine a test. Updating a test to match intended new behavior is fine if it still asserts the exact outcome.
- PR 1 (backend) branches must not touch apps/mobile/**, apps/web/messages/** or .github/workflows/mobile-e2e.yml. apps/web/src/** only where your prompt says so.
- apps/mobile is outside the pnpm workspace: run its jest and tsc from inside apps/mobile. Use NODE_OPTIONS=--max-old-space-size=8192 for tsc if it runs out of memory.
- Report test results as they ran. Say plainly what you did not run or could not verify, and why.
- Finish with docs/agent-handoff/mobile-e2e-shard-fixes/handoff-<agent>-r2.md on each branch you push: base SHA, head SHA, files changed (one line each), commands and results, not verified, shared-file hunks quoted, requests and open questions.
- Push with `git push -u origin <branch>` and reply with each branch name and head SHA.

Agent name for handoff files: codex.

Your round-1 branch codex/mobile-e2e-bug5-ios-gate @ cd504724 is accepted for PR 2. Read the updated plan: `git fetch origin claude/loving-cori-h6zaiy && git show FETCH_HEAD:docs/agent-handoff/mobile-e2e-shard-fixes/plan.md`. Bug 1 now means generated lessons with no authored fallback (Phase A now, llm_required on self-hosted models from Dec 15).

Part 1, Bug 5 follow-ups, on codex/mobile-e2e-bug5-ios-gate (priority):
1. Reconcile the iOS recovery command timeout (720 s) with the planner's 180 s recovery estimate that the gate deadline reserves. Either size the reserve from the real timeout or document why 180 s is safe. Add a test.
2. Antigravity changed the three language segment flows (waitToSettleTimeoutMs on language-settings-change, language-settings-restart-later, language-signin-reconciliation). Merge origin/antigravity/mobile-e2e-bug3-bug4-handoff-scroll into a local scratch branch (do not push it) and rerun e2e-plan, e2e-exclusive-gate, run-maestro-flows, e2e-timing-baseline and e2e-flow-contracts. Report whether the timing baseline or segment budget needs a change; if so, make it on your branch.
3. For the lead's fixture top-up (the product reserve rule is 3 to 5 sessions per learner; a full run may need more on learner.alpha): count how many learner-lesson-complete and learner-lesson-complete-recovery executions a full run plans (Android shards, iOS shards, 4 device lanes, admitted retries), and the most that can run at the same time with your new device-turn ordering. Put the numbers in your handoff.
4. Leave the `--only` alias list and any lesson servability check in apps/mobile/scripts/e2e-exclusive-gate.mjs to the lead.

Part 2, Phase B prep, on a NEW branch codex/phase-b-llm-required-prep from origin/main (PR 3; separate from the green path, so it must not change staging behavior until the owner switches it on). Read docs/runbooks/generated-lesson-pilot.md sections 2-6 and 10, .github/workflows/content-certification.yml, build-artifacts.yml, deploy-staging.yml, reusable-helm-deploy.yml, scripts/ci/check-learning-svc-lesson-mode.mjs and services/learning-svc/tests/lesson-mode-rendered-helm.test.ts.
1. Per-digest re-seal automation: a step in the build or staging-deploy path that, for a new learning-svc image digest, runs the sealed lesson eval and updates the lesson-eval-scorecard Secret (key generated-lesson-scorecard.json) before the rollout. Gate it behind a repo variable that defaults off (for example LESSON_SCORECARD_RESEAL), so it does nothing in Phase A. Follow the existing deploy authentication; never print scorecard contents or secrets. If the step needs a credential the workflows do not have, stop and name it.
2. Staging model-serving values (commit separately, because merging changes staging at once). In infra/helm/aivo-service/values-staging-model-serving-svc.yaml, remove aivo-reasoner from AIVO_MODEL_KILL_SWITCH (line 90; leave aivo-educore unless the runbook says otherwise). Set AIVO_GATEWAY_MAX_PROMPT_TOKENS and AIVO_GATEWAY_MAX_OUTPUT_TOKENS so a 10.8 KB lesson prompt and 2,000 output tokens fit with margin. Check them against the validators in services/model-serving-svc/src/model_serving_svc/request_controls.py (including the context-limit check) and run the model-serving tests.
3. Eval coverage: add the goal-summary and concept-bundle cells for prompt lesson-shell/2.2.0 to the lesson eval set. Find the eval set definition first, and keep its existing format and review rules.
4. On another NEW branch, codex/phase-b-pin-flip (a draft for Dec 15; the lead will not merge it before then), make the one-PR flip: values-staging-learning-svc.yaml and values-staging.yaml line 85 to AIVO_LESSON_SCRIPT_MODE "llm_required", AIVO_FEATURE_GENERATED_LESSONS "true", lessonScorecard { enabled: true, secretName: lesson-eval-scorecard }. Update the staging assertion in lesson-mode-rendered-helm.test.ts. Run `node scripts/ci/check-learning-svc-lesson-mode.mjs`, `AIVO_REQUIRE_HELM_RENDER=1 pnpm --filter @aivo/learning-svc exec tsx --test tests/lesson-mode-rendered-helm.test.ts` and `pnpm release:adaptive-policy && pnpm release:adaptive-scope`. Pods will refuse to boot without a sealed scorecard for the image; that is intended, so do not weaken the gate.
5. Promotion record (not waived): from docs/runbooks/generated-lesson-pilot.md section 4 and scripts/release/generated-lesson-promotion.mjs, prepare what the record needs (candidate environment, journey receipts) and add it to the pin-flip branch's checklist. Do not create environments or run deploys; list what the lead must run.
6. Capacity: the owner requires every learner to keep generated lessons ready for 3 to 5 learning sessions. Estimate the steady-state generation load this puts on the self-hosted chain (refills per learner per day times active staging learners) and check the gateway limits and replica counts in the staging model-serving values can carry it. Report the numbers; change values only in the item 2 commit.
7. In the handoff, give the lead the exact content-certification.yml dispatch and `pnpm lesson:eval:verify` commands for a given digest, and list what still needs owner or reviewer sign-off (security, legal, educational, release; promotion record waiver).

Write handoff-codex-r2.md on each branch you push and reply with branch names and head SHAs.
```

---

## Follow-up 4: Antigravity (finish Bugs 3 and 4, device checks, lesson refusal UX)

```
TEAM RULES, ROUND 2 (non-negotiable)
- Repo: artpromedia/aivo_learning. Push to the SAME repo, never a fork.
- Do NOT open a pull request, merge into main, or run `gh workflow run` (Mobile E2E, Build & Publish, Deploy — Staging, content-certification). The lead opens PRs and triggers runs. Staging fixture leases are exclusive.
- Do NOT call staging fixture routes, purge caches, run evals against staging, or change Vault, Helm-deployed state or Kubernetes Secrets. Editing Helm values files in the repo is fine when your prompt asks for it.
- Never relax a Maestro, jest or node assertion so it accepts a refusal, a blocked screen, the typed "preparing" lesson state, or the app instead of the browser. Never skip, disable or quarantine a test. Updating a test to match intended new behavior is fine if it still asserts the exact outcome.
- PR 1 (backend) branches must not touch apps/mobile/**, apps/web/messages/** or .github/workflows/mobile-e2e.yml. apps/web/src/** only where your prompt says so.
- apps/mobile is outside the pnpm workspace: run its jest and tsc from inside apps/mobile. Use NODE_OPTIONS=--max-old-space-size=8192 for tsc if it runs out of memory.
- Report test results as they ran. Say plainly what you did not run or could not verify, and why.
- Finish with docs/agent-handoff/mobile-e2e-shard-fixes/handoff-<agent>-r2.md on each branch you push: base SHA, head SHA, files changed (one line each), commands and results, not verified, shared-file hunks quoted, requests and open questions.
- Push with `git push -u origin <branch>` and reply with each branch name and head SHA.

Agent name for handoff files: antigravity.

Your round-1 branch antigravity/mobile-e2e-bug3-bug4-handoff-scroll @ 82d0fc94 is accepted for PR 2. Keep working on it. Read the updated plan: `git fetch origin claude/loving-cori-h6zaiy && git show FETCH_HEAD:docs/agent-handoff/mobile-e2e-shard-fixes/plan.md`, especially Bug 3 and Bug 1 in "Web app and backend impact".

You now run on the owner's Mac, so Part 2 (device checks) is required this round. Round 1 ran in a Linux VM with no emulator, which is why those checks are open. Before starting, confirm and list the versions of: Xcode with an iOS simulator runtime, an Android emulator with a Google Play system image (it needs Chrome for Custom Tabs), Maestro 2.8.0 (scripts/ci/install-maestro-cli.sh), and the build toolchain apps/mobile uses. If one is missing, install it or tell the user exactly what to install; do not skip the check.

Part 1, code on your branch:
1. Four tests outside your round-1 list now fail because of your change. They are yours now. Update each to the new behavior without weakening it; each must still assert the exact URL (origin https://app.aivolearning.com, path, query, handoff id):
   - apps/mobile/src/__tests__/teacher-weekly-caregiver-tasks.test.ts:39
   - apps/mobile/src/__tests__/curriculum-editor-writes.test.ts:141
   - apps/mobile/src/__tests__/components/d4-intent-runtime.test.tsx:180-215
   - apps/mobile/src/__tests__/screens/support-recovery.test.tsx:105-149, including the duplicate-launch test, which should now hold api.createWebHandoff pending as you described.
2. Handle the case where getCustomTabsSupportingBrowsersAsync() returns no browser or throws. The teacher must still reach the web without being handed back to the app, or see the failed state with a next action. Never fail silently. Add tests.
3. iOS: apps/web/src/app/.well-known/app-links.ts also claims /teacher for iOS universal links. Check in expo-web-browser's iOS code or Apple's documented SFSafariViewController behavior whether a universal link opened in the in-app browser can hand back to the app, and state the source. Do not change app-links.ts or app.json; the team keeps option 1.
4. Logcat post-step (Android) to prove the exact path and handoff= value. In .github/workflows/mobile-e2e.yml the Android shard's run step ends with `adb logcat -d > "$RUNNER_TEMP/logcat.txt"` (line 2242). Add a separate step after it that runs only when teacher-curriculum-web-handoff was in the shard and checks that logcat.txt contains https://web.aivo-handoff.test/teacher/syllabus?versionId=${MAESTRO_CURRICULUM_HANDOFF_VERSION_ID}&handoff=<uuid> (the variable is exported at line 690). Make sure the variable is available in that job. Keep the hunk minimal and quote it in the handoff; the lead merges it with Codex's workflow changes.
5. Lesson refusal UX (Bug 1 Phase A makes this the normal outage path on web and mobile). Add a web test where prepare returns 503 lesson_generation_unavailable: retryable shows retry, non-retryable shows back, and a template is never rendered. Add the matching mobile test for TutorStage.tsx (refusal branch around lines 822-849). Check that the "back" state has a designed next action (the owner's no-dead-ends rule). If it does not, make the smallest UI change in the stage components or TutorStage's refusal branch. Do not edit apps/web/src/lib/lesson-shell/useLessonSession.ts or useLearnerStageSession.ts; the lead owns them. List any hook change you need.
6. Optional, only if it is small: the "We could not check focus" chip on the lesson header should show a neutral state, not an error, when device-tier Focus is off (staging has it off by design). Check mobile and the web lesson header. Otherwise write findings only.

Part 2, device checks (needs an emulator or simulator):
1. Build with EXPO_PUBLIC_WEB_ORIGIN=https://web.aivo-handoff.test and run teacher-curriculum-web-handoff.yaml on an Android emulator. Confirm the selectors you guessed in round 1 (host text, ".*Close.*"). Fix the flow if Chrome renders something else. Save screenshots and name them in the handoff.
2. Real-origin check: with a build using the default origin and the app.aivolearning.com /teacher app link verified, tap "Open this draft on the web". Record whether the teacher stays in the Custom Tab or is sent back to the app, on both Android and iOS. Also test the no-Custom-Tabs-browser fallback from Part 1 item 2 on the emulator (disable Chrome). Report it as observed. If the app still takes over, stop and report; do not switch to dropping the app link.
3. Run language-family-parent.yaml and the other Settings flows you changed on an iOS simulator and an Android emulator. These run against staging and read parent.language-preferences, so check with the lead that no Mobile E2E run is in progress first.
4. Later, only when the lead says staging has Phase A live and no Mobile E2E run is in progress: run learner-lesson-complete.yaml once locally against staging and confirm it reaches lesson-root-welcome and learner-session-complete on a generated lesson. It uses learner.alpha's generated reserve and fixture state, so never start it without the lead's go-ahead.

Part 3: `cd apps/mobile && npx tsc --noEmit`, jest for every test you touched (including the four above), the e2e node tests (e2e-flow-contracts, e2e-coverage), `npm run audit:e2e`, maestro check-syntax on changed flows, and the web tests you added. Write handoff-antigravity-r2.md, push, and reply with the head SHA.
```
