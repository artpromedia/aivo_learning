# Mobile E2E — fix plan for the failing shards (Android + iOS)

Run analysed: Mobile E2E [47167137880](https://github.com/artpromedia/aivo_learning/actions/runs/47167137880) on `main` @ `195069a37ec1934a574f7953c2ea06310e38470e`, dispatched by the successful Deploy — Staging [47154198003](https://github.com/artpromedia/aivo_learning/actions/runs/47154198003) after PR #538 merged.

Ground rules for the implementer (do not deviate):
- Fix product and fixture state. Never relax an assertion to accept a refusal/blocked screen (`lesson-root-error-recoverable`, IEP "That wasn't saved", the app instead of the browser).
- Staging deploys only from `main`. A PR-lane run tests the PR's APK against **main's** staging backend, so backend/fixture fixes must merge and deploy before the lane can go green.
- Before pushing: `gh run list -w mobile-e2e.yml --status in_progress` and `gh run list -w deploy-staging.yml --status in_progress`. Fixture leases are exclusive; do not stack runs.
- Batch everything into ONE push. Run mobile jest/tsc from inside `apps/mobile` (it is outside the pnpm workspace).

## Results of this run

| Lane | Result | Failing flows |
|---|---|---|
| plan / seed-preflight / builds | pass | — |
| Android shard 1 | FAIL | `teacher-curriculum-web-handoff` |
| Android shard 2 | FAIL | `learner-lesson-complete`, `learner-lesson-complete-recovery` |
| Android shard 3 | pass | — |
| Android shard 4 | FAIL | `iep-lifecycle` |
| Android shard 5 | pass | — |
| android-e2e-cert | FAIL | rolls up shards 1, 2, 4 |
| ios-turn | pass | — |
| iOS shard 1 | pass | — |
| iOS shard 2 | FAIL | `learner-lesson-complete` (Bug 1); 3 language flows not executed (Bug 5) |
| iOS shard 3 | pass | — |
| iOS shard 4 | pass (started 24 min late) | — |
| iOS shard 5 | FAIL | `language-family-parent` (Bug 4) |
| iOS shard 6 | FAIL | `iep-lifecycle` (Bug 2) |
| Device lanes (small-phone-api30, tablet-api36, small-iphone, ipad) | running at time of writing | covered in a separate device-lane plan |

---

## Bug 1 — Nova lesson still refused on mobile (Android shard 2, iOS shard 2) — P0

**Evidence**
- `learner-lesson-complete` (18:42Z) and `learner-lesson-complete-recovery` (18:59Z) both: `Assertion is false: id: lesson-root-welcome is visible`.
- Screenshot: Nova header, chip "We could not check focus", card "This lesson isn't ready yet. Your work is saved. Pick something else for now." + "Go back".
- That copy is `learner.lesson.session.refusal.notReady`, rendered by `apps/mobile/src/screens/TutorStage.tsx:822-849` only when `errorCode === "lesson_generation_unavailable"` AND `prepareRefusal.retryable === false`.
- learning-svc returns `retryable:false` from `buildLessonGateRefusal` (`services/learning-svc/src/services/lesson-gate-refusal.ts:122-129`) whenever the review was *decided* (stored/fresh rejection) — i.e. the served-lesson gate **rejected content for learner.alpha** again, not an outage.
- Same SHA, same learner (`learner.alpha`, grade band g35), same tutor (`nova`): the deploy's web Focus journey (`e2e/tests/staging/focus-browser-strict-lock.spec.ts`) **passed** at 17:4xZ. So web prepare for alpha is accepted while mobile prepare for alpha is refused ~1h later.
- Fixture manifest: `MAESTRO_LESSON_TUTOR_SLUG=nova`, `MAESTRO_LESSON_RUN_ID=a9fa5128-22fc-4b35-b7a1-7da713b77c17`, `contentQualified: true`. The preflight never calls the served-lesson gate, so it cannot catch this (known gap).
- Correction to an earlier status: the green Focus journey proved the gate accepts the lesson **the web stage prepares**; it did not prove the mobile stage gets the same verdict.

**Not yet known (first step for the implementer — do this before writing code)**
Which gate failed and on which lesson digest. Pull learning-svc logs on staging for learner `5e4b6fd1-b51d-4462-b2c3-ac5f97964142` between 18:41–18:46Z and 18:58–19:03Z, line `redteam_review_refused` / `lesson_gate_failed`, and record: `failedGates`, `verdictSource` (cache_hit vs fresh_review), `reviewFailureReasons`, `lessonDigestPrefix`, `contentSource`, `fallbacksTried`. Compare with the 17:4xZ web Focus prepare for the same learner. The answer chooses between the three branches below.

**Likely causes, in order, with the fix for each**
1. *Mobile prepares a different lesson/digest than web* (different template for g35, e.g. `nova.right-angles.v1` (band 4) or `nova.fractions-number-line.v1` (band 3), or a different envelope because the mobile stage sends a speech/voice surface). If `lessonDigestPrefix` differs from web's: run the offline review for that template (`scripts/evals/review-agent-calibration.ts` dimensions) and revise its content in `packages/lesson-shell/src/templates/nova-band.ts` the same way #538 revised `nova.coordinate-plane.v1` (separate worked/practice/check items, no answer-disclosing explanations, hints aligned to taught names). A content change gets a new digest, so the cached rejection no longer applies.
2. *Learner-specific gate* (`accommodations`, `participation`, `learner-context-disclosure`, or review reason `missing_required_accommodations`, see `LEARNER_SPECIFIC_GATES` in `lesson-gate-refusal.ts`). If so, the mobile request carries a learner context the web one does not (e.g. AAC/choice reduction, voice). Fix the mobile stage request in `apps/web/src/lib/lesson-shell/useLearnerStageSession.ts` / `useLessonSession.ts` (shared by mobile) so it sends the same learner context as web, or fix the gate if mobile's context is legitimate and the lesson should adapt.
3. *Stale cached rejection on the mobile path's digest* (`verdictSource=cache_hit` with the pre-#538 reasons `transfer_novelty`, `resource_content_accessibility`). Cache entries have no expiry. Fix: key/expire the cache so a content revision always re-reviews (the digest must include the revised steps), and add a one-time ops purge for the old `nova.coordinate-plane.v1` verdicts on staging.

**How staging serves lessons today (why an authored Nova template is involved at all)**
- `infra/helm/aivo-service/values-staging-learning-svc.yaml:30` pins `AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge"`: only Vault-listed bridge tenants get generated lessons through ai-svc (EduCore chain `aivo-tutor,aivo-reasoner`, `values-staging-ai-svc.yaml:120`); **every other tenant gets authored templates** (34 across all tutors in `packages/lesson-shell/src/templates/`; Nova has 6). The enterprise base configmap is `authored_only`.
- The target `llm_required` (every lesson generated, no authored substitute) is blocked by the file's own checklist: no sealed generated-lesson scorecard exists for the learning-svc digest, `lessonScorecard` + `AIVO_FEATURE_GENERATED_LESSONS` are not wired, and the candidate overlay `overlays/learning-svc-generated-lesson-candidate.yaml` is not used by any deploy. CI gate: `scripts/ci/check-learning-svc-lesson-mode.mjs`. Runbook: `docs/runbooks/generated-lesson-pilot.md`.
- The E2E fixture tenant was served `nova.coordinate-plane.v1` (authored), so it is evidently not a bridge tenant. Unverified: the Vault bridge list (the implementer must read it).
- Product decision for the owner: if generated lessons are the intended path for every domain, the E2E lessons should run on the generated path. Either add the fixture tenant to the bridge list (quick; generated lessons then need studio certification, otherwise prepare refuses `studio_prompt_not_certified`), or complete the `llm_required` checklist for staging. Then `learner-lesson-complete` tests the real product path instead of a demo template, and fixing authored-template review findings stops being on the critical path.

**Systemic fixes (do these regardless of branch)**
- Preflight must prove the lesson is servable, not just that Nova has lessons: in `scripts/e2e/staging-fixture-health.mjs` (or the controller's lesson postcondition) issue the **same** prepare the mobile stage issues for `learner.alpha` + `nova` (the controller already has a sanitized prepare tracer: `scripts/ops/staging-fixture-controller.mts:320-1045`, `reviewFailureReasons`). Fail `seed-preflight` with the gate codes when the verdict is not `passed`. This saves ~25 min of emulator per bad run and names the cause.
- Put the prepare trace (codes only) into the journey fixture manifest so every shard artifact shows `failedGates`/`reviewFailureReasons` next to the screenshot.

- Scope: `learner-lesson-complete` also runs on all 4 device lanes (`small-phone-api30`, `tablet-api36`, `small-iphone`, `ipad`) as their exclusive segment, and iOS shard 2 failed it the same way (19:45Z). Every lesson lane is blocked until this is fixed.

**Acceptance**: both lesson flows reach `lesson-root-welcome` → `learner-session-complete`; the ledger step "Verify the lesson completion ledger" passes; preflight shows a `passed` gate verdict for the exact prepare.

---

## Bug 2 — `iep-lifecycle` broken by the canonical IEP cutover (Android shard 4, iOS shard 6) — P0

**Evidence**
- `Assertion is false: id: iep-living-root is visible` after the 2nd `iep-draft-saved` tap. Screen: Eligibility & review dates, primary = "Specific learning disability", error "That wasn't saved. Check your connection and try again — your entries are still on this device."
- That copy is `iep.mobile.canonical.refusal.failed`. It is shown by `apps/mobile/src/screens/IepCreate.tsx:141-161` only when `saveWizardToCanonical` (`apps/mobile/src/lib/iepCanonicalAuthoring.ts`) returns `refused/failed`. So the tenant **is cut over** (otherwise the legacy `api.createIepDraft` path would run), and the canonical call failed with a code not in the mapped set.
- The flow last passed Nov 24 (runs 45335766032, 45266597854). Canonical cutover landed Nov 27 (`6392424b5`).
- Canonical authoring rules (iep-svc): `POST /api/iep/learners/:learnerId/draft` (`services/iep-svc/src/routes/drafts.ts:175-205`) requires action `version.create` = active `case_manager` membership (`services/iep-svc/src/lib/iep-actions.ts:178`). A teacher without it gets **403 `IEP_CAPABILITY_REQUIRED`**, which the app maps to the generic `failed` text.
- The fixture never creates a plan head or a case-manager membership for any learner (`grep case_manager` in `scripts/ops/` → nothing). `REPEATABLE_LEASE_RESOURCES["learner.alpha.iep"]` (`scripts/ops/staging-fixture-controller-core.mts:1497-1505`) still documents the legacy `POST /api/iep/create` behaviour.
- Worse: `learner.alpha` is in the **parent's** tenant and `teacher.primary` is in a different tenant ("the teacher/parent seeds are not co-tenant", controller-core `5852-5854`). iep-svc's case-manager bootstrap (`services/iep-svc/src/routes/case-manager.ts:53-110`) requires the person to be in the learner's tenant and the learner to have a `schoolId`. So the teacher can **never** become alpha's case manager. The flow cannot pass with `MAESTRO_LEARNER_ID=learner.alpha` under canonical IEP.
- Inference (high confidence, confirm with one log line): iep-svc logs a denial with `denialCode` (`iep-actions.ts` ~line 455-470) for teacher.primary on learner 5e4b6fd1 at ~18:5xZ.

**Fix**
1. New fixture alias `learner.iep_canonical` (kind: learner) in `e2e/fixtures/required-state.yaml` + `e2e/fixtures/schema.ts`: a learner **in teacher.primary's tenant**, enrolled in "E2E Fixture School" (reuse family-svc `/api/fixtures/teacher-classroom` which already creates the school/classroom in the teacher tenant, `services/family-svc/src/routes/test-helpers.ts:~470-570`), with `learners.schoolId` set.
2. New fixture route in iep-svc (iep-svc has no fixture routes yet; copy the gating from `services/identity-svc/src/lib/fixture-auth.ts`: `FIXTURE_AUTH_TOKEN`, `x-fixture-auth`, anonymous 404 otherwise, never in production): `POST /api/fixtures/iep-case-manager { learnerId, teacherEmail }` that, in one transaction, does exactly what `case-manager.ts` does (create plan head `evidence_collecting`, `source: human_entry`, outbox `IEP_PLAN_CREATED`, `reconcilePrePlanEvidence`, active `case_manager` membership for the teacher), and **re-arms** per run: archives/supersedes the previous run's draft version so the wizard sees an empty draft. Without the re-arm the 2nd run fails with `existing_draft` (the wizard refuses to write into a draft with rows it did not create, `iepCanonicalAuthoring.ts:98-104`).
3. Controller: wire the route as `api.fixtures.iepCaseManager` (pattern: `teacherClassroom` at `scripts/ops/staging-fixture-controller.mts:701-709`), move `learner.alpha.iep` from `REPEATABLE_LEASE_RESOURCES` to `REARMED_RESOURCES` (rename to `learner.iep_canonical.iep`), export `MAESTRO_IEP_LEARNER_ID` through `ALIAS_ENV_BRIDGE`, and add a preflight postcondition: teacher.primary `POST /api/iep-canonical/learners/<id>/draft` returns 200/201 (not 403/404/409).
4. Flow `apps/mobile/.maestro/flows/iep-lifecycle.yaml`: use `${MAESTRO_IEP_LEARNER_ID}` instead of `${MAESTRO_LEARNER_ID}`; keep every assertion. Add the env var to `.github/workflows/mobile-e2e.yml` where the other `MAESTRO_*` fixture ids are exported.
5. Product bug (same PR): a teacher who is not the case manager sees "Check your connection", which is false. In `IepCreate.tsx` / `iepCanonicalAuthoring.ts`, map 403 `IEP_CAPABILITY_REQUIRED` to a new refusal key (e.g. `canonical.refusal.notCaseManager`: "Only this learner's case manager can start their IEP draft. Ask your school's SPED lead to assign one.") and add it to `apps/web/messages/*.json`. Also hide learners the teacher cannot author from `iep-create-learner-*` when the tenant is cut over (`/api/iep/authorable-learners` currently lists every readable learner).
6. Tests: iep-svc route test for the fixture (gated off without token, idempotent, re-arm empties the draft); mobile jest test for the 403 mapping; controller guard test (resource in exactly one lease map).

- **iOS confirms it**: iOS shard 6 failed `iep-lifecycle` the same way at 19:53Z (same "That wasn't saved…" error on Eligibility & review dates, screenshot `step-096-assertCondition-iep-living-root.png`). It is cross-platform, so it is the backend/fixture, not the Android client.

**Acceptance**: `iep-lifecycle` reaches `iep-living-root` on two consecutive runs; preflight postcondition green.

---

## Bug 3 — Teacher "Open this draft on the web" bounces back into the app (Android shard 1) — P1, real user bug

**Evidence**
- `Assertion is false: ".*web.aivo-handoff.test/teacher/syllabus\?versionId=dfdf2709-0d75-4df6-a4bf-4ea33605662f.*" is visible`. The screenshot shows the app's syllabus screen again, not Chrome.
- Logcat: app → `VIEW https://aivolearning.com/teacher/syllabus?versionId=…&handoff=25c7da9b-…` (Chrome IntentDispatcher) → ~3 s later `VIEW https://app.aivolearning.com/… cmp=com.aivo.mobile/.MainActivity`.
- Cause: `apps/mobile/src/screens/TeacherSyllabus.tsx` builds the URL from `EXPO_PUBLIC_WEB_ORIGIN || "https://aivolearning.com"` and calls `Linking.openURL`. `apps/web/src/middleware.ts` (`APP_HOST_SEGMENTS` includes `"teacher"`) redirects apex `/teacher/*` to `app.aivolearning.com`, and `apps/mobile/app.json` declares a verified Android app link for `app.aivolearning.com` `pathPrefix:/teacher` (the logcat shows `app.aivolearning.com: approved`). Chrome hands the redirected URL back to the app. A real teacher on Android cannot reach the web editor.
- Same pattern in `apps/mobile/src/screens/WebHandoff.tsx` (`/teacher/review-queue…`) and `apps/mobile/src/screens/TeacherWeekly.tsx` (`openOnWeb`).
- The flow expects host `web.aivo-handoff.test`, but nothing sets `EXPO_PUBLIC_WEB_ORIGIN` in `.github/workflows/mobile-e2e.yml`; this flow has failed in every full run since it was added (45335766032, 45266597854; earlier 44235859801, 43906969965 failed at `review-save`).

**Fix**
1. Product: open web handoffs with `expo-web-browser` (`WebBrowser.openBrowserAsync(url)`; already a dependency, used in `WorkspaceHandoff.tsx` / `AccountSecurity.tsx`) instead of `Linking.openURL` in `TeacherSyllabus.tsx`, `WebHandoff.tsx`, `TeacherWeekly.tsx`. A Custom Tab launched by the app is not routed back to the same app by Chrome, so the teacher stays on the web. Keep the existing states (`opening/opened/failed`, `handoffPending`, AppState return handling); `openBrowserAsync` resolves when the tab closes, so set `opened` before awaiting it or don't await. Also build the URL on the canonical host `app.aivolearning.com` (default for `webOrigin()`), so no apex→app 30x hop strips anything.
   - Alternative (team decision): drop `pathPrefix:/teacher` from Android/iOS app links in `apps/mobile/app.json`. Simpler, but teacher email deep links would stop opening the app. Recommend option 1.
2. Test environment: set `EXPO_PUBLIC_WEB_ORIGIN=https://web.aivo-handoff.test` in the Android (and iOS) E2E build env in `.github/workflows/mobile-e2e.yml`, as the flow was designed (an unresolvable host proves the exact URL left the app without depending on the web app).
3. Flow `teacher-curriculum-web-handoff.yaml`: a Custom Tab shows only the host/title in its toolbar, not the path. Replace the URL-path text assertion with one that the Custom Tab really shows, e.g. `.*web.aivo-handoff.test.*` plus `Back`/close control id of the Custom Tab, and prove the exact path + `handoff=` from logcat or by asserting the receipt via the API in the shard post-step (`createWebHandoff` receipt id equals the URL's `handoff`). Run it locally on an emulator first; do not guess what Chrome renders.
4. Jest: update `src/__tests__/screens/mobile-staff-caregiver/{TeacherSyllabus,TeacherSyllabusReview,WebHandoff,TeacherWeekly}.test.tsx` (they spy on `Linking.openURL`) to mock `expo-web-browser` and assert the exact URL.

**Acceptance**: the flow sees the browser with the test host, the app is not foregrounded again, and the handoff receipt is recorded.

---

## Bug 4 — `language-family-parent` scroll never settles on iOS (iOS shard 5) — P1, flow timing (not product)

**Evidence**
- `[Failed] language-family-parent (4m 46s) (No visible element found: id: family-language-action)` at `scrollUntilVisible` (step 076, after 20 s).
- The failure hierarchy shows `family-language-action` "Set the family learning language" **rendered and on screen** at `[37,223][403,267]` on a 440×956 pt screen. The capability gate (`account.capabilities.canManageFamilyLanguage`, `apps/mobile/src/components/LanguageSettings.tsx:240-253`) is granted, so the product behaves correctly.
- The Security card directly below was still in its "Loading / Retrieving the latest information" state (sessions list), so the scroll content kept changing height while Maestro tried to **center** the element (`centerElement: true`, `visibilityPercentage: 100`, speed 40). Maestro's tip in the error: set `waitToSettleTimeoutMs`.
- The same flow passed on Android in this run (18:55Z) and on iOS in run 45266597854 (Nov 23). `centerElement` was added for an Android tab-bar overlap (nightly 34080823767; commits `d0351350a`, `e89997135`).

**Fix** (`apps/mobile/.maestro/flows/language-family-parent.yaml`)
1. Add `waitToSettleTimeoutMs: 500` to that `scrollUntilVisible`.
2. Keep `centerElement: true` only for Android (`runFlow` with `when: platform: Android`); on iOS run `scrollUntilVisible` without centering, then `assertVisible` and tap as before. Do not drop the `assertVisible: "Set the family learning language"` or the sheet/apply/back assertions.
3. Check `language-family-nonparent.yaml` and the other adult Settings scrolls (same Security card below) for the same pattern, and apply the same change where they use `centerElement` on iOS.
4. Optional product follow-up (not needed for green): look at why the Security sessions card on iOS stays in Loading for more than 20 s on staging.

**Acceptance**: passes on both platforms in one run; on iOS, run the shard-5 flow set locally on a simulator if one is available.

---

## Bug 5 — iOS exclusive language segment never runs because a queued iOS shard started 24 min late (iOS shard 2) — P0, CI plan/lease bug

iOS shard 2 also failed `learner-lesson-complete` (same "This lesson isn't ready yet" refusal, 19:45Z, screenshot `step-148-assertCondition-lesson-root-welcome.png`), which Bug 1 covers. Separately, its last 3 flows were **not executed** and count as failures:
`language-signin-reconciliation`, `language-settings-restart-later`, `language-settings-change`.

**Evidence**
- `exclusive gate not acquired (exit 1) within 600s — another lane still reads or writes the segment's fixture domain` (20:11–20:21Z).
- Controller: `lease ✗ parent.language-preferences [refused] — 1 live reader(s) of another lane still consume it (e.g. …/47167137880/1#ios-shard4 until 2026-12-03T22:18:55Z)`.
- Plan (`plan` job, `ios_shards`): shard 2 holds the exclusive segment with `gateWaitSeconds=600`, `budget=7740`. Every other iOS shard (1, 3–6) is a reader of `parent.language-preferences`.
- All 6 iOS shards were created at 19:32:30Z. Shards 1, 2, 3, 5 and 6 started at 19:32:34Z, but **shard 4 started at 19:56:20Z**, 3 s after shard 1 finished (19:56:17Z): the repo gets 5 concurrent macOS runners, and the plan launched 6 iOS shards. Shard 4 took its reader lease at 19:56, so it was still reading when shard 2 reached its gate at ~20:11.
- `apps/mobile/scripts/e2e-plan.mjs:571-577` computes the gate wait as "slowest other shard's planned main phase − mine + `GATE_SKEW_SECONDS` (600)". It assumes **all shards start at the same time**. Queueing for a runner breaks that assumption, and nothing re-measures it at runtime (`apps/mobile/scripts/run-maestro-flows.mjs:375-402` waits a fixed `waitSeconds` and gives up).
- Android passed this pattern only because all 5 Android shards started together.

**Fix (pick 1, ideally 1 + 2)**
1. **Never plan more concurrent macOS jobs than there are runners.** Add a repo variable (e.g. `IOS_MAX_CONCURRENT_RUNNERS`, today 5) to the planner, subtract the macOS device lane(s) that run at the same time, and cap the iOS shard count to that. Set `strategy.max-parallel` on `ios-e2e` to the same number so the plan and the scheduler agree. With ≤5 iOS shards, the readers start together and the 600 s gate wait is valid again.
2. **Make the gate wait for the actual readers, not a planned guess.** In `run-maestro-flows.mjs` (gate `acquire`), when acquisition is refused because of live readers of the **same run**, keep waiting until those readers release or their lease expires, bounded by the job's remaining budget minus the segment's own need (not by the planned `gateWaitSeconds`). The lease API already returns the holder and expiry (`…#ios-shard4 until 22:18:55Z`). Also make reader shards release `parent.language-preferences` as soon as their last flow ends (the cleanup step), not at TTL, so the wait is minimal. Update the e2e-plan job cap (`mobile-e2e.yml` ~line 1758, "derived from the same plan") so the longer worst-case wait still fits.
3. Tests: extend `apps/mobile/src/__tests__/e2e-exclusive-gate.test.ts` / the e2e-plan tests with a "reader shard starts late" case (plan stays valid when the runner cap is honored; the gate waits for a late reader instead of failing at 600 s).

**Acceptance**: in the next run every iOS shard starts within a minute of the others (or the gate waits for the late reader), and the 3 language flows run and pass.

---

---

## Update: device lanes (added after the original plan)

| Lane | Result | Failing flow | Flow window (UTC) |
|---|---|---|---|
| android-device-e2e (small-phone-api30) | FAIL | `learner-lesson-complete` (`lesson-root-welcome` not visible); 4 other flows passed | 20:50:09-20:53:16 |
| android-device-e2e (tablet-api36) | FAIL | `learner-lesson-complete` (same); 4 other flows passed | 20:57:44-21:01:52 |
| ios-device-e2e (small-iphone) | FAIL | `learner-lesson-complete` (same); 3 other flows passed | 21:03:21-21:08:57 |
| ios-device-e2e (ipad) | running at time of writing | | |

All three are Bug 1; the controller labels each `failed (product-failure)`. No new bug. The debug screenshots could not be opened from the analysis session (artifact host blocked by its network policy), so the refusal copy on these lanes is not confirmed from a screenshot. Confirm it from the artifacts.

New gap for Bug 1's systemic fix: the exclusive-gate preflight that runs right before the lesson segment is hard-coded to `--only parent.primary` (`apps/mobile/scripts/e2e-exclusive-gate.mjs:70`), so it never checks `learner.alpha` or whether the lesson is servable. The lanes reported `readiness: READY` and then spent 3-6 minutes each on a lesson the gate had already refused. The servability check must run in this gate preflight too when the segment takes `learner.alpha.progress` (the `learner-work` group in `apps/mobile/scripts/e2e-journey-groups.mjs`), not only in `seed-preflight`, because a verdict can change between seed time and segment time.

Add these three windows to the Step 1 log query for learner `5e4b6fd1-b51d-4462-b2c3-ac5f97964142`. They give five failing mobile prepares across Android and iOS to compare with the passing web prepare.

## Not part of this lane, but open
- Devin Review finding on #538 (`services/family-svc/src/routes/access-grants.ts`): invitation lists capped at 100 can hide an older accepted invitation from `releaseLeasedGrants` (`scripts/ops/staging-fixture-controller-core.mts`) and `packages/adult-journeys/src/transport.ts`. Fix with a recipient-scoped/paginated lookup and a >100-rows test. Can surface later as a duplicate-invite fixture failure.
- Nightly sign-in 401s for teacher/caregiver/therapist seen before #538 (fixture credentials) — not reproduced in this run.

## Order of work
1. Pull the two staging log lines (Bug 1 gate codes, Bug 2 denial code). ~10 min, decides Bug 1's branch.
2. One PR containing: Bug 1 (preflight gate check + the content/context fix the logs point to), Bug 2 (iep-svc fixture route + controller + flow env + 403 copy), Bug 3 (WebBrowser + E2E origin + flow + jest), Bug 4 (flow settle/centering), Bug 5 (iOS shard cap + gate waits for live readers).
   - Owner decision before step 2: should the lesson flows run on generated EduCore lessons (bridge tenant / `llm_required`) instead of authored templates? See Bug 1.
3. Local: iep-svc/learning-svc/family-svc vitest, controller tests, `cd apps/mobile && npx tsc --noEmit && npx jest <touched tests>`; run the handoff flow on a local emulator.
4. Merge → Build & Publish → Deploy — Staging (it dispatches Mobile E2E). Watch to `mobile-e2e-verdict`.
