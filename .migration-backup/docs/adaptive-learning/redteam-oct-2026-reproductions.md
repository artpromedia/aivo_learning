# Red-team review (14 Oct 2026) — reproductions and fixes, R02–R07

Audited main `3dbbe26ec437a8adb50ae000f402cb0bbeccec9a` (also the head this
work started from). Each finding below is classified as a **code defect**,
a **configuration omission**, or **unavailable operational evidence**, with
the focused test that reproduced it, what it asserted before the fix, and
the result after.

Pre-fix runs were captured from the unmodified source before any change was
made (`packages/pedagogy` via vitest; `services/learning-svc` via `tsx
--test`). Post-fix runs are the same files, unchanged.

## R02 — curriculum metadata could disagree with the instructional objective (code defect)

- Request: `resolveCurriculumTarget({ enrolledGrade: "6", skill: <grade-4 4.NF.A.1>, canonicalTarget: none })`.
- Before: returned `{ targetGrade: "6", standardCode: "4.NF.A.1", lessonObjective: <grade-4 text> }` and nothing else — a sixth-grade label on a fourth-grade objective. Test file `packages/pedagogy/src/__tests__/r02-target-bridge-relabel.test.ts`: **4 failed / 4** (`targetStatus` undefined).
- After: same inputs → `targetGrade: "6"`, `objectiveGradeBand: "4"`, `targetStatus: "bridge_only"`, `creditsTargetGrade: false`, `remediation: "pin_canonical_objective_or_sequence_on_grade_skill"`. **4 passed**.
- Planner level (`services/learning-svc/tests/r02-planner-bridge-label.test.ts`): a grade-6 learner delivered at 4 with no canonical objective gets the walked skill listed in `prerequisiteBridge`, a lead explanation whose parent summary says the bridge "does not count toward" the grade-6 goal, and `masteryEvidencePlan[0].standardCode = null`. DB effect: `adaptive_lesson_plans.prerequisite_bridge` now contains the bound skill, so completion's `persistMasteryEvidence` writes `standard_code = NULL` for it (bridge skills never credit the standard).
- Authored selector (`packages/lesson-shell/src/select.ts`): now receives the contract objective; `packages/lesson-shell/tests/select-objective.test.ts` pins target → bridge → `unbound`.

## R03 — generated path dropped curriculum grounding inputs (code defect)

- Request: `resolveLeveledTemplate(store, cell-with-contract, log, fakeGenerate)`.
- Before: `generateLessonContent` was called with `subject/topic/grade/delivery/functioning/brainContext` only; `curriculumContext` never forwarded; the route passed `pinnedSources: []` literally. `services/learning-svc/tests/r03-generation-grounding-inputs.test.ts`: **2 failed / 2**.
- After: the call carries `curriculumContext` with `objectives[0].text` = the canonical objective verbatim, `standards`, `gradeTarget`, `curriculumVersionId`, `prerequisiteBridge`, `accessConstraints` (reading demand, required accommodations…), `pinnedSources`, `instructionContractDigest`. A cell whose contract has `sources.required: true` and nothing pinned returns `{ outcome: "failed", reason: "required_sources_missing" }` without calling the model. **2 passed**.
- Still true and unchanged: no chunk-level retrieval is bound at prepare, so `pinned` is empty and `required` is false — now stated by the contract instead of a hard-coded placeholder. The source-integrity gate still reports `not-run` for it; that is **unresolved**, not a pass, in the conformance record.

## R04 — cache identity did not bind the full curriculum and adaptation contract (code defect)

- Before: `dbScriptStore.loadActive` queried `(tutor, skill, gradeTarget, deliveryLevel, readingDemand, accessPlanClass, locale, promptVersion, modelPolicyVersion, status)`; `curriculum_version_ref` was stored and never looked up; a hit rebuilt a receipt against the current request. `services/learning-svc/tests/r04-cache-identity.test.ts`: **import error** (`scriptGroundingKey` did not exist).
- After: `scriptGroundingKey(cell)` commits to curriculum version id + digest, objective id + text, standards, target grade / objective band / status, bridge ids, content-relevant access fingerprint, language pair, pinned source digests, authorization scope (tenant-scoped sources never share across tenants), and prompt / model-policy / schema / grounding-gates / contract versions — and to nothing learner-identifying. The DB lookup binds `generated_lesson_scripts.grounding_key` (migration 0306; legacy NULL rows never match). On a hit, the row's stored `generation_inputs.groundingKey` must equal the current key or the serve fails typed `cached_inputs_mismatch`; the receipt's curriculum/source fields come from the ORIGINAL inputs and carry `cacheProvenance`. **4 passed** (key changes with version / objective / digest / access / language pair / scope; identical across learners; tenant-scoped sources differ by tenant; the where-clause references `grounding_key`).
- DB effect: new columns `generated_lesson_scripts.grounding_key`, `generation_inputs`; index `generated_lesson_scripts_grounding_key_idx`. Migration applied on a local Postgres 16 and verified with `\d`.

