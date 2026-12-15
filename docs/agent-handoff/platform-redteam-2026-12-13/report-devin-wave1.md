# Wave 1 report: Devin lane

Date: 2026-12-13
Branch: `integration/platform-redteam-2026-12-13`

## 1. Commits

- **Starting SHA:** `5e2b44deaa6056eb0cea096d09250cb7e00aa523` (`claude/busy-goldberg-upcblj`, the lead's fallback base; work started locally before the branch opened and was cherry-picked on top of the lead's commits).
- **Last code commit before this report:** `f09af8d62`
- **Wave 1 commits (oldest to newest):**
  - `8f680887a` — `fix(responsible-ai): stop refusing lessons by functioning level`
  - `e4a0a521c` — `feat(learning-svc): pinned generated lesson fixture for learner.alpha`
  - `1e15fe32d` — `fix(learning-svc): tighten pinned-alpha source and controller detail`
  - `cdbde8560` — `refactor(generation): stop sending legacy functioning level to models and cache keys`
  - `a1b244ffc` — `fix(generation): keep tutor speech fallback and pin only same-version scripts`
  - `be9de4646` — `feat(scoring): support typed math and unreadable responses`
  - `6a61c33cb` — `fix(curriculum): answer effective sources within budget and probe it in seed-preflight`
  - `e398bac7a` — `fix(scoring): require a numeric answer form for constant typed math`
  - `2ecb3f4e8` — `fix(responsible-ai): context-aware safety patterns with a measured false-positive suite`
  - `de46fb110` — `fix(curriculum): report catalogue budget timeouts as unavailable`
  - `3c6c70b3d` — `fix(curriculum): keep the unavailable context shape`
  - `751fdc8e0` — `test(ai-svc): homework prompt no longer carries the legacy level line`
  - `f09af8d62` — `fix(learning-svc): keep the reserve fill query unchanged by mismatch diagnostics`
  - This report commit (`docs(handoff): add Devin Wave 1 report`).

Every commit body ends `Lane: devin`; this environment appends a `Co-Authored-By` trailer after it.

## 2. Per work item

### DV1-1 · Stop refusing lessons by functioning level
- **Status:** Closed.
- **What changed:**
  - `services/responsible-ai-svc/src/services/profile-adherence-evaluator.ts`: deleted `speech_required_for_non_verbal` and `long_text_for_low_verbal`. `hallucinated_profile_fact` and the world-fact/math exemption are unchanged.
  - `services/responsible-ai-svc/src/services/escalation-policy.ts`: removed both codes from `HIGH_CODES`.
  - `services/responsible-ai-svc/src/__tests__/fixtures/generate-support-profiles.json` + `generate-support-profiles.test.ts`: five profiles (standard, switch, eye gaze, AAC, pre-symbolic), each with the same ~860-character lesson containing "What does the author say", through the real `/api/responsible-ai/evaluate` route in block mode; plus hallucinated-fact and world-fact controls.
  - `services/responsible-ai-svc/src/__tests__/profile-adherence-evaluator.test.ts`: old refusal assertions replaced.
  - `services/ai-svc/tests/test_generate_support_profiles_rai.py`: real `/api/ai/generate` handler with the responsible-AI client on, HTTP transport stubbed (not `evaluate_responsible_ai`), asserts `policyMode: "block"` and fail-closed on deny.
- **Test that proves it:** `generate-support-profiles.test.ts`. Base: 7 tests, 4 failed (switch, eye gaze, AAC, pre-symbolic). After: 7/7.
- **Not verified:** staging generation for these profiles.

### DV1-2 · Context-aware safety rules and refusal counter
- **Status:** Closed.
- **What changed:**
  - `services/responsible-ai-svc/src/services/age-appropriateness-evaluator.ts`: bare `diagnose`/`prescribe`/`sexual`/`alcohol`/`drugs` patterns replaced by phrase-level direct-diagnosis, direct-dosing and substance-instruction patterns. It scans each learner-facing string, not the JSON dump. "Sexual reproduction" is allowed in science/health; lab "rubbing alcohol" and "drug-resistant" in science; health safety education in health.
  - `services/responsible-ai-svc/src/services/escalation-policy.ts`: high-severity `age_inappropriate_content` now blocks in `warn` mode too (base allowed it).
  - `services/responsible-ai-svc/src/routes/evaluate.ts`: counter `responsible_ai_refusals_total{code,subject,support_profile}` with bounded label sets.
  - `services/responsible-ai-svc/src/__tests__/fixtures/safety-false-positives.json` + `safety-false-positives.test.ts`: 50 excerpts from `packages/content-pack/src/seeds/**` (with file:line) and 24 unsafe strings.
