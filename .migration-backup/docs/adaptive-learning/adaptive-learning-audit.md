# Adaptive-Learning Correction Initiative — Phase-1 Audit

- **Repo:** `AIVO-LEARNING-ENTERPRISE-READY` · branch `claude/aivo-adaptive-learning-validation-otkylh`
- **Audited at:** 2026-07-04 · HEAD `1aea55c` (`feat(gates): adaptive no-bypass CI gate + remaining negative guarantees`)
- **Remediation range studied:** `60ced83..7a2ab34` (17 commits) plus the initiative's core commits `3b62333` (three-concept contracts, resolvers, planner — wired and persisted) and `1aea55c` (no-bypass CI gate + negative guarantees).
- **Method:** direct code inspection of every cited file; no requirement is credited on the strength of prompt text, docs, or type definitions alone. Per the spec's skepticism list, an adaptation counts only when it is **data-represented + policy-resolved + measured**.
- **Working-tree note:** this branch is under active development. Findings distinguish **committed** state (release-cut truth at `1aea55c`) from **uncommitted working-tree** state (in flight at audit close; see Appendix A). Final statuses are graded against the working tree at audit close, with committed/uncommitted noted per finding.

---

## 1. Executive summary

Before this initiative, the honest description of "adaptive learning" in this codebase was: a real server-side IRT baseline that wrote a theta, a static grade field, a boolean render-flag profile, and a set of prompts asking the LLM to adapt. The remediation (`60ced83..7a2ab34`) and the adaptive-core commits (`3b62333`, `1aea55c`) changed that materially:

**What is now genuinely true (committed, verified in code):**

- **The three-concept separation exists in code and in data.** `gradeTarget` (enrolled-grade curriculum target) and `deliveryLevel` (access/presentation band, ≤ target, per subject) are distinct fields resolved server-side (`services/learning-svc/src/services/grade-target.ts:26-34`, `packages/scoring/src/delivery-level.ts:105-114`), and mastery is a third axis (BKT + per-lesson six-state evidence).
- **A deterministic adaptive lesson planner runs for every lesson-mode prepare** (`services/learning-svc/src/routes/lesson-shell.ts:544`, `services/learning-svc/src/services/adaptive-lesson-planner.ts:85`): it resolves the standards-anchored curriculum target (`resolveCurriculumTarget`), the 13-field evidence-based `AccessPlan` (`resolveAccessLevel`), the prerequisite bridge, and the persisted scaffold rung — and **persists the plan, its explanations, and honest mastery evidence** to four new tables (drizzle migration `0151_adaptive_learning_core.sql`, committed). Verified live on Postgres by the orchestrator's golden-path run: 21 plan rows, 31 explainability rows, 11 evidence rows including `mastered_with_support` @ support level 2.
- **The target cannot be silently lowered.** By construction: `resolveCurriculumTarget` has no input through which access evidence can move the target (`packages/pedagogy/src/adaptive/curriculum-target.ts:53-55`; only an `authorizedModifiedTarget` carrying `authorizedBy` may), delivery level is clamped to ≤ enrolled grade (`delivery-level.ts:111-113`), and negative tests pin never-lower, AAC ≠ comprehension, motor access ≠ cognitive estimate, and diagnosis-is-not-an-input (`packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts:36,111,118,162,176`).
- **Explainability is persisted, audience-specific data**, not a transient string: `adaptive_explainability_events` rows carry learner/parent/teacher summaries for target choice, reading-demand cap, read-aloud, AAC, prerequisite bridge, and scaffold fade/restore (`adaptive-lesson-planner.ts:158-186,252-267`; fade/restore writes at `lesson-shell.ts:1211-1233`).
- **Support is finally distinguishable from ability.** Solve-together outcomes flow to BKT as source `lesson_step_supported` (`mastery-signal-emitter.ts:225`), the six-state classifier separates `mastered_independent` / `mastered_with_support` / `emerging` / `prerequisite_gap` / `access_barrier` / `not_assessed` (`adaptive-lesson-planner.ts:276-291`), and bridge skills never credit the target standard (`:314`).
- **A structural no-bypass CI gate** (`scripts/check-adaptive-no-bypass.mjs`, wired at `.github/workflows/ci.yml:49`) fails the build if any lesson path stops flowing through the planner, if the never-lower construction is weakened, if the two-axis leveling instruction or forced skill codes disappear, or if the canonical-scenario / negative tests are removed. The canonical Grade-4-target / Grade-2-delivery scenario is an executable integration test that runs against real Postgres in CI (`services/learning-svc/tests/golden-path-adaptive.test.ts`; CI job `billing-integration` supplies `DATABASE_URL` and runs the learning-svc suite).

**What is honestly not yet true:**

- **The canonical learner adaptive profile row is not yet written.** `learner_adaptive_profiles` (per-domain placements with independent/supported/instructional levels, structured access profile, sourced accommodations, `profileVersion`) is committed schema with no writer; the persisted reality is still fragmented across `learner_profiles` (unversioned upsert), `brain_states` JSONB, and `learner_accessibility_prefs`. A profile writer plus a dynamic-assessment (teach–prompt–retest) baseline pass are in the working tree, uncommitted, at audit close (Appendix A).
- **The strongest closed-loop paths are default-OFF**: generated leveled scripts + the prerequisite skill walk (`AIVO_FEATURE_GENERATED_LESSONS`) and the BKT store feed/read (`AIVO_MASTERY_MODEL_ENABLED`). In default configuration the loop that changes future lessons is scaffold fading + the parent-approved delivery-level ratchet.
- **No teacher surface** shows target standard, access level, prerequisite gaps, scaffold level, or with/without-support mastery — the data now exists (persisted teacher-facing summaries and evidence rows) but nothing renders it. Parent explainability likewise has persisted rows and no reader yet.
- **Mobile learners bypass the adaptive lesson shell** (beat/agentic path only), so scaffold fading and upward-ratchet signals never run for mobile-originated lessons.
- **AI guardrails remain warn-mode at key seams**: responsible-ai evaluation is fire-and-forget on the live generation path, `/tutor/chat` has no ai-svc quality gate, and there is no validator that generated content stays on the target standard (only the forced-verbatim skill code). An accommodation-honoring compliance gate + AccessPlan prompt contract is in flight in ai-svc (uncommitted).