## R05 — alternate and degraded paths could lose the adaptive guarantee (code defect + deployment evidence gap)

- Before: `apps/web/src/lib/api/lesson-shell.ts` `dual()` fell back to `/api/lesson-shell/prepare` on SERVICE_UNCONFIGURED / UNREACHABLE / 502 / 503, and `apps/web/src/server/services/lesson-shell/store.ts` composed an authored template with no planner, no scaffold rung, no approved revision, no contract. `scripts/check-adaptive-no-bypass.mjs` never inspected that file.
- After: `serve-policy.ts` `webLocalLessonServeDecision()` — in production the mirror returns `tutor_unavailable { reason: "learning_service_unavailable", retryable: 1 }` before touching any state unless `AIVO_WEB_LOCAL_LESSON_SHELL=true`; outside production unchanged. `serve-policy.test.ts` pins it. The no-bypass gate now requires the guard string in `store.ts`. Mobile imports the same web hook/transport by alias and has no mirror of its own, so the same refusal applies.
- Also in learning-svc: an approved-profile read failure still plans with null access evidence (logged) — the contract now records `profileReviewStatus: null` for such a serve so it is visible; a hard refusal there is a product decision left for the fallback workstream (PR 3). The `llm_preferred` authored fallback and the certified-variant gate now pass through the same conformance check as every other source.
- **Unavailable evidence**: whether each path is reachable in production was not tested from this session (no deployment access).

## R06 — measurement is provisional and not a baseline for every tutor (configuration omission + unavailable evidence)

- Not changed by this work. The bank, Discovery blueprint and grade-precision layer were read and inventoried (see the traceability matrix). The instruction contract now carries the knowledge estimate's **state and sufficiency** per subject (`not_assessed` for every non-Discovery tutor) so a lesson never implies a measured level it does not have. Real calibration and subject-entry diagnostics are Workstream 2 / PR 4 with their human owner.

## R07 — progression had stale-evidence and evidence-volume risks (code defect)

- Scaffold: `applyScaffoldEvidence` on two successive sessions `attempted=1, correct=1` lowered the initial below-grade rung 2 → 1. `services/learning-svc/tests/r07-scaffold-minimum-evidence.test.ts`: **2 failed / 4** before. After: a session below `PROGRESSION_POLICY.fadeMinItemsPerSession` (4) is insufficient — neither advances nor resets the streak — and a rung fades only when the streak carries ≥ `fadeMinItemsAcrossStreak` (8) items. **4 passed**. The brain-svc owner fold (`inbox.py`) mirrors the same floor; its pytest (`test_inbox_adjudication.py`, 17 passed) includes the same case. Support still restores a rung immediately regardless of item count.
- Mastery: prepare treated a skill as mastered if ANY of the last 50 sessions scored ≥ 70; completion snapshots used the MAXIMUM of the last 25. `services/learning-svc/tests/r07-skill-evidence-state.test.ts`: **module not found** before. After: `deriveSkillEvidenceState` (recency-ordered, regression-aware, freshness-aware, policy minimum observations) is the one reading; `masteredSkillIdsFrom` feeds the sequencer and `snapshotScoresFrom` feeds completion snapshots. Sessions `[40 (newest), 85, 80]` → `status: regressed`, not mastered; snapshot = 40, not 85. **5 passed**.
- Thresholds live in `packages/pedagogy/src/adaptive/progression-policy.ts` with `approval.status = "pending_owner_approval"`; they were not tuned to tests.

## Regression suite status after the fixes

- `@aivo/pedagogy` vitest: 74 passed (incl. 4 R02 + 9 contract tests).
- `@aivo/lesson-shell` vitest: 372 + 5 selection tests passed.
- learning-svc full suite (`tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts`) against a local Postgres 16 with all migrations incl. 0306 applied: first run 564 passed / 3 failed. All three failures were test doubles that returned or inserted cache rows without the new original-inputs record (`lesson-metrics`, `lesson-source-provenance` ×2); after making `dbScriptStore.save` compute the grounding key and inputs itself and giving the fakes an inputs record, those files pass (4, 17) alongside generator (16), generator grounding (10), grounding gates (28), scaffold (6), sequencer / decision / explanation (23) and R02/R03/R04/R07 (15).
- `scripts/check-adaptive-no-bypass.mjs` (extended) and `scripts/check-curriculum-target-no-bypass.mjs`: pass.
- brain-svc `tests/test_inbox_adjudication.py`: 17 passed.