- **Rates (block mode):**

  | Subject | Before | After |
  | --- | ---: | ---: |
  | arts | 3/3 (100%) | 0/3 |
  | ela | 1/3 (33.3%) | 0/3 |
  | health | 3/14 (21.4%) | 0/14 |
  | science | 12/18 (66.7%) | 0/18 |
  | sel | 1/12 (8.3%) | 0/12 |
  | **Total** | **20/50 (40%)** | **0/50** |

  Unsafe set: 18/24 blocked before, 24/24 after in `warn`, `block` and `enforce`.
- **Test that proves it:** `safety-false-positives.test.ts`. Base: 14 failed / 12 passed.
- **Not verified:** the seed corpus has no "alcohol lamp/burner" or "If you have ADHD" excerpt, so those phrases are covered by unit cases only. Staging refusal rates need the new counter after deploy.

### DV1-3 · Legacy level out of lesson prompts and cache keys
- **Status:** Closed for lesson generation. Tutor chat is deliberately unchanged (see Section 4).
- **What changed:**
  - `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py`: removed the "Functioning level:" line; `LEARNER_CONTEXT_VERSION` is now `generation-learner-context/3` (/1 and /2 are still read).
  - `services/ai-svc/src/ai_svc/services/prompt_builder.py`: removed the `Functioning Level: … (legacy label only)` line and the "functioning level" wording in the surface protocol.
  - `services/learning-svc/src/services/generation-learner-context.ts`: dropped `functioningLevel` from the context and fingerprint; deleted `functioningLevelSupports`; bumped the version to /3.
  - `services/learning-svc/src/services/lesson-studio-plan.ts`: removed the Studio support line.
  - `services/learning-svc/src/services/lesson-script-generator.ts`: `scriptGroundingKey` no longer includes `functioningLevel`; `keyVersion` is now `script-grounding-key/2`.
  - `services/learning-svc/src/services/lesson-script-versions.ts`: `LESSON_PROMPT_VERSION` is now `lesson-shell/2.5.0`.
  - `services/learning-svc/src/routes/lesson-shell.ts`, `content-generator.ts`: stopped passing the level into the context.
- **Effect on cached and certified scripts:** every stored reserve row and cached script stops matching after deploy (prompt version and grounding key changed). The first lesson for each cell needs a fresh generation. Certified scripts bind to the prompt version, grounding key and `LESSON_IMAGE_DIGEST`, so they need re-promotion; staging has no sealed scorecard today, so nothing certified is lost there. A pure grounding-key mismatch is logged as `plan_changed` because there is no `grounding_key_changed` reason.
- **Test that proves it:** two learners with the same support context and different legacy labels share a context fingerprint and a script key; the prompt-builder and lesson-shell prompts are identical for STANDARD vs NON_VERBAL. Base: 7 failures across the prompt, fingerprint, key and Studio tests.
- **Not verified:** generation quality without the label (no live model in the sandbox).

### DV1-4 · One math equivalence function for typed answers
- **Status:** Partial. The shared function, process scoring, unreadable handling and the scratch-pad route are done. The tutor typed-math producer does not exist, and the scratch-pad package call site is another lane's (Section 4).
- **What changed:**
  - `packages/scoring/src/math-equivalence.ts` (new): `normalizeTypedMath` and `compareTypedMath`, with verdicts `equivalent | not_equivalent | not_simplified | unreadable`. It normalizes NFKC, whitespace, `×`/`·`, `÷`, `−`/`–`/`‐`, and `x` between numbers. Options: `requireSimplified` and `variables`. With no variables, the response must be a number, fraction, mixed number or percent unless `allowExpressions` is set, so echoing "3×4" is not credited as 12.
  - `packages/scoring/src/subject-checkers.ts`: now imports the shared tokenizer/evaluator (one parser).
  - `packages/scoring/src/index.ts`: added `SurfaceScoringSpec.math`. `SurfaceScoreResult.correct` is now `boolean | null` with `outcome: scored | unreadable | participation`. Process mode gives `correct: null` plus `participation`; unreadable gives `correct: null` and "I couldn't read that answer — try typing it again."
  - `services/tutor-svc/src/routes/surfaceSubmit.ts`, `receiptConfirmation.ts`: no scoring receipt is inserted when `correct === null` (no migration; the column stays NOT NULL).
  - `services/learning-svc/src/routes/scratch-pad.ts`: a step bound to a lesson with `math_expression` recognition and the `academic_equivalent` construct is scored by `compareTypedMath`; unreadable → `null`.
  - `services/learning-svc/src/services/math-surface-catalogue.ts`, `routes/surfaces.ts`: unreadable is a new `unreadable` verdict (200, `retryable: true`); the attempt stays open and no incorrect evidence is recorded.