Bottom line: **8 of 20 requirements moved materially this initiative; none regressed.** Final tallies: 0 implemented-in-full without caveats, **18 partial**, **2 missing** (R12 teacher surface; R06's planner exists but the specified stage model does not — see findings; R06 is graded partial, R12 and none other graded missing... see the matrix for exact grades: 1 missing, 19 partial).

---

## 2. The three-concept model, mapped to current code

The spec's core demand is that these three concepts be independent, data-represented axes. Current mapping:

### 2.1 Curriculum target ("what the learner is entitled to learn")

| Aspect | Where it lives | Status |
|---|---|---|
| Enrolled/target grade | `learners.gradeLevel` (`packages/db/src/schema/learners.ts:30`), `brain_states.curriculum_alignment.grade_band` | committed |
| Server-side resolution | `resolveGradeTargets` (`services/learning-svc/src/services/grade-target.ts:36-100`) — alignment → learner row → typed 422, never a constant fallback | committed |
| Standards anchoring | `resolveCurriculumTarget` (`packages/pedagogy/src/adaptive/curriculum-target.ts:53-80`) — framework, standardCode, unit, objective, prerequisiteSkills from skill-graph `frameworkRefs`; sequencer returns standards metadata (`skill-sequencer.ts`) | committed, wired via planner |
| Source hierarchy | Full 6-level hierarchy in Python `services/brain-svc/.../curriculum_resolver.py:216-247` (teacher_uploaded_plan > school > district > jurisdictional > homeschool/grade fallback) — **but consumed only as provenance**; the wired TS resolver honors 3 of 6 sources (teacher_plan, homeschool_curriculum, aivo_default; `curriculum-target.ts:61-66`) | partial |
| Never-lower guarantee | By construction (`curriculum-target.ts:54-55`), by clamp (`delivery-level.ts:111-113`), by window ceiling (`skill-sequencer.ts:73-74`), pinned by tests (`adaptive-resolvers.test.ts:36-56,111-142`) and by the CI gate (`check-adaptive-no-bypass.mjs` check #3) | committed |
| Per-lesson persistence | `adaptive_lesson_plans.target_standard` (`packages/db/src/schema/adaptive.ts:73`), written on every planned lesson (`adaptive-lesson-planner.ts:224-243`) | committed |

### 2.2 Access level ("how content must be presented") — never a synonym for ability

| Aspect | Where it lives | Status |
|---|---|---|
| Delivery band (per subject) | θ → offset policy `deliveryLevelFromTheta` (`packages/scoring/src/delivery-level.ts:91-114`), per-subject `curriculum_alignment.delivery_levels` keyed by `canonicalSubjectKey` | committed |
| AccessPlan (13 fields) | `resolveAccessLevel` (`packages/pedagogy/src/adaptive/access-plan.ts:87-224`): languageComplexity, readingDemand, visual/audioSupport, responseMode, choiceCount, stepSize, examplesRequired, hintPolicy, promptHierarchy, breakPolicy, estimatedSessionLengthMinutes, scaffoldLevel — evidence-keyed (baseline modality, frustration tolerance, accommodations, scaffold rung), explicitly never diagnosis-keyed | committed, resolved per lesson by the planner |
| Enforcement (measured) | Flesch-Kincaid readability gate vs delivery level with corrective regeneration (`services/ai-svc/.../quality_gate.py:_gate_readability`, `routes/generate.py:111-158`); scaffold rung → concrete composition supports (`packages/lesson-shell/src/compose.ts:64-99`); choiceCount + accommodation text checks in flight (uncommitted `quality_gate.py`) | partial — hintPolicy/promptHierarchy/breakPolicy/sessionLength not yet enforced downstream |
| Hand-off to generation | `brainContext.access_plan` on generation requests (`lesson-shell.ts:596-601`); ai-svc prompt AccessPlan contract block in flight (uncommitted `prompt_builder.py:_build_access_plan_block`) | partial |
| Learner-set access prefs | `learner_accessibility_prefs` (`learners.ts:93-99`), `@aivo/accessibility-contract`, `@aivo/aac-bridge` runtime — parent/learner-set, flows into delivery, **not produced by assessment** | committed (separate system) |

### 2.3 Mastery level ("what the learner has demonstrated, at what support level")

| Aspect | Where it lives | Status |
|---|---|---|
| Continuous model | BKT per (learner, skill): `learner_skill_mastery` + `mastery_observations` (`packages/db/src/schema/learner-skill-mastery.ts:12-63`), `mastery-svc/services/bkt.py` — single-dimension, behind `AIVO_MASTERY_MODEL_ENABLED` (default OFF) | committed, flag-gated |
| Support distinction (measured) | Server grading emits `correct / incorrect / support` (`packages/lesson-shell/src/score.ts:41-53,186-195`); supported answers reach BKT as `source: "lesson_step_supported"` (`mastery-signal-emitter.ts:225`) | committed |
| Six honest states | `MasteryEvidenceOutcome` produced by `classifyMasteryOutcome` (`adaptive-lesson-planner.ts:276-291`) and persisted per (session, skill) with supportLevel, standardCode, targetGrade, confidence to `adaptive_mastery_evidence` (`adaptive.ts:93-128`); bridge skills never credit the standard (`:314`); access-barrier inferred from accessibility fallback events | committed (evidence layer) |
| What still gates next-skill choice | `lessonSessions.masteryAfter ≥ 70` folded into `masteredSkillIds` (`lesson-shell.ts:520-529`) — the six-state evidence and BKT store are **not yet** the sequencer's input | gap |
| Support ladder | `brain_states.scaffold_levels` 0–3 per-skill rung, fade slow / restore fast (`scaffold-fading.ts:60-100`, migration `0150`) | committed |

---

## 3. Per-requirement findings

Severity scale: critical / high / medium / low (severity reflects remaining learner impact of the gap, not historical state).

---

### R01 — Multidimensional baseline assessment

- **ID:** R01 · **Severity:** high · **Final status:** partial
- **Current behavior:** A server-authoritative adaptive 2-PL IRT baseline with per-subject θ (`packages/adaptive-baseline/src/index.ts:659 estimateSubjectThetas`), per-item Elo calibration (`:372`, `packages/item-bank/src/calibration.ts`), subject-balanced item selection (`:300-356`), frustration/kindness ceiling (`:197`), and honest stop rules incl. placement stability (`:462`). Output is a genuine multi-signal `LearningProfile` (`:526`): modalityFit, processingSpeedMs, frustrationRate, attentionRunLength, thetaPlacement, frustrationTolerance — not just a score. Decision provenance (evidence, ruleVersion, confidence, effectiveAt) is persisted to `brain_profile_changes` (`services/assessment-svc/src/services/baseline-decision-provenance.ts:67`; `baseline-run.ts:377-389`). Pool spans 7 academic subjects (`packages/item-bank/src/seed-baseline-fallback.ts:34-41`). **In flight (uncommitted at audit close):** a dynamic-assessment supported-retest pass — missed items re-served with a support prompt (hint / visual_model / worked_example), answers kept in a separate ledger that never contaminates θ, with run phases `independent → supported_retest → done` and anti-smuggling checks (`packages/adaptive-baseline/src/index.ts` +95 lines, `services/assessment-svc/src/services/adaptive-baseline-runner.ts` +190 lines).
- **Required behavior:** Academic + access domains + executive function + dynamic teach–prompt–retest tasks; outputs independent level, supported level, access supports, prompting strategy, confidence, provenance.
- **Affected learner impact:** Without a supported pass and access-domain measurement, a learner who can't show knowledge through the fixed touch-MCQ surface is placed low and served low; supported potential (ZPD) is invisible at intake.
- **Frontend files:** `apps/web/src/app/onboarding/baseline-adaptive/page.tsx` (one-item-at-a-time touch-MCQ only; no access-mode variation, no retest UI yet); `apps/web/src/app/api/onboarding/baseline-config/route.ts`.
- **Backend files:** `packages/adaptive-baseline/src/index.ts`; `services/assessment-svc/src/services/adaptive-baseline-runner.ts`, `bank-calibration.ts`, `routes/baseline-run.ts`; `baseline-decision-provenance.ts`.
- **Database entities:** `adaptive_baseline_sessions`, `learner_profiles`, `baseline_item_response_logs` (`packages/db/src/schema/assessments.ts:161-240`), `brain_profile_changes`.
- **AI/tutor files:** baseline output feeds `derive_adaptation_profile` (`services/brain-svc/.../adaptation_profile.py:232`) and grade-target resolution.
- **Fix implemented:** commits `ed3237f` (IRT baseline is THE production baseline), `3cac087` (subject balancing + reachable stop rules), `2989359` (Elo calibration from real responses); supported-retest pass in flight (uncommitted).
- **Tests added:** `packages/adaptive-baseline/src/__tests__/adaptive-baseline.test.ts`, `phase1-balance-stop.test.ts`; `packages/item-bank/src/__tests__/calibration.test.ts`.
- **Verification evidence:** engine unit tests green; runner enforces sequence integrity/anti-spoof; per-subject θ verified in golden-path seeding (delivery_levels.math="2").
- **Still missing:** access domains (reading access, response mode, attention) as assessed constructs — items are skill-tagged MCQ only (`packages/item-bank/src/types.ts:41`); EF measured only as static MCQ knowledge feeding overall θ, not an EF construct output (`seed-executive-function.ts`; `@aivo/executive-function` is tutor-runtime only); prompting-strategy output; confidence on the persisted profile row (exists only inside the provenance record, `confidenceFromItems`); retest UI on web/mobile; commitment of the in-flight dynamic pass.

---

### R02 — Canonical multidimensional learner adaptive profile (persisted + versioned)

- **ID:** R02 · **Severity:** high · **Final status:** partial
- **Current behavior:** The canonical contract now exists **committed**: `LearnerAdaptiveProfile` (`packages/pedagogy/src/adaptive/types.ts:98-112`) with `enrolledGrade`, `targetCurriculumGrade`, `academicPlacements: Record<subject, DomainPlacement>` (targetGrade / currentInstructionalLevel / currentIndependentLevel / currentSupportedLevel / confidence / evidenceSources, `:30-41`), `AccessProfile` (responseMode, choiceCountMax, instructionChunkSize, processingTimeMultiplier, requiresReadAloud, requiresAAC, `:53-67`), `CognitiveLearningProfile` (`:69-78`), and `AccommodationEntry` with source + required + confidence (`:80-89`). The matching table `learner_adaptive_profiles` with `profile_version` is committed (`packages/db/src/schema/adaptive.ts:20-54`; migration `0151_adaptive_learning_core.sql`). **But no code writes or reads that table yet.** The persisted reality remains fragmented: `learner_profiles` (θ + signals, unversioned UPSERT overwrite, `assessments.ts:169`), `brain_states` JSONB (mastery_levels, functioning_level_profile, untyped `active_accommodations` token array `brain.ts:44`, curriculum_alignment, scaffold_levels; versioned via `version` + snapshots), `learner_accessibility_prefs` (parent-set booleans, `learners.ts:93-99`). The tutor-facing profile is a read-time derived view (`adaptation_profile.py:232-347`) that flattens the required shape (targetGradeLevel == enrolled grade; single ability band; flat accommodations).
- **Required behavior:** One canonical, persisted, versioned profile with per-domain placements (incl. independent vs supported levels), structured access profile, cognitive/EF profile, and sourced accommodations.
- **Affected learner impact:** Every consumer re-derives its own partial view; independent-vs-supported levels exist nowhere per domain, so "can do with help" is invisible to placement.
- **Frontend files:** none render or edit the canonical profile (brain-profile parent tab shows the older JSONB view: `apps/web/src/app/parent/learners/[learnerId]/brain-profile/page.tsx`).
- **Backend files:** contract `packages/pedagogy/src/adaptive/types.ts`; fragmented writers: `services/assessment-svc/src/routes/baseline-run.ts:319-351`, brain-svc clone/amend.
- **Database entities:** `learner_adaptive_profiles` (committed, unwritten); fragments: `learner_profiles`, `brain_states`, `learner_accessibility_prefs`, `learner_brain_profiles.revision`, `brain_profile_changes`, `brain_state_snapshots`.
- **AI/tutor files:** `services/brain-svc/src/brain_svc/services/adaptation_profile.py` (derived view, not canonical).
- **Fix implemented:** contract + versioned table committed in `3b62333`. Profile **writer** not yet present (in flight per orchestrator; not in working tree at audit close beyond the baseline-runner dynamic-pass plumbing).
- **Tests added:** `packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts` (contract-level); none for profile persistence (no writer exists).
- **Verification evidence:** `grep learnerAdaptiveProfiles` across `services/` returns only the planner's schema import — confirmed no writer/reader of the profile table.
- **Still missing:** the profile writer/rebuild path (baseline finalize → `learner_adaptive_profiles` row with per-domain placements incl. supported levels from the dynamic pass); read API; migration of accommodations from untyped tokens to sourced `AccommodationEntry`; EF/cognitive profile population; profile-revision append on change.

---

### R03 — Six-state skill/mastery model with support-level + modality + evidence

- **ID:** R03 · **Severity:** medium · **Final status:** partial
- **Current behavior:** The six states are now **produced and persisted, per lesson**: `classifyMasteryOutcome` (`services/learning-svc/src/services/adaptive-lesson-planner.ts:276-291`) classifies each (session, skill) into `mastered_independent` (≥80% unaided, no supports, rung ≤1) / `mastered_with_support` / `emerging` / `prerequisite_gap` (low ratio on a bridge skill) / `access_barrier` (low ratio + accessibility fallback events) / `not_assessed`, written to `adaptive_mastery_evidence` with `support_level` (scaffold rung), `standard_code` (null for bridge skills — a bridge never credits the standard), `target_grade`, `attempted/correct/hints_used`, `confidence` (`adaptive.ts:93-128`; write at `lesson-shell.ts:1272-1296`). Supported answers are separately visible to BKT (`lesson_step_supported`, `mastery-signal-emitter.ts:225`). The support ladder is measured behavior (`score.ts` `correct/incorrect/support`).
- **Required behavior:** the six states tracked per standard+skill+support-level+modality with evidence, as the model of record.
- **Affected learner impact:** largely addressed at the evidence layer; residual: the states do not yet drive selection, so a learner mastered-with-support is still treated as not-mastered by the sequencer.
- **Frontend files:** none render the six states.
- **Backend files:** `adaptive-lesson-planner.ts:276-331`; `mastery-signal-emitter.ts:167-227`; `services/mastery-svc/.../bkt.py` (still single-dimension continuous); `aggregate.py:25-32` (legacy 5 bands).
- **Database entities:** `adaptive_mastery_evidence` (committed, written); `learner_skill_mastery` + `mastery_observations` (committed; no support/modality columns, but observation `source` now distinguishes supported); `brain_states.scaffold_levels`.
- **AI/tutor files:** evidence outcomes not yet fed into tutor context or sequencer.
- **Fix implemented:** `3b62333` (classifier + persistence), `1aea55c` (`lesson_step_supported`), `30bad46` (item-level observations), `2d625b6` (real signals).
- **Tests added:** golden-path exercises the write path end-to-end on real Postgres; `scaffold-fading.test.ts` pins support semantics. No dedicated classifier unit test yet.
- **Verification evidence:** live golden-path run produced 11 evidence rows incl. `mastered_with_support` @ support level 2 (orchestrator-verified on Postgres); code path confirmed at `lesson-shell.ts:1272-1296`.
- **Still missing:** `modality` column exists (`adaptive.ts:111`) but `persistMasteryEvidence` never sets it — modality is not captured per evidence row; no per-standard rollup (rows are per-lesson evidence, not an aggregated mastery state of record); sequencer/BKT do not consume the six states; `hints_used` hardcoded 0 (`adaptive-lesson-planner.ts:319`); attention-type struggle not represented.

---

### R04 — Server-side curriculum target resolver (standards-anchored, source hierarchy, never lowers)

- **ID:** R04 · **Severity:** medium · **Final status:** partial
- **Current behavior:** Two resolvers. **(A) Wired TS resolver** (`packages/pedagogy/src/adaptive/curriculum-target.ts:53-80`), called by the planner on every planned lesson: produces the spec's `CurriculumTarget` (framework, standardCode, standardDescription, unit, lessonObjective, prerequisiteSkills, targetSkillId, curriculumSource) anchored to skill-graph `frameworkRefs` (real codes like CCSS-Math 4.NF.A.1 via the sequencer's standards metadata); target = enrolled grade unless an `authorizedModifiedTarget` with `authorizedBy` is supplied — access evidence has no input by which to lower it. Persisted per lesson at `adaptive_lesson_plans.target_standard`. **(B) Python resolver** (`services/brain-svc/.../curriculum_resolver.py`): full 6-source hierarchy in code (`source_precedence` :216-228: teacher_uploaded_plan > school > district > jurisdictional > grade fallback; homeschool branch), standards validated against curriculum-svc (`_validate_standards` :822-867), provenance stamped — but learning-svc consumes it **only as provenance strings** (`sessions.ts:179-212` discards standards/objectives/units).
- **Required behavior:** one standards-anchored resolver honoring the full teacher_plan > school > district > jurisdictional > homeschool > aivo_default hierarchy; never silently lowers.
- **Affected learner impact:** school/district/jurisdictional curriculum choices do not yet shape the wired target — a district-configured scope-and-sequence is invisible to the planner.
- **Frontend files:** n/a (server-side requirement); no surface displays the resolved target yet.
- **Backend files:** `curriculum-target.ts`; `grade-target.ts`; `curriculum_resolver.py`; `skill-sequencer.ts` (standards metadata).
- **Database entities:** `adaptive_lesson_plans.target_standard` (written); `curriculum_frameworks/skills/prereqs` (`curriculum.ts:66-105`); `learners.curriculumFramework/Source`.
- **AI/tutor files:** generation receives `grade_target` (required, no silent default, `generate.py:40-43`); prompt carries the two-axis instruction pinned by the CI gate.
- **Fix implemented:** `3b62333` (resolver + wiring + persistence + sequencer standards metadata); `60ced83..7a2ab34` (gradeTarget/deliveryLevel separation, 422 on unresolvable grade — the old silent `|| "THIRD"` fallback is dead, `grade-target.ts:5-15`).
- **Tests added:** `adaptive-resolvers.test.ts:20-75` (target resolution + never-lower); `grade-target.test.ts` (per-subject, no hardcoded grade); no-bypass gate check #3.
- **Verification evidence:** golden path asserts `grade_target="4"` with `delivery_level="2"` on the generation request (`golden-path-adaptive.test.ts:198-200`).
- **Still missing:** wired resolver honors only 3/6 sources (`curriculum-target.ts:61-66` — no school/district/jurisdictional branch); the two resolvers are not unified (Python's validated hierarchy vs TS's wired shape); residual silent-lower vector: `pickNextSkill` selects lowest-band-first within [delivery..target] so a lesson's *objective skill* can sit below grade with only the plan's targetStandard recording the grade anchor (`skill-sequencer.ts:103-127`) — acceptable as bridge-first pedagogy but should be monitored via evidence rows.

---

### R05 — Server-side access-level resolver producing a subject-specific AccessPlan

- **ID:** R05 · **Severity:** medium · **Final status:** partial (resolver implemented + wired; downstream enforcement partial)
- **Current behavior:** `resolveAccessLevel` (`packages/pedagogy/src/adaptive/access-plan.ts:87-224`) is committed and runs inside the planner for **every** lesson-mode prepare. It produces all 13 required fields (languageComplexity, readingDemand, visualSupport, audioSupport, responseMode, choiceCount, stepSize, examplesRequired, hintPolicy, promptHierarchy, breakPolicy, estimatedSessionLengthMinutes, scaffoldLevel), keyed on evidence (baseline modality order, frustration tolerance, accommodation tokens, scaffold rung, functioning level) and explicitly never on diagnosis (`:1-14`). Subject-specific split verified: readingDemand floors to reading access while languageComplexity stays at the subject's delivery band (`:106-109`). Every non-default decision emits an `AdaptationExplanation`. The plan is persisted per lesson (`adaptive_lesson_plans.access_plan`) and forwarded to generation as `brain_context.access_plan` (`lesson-shell.ts:596-601`). **Measured enforcement today:** FK readability vs delivery level (blocking, with corrective regeneration); scaffold rung → composition supports. **In flight (uncommitted):** ai-svc renders the plan as a deterministic prompt contract (`_build_access_plan_block`, `prompt_builder.py`) and the quality gate enforces `choiceCount` on LESSON_SHELL JSON plus text-checkable accommodations (`quality_gate.py:_gate_compliance`, with honest "unenforceable" notes for non-text-checkable ones).
- **Required behavior:** as implemented, plus enforcement of the full plan.
- **Affected learner impact:** hintPolicy / promptHierarchy / breakPolicy / sessionLength are resolved and persisted but nothing yet delivers or measures them — a learner entitled to immediate hints still gets the shell's default hint behavior.
- **Frontend files:** learner client still consumes the coarser boolean `RenderProfile` (`packages/lesson-shell/src/types.ts:179-195`); no AccessPlan-aware rendering.
- **Backend files:** `access-plan.ts`; `adaptive-lesson-planner.ts:148-156`; `lesson-shell.ts:544-601`.
- **Database entities:** `adaptive_lesson_plans.access_plan` (written); `learner_adaptive_profiles.access_profile` (unwritten).
- **AI/tutor files:** `content-generator`/`lesson-script-generator` pass-through; ai-svc prompt block + choiceCount gate (uncommitted).
- **Fix implemented:** `3b62333` (resolver, wiring, persistence); ai-svc contract + gate in flight.
- **Tests added:** `adaptive-resolvers.test.ts:77-160` (incl. AAC ≠ comprehension `:118`, functioning-level ≠ language band `:132`, motor modes `:162`, diagnosis-not-an-input `:176`); ai-svc `test_prompt_builder.py`/`test_quality_gate.py` additions (uncommitted).
- **Verification evidence:** plan rows verified live (21 rows on golden-path Postgres run); no-bypass gate pins `access_plan: adaptivePlan.accessPlan` in the route.
- **Still missing:** enforcement/measurement of hintPolicy, promptHierarchy, breakPolicy, sessionLength; `baseline.readingDifficulty` evidence not passed by the route caller (`lesson-shell.ts:554-563` passes modalityOrder + frustrationTolerance only); shell/client rendering from the plan rather than `RenderProfile`; commit of the in-flight ai-svc enforcement.

---

### R06 — Adaptive lesson planner (target × access × mastery × prereq gaps × interests; 8 stages)

- **ID:** R06 · **Severity:** medium · **Final status:** partial
- **Current behavior:** `planAdaptiveLesson` (`services/learning-svc/src/services/adaptive-lesson-planner.ts:85-198`) is the committed, deterministic single assembly point, run for every lesson-mode prepare (`lesson-shell.ts:544`) and pinned by the CI gate ("no lesson-mode path may bypass it"). It combines resolved curriculum target × AccessPlan × durable mastery evidence (masteredSkillIds) × an explicit **prerequisite bridge** (≤2 unmastered prerequisites of the target skill, taught on the way to the target, never substituted for it, `:120-139`) × the persisted scaffold rung. The plan (target/access/bridge/scaffold journey, plannerVersion, adaptationsApplied) is persisted; generation only writes words inside the plan. Composition remains the 6-stage lesson shell (`ready/learn/guided/practice/show/reflect`, `packages/lesson-shell/src/types.ts:20`) with scaffold-rung-driven supports (`compose.ts:64-99`).
- **Required behavior:** also: the 8 named stage types as distinct stages (warm entry, prerequisite bridge, grade-level concept w/ supports, guided practice, adaptive check, scaffold fade, transfer, reflection) and learner interests as a planning input.
- **Affected learner impact:** the bridge is plan data + skill-walk behavior, not a distinct in-lesson stage; there is no in-lesson adaptive check that re-routes mid-lesson, no transfer stage, and interests never personalize content.
- **Frontend files:** lesson shell renders the 6 fixed stages; no stage-level surface for bridge/transfer.
- **Backend files:** `adaptive-lesson-planner.ts`; `skill-sequencer.ts`; `stageplan-builder.ts` (teach/check beats only); `lesson-script-generator.ts`.
- **Database entities:** `adaptive_lesson_plans` (written: target_standard, access_plan, prerequisite_bridge, scaffold_start/end, mastery_evidence_plan, planner_version, adaptations_applied).
- **AI/tutor files:** generation receives target + delivery + access plan; interests (`packages/special-interest-engine`, `CognitiveLearningProfile.specialInterests`) have zero references in learning-svc.
- **Fix implemented:** `3b62333` (planner + persistence + bridge); `a176137`/`11a32ba` (leveled scripts + FK gate); `2d625b6` (skill walk).
- **Tests added:** golden-path (plan runs across 3 sessions; skills rotate); `skill-sequencer.test.ts` (window + prereq gating); no planner-unit test yet.
- **Verification evidence:** 21 plan rows live; no-bypass gate checks #1–2.
- **Still missing:** stage model — 4 of 8 stage types have no distinct representation (prerequisite bridge as a *stage*, adaptive check, scaffold fade as an in-lesson move, transfer); interests wiring; mid-lesson re-planning on failure-type; homework mode bypasses the planner (`mode === "lesson"` guard, `lesson-shell.ts:543`).

---

### R07 — Scaffold model with evidence-based movement and failure-type classification

- **ID:** R07 · **Severity:** medium · **Final status:** partial
- **Current behavior:** A persisted, evidence-based scaffold ladder exists: per-skill rung 0–3 on `brain_states.scaffold_levels` (migration `0150`), fade = 2 consecutive sessions ≥80% unaided with no solve-together; restore = one rung immediately on any support outcome ("support returns fast, fades slow", `scaffold-fading.ts:60-100`); IEP accommodations are never auto-faded (`:20-22`). Rungs drive concrete composition behavior (`compose.ts:64-99`). Every rung change now writes a persisted, audience-specific explainability event (`lesson-shell.ts:1211-1233`). Failure-type vocabulary exists at the **evidence** layer: `classifyMasteryOutcome` separates access-barrier vs prerequisite-gap vs emerging outcomes.
- **Required behavior:** S5..S1 (5-level) ladder; failure-type classification (access vs prerequisite vs attention vs conceptual) that *routes different responses*; target never auto-lowered.
- **Affected learner impact:** all in-lesson struggle still moves the same ladder the same way — an access failure and a conceptual failure both restore a rung; attention failures are not represented at all.
- **Frontend files:** none surface the rung (teacher/parent views pending).
- **Backend files:** `scaffold-fading.ts`; `adaptive-lesson-planner.ts:141-146,276-291`; `compose.ts`.
- **Database entities:** `brain_states.scaffold_levels`; `adaptive_lesson_plans.scaffold_start/scaffold_end`; `adaptive_explainability_events` (fade/restore rows); `adaptive_mastery_evidence.outcome`.
- **AI/tutor files:** rung → composition; rung → AccessPlan.scaffoldLevel tier mapping (`access-plan.ts:59-64`).
- **Fix implemented:** `2d625b6` (persisted fading), `3b62333` (scaffold journey on the plan + fade explanations + outcome vocabulary).
- **Tests added:** `scaffold-fading.test.ts:21-72` (fade/restore/clamp); golden-path drives 3 strong sessions.
- **Verification evidence:** rung semantics confirmed first-hand (`scaffold-fading.ts:24-43`); target orthogonality: the ladder has no grade input.
- **Still missing:** ladder is 4 rungs (0–3), not the spec's S5..S1 five (documented divergence — acceptable if productized, but the spec row stands); failure-type classification does not feed the ladder or the next plan (the classifier runs at completion for the evidence ledger only); attention/conceptual failure types absent; no differential response routing (access failure → access adjustment, prereq failure → bridge, etc.).

---

### R08 — Real-time response/observation capture flowing to backend

- **ID:** R08 · **Severity:** medium · **Final status:** partial
- **Current behavior:** The lesson-shell contract captures correctness (server-graded), `hintsUsed`, `clientMs`, `inputMode` (tap/type/voice), idempotent `clientEventId` (`packages/lesson-shell/src/types.ts:338-344`), persisted per answer to `lesson_shell_events` (`lesson-shell.ts:760-770`). Support/accessibility events flow via the event route: `hint_requested`, `break_started/ended`, `read_aloud_requested`, `explain_again_requested`, `another_way_requested`, `voice_fallback_used`, `chat_message` (`types.ts:371-391`). Accessibility fallback events now feed the access-barrier classification. Item-level correctness + supported flag flow to BKT observations.
- **Required behavior:** also prompt level, skips, frustration signals, support level as *captured* observations, on all client paths.
- **Affected learner impact:** on the Stage/beat path (web brain-turn + all of mobile) the "observation" is synthesized server-side from a 6-value signal enum (`observationFromSignal`, `apps/web/src/server/services/brain/turn.ts:27-36` hardcodes frustration/hints/seconds) — the tutor adapts to fabricated telemetry.
- **Frontend files:** `apps/web/.../StepActivity.tsx:20,81-127` (does not populate `clientMs`); `apps/web/src/lib/tutor-stage/useBeatRunner.ts:216-257` (sends only correctness + signal enum).
- **Backend files:** `lesson-shell.ts:687-830`; `turn.ts`; `orchestrator.ts:219`.
- **Database entities:** `lesson_shell_events` (committed, written); `mastery_observations` (latencyMs); `lesson_interactions.skipped` (web topology, unused by shell).
- **AI/tutor files:** synthetic frustration reaches the brain decision trace.
- **Fix implemented:** `3fc411c` (tutor can hear the learner — chat context), `30bad46` (item-level observations), `1aea55c` (supported flag to BKT).
- **Tests added:** `turn-chat-context.test.ts`; shell-path covered by lesson-shell tests.
- **Verification evidence:** event enum + answer schema confirmed at cited lines.
- **Still missing:** clientMs population by web client; prompt-level and support-level as captured (client-witnessed) fields; skip capture (shell 409s out-of-order instead of recording, `lesson-shell.ts:717-722`); real frustration signals (the `frustration_signal_detected` event exists in `packages/events` but only problem-session-svc emits it); mobile parity (beat path only); a structured accessibility-event stream beyond the two shell events.

---

### R09 — Closed mastery loop: evidence changes FUTURE lessons

- **ID:** R09 · **Severity:** high · **Final status:** partial
- **Current behavior:** The loop is real and closes through four paths: (1) **always-on** — scaffold rung from prior evidence changes the amount of support composed into the next lesson (`lesson-shell.ts:614-624` via `adaptivePlan.scaffoldRung`; `compose.ts`); (2) **always-on** — parent-approved delivery-level ratchet: ≥3 distinct on-grade skills → upward candidate (`progression-candidates.ts:115`) → parent approval → `apply-persistence.ts:110` writes `curriculum_alignment` → next generation re-levels; (3) **flag-gated (default OFF)** — the prerequisite skill walk skips mastered skills and rotates (`pickNextSkill`, requires `AIVO_FEATURE_GENERATED_LESSONS`); (4) **flag-gated (default OFF)** — BKT store feed/read (`emitMasteryObservations` / `resolveModelDelivery`, requires `AIVO_MASTERY_MODEL_ENABLED`). Evidence now also lands durably in `adaptive_mastery_evidence` per standard.
- **Required behavior:** evidence changes future lessons in the shipped default configuration, from one system of record.
- **Affected learner impact:** in default production config the content itself (skill choice, leveled scripts) does not adapt — only support amount and the human-approved level change do.
- **Frontend files:** parent approval surface `RecommendationApprovalsCard.tsx` (the ratchet's last mile).
- **Backend files:** `lesson-shell.ts:491-624,1082-1305`; `skill-sequencer.ts`; `mastery-signal-emitter.ts`; `progression-candidates.ts`; `apply-persistence.ts`; `mastery-model-client.ts`.
- **Database entities:** `lessonSessions.masteryAfter` (the sequencer's actual input); `learner_skill_mastery`; `adaptive_mastery_evidence`; `brain_states.scaffold_levels`; `profile_recommendations_v2`.
- **AI/tutor files:** generation re-levels from alignment; mastery context reaches prompts (`60ced83`).
- **Fix implemented:** `2d625b6` (close the loop upward), `a794f99` (stretch), `416a406` (parent surface), `3b62333` (evidence ledger).
- **Tests added:** `golden-path-adaptive.test.ts` (3 sessions: leveled generation, in-band graph skills, 3 distinct rotating skills, qualifying upward-candidate payload — on real Postgres in CI); `progression-candidates.test.ts`; `apply-persistence.test.ts`.
- **Verification evidence:** golden path green in CI (`billing-integration` job supplies DATABASE_URL); hop-by-hop trace confirmed.
- **Still missing:** default-ON decision (or per-tenant enablement) for the skill walk + generated scripts and the BKT store; a unified system of record (sequencer reads session JSONB, not `learner_skill_mastery` or the six-state evidence); one executable cross-service test of apply → re-level (recommendation apply is stubbed in golden path).

---

### R10 — All 14 tutors receive profile + target + access plan + mastery; deterministic policy bounds the LLM

- **ID:** R10 · **Severity:** medium · **Final status:** partial
- **Current behavior:** Exactly 14 tutors (`services/tutor-svc/src/modes/registry.ts:36-51`; 14 content packs; 14 subject brains). Structured context reaches generation: `functioning_level` + `brain_context` (sensory/IEP/accommodations), required `grade_target` + `delivery_level` (`generate.py:40-55`), mastery signals (`current_mastery`, `mastery_trend`, `attempts_on_current_topic` — no longer dropped, `60ced83`), and now `brain_context.access_plan` on the lesson-shell generation path. Deterministic policy in code: closed action vocabulary + per-functioning-level action gates (`tutor-sdk/agent-policy.ts`, `validate.ts:130-161`), scaffold enforcer hard-rejects (`scaffold_enforcer.py:52-207`), mastery-nudge clamp ±0.05, scaffold-fading thresholds, baseline stop rules, session hard-stops (`TutorPolicyGates.maxSessionMinutes`), degradation ladder (`agent-ladder.ts`), teach + COPPA consent gates (web `orchestrator.ts:73-79`), safety regexes + crisis escalation. The no-bypass gate pins the two-axis leveling instruction and forced skill codes.
- **Required behavior:** all four inputs as an enforced contract for every tutor path; standards/thresholds/scaffolds/safety/stop conditions in code.
- **Affected learner impact:** the conversational tutor paths (tutor-svc agent, subject brains, web chat) receive profile + mastery but **no AccessPlan** — presentation policy there is still prompt prose; target-grade adherence of generated prose is asserted only in the prompt.
- **Frontend files:** n/a directly.
- **Backend files:** `registry.ts`; `prompt_builder.py:424-481` (mastery-threshold selection of scaffolding blocks — thresholds in code, application in prose); `quality_gate.py`; `learnerContext.ts`.
- **Database entities:** context sourced from `brain_states`, `learner_profiles`, `learner_skill_mastery`.
- **AI/tutor files:** `services/ai-svc/*`, `packages/tutor-sdk`, `packages/tutor-runtime`, `services/subject-brain-svc`.
- **Fix implemented:** `60ced83`, `3fc411c`, `3b62333` (access-plan hand-off on the lesson path); ai-svc AccessPlan prompt contract + enforcement in flight (uncommitted).
- **Tests added:** `test_prompt_builder.py`, `test_scaffold_enforcer.py`, `test_tutor_agent_redteam.py`, `test_tutor_chat_multiturn.py`; +uncommitted access-plan tests.
- **Verification evidence:** tutor count confirmed three ways; context fields traced to `generate.py`.
- **Still missing:** AccessPlan for chat/agent tutor turns (tutor-svc, subject-brain-svc, web brain-turn); code-level validation that output serves the target standard (beyond forced skill code); unified policy layer consumed by all 14 rather than per-path ad-hoc `brain_context`.

---

### R11 — Parent surface

- **ID:** R11 · **Severity:** medium · **Final status:** partial
- **Current behavior:** Parents get: the approval card for pending adaptive changes with plain-language why + from→to chip (`apps/web/src/components/parent/RecommendationApprovalsCard.tsx`, mounted at `parent/learners/[learnerId]/page.tsx:60`); asset-based copy verified ("AIVO suggests changes like these, but nothing happens until you say so", `apps/web/messages/en.json:1542-1548`; strengths-framed KPIs); per-session summaries incl. support usage and next-up (`LessonShellSummaryCard.tsx`); brain-profile tab (supports on, modalities, mastery bands). The backend now persists **parent-facing explanations for every planned adaptation and every scaffold fade/restore** (`adaptive_explainability_events.parent_facing_summary` — e.g. "Your learner succeeded twice in a row without help, so AIVO reduced the built-in support one step. The goal stays the same.").
- **Required behavior:** also a standing view of target curriculum, access level, independent + supported levels, what changed and why (historical), what support faded, next goal.
- **Affected learner impact:** parents can approve changes but cannot see the standing three-concept picture; the persisted whys have no reader yet.
- **Frontend files:** `RecommendationApprovalsCard.tsx`; `recommendation-approvals.ts`; missing: an explainability/target/levels panel (in flight per orchestrator: parent explainability card — not in working tree at audit close).
- **Backend files:** `progression-candidates.ts:170-309` (asset-based parentSummary generation); `lesson-shell.ts:1211-1233` (fade explanations); missing: a parent read API over `adaptive_explainability_events` (in flight: `routes/adaptive.ts` — not present at audit close).
- **Database entities:** `profile_recommendations_v2` (parentSummary, evidence, confidence); `adaptive_explainability_events` (written, unread); `brain_profile_changes`.
- **AI/tutor files:** n/a.
- **Fix implemented:** `416a406` (approval surface), `544ab8f` (copy true-up), `3b62333` (persisted parent-facing whys).
- **Tests added:** `progression-candidates.test.ts` (summary content); none for the card component.
- **Verification evidence:** copy quoted from `en.json`; 31 explainability rows live on Postgres.
- **Still missing:** standing parent panel (target + access level + independent/supported + faded supports + next goal); read API; mobile parent approval surface (0 references in `apps/mobile`); component/E2E tests for the approval flow.

---

### R12 — Teacher surface

- **ID:** R12 · **Severity:** high · **Final status:** missing
- **Current behavior:** The teacher app (`apps/web/src/app/teacher/`) shows roster mastery %, IEP yes/no, gradebook, PDF reports (overall mastery + IEP goal progress). None of the six R12 concepts (target standard, instructional access level, prerequisite gaps, scaffold level, mastery with vs without support, suggested classroom supports) is surfaced anywhere. The **data now exists server-side**: `adaptive_explainability_events.teacher_facing_summary` (e.g. "Target: CCSS-Math 4.NF.A.1 (grade 4); delivery band 2; source aivo_default", "Scaffold rung 2 → 1 on … (evidence-based fade)"), `adaptive_mastery_evidence.outcome/support_level`, `adaptive_lesson_plans.target_standard/prerequisite_bridge` — all written, none read.
- **Required behavior:** teacher-facing views of all six concepts.
- **Affected learner impact:** classroom teachers cannot act on AIVO's evidence — a learner's prereq gaps and scaffold state are invisible at school.
- **Frontend files:** none exist for adaptive content (`teacher/students/page.tsx:95` is mastery % only).
- **Backend files:** no teacher read model over the adaptive tables; `teacher_insights.ts` is free-text commentary.
- **Database entities:** written-but-unread: `adaptive_explainability_events`, `adaptive_mastery_evidence`, `adaptive_lesson_plans`; plus `brain_states.scaffold_levels`, `learner_skill_mastery`.
- **AI/tutor files:** n/a.
- **Fix implemented:** substrate only (`3b62333` teacher-facing summaries persisted). No surface work landed.
- **Tests added:** none (nothing to test).
- **Verification evidence:** grep confirms no consumer of `teacherFacingSummary` outside pedagogy/planner.
- **Still missing:** everything user-facing: teacher read API, dashboard panels for the six concepts, suggested-classroom-supports generator, tests.

---

### R13 — Therapist surface (where authorized)

- **ID:** R13 · **Severity:** medium · **Final status:** partial
- **Current behavior:** Authorization is genuinely solid: per-(learner, context) effective permissions, dual-context district/parent-invited scoping that never widens access (`apps/web/src/components/therapist/TherapistScope.tsx:14-18,208-226`; grants + invitations at `therapist/access/page.tsx`; `learner-access-grants` schema). Therapists see session summaries (`therapist/sessions/page.tsx`). Clinical adaptive content is absent: no communication/access-barrier view, no prompt-responsiveness, no regulation-support surface. Relevant data now partially exists: `adaptive_mastery_evidence.outcome = "access_barrier"`, AccessPlan responseMode/promptHierarchy (persisted per lesson), AAC prefs — none rendered for therapists.
- **Required behavior:** barriers, prompt responsiveness, regulation supports, gated by authorization.
- **Affected learner impact:** therapists cannot see whether prompting works or where access breaks down.
- **Frontend files:** `TherapistScope.tsx` (keep); missing content views (`TherapistHome.tsx` is generic KPIs); mobile therapist screens are stubs.
- **Backend files:** no therapist read model over access-barrier evidence / prompt data.
- **Database entities:** `adaptive_mastery_evidence` (access_barrier), `adaptive_lesson_plans.access_plan` (promptHierarchy), `learner_accessibility_prefs`; `web-clinical.ts` (IEP AI-draft inbox only).
- **AI/tutor files:** n/a.
- **Fix implemented:** none this initiative beyond the substrate.
- **Tests added:** none for therapist adaptive content.
- **Verification evidence:** cited component reads.
- **Still missing:** barrier/prompt-responsiveness/regulation read model + views (web/mobile), consent-scoped exposure of access data, tests.

---

### R14 — Admin aggregate reporting

- **ID:** R14 · **Severity:** medium · **Final status:** partial
- **Current behavior:** Real district aggregates exist: 90-day mastery trend with onTrack/atRisk/needsSupport bands (`services/admin-svc/src/routes/district-overview.ts:224-234,469-488`) and a SPED roll-up incl. `activeInterventions` (`:560-565`) — the closest to intervention flags. `reports-svc` district registry has zero adaptive metrics (enrollment/seats/SIS/DSAR only, partly seed-served).
- **Required behavior:** grade-level targets with access adaptation, progress, support usage, support fading, intervention flags — aggregated.
- **Affected learner impact:** administrators cannot see whether the promise (on-grade targets with adapted access) holds at scale, nor where support is failing to fade.
- **Frontend files:** `apps/platform-admin` consoles (no adaptive aggregates).
- **Backend files:** `district-overview.ts`; `reports-svc/src/registry/*.reports.ts`.
- **Database entities:** raw material now exists (`adaptive_lesson_plans` target-vs-delivery per lesson, `adaptive_explainability_events` fades, `adaptive_mastery_evidence` outcomes) — no rollups.
- **AI/tutor files:** n/a.
- **Fix implemented:** none this initiative.
- **Tests added:** none for adaptive aggregation.
- **Verification evidence:** cited route reads.
- **Still missing:** target-vs-access-adaptation rollup, support-usage and fading aggregates, adaptive intervention flags (e.g., repeated access_barrier outcomes), live (non-seed) report rows, tests.

---

### R15 — Backend APIs with auth/RBAC/tenant/consent/entitlement/audit

- **ID:** R15 · **Severity:** medium · **Final status:** partial
- **Current behavior:** Lesson lifecycle APIs exist and are gated: `POST /prepare`, `/:sessionId/answer`, `/:sessionId/event`, `/:sessionId/complete`, reads (`lesson-shell.ts:293-1230`), all behind JWT/service auth + `requireLearnerAccess` tenant scoping (`lib/tenant.ts:35,155-205`), entitlement via `resolveSessionAccess`, brain-approval gate on prepare (`:447`), baseline-completion gate for lesson mode (`:459`). Curriculum-target and access-plan resolution now **run server-side inside prepare** (the planner) rather than as client-callable resolvers. Mastery APIs: mastery-svc `/observe`, `/next-skill`, `/difficulty-target`, reads. Profile: brain-svc `GET /{learner}`, `/tutor-adaptation/{slug}` (FERPA disclosure logging), rebuild via clone/amend/rollback; baseline get/rebuild in assessment-svc (audited via `emitAssessmentAudit`). Progress-to-grade-level: composed from CBM progress route + progression candidates (no single endpoint).
- **Required behavior:** also explicit resolve/read endpoints (adaptive-profile get/rebuild, curriculum-target resolve, access-plan resolve, adaptation-explainability) and audit on every adaptive endpoint.
- **Affected learner impact:** explanations and plans are persisted but unreachable by any client; adaptive lesson endpoints leave no hash-chained audit trail.
- **Frontend files:** n/a.
- **Backend files:** `lesson-shell.ts`; `lib/tenant.ts`; `lib/entitlements.ts`; `lib/audit.ts` (`appendAudit` used by sessions/usage/progress/baseline but **not imported by lesson-shell.ts**); missing `routes/adaptive.ts` (in flight; not present at audit close).
- **Database entities:** all four adaptive tables committed; `audit_events` (hash-chained).
- **AI/tutor files:** n/a.
- **Fix implemented:** `3b62333` (server-side resolution wired into prepare); read APIs in flight.
- **Tests added:** lesson-shell route tests; golden-path; none for read APIs (absent).
- **Verification evidence:** middleware chain confirmed at cited lines; grep confirms no `emitLessonAudit`/`appendAudit` in lesson-shell.ts.
- **Still missing:** explainability/profile/target/access read+rebuild endpoints; audit writes on prepare/answer/event/complete; consent check on the shell path (brain approval ≠ consent; web orchestrator has COPPA check, shell does not); entitlement bypass envelope (`AIVO_ALLOW_UNGATED_TUTORS`/service role, `lesson-shell.ts:357`) needs a production guard; progress-to-grade-level as a first-class read.

---

### R16 — DB persistence (12 entity groups)

- **ID:** R16 · **Severity:** medium · **Final status:** partial
- **Current behavior / per-entity table:**

| # | Entity | Table | Status |
|---|---|---|---|
| 1 | Adaptive profiles | `learner_adaptive_profiles` (`adaptive.ts:20`, migration 0151 **committed**) | table committed, **no writer** (fragments: `learner_profiles`, `brain_states`) |
| 2 | Domain placements | `learner_adaptive_profiles.academic_placements` JSONB (`adaptive.ts:32`) | committed, unwritten |
| 3 | Access profiles | `learner_adaptive_profiles.access_profile` JSONB; `learner_accessibility_prefs` (prefs) | committed, unwritten (prefs written) |
| 4 | Curriculum targets | `adaptive_lesson_plans.target_standard` (`adaptive.ts:73`) | committed, **written per lesson** |
| 5 | Skill mastery | `learner_skill_mastery` + `mastery_observations` (0123) | committed, written (flag-gated feed) |
| 6 | Prerequisite gaps | `adaptive_lesson_plans.prerequisite_bridge` (written); `learner_adaptive_profiles.prerequisite_gaps` (unwritten); graph edges `curriculum_skill_prereqs` | partial |
| 7 | Lesson plans | `adaptive_lesson_plans` + `generated_lesson_scripts` (0149) + `generated_lesson_plans` | committed, written |
| 8 | Lesson events | `lesson_shell_events` (0148), `lesson_interactions` | committed, written |
| 9 | Scaffold events | `brain_states.scaffold_levels` (0150) + `scaffold_adjusted` shell events + `scaffold_start/end` on plans + fade/restore explainability rows | committed, written (no dedicated table — adequate) |
| 10 | Mastery evidence | `adaptive_mastery_evidence` (`adaptive.ts:93`) | committed, **written** (modality column unpopulated) |
| 11 | Profile revisions | `learner_adaptive_profiles.profile_version` (unwritten); `brain_state_snapshots`, `brain_profile_changes`, `learner_brain_profiles.revision` | partial (brain lineage committed; adaptive lineage unwritten) |
| 12 | Explainability events | `adaptive_explainability_events` (`adaptive.ts:135`) | committed, **written** |

- **Required behavior:** all 12 persisted and populated.
- **Affected learner impact:** profile-family rows (1–3, 11) unwritten means the canonical profile still cannot be rebuilt or audited from one place.
- **Fix implemented:** `3b62333` — migration `0151_adaptive_learning_core.sql` committed + journal registered; 3 of 4 new tables actively written by the lesson path.
- **Tests added:** golden path exercises writes on real Postgres; no read-back assertions on the ledger rows yet.
- **Verification evidence:** live counts from the orchestrator's golden-path Postgres run: 21 `adaptive_lesson_plans`, 31 `adaptive_explainability_events`, 11 `adaptive_mastery_evidence`; write paths confirmed at `adaptive-lesson-planner.ts:224-330`, `lesson-shell.ts:1211-1305`.
- **Still missing:** `learner_adaptive_profiles` writer + revision appends; evidence `modality` population; ledger read-back test assertions.

---

### R17 — Explainability as persisted AdaptationExplanation objects

- **ID:** R17 · **Severity:** low · **Final status:** partial (persisted + audience-specific: done for the lesson path; no reader yet)
- **Current behavior:** `AdaptationExplanation` (`types.ts:168-176`: decision, reason, evidenceSources, confidence, learner/parent/teacher summaries) is generated and **persisted** to `adaptive_explainability_events` for: why this target (incl. "objective stays on grade while presentation adapts", `adaptive-lesson-planner.ts:158-173`), why this access level / reading demand (`access-plan.ts:110-120`), why read-aloud (`:134-146`), why AAC + "do not interpret mode as comprehension" (`:212-222`), why a prerequisite bridge (`adaptive-lesson-planner.ts:174-186`), and why support faded/restored (`lesson-shell.ts:1211-1233`). That is the spec's full enumerated list. Pre-existing rationale stores remain for other decisions: `profile_recommendations_v2.parentSummary` (level changes), `brain_profile_changes.summary`, `tutor_decision_traces`, per-step `brainWhy` learner line, `selectionRationale`.
- **Required behavior:** every adaptation answerable — including via retrieval.
- **Affected learner impact:** rows exist; no API or surface reads them, so today "answerable" means answerable by SQL.
- **Frontend files:** none read the rows (parent card in flight).
- **Backend files:** generators cited above; missing read route (`routes/adaptive.ts` in flight, absent at audit close).
- **Database entities:** `adaptive_explainability_events` (committed, written).
- **AI/tutor files:** explanations are policy-generated (deterministic), not LLM-generated — correct per spec.
- **Fix implemented:** `3b62333` (contract, generation, persistence, fade explanations); `1f4f1f1` (difficultyTier replaced brainWhy string-sniffing).
- **Tests added:** `adaptive-resolvers.test.ts:105-108` (explanations generated with non-empty parentFacingSummary + evidenceSources); no persistence read-back test.
- **Verification evidence:** 31 rows live on the golden-path Postgres run, including the target explanation text "This lesson teaches the grade-4 objective … written at a grade-2 reading level"-family output.
- **Still missing:** read API + learner/parent/teacher surfaces; explanations for baseline placement and delivery-level application (covered today by `brain_profile_changes`/`profile_recommendations_v2`, not unified); read-back test.

---

### R18 — AI guardrails + generated-lesson validation

- **ID:** R18 · **Severity:** high · **Final status:** partial
- **Current behavior:** Blocking, measured validation on the lesson-generation path: safety regexes + PII (`quality_gate.py:_gate_safety/_gate_pii`), **real Flesch-Kincaid readability vs delivery level with one corrective regeneration** (`_gate_readability`; `generate.py:111-158`), functioning-level compliance caps, strict schema parse + DB status + quality-gate flag in learning-svc with authored-template fallback (`lesson-script-generator.ts:111-192`), and **forced-verbatim skill code** — the model cannot rename the standard (`validateGeneratedTemplate`, `:94`; pinned by the CI gate). Scaffold enforcer hard-rejects level-inappropriate items. Diagnose-detection exists (`age-appropriateness-evaluator.ts:3-7`, critical escalation) but responsible-ai evaluation is **fire-and-forget warn-mode** on the live path (`responsible_ai_client.py`, `generate.py:163-204`) and flag-gated. `/tutor/chat` never calls the ai-svc quality gate (web-path `guardrails.ts screen()` covers crisis/PII/punitive for chat). "Cannot lower targets": guaranteed upstream by resolver construction + no-bypass gate, but no output-side validator compares generated content to the target. "Cannot remove accommodations": **in flight** — the working-tree `_gate_compliance` now deterministically enforces text-checkable accommodations (reduced-text, simple-language) and AccessPlan `choiceCount`, honestly recording non-text-checkable ones as unenforceable (uncommitted).
- **Required behavior:** all five prohibitions enforced; validation against target/safety/accessibility/reading level/response mode before delivery.
- **Affected learner impact:** a diagnosing or off-standard chat turn is only warned about, not blocked, on the ai-svc path.
- **Frontend files:** web chat guardrails (`apps/web/.../guardrails.ts:29-53`).
- **Backend files:** `quality_gate.py`; `generate.py`; `lesson-script-generator.ts`; `responsible-ai-svc/src/services/*`; `registry/eval-harness.ts` (honest: unmeasurable metrics reported as `not_evaluated`, no fabricated scores — `3cf7a5a`).
- **Database entities:** `generated_lesson_scripts.status/qualityGatePassed`; responsible-ai registry.
- **AI/tutor files:** `prompt_builder.py` (two-axis instruction — pinned in CI; AccessPlan contract block in flight).
- **Fix implemented:** `11a32ba` (FK gate + corrective regen), `a176137` (validated leveled scripts), `3cf7a5a` (honest evals), `1aea55c` (structural pins); accommodation/choice-count gate in flight.
- **Tests added:** `test_readability_fk.py` (incl. grade-2 delivery fails complex text; grades 9–12 real ceilings), `test_quality_gate.py` (+180 uncommitted lines for accommodations/choice count), `lesson-script-generator.test.ts`, `test_curriculum_grounding.py:260` ("Do NOT invent standard codes"), `test_tutor_agent_redteam.py`.
- **Verification evidence:** gate order and warn-mode confirmed at cited lines; `_gate_compliance` body read directly (accommodations enforcement present in working tree, absent at HEAD~).
- **Still missing:** blocking mode for diagnose/profile-adherence on the live path; ai-svc quality gate on `/tutor/chat`; output-vs-target-standard validator (semantic, beyond forced code); named eval cases for "cannot diagnose / cannot lower target / cannot invent standards"; commit of the in-flight accommodation gate.

---

### R19 — Web AND mobile learner apps; parent web+mobile; teacher dashboard

- **ID:** R19 · **Severity:** high · **Final status:** partial
- **Current behavior:** **Web learner: full loop confirmed** — stage page → `LessonShellClient` → `/api/lesson-shell/prepare` → learning-svc (baseline gate, planner, scaffold-rung composition, server-scored answers, completion folds: scaffold fade, mastery/BKT signals, upward candidates, session summary). **Mobile learner: baseline parity yes** (`apps/mobile/src/screens/Baseline.tsx` uses the shared adaptive-baseline client) but lessons run the beat/agentic path (`TutorStage.tsx` → `useBeatRunner` → `brain/turn`), **never the lesson shell** (0 references in `apps/mobile`), so scaffold fading, plan persistence, evidence, and upward signals do not run for mobile lessons. **Parent web** yes (approval card + summaries); **parent mobile** lacks the approval surface. **Teacher dashboard** exists but has no adaptive content (see R12).
- **Required behavior:** the adaptive loop end-to-end on both learner apps; parent both platforms; teacher dashboard with adaptive content.
- **Affected learner impact:** a mobile-first learner gets un-planned, un-laddered lessons and their parent never sees approval requests on mobile.
- **Frontend files:** `apps/web/src/app/learner/stage/[tutorId]/page.tsx`; `apps/mobile/src/screens/TutorStage.tsx:12`; `apps/mobile` (tsconfig aliases `@/* → apps/web/src/*`).
- **Backend files:** `lesson-shell.ts` (web-served); `apps/web/src/app/api/brain/[learnerId]/turn/route.ts` (mobile-served).
- **Database entities:** mobile lesson activity lands in beat-path tables only.
- **AI/tutor files:** mobile tutor turns get synthetic observations (see R08).
- **Fix implemented:** `007609f` (web-learner wired to real backends; PGlite forbidden in prod); no mobile lesson-shell work this initiative.
- **Tests added:** `e2e/tests/adaptive-tutor-lesson-shell.e2e.spec.ts` (shell mechanics); `db-prod-guard.test.ts`; no mobile adaptive tests.
- **Verification evidence:** grep for `lesson-shell` in `apps/mobile` → zero.
- **Still missing:** mobile lesson-shell player (or beat-path parity: planner + fading + signals on `brain/turn`); mobile parent approvals; teacher adaptive dashboard; cross-surface E2E.

---

### R20 — Tests + CI no-bypass gates

- **ID:** R20 · **Severity:** medium · **Final status:** partial (strong)
- **Current behavior:** **Unit:** resolvers (`adaptive-resolvers.test.ts` — 26 cases incl. all key negatives), `grade-target.test.ts`, `skill-sequencer.test.ts` (prereq detection), `scaffold-fading.test.ts`, BKT tests, `lesson-script-generator.test.ts`, tutor-context tests. **Integration:** `golden-path-adaptive.test.ts` — the canonical scenario as an executable test (Grade-4 enrolled, math delivered at 2; leveled generation `grade_target=4/delivery_level=2`; graph skills in band [2..4]; 3 distinct rotating skills; qualifying upward-candidate emission) — runs against **real Postgres in CI** (`billing-integration` job: postgres:16 service, `db:migrate` applies 0151, `pnpm --filter @aivo/learning-svc test`). **Negative tests (spec's six):** low reading access ≠ lower math target ✅ (`:36,111,144`); motor access ≠ cognitive ✅ (`:162`, added `1aea55c`); AAC ≠ comprehension ✅ (`:118`); diagnosis ≠ ability ✅ (`:176`, resolver rejects it as a non-input); LLM off-standard ✅ partial (`test_curriculum_grounding.py:260`, forced skill code, redteam) — semantic adherence untested; APIs can't bypass profile ⚠️ structural only (the no-bypass gate pins the wiring; no behavioral API test). **CI gates:** `verify` job runs `pnpm adaptive:no-bypass` (`ci.yml:49` → `scripts/check-adaptive-no-bypass.mjs`: planner wiring, resolver never-lower construction, two-axis instruction, forced skill codes, canonical-scenario + negative tests must exist), plus turbo test, release-gate (blocks P0/P1), billing-integration (golden path on Postgres).
- **Required behavior:** also a browser-level E2E of the canonical scenario and behavioral no-bypass coverage.
- **Affected learner impact:** regression risk at the UI seam (the loop is proven at the API tier, not the browser tier).
- **Frontend files:** `e2e/tests/adaptive-tutor-lesson-shell.e2e.spec.ts` (mechanics only — no grade-4/2 assertions).
- **Backend files / CI:** `.github/workflows/ci.yml:46-152`; `scripts/check-adaptive-no-bypass.mjs`; `package.json:72`.
- **Database entities:** golden path is DB-gated (`SKIP = !DATABASE_URL`) — runs because billing-integration supplies it.
- **Fix implemented:** `da5b16c` (golden path), `1aea55c` (no-bypass gate + motor/diagnosis negatives), `3b62333` (cache hygiene for idempotent CI runs).
- **Tests added:** all cited above.
- **Verification evidence:** gate script read in full; CI wiring line confirmed; golden-path assertions read in full.
- **Still missing:** Playwright E2E of the canonical scenario; behavioral "API can't bypass profile" test (e.g., prepare without profile → 422 asserted at route level exists for grade-unresolvable, but not a hostile-client test); ledger read-back assertions in golden path; adaptive packages absent from `coverage:gate` floors; explainability-persistence test.

---

## 4. Appendix A — Working-tree state at audit close (uncommitted)

Graded findings above mark these as in-flight. `git status` at audit close (HEAD `1aea55c`):

| Path | Content | Affects |
|---|---|---|
| `packages/adaptive-baseline/src/index.ts` (+95) | Dynamic-assessment supported-retest pass: `SupportedRetestRecord` (hint / visual_model / worked_example prompts), separate ledger that never contaminates θ, `SUPPORTED_RETEST_MAX=4`, `pickRetestItems`/`summarizeSupportedRetest` | R01, R02 |
| `services/assessment-svc/src/services/adaptive-baseline-runner.ts` (+190), `baseline-bank.ts` | Run phases `independent → supported_retest → done`; anti-smuggling (retest answers cannot enter θ); legacy hydration | R01, R02 |
| `services/ai-svc/.../prompt_builder.py` (+148) | `_build_access_plan_block`: deterministic AccessPlan → prompt presentation contract (assisted response modes never read as comprehension; hint/break policy phrases) | R05, R10, R18 |
| `services/ai-svc/.../quality_gate.py` (+146) | `_gate_compliance` now enforces text-checkable accommodations (reduced-text, simple-language) + AccessPlan `choiceCount` on LESSON_SHELL JSON; honest unenforceable notes | R18, R05 |
| `services/ai-svc/routes/generate.py` (+1), tests (+330) | access_plan pass-through; accommodation/choice-count/prompt-block tests | R18, R20 |

Announced by the orchestrator but **not present** in the working tree at audit close: `services/learning-svc/src/routes/adaptive.ts` (adaptive read APIs), parent explainability card (`apps/web`), `learner_adaptive_profiles` writer. Findings R02, R11, R15, R17 grade these as missing accordingly.

## 5. Appendix B — Skepticism-list disposition

| Anti-pattern | Present? | Disposition |
|---|---|---|
| Static grade field as "adaptation" | No longer | `gradeTarget`/`deliveryLevel` separated, resolved, 422 on unresolvable (`grade-target.ts`) |
| Generic functioning level as ability | Guarded | functioning level shapes access only; negative tests pin it (`adaptive-resolvers.test.ts:132`); residual: tutor chat paths still lean on it |
| Prompt-only adaptation | Materially reduced | planner + FK gate + forced skill code + scaffold enforcer are code; residual prompt-only zones: target-standard adherence of prose, hint/break policy, chat-path presentation |
| Unused assessment output | Partially fixed | θ → delivery levels → generation is live; modalityFit/frustrationTolerance now feed the AccessPlan; attentionRunLength/processingSpeedMs still unconsumed |
| Frontend-only profile | Not present | profile state is server-side; the *gap* is the reverse (persisted data without frontend) |
| "LLM will adapt it" | Rejected throughout | no requirement was credited on prompt text; ai-svc AccessPlan block is graded as rendering of an upstream-resolved plan, and only its *gate* counts as enforcement |

## 6. Addendum — closures after audit HEAD (same day)

The audit above grades the tree at HEAD `1aea55c`. The following landed on this branch immediately after audit close; findings are NOT regraded above (the audit is a point-in-time record) — the machine-readable current state lives in `gap-matrix.json` (`statusCurrent` + `closedSinceAudit`).

| Commit | Content | Findings affected |
|---|---|---|
| `d6a4fa3` | Dynamic-assessment supported-retest pass committed end-to-end (phase machine, separate θ-free ledger, `wrong_phase` anti-smuggling both directions, render-safe support prompts). Baseline finalize now WRITES `learner_adaptive_profiles`: append-only versioned revisions with per-subject `DomainPlacement` — `currentIndependentLevel` from independent θ, `currentSupportedLevel` one band up on a demonstrated support boost (clamped to target), `targetGrade` always the enrolled band. Verified on Postgres: v1→v2 append, canonical grade-4/2/3 row. New `GET /api/baseline/:learnerId/adaptive-profile`. 24 new tests; assessment-svc 213/213. | R01, R02, R15, R16, R20 |
| `5ca0a69` | Adaptive read APIs committed on learning-svc (`adaptation-explainability`, `progress-to-grade-level`, live `access-plan` through the planner; learner-scoped; DB-gated tests). Parent `AdaptationExplainabilityCard` renders the persisted explainability + per-subject "working toward grade N — presented at grade M" with honest with/without-support counts; 9 locales; quiet-surface. Web 966/966. | R11, R15, R17, R19, R20 |

Post-closure statuses (also in `gap-matrix.json`): all 20 requirements remain graded honestly — 19 partial, 1 missing (R12 teacher surface). The material change is that the canonical profile row is now written and read, the dynamic pass measures supported potential at intake, and a parent can see the three-concept truth rendered from persisted data.