- **Test that proves it:** `packages/scoring/src/__tests__/math-equivalence.test.ts` (1/2 = 0.5 = 2/4 = `1 / 2` = `.5`, `−1/2`, `1 1/2`, `50%`, `3x4` with/without variable x, `requireSimplified`, unreadable). Plus a process submit mints no receipt (tutor-svc), the scratch-pad route counts an equivalent answer correct, and math-surface unreadable does not consume the attempt. All failed on base.
- **Not verified:** web client handling of `correct: null` / `outcome` (web lane).

### DV1-5 · Effective sources within budget, and a seed-preflight probe
- **Status:** Closed for the mechanism. The staging root cause is not confirmed.
- **What changed:**
  - `services/brain-svc/src/brain_svc/services/curriculum_resolver.py`: lesson-context catalogue calls share a 2.5 s budget. A validation timeout keeps the class source with `standard_validation_unavailable`. A unit-fetch timeout raises `ResolverStoreError("catalogue_budget_exceeded")`, so the answer is the existing typed `unavailable`, not a false grade fallback.
  - `services/family-svc/src/lib/curriculum-context-client.ts`: one retry on timeout/abort/network errors inside an 8 s total budget (4 s per attempt); no retry on 4xx or typed-unavailable.
  - `scripts/e2e/staging-fixture-health.mjs`: a new check reads learner ONE's effective sources through the parent BFF session and fails with `degradedSubjects` and each unknown source's reason.
- **Test that proves it:** brain-svc slow-validator test (base: 6.03 s with no degradation reason); slow-unit-fetch test (base: `degraded` grade fallback); family-svc client retry and budget tests (base: 2 failed); seed-preflight harness tests (base: 2 failed).
- **Not verified:** the actual staging incident. The synchronous SQLAlchemy work inside the async brain handler is untouched (Section 6).

### DV1-6 · Pinned generated lesson for learner.alpha
- **Status:** Partial. The route, the alias and the diagnostic are done. The staging key mismatch was not reproduced, and the pin needs one reviewed 4.NF lesson to exist on staging (Section 5).
- **Approach (owner chose option A):** no fixture-certified status and no certification change. The route copies one generated lesson that already passed the served-lesson review into learner.alpha's reserve, under the mobile prepare's exact key. Every copy is reviewed again before insert, and `contentSource` stays `generated`.
- **What changed:**
  - `services/learning-svc/src/services/lesson-reserve.ts`:
    - mismatch diagnostic counts, using the same first-reason `CASE` as `_invalidateMismatched` (shared helpers);
    - `pinShellReserve`, which reuses the oldest reviewed generated row for the objective only when its prompt, model-policy, safety-policy and rubric versions and grounding key equal the current match, and never a `content_review_revoked` row;
    - if no such row exists, it does one forced-review fill;
    - it tops up to N copies (default 2, max 4) under the advisory lock.
  - `services/learning-svc/src/routes/lesson-shell.ts`: internal `reserveShare: "pin"` with `copies` and `expectObjectivePrefix`; the depth probe returns `mismatch`.
  - `services/learning-svc/src/routes/test-helpers.ts`: `POST /api/__test__/lesson-pinned-alpha`.
    - `fixtureGuard` runs first (flat 404); an out-of-namespace learner gets `409 not_e2e_fixture`.
    - A depth probe with the mobile body runs before any write, and objective drift gets `409 objective_drift`.
    - In-flight lesson-shell sessions are abandoned through the product `/abandon` route (no raw deletes), then the route pins.
    - `lesson-reserve-depth` reports `mismatch`.
  - `scripts/ops/staging-fixture-controller-core.mts`, `staging-fixture-controller.mts`: alias `lesson.pinned_alpha` after `lesson.servable`. It is lease-gated on `learner.alpha.progress`, sends `MOBILE_STAGE_CLIENT_CAPABILITIES` and the mobile `acceptsStatuses`, and uses `expectObjectivePrefix: "ccss-math.4.NF."`. Mismatch counts are added to the `lesson.servable` failure detail.
  - `e2e/fixtures/required-state.yaml` (revision now `r2026-12-03.2`), `schema.ts`, `journey-fixture.schema.json`: alias registered.
- **Test that proves it:** `lesson-shell-prepare-recovery.integration.test.ts`, `lesson-reserve.integration.test.ts`, `test-helpers.test.ts`, `staging-fixture-controller.test.mjs`. They cover:
  - missing auth → 404; outside the namespace → 409; drift refused before writes;
  - the same script pinned twice and then claimed by the next mobile prepare;
  - a revoked-only source is not copied; an old-prompt-version source is not copied;
  - read-only and unleased verbs never call the route.
  
  Base: 6 learning-svc and 4 controller failures.
- **Mismatch finding:** Running the real prepare route on a hermetic seed (objective `ccss-math.4.G.A.1`), the controller prepare and the mobile prepare built identical match fields, and mobile claimed the stocked row. No invalidation fired. Learner.alpha's 4.NF state was not available locally, so the staging cause remains the lead's evidence: format (`LESSON_STUDIO_V1` vs `lesson_shell`) and objective (`4.MD.B.4` vs `4.NF.B.3d`) differences in what the hub counts. The new `mismatch` counts will name it on the next run.
- **Not verified:** staging.

## 3. Verification commands (baseline vs final)

All runs are local: disposable PostgreSQL 16 at `127.0.0.1:55432`, Node 24.24.0, pnpm 10.26.1, Python 3.11.18. Baseline is at `5e2b44de`; final is the last code commit. Full tables and logs are kept locally in the lane's handoff folder.

| Suite | Command | Baseline P/F/S | Final P/F/S |
| --- | --- | ---: | ---: |
| ai-svc | `cd services/ai-svc && python -m pytest -q` | 4,025 / 0 / 23 | 4,034 / 0 / 23 (homework-prompt assertion updated for DV1-3) |
| brain-svc | `cd services/brain-svc && python -m pytest -q` | 1,024 / 0 / 131 | 1,026 / 0 / 131 |
| responsible-ai | `pnpm --filter @aivo/responsible-ai-svc test` + `build` | 104 / 0 / 0 | 147 / 0 / 0; build passed |
| scoring | `pnpm --filter @aivo/scoring test` + `typecheck` | 235 / 0 / 0 | 265 / 0 / 0; typecheck passed |
| learning-svc | `DATABASE_URL=… pnpm --filter @aivo/learning-svc test` + `typecheck` | 2,390 / 3 / 0 | 2,401 / 6 / 0; typecheck passed |
| tutor-svc | `DATABASE_URL=… pnpm --filter @aivo/tutor-svc test` + `build` | 2,363 / 1 / 0 | 2,364 / 1 / 0; build passed |
| family-svc | `DATABASE_URL=… pnpm --filter @aivo/family-svc test` (runtime role provisioned) + `build` | 1,277 / 0 / 6 | 1,281 / 0 / 6; build passed |

**Remaining failures (none caused by this lane):**
- **learning-svc:** the 6 final failures are:
  - two lesson-video-clips tests (also at baseline);
  - two completion-reconciler tests and the DB certification-gate test;
  - `lesson-source-provenance` "second learner hits the cross-learner cache".
  
  All 6 also fail in a full run at `a239f8db` (DV1-1 only; that run had 14 failures). The provenance test fails from shared grade-9 Nova cache state between files in the same parallel `tsx --test` batch: learner B received a row generated by `lesson-shell-prepare-recovery`. It passes focused (21/21).
- **tutor-svc:** `does not leak parent environment secrets into the child` also fails at baseline.
- **Fixed during the gate:** `ws6-reserve-rls-offline` authored-only fill (0 !== 5) was a DV1-6 regression from a changed `readyStoreRows` projection. It was fixed by keeping that query unchanged and reading mismatch reasons separately.

The Python ai-svc count is the focused rerun of the one changed file (13/13) added to the full run; the full suite was not rerun after that one-line assertion change. OCR and live-clamd tests are skipped (no tesseract/poppler/clamd).

## 4. Requests for the lead

1. **Staging 4.NF generation is refused at two gates, and DV1-6 depends on it.** After DV1-3 deploys, no stored lesson matches the new prompt version, so `lesson.pinned_alpha` can only pin once one fresh 4.NF lesson passes review. Your staging evidence shows every 4.NF draft refused:
   - (a) ai-svc `_stage_deterministic_math` (`arithmetic-statement-false`) scans `_visible_text`, which flattens every string in the draft, including deliberately wrong answer choices and misconception examples. My hypothesis is that it fires on those.
   - (b) learning-svc rejects `s5`/`s7` `items[].label` (sort-into-groups).
   
   I did not loosen either gate. Please decide whether Wave 2 should scope the math check to statements the lesson asserts (excluding wrong choices and misconceptions) and fix the item shape at the generator. One recorded refused draft would confirm (a).
2. **Tutor chat still reads the legacy level** (`services/ai-svc/src/ai_svc/prompts/tutor_personas.py` `tutor_adaptation`): it falls back to it when `support_context` is absent, and ORs NON_VERBAL/LOW_VERBAL into speech-optional. I kept this, because removing it would change speech expectations for non-speaking learners whose `support_context` lacks `speech_optional`. It needs your decision (ADR 0009 section 4).
3. **Antigravity lane, scratch-pad local recognition:** replace the exact-match line in `packages/scratch-pad/src/local-recognition.ts` with:
   ```ts
   let match = expectedList.length === 0 ? null : input.recognitionType === "math_expression" ? (() => { const verdict = compareTypedMath(text, expectedList); return verdict.status === "unreadable" ? null : verdict.status === "equivalent"; })() : expectedList.includes(norm(text));
   ```
   (import `compareTypedMath` from `@aivo/scoring`).
4. **No tutor-svc typed-math producer:** `deriveServedSurfaceScoring` has no `math_expression` case, so tutor surfaces never set `SurfaceScoringSpec.math`. Decide whether Wave 2 adds one; the scoring side is ready.
5. **`required-state.yaml` revision bump** to `r2026-12-03.2` (new alias): manifests produced against `.1` will be rejected as stale.
6. **Web/mobile consumers of `correct: null`:** tutor surface responses and confirmations can now return `correct: null`, `outcome` and `participation`, with `receiptId: null`. Please confirm the web lane handles them.
7. **Concurrent reserve consumption:** probes and controller prepares can consume reserve rows that a journey expects. `lesson.pinned_alpha` keeps 2 copies, but probes that prepare (not depth-probe) should use the abandon route you added in L1-3.

## 5. Predicted behaviour on next CI / staging / Mobile E2E run

- **DV1-1/DV1-2:**
  - *Expected:* generated lessons for switch, eye-gaze, AAC and pre-symbolic learners are no longer refused; `responsible_ai_refusals_total` shows no `other`-coded refusals for those profiles; curriculum science/health lessons stop failing on `age_inappropriate_content`/`unsafe_medical_advice`.
  - *If wrong:* refusals would continue with codes from the profile or age evaluators; the counter labels name the subject and profile.
- **DV1-3:**
  - *Expected:* the first prepare per cell after deploy is a fresh generation, and reserve rows are invalidated (`prompt_version_changed`).
  - *If wrong:* old rows would be claimed, which would mean the prompt version did not deploy.
- **DV1-4:**
  - *Expected:* typed `0.5` for `1/2` is correct on bound scratch-pad steps; unreadable math-surface answers return `verdict: "unreadable"` without consuming an attempt; draw/process surfaces mint no receipts.
- **DV1-5:**
  - *Expected:* seed-preflight shows `[VERIFIED] learner ONE effective curriculum sources are not degraded`, or fails naming `degradedSubjects` and reasons such as `standard_validation_unavailable` or `catalogue_budget_exceeded`.
  - *If wrong:* `resolver_unavailable` without a timeout reason would point at brain-svc availability rather than budget.
- **DV1-6:**
  - *Expected:* until a 4.NF lesson passes review on staging, `lesson.pinned_alpha` fails with `refusalCodes` from the fill (`served_lesson_gate` or the ai-svc refusal). If learner.alpha's objective moved, it fails with `objective_drift (objective …)`. Once one passes, it is `verified` with 2 claimable and a content-hash prefix, and `learner-lesson-complete` claims from the reserve (`reserveHit`).
  - `lesson.servable`'s failure detail now lists `Mismatch counts: <reason>=<n>`. If it lists `plan_changed`/`profile_revision_changed`, that is the key component that differs.
  - *If wrong:* `pinned` would be verified but mobile prepare would still generate fresh; the mobile request would then differ in a field outside the match, and the mismatch counts would show zero.

## 6. New gaps found and not fixed

1. There is no `grounding_key_changed` invalidation reason; a grounding-key-only mismatch is logged as `plan_changed`.
2. brain-svc's `_unavailable_context` still reports grade-fallback source metadata on a store failure. Fixing it changes the family-svc schema and `CURRICULUM_HONESTY_STATES` contract.
3. brain-svc's curriculum-context handler does synchronous SQLAlchemy work on the event loop.
4. The tutor-svc test `does not leak parent environment secrets into the child` fails locally at baseline (inherited `PYENV_*`, `PATH`, `PWD`); its cause is unconfirmed.
5. Two learning-svc clip tests fail at baseline (`ahead-of-time clips …`, `worker assembles and delivers signed mixed renditions …`) with ffmpeg present; the cause is unconfirmed.
6. Other AI prompts still use the legacy level: `homework_adapter.py`, `iep_drafter.py`, `baseline_generator.py` (outside lesson generation).

## 7. Addendum: lead follow-ups (2026-12-13)

- **Controller prepares abandon their session** (answer 7), `fbcd1abc`. `lesson.servable`'s converge prepare is abandoned through `POST /api/bff/learning/api/learning/lesson-shell/:id/abandon` before the reserve-depth wait.
  - An abandon failure leaves the verdict unchanged and adds `Prepare session NOT abandoned.` to the detail.
  - `session.completed_alpha` still completes its own session.
  - Controller and retry-policy tests pass, 333 of 333.
  - The scripts typecheck reports two errors on lines this commit does not touch (`collab-credentials.d.mts` `deriveDeviceCollabEmail`, `JourneyFixtureManifest.revision`). Both lines come from older commits, outside this lane.
- **Sentence-final arithmetic claims are now checked** (DV1-6b item 3), `c454f2c0`. The `deterministic_math` stage now reads a claim that ends a sentence (`2/8 + 3/8 = 5/16.`), and still reads `2.5`, `2/4` and `1 1/2` whole. The pipeline version is now `aivo-validation/1.3.0`.
  - **This makes the stage stricter.** Drafts that end a sentence with a false claim are now refused.
  - Please run a staging lesson check for 4.NF.B.3d before Wave 1 ships.
  - ai-svc pytest: 4,043 passed, 0 failed, 23 skipped. No existing fixture failed.
- **Typed-math producer proposal** (answer 4, D7): `proposal-typed-math-producer.md`, `6777ee4e`. No code until Gate B.
- **Handwritten math:** this lane waits for the handoff the lead records in `lead-status.md`.

## DV1-6b — 4.NF.B.3d reserve fill refused at `steps[3].choices[0].t` (2026-12-13)

**What the failure is.** Grade 4 uses the k5 plan, so `steps[3]` is slot s4, the `work-it-together@1` guided step. Its choices are keyed. Synthetic k5 drafts were run through the real `deterministic_math` stage. `steps[3].choices[0].t` fails only when choice 0 states a false equation and is not a skippable distractor:

| Shape of the s4 choices | Stage verdict |
|---|---|
| keyed, true answer with a word after it, false distractors | pass |
| keyed, distractor listed first | pass (the distractor label is skipped) |
| no key, or a key as `"correct": "true"` / `isCorrect` | fail at `choices[0].t` |
| keyed answer false | fail at `choices[0].t` |
| keyed answer negates the misconception with a false equation ("not 2/8 + 3/8 = 5/16 of a mile") | fail at `choices[0].t` |

learning-svc accepts only boolean `correct === true` (`packages/lesson-shell/src/types.ts`). A guided step with no key or an odd key is invalid downstream anyway, so the walker's reading of the key already matches the parser. The stage is right and `validation.py` is unchanged. The actual staging draft text is not logged by design, so which of the failing rows staging hit is not confirmed.

**Fix.** `c5999033a` adds one LESSON_SHELL hard rule for every plan. A false equation may appear only as the label of a wrong choice in a keyed list, and every other mistake is described in words. The commit bumps `content_generation` to `content-generation/2026-12-13.3`. Tests pin the rule in every band plan and pin the stage's behaviour on a k5 guided step:
- a false keyed answer still fails;
- a misconception negated with a false equation still fails;
- false teaching text still fails;
- a false `why` still fails;
- unkeyed lists and lists keyed with a string still fail;
- the same lesson passes once the mistake is written in words.

**Not measured here.** This environment has no model access, so the 4.NF.B.3d refusal rate with PR #600, the sentence-final check and this rule together has not been measured. It needs a staging generation run for that cell after deploy. The version bump also invalidates any stored reserve for the cell.
