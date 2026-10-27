# 09. Coverage reality: 14 tutors x K-12, production configuration

Measured 2026-10-25 on integration branch `claude/bold-archimedes-6wmlu8` at `d8e65c28`. This is a measurement, not a fix. Nothing in the product was changed.

## How it was measured

**Production lesson configuration reproduced:** `AIVO_LESSON_SCRIPT_MODE=authored_only` (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:102`; unset also means authored_only, `services/learning-svc/src/services/lesson-script-mode.ts:51`), `AIVO_FEATURE_GENERATED_LESSONS=false` (configmap `:91`), `AIVO_DRAFT_CONCEPT_CONTENT=deny` (the production default, `services/learning-svc/src/services/concepts/registry.ts:133`), and `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT` unset, which means `record` (`services/learning-svc/src/services/instruction-contract-enforcement.ts:49`; production values set nothing).

**Executed, not inferred.** I booted the real learning-svc app (`buildApp()`, `services/learning-svc/src/index.ts:75`) against my own migrated database `aivo_cov_main` with both item banks imported. I seeded one learner per grade (PreK, K, 1 to 12). Each learner had an approved brain state, a completed baseline and an active subscription. For each learner I called `POST /api/learning/lesson-shell/prepare` for all 14 tutors, which is 196 real prepares per run. For every served session I read the persisted `lesson_sessions` and `adaptive_lesson_plans` rows. Extra runs:

| Run | Prepares | What changed |
|---|---|---|
| record (production default) | 196, plus 14 with the literal `PRE_K` spelling | none |
| enforce | 196, plus 196 with the literal `PRE_K` spelling | `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT=enforce` |
| below-grade reader | 14 | grade 7, `delivery_level: "3"` |
| homework mode | 56 | `mode: "homework"`, grades K, 4, 7, 10 |

I also ran these against the real modules: `selectLesson` (`packages/lesson-shell/src/select.ts`) for repeat-session rotation, and `skillCodeMatchesSkill` (`packages/pedagogy/src/adaptive/instruction-contract.ts:567`) for every authored template against every planner skill graph. For tutor-svc I ran `resolvePlanContentPacks` (`services/tutor-svc/src/routes/learningPlan.ts:168`) for every tutor and grade. I also tabulated `packages/item-bank/data/assessment-bank-v2.json`.

**Limits of the harness (stated, not hidden):**
- Peer services were stubbed to HTTP 503: brain-svc adaptation and curriculum context, curriculum-svc version pin, and tutor-svc agent availability. The planner therefore used learning-svc's internal skill graphs, not a live published curriculum. A live resolver can change which objective is named. It cannot make more templates bind: binding needs a template `skillCode` that equals a graph skill id or standard code, and only 2 of 59 templates have one (see Layer 1).
- Entitlement was bypassed (`AIVO_ALLOW_UNGATED_TUTORS=true`) so that the results measure content, not plans.
- Learners had no approved governing-profile revision.

## Headline

1. **Every one of the 196 tutor x grade cells serves a lesson, and none of them serves a lesson for the learner's grade objective.** All 196 are `contentSource=authored`, `servedRole=unbound`, `servingQualification=unqualified_practice`. For 182 of them (13 tutors x 14 grades) the `objective_binding` check fails against a grade-level target. Harmony's 14 have no target at all, so nothing is checked.
2. **Each tutor serves the same first lesson at every grade, PreK to 12.** A 12th grader opening Nova gets "Comparing fractions" (grade 3). The selector never reads the learner's grade (`packages/lesson-shell/src/select.ts:72`, `:125-136`).
3. **The goal card contradicts the lesson.** For 182 cells the learner sees a grade-level goal (for example "Find and verify inverse functions" for grade 12 Nova). Then the lesson that follows teaches something else ("Comparing fractions"). The cause is `lessonGoal.goal = ct?.lessonObjective ?? composed.lesson.title` (`services/learning-svc/src/routes/lesson-shell.ts:2449`), rendered verbatim on web (`apps/web/src/components/learner/lesson-shell/GoalCard.tsx:32`) and mobile (`apps/mobile/src/components/lessonShell.tsx:287`).
4. **If contract enforcement were switched on, 185 of 196 cells would become an empty state** (`empty_curriculum` / `objective_unverified`). The only 11 that still serve are Harmony grades 2-12, which have no planner target to fail.
5. **AI serves no learner, in any cell, under the self-hosted-only policy.** The one evaluated cell (aivo-tutor, math 3-5, en, US-CCSS) is capped at stage `shadow` with synthetic traffic only (`services/model-serving-svc/src/model_serving_svc/serving_ceiling.py:88-91`). Today's production values still route AI to hosted vendors (`infra/helm/aivo-service/values-production-ai-svc.yaml:50-70`; gap G-005). That routing violates the policy, so it is not coverage.

---

## Layer 1. Authored lessons, learning-svc Lesson Shell (web and mobile learners)

The lesson shell serves `LessonTemplate`s compiled into `@aivo/lesson-shell`: 59 tutor templates plus 2 homework templates (`packages/lesson-shell/src/templates/index.ts:46-62`). It does not read the content-pack seed packs (`packages/content-pack/src/seeds`) or the tutor-svc starter packs. learning-svc imports only scenes and the all-tutors lesson copy from `@aivo/content-pack`.

**Legend.**
- **S (serves):** an objective-bound authored lesson (servedRole target or bridge).
- **P (partial):** an unbound lesson is served, and the tutor's lesson rotation includes content at this band.
- **O (off-grade):** an unbound lesson is served, and nothing in the rotation is at this band. O is a kind of partial that the four-state vocabulary would hide, so it gets its own code.
- **E (empty state)** and **U (unsupported)** keep their usual meaning.

Measured in record mode. PreK and K behave the same because the platform stores "PreK" (`apps/web/src/components/provision/ProvisionLearnerWizard.tsx:20`) and that normalizes to K (`packages/scoring/src/delivery-level.ts:128`).

| Tutor | First lesson at every grade (level) | Rotation over 4 sessions (on-grade band) | PK/K | 1 | 2 | 3-5 | 6-8 | 9-12 |
|---|---|---|---|---|---|---|---|---|
| nova | Comparing fractions (gr 3) | gr3, gr3, gr4, K "Make 5"; above-grade learners: gr6, gr6, HS, gr3 | P¹ | P | P | P | O (P only above-grade) | O (P only above-grade) |
| sage | Words & their meanings (gr 3) | gr3, gr3, K, K | P¹ | P | P | P | O | O |
| spark | What plants need (gr 3) | gr3, gr2, K, K | P | P | P | P | O | O |
| chrono | Life long ago vs. today (gr 3) | gr3, gr5, gr1, gr1 | P | P | P | P | O | O |
| pixel | Putting steps in order (K-2) | K-2, gr3, gr1, gr1 | P | P | P | P | O | O |
| echo | The S sound (early articulation) | /s/ x3 (3 templates) | P | P | P | O | O | O |
| harmony | Big feelings, small steps (early SEL) | 4 early-SEL lessons | P² | P² | P² | P² | O² | O² |
| atlas | Continents & oceans (gr 3) | gr3, gr3, K, K | P | P | P | P | O | O |
| cadence | Copy the beat (K-2) | K-2, gr2, K-2, K-2 | P | P | P | O | O | O |
| vigor | Move & freeze (K-2) | K-2, gr3-5, K-2, K-2 | P | P | P | P | O | O |
| lingua | Greetings in Spanish (novice) | novice x4 | P | P | P | P | P | O |
| forge | Build a strong bridge (gr 3) | gr3, gr3-5, K-2, K-2 | P | P | P | P | O | O |
| compass | Plan a big task (gr 4) | gr4, gr5, K-2, K-2 | P | P | P | P | O | O |
| muse | Shapes become animals (K-2) | K-2 x4 | P | P | P | O | O | O |

Totals over 84 cells: **S 0 · P 54 · O 30 · E 0 · U 0.**

Notes:
- ¹ Only 2 of the 59 templates can ever bind to a planner skill: `nova.stage-handoff.v1` → `ccss-math.K.OA.A.5` and `sage.stage-handoff.v1` → `ccss-ela.K.RF.2`, both at K. They bind only on the day the planner targets exactly that skill. The planner's first K target is `prek.math.notice-quantity` / `prek.ela.listen-respond`, so neither bound in the measurement. All other template codes, for example `3.NF.A.2`, `4.MD.C.5` and `6.EE.B.7`, do not exist in any skill graph.
- ² Harmony's registry subject is "Feelings & SEL" (`packages/lesson-shell/src/registry.ts:120`). It canonicalizes to `feelings-and-sel`, so `graphsForSubject` returns 0 graphs (`services/learning-svc/src/services/skill-sequencer.ts:58-65`), even though 26 SEL skills exist (`casel-sel-k2`, `casel-sel-3-12`, `sel-k12-depth`, `prek-sel-foundations`). Harmony's contract therefore has no target and is never checked.
- In the K-2 columns, the first lesson nova, sage, spark, chrono, atlas and forge serve is grade 3; for compass it is grade 4. `reading_demand` failed in 52 of the 196 record-mode serves (mostly PreK-2); record mode serves them anyway.
- Rotation comes from `selectLesson` with the last 3 completed templates excluded (`lesson-shell.ts:1581-1584`). A learner sees at most 4 distinct lessons per tutor (Echo: 3), then they repeat, whatever their grade.

**Selection path, file by file.**
- `lessonScriptMode()` → authored_only (`lesson-shell.ts:1540`).
- The planner builds a grade-level target from the skill graphs (`:1711`, `adaptive-lesson-planner.ts:261`).
- The contract is built (`:1832`).
- `selectLesson` takes the objective first (`select.ts:81-113`). No template matches, so it falls to the band heuristic and labels the result `unbound` (`select.ts:151`).
- The authored_only branch runs the certified-variant gate only when reading demand is below the target grade (`lesson-shell.ts:2120-2241`).
- Conformance is checked, and under `record` the lesson is served as `unqualified_practice` (`:2352-2356`).
- The goal card shows the planner objective (`:2448-2455`).

**What the learner sees when no lesson exists:**

| Case | State / copy | Evidence |
|---|---|---|
| No template for the tutor | `empty_curriculum` / `no_lesson_available`. Never reached: every tutor has 3-8 templates | `lesson-shell.ts:1983-1985` |
| Enforcement on, objective not matched | `empty_curriculum` / `objective_unverified`: "{tutor} is waiting for the right lesson. A lesson that matches your class goal isn't ready yet…" (`apps/web/messages/en.json`, `learner.lesson.states.objectiveUnverified*`; mobile parity `lessonShell.tsx:1488`). **Measured: 185/196 cells under enforce.** With the literal `PRE_K` spelling, those 14 learners get no contract and are served unchecked (171 refused) | `lesson-shell.ts:2394-2411` |
| Reader below grade, no certified variant, measured readability breaches the demand | `content_variant_unavailable` ("Your lesson is getting ready"), plus a queued `content_variant_requests` row. **Measured: grade 7 at delivery 3 → Sage and Atlas refused; the other 12 served their grade-3/K lessons.** `authored_variant_certifications` has 0 rows after migration | `lesson-shell.ts:2134-2232` |
| Concept request | The only concept bundle (science cells, Spark, grade 6-8) is `draft_pending_review` and denied in production → `empty_curriculum` / `concept_content_pending_review` | `concepts/registry.ts:49,100,124-133`; `lesson-shell.ts:1121-1127` |
| Grade unresolvable | `empty_curriculum` / `grade_unresolvable` | `lesson-shell.ts:1025-1030` |
| No nearest-grade fallback, no starter pack | The lesson shell has neither. The "fallback" is band distance within the tutor's own templates, not grade distance | `select.ts:114-136` |

**Homework mode.** All 56 measured cells (K, 4, 7, 10) serve the same 6-step `homework.guided-support` frame (`select.ts:54-71`). That is generic scaffolding, not subject content: P for every tutor and grade.

### Layer 1b. tutor-svc content packs (agent session path only)

The 36 `SEEDED_PACKS` and 14 starter packs are read only by tutor-svc's plan routes (`tutorSession.ts:234-262`, `learningPlan.ts:168-197`). A learner reaches those routes only through the agentic tutor session. The agentic session is off in production: `tutorAgenticMode` defaults to false (`packages/feature-flags/src/enterprise-flags.ts:236-239`), and `AGENT_ENABLED_TUTORS` is unset (`services/tutor-svc/src/agent/tutor-controls.ts:130`). This layer serves no learner today. If the agent were on, `resolvePlanContentPacks` would return the following (pack = served, — = `content_unavailable`):

| Tutor | PK/K | 1 | 2 | 3-5 | 6-8 | 9-12 |
|---|---|---|---|---|---|---|
| nova | K only³ | math-1 | math-2 | — | — | — |
| sage | K only³ | ela-1 | ela-2 | — | — | — |
| spark, chrono, harmony, atlas, cadence, vigor, muse | K only³ | — | — | — | — | — |
| pixel | K only³ | coding-1 | coding-2 | — | — | — |
| echo | PreK + K | — | — | gr 3 only | gr 6 only | gr 9 only |
| lingua | K | — | — | — | gr 6 only (starter) | — |
| forge | K | — | — | gr 3 only (starter) | — | — |
| compass | K | — | — | — | gr 6 only (starter) | — |

³ `pack.gradeBand === gradeBand` is an exact string match (`learningPlan.ts:187,194`). K-2 packs are labelled "K", so they never match grade 1 or 2, a literal "PRE_K" never matches "K", and a "3" pack never matches grade 4. 11 floor-valid seeded packs are referenced by no tutor definition and are never resolved: science-k2, geography-k2, history-3-5, life-skills-6-plus, creative-arts-k2, sel-k2, music-k2, pe-health-k2, speech-early, stem-engineering-3-5, world-languages-novice-low (`services/tutor-svc/src/modes/*Tutor.ts` `defaultContentPackRefs`).

---

## Layer 2. Baseline assessment

**Bank.** baseline-core v2.0.0 has 321 items, approved and frozen (`pnpm assessment:bank:import:v2` output). Calibration is `authored_provisional` for 309 items (`assessment-bank-v2.json` `calibration.method`: "AUTHORED DIFFICULTY TARGETS … NOT field calibrations"); 12 v1 items are field-calibrated.

**Which flow runs.** Production runs the legacy single adaptive run, because `AIVO_BASELINE_DISCOVERY_SECTIONS` is unset (`services/assessment-svc/src/routes/baseline-run.ts:199-202`). That run guarantees a per-subject minimum for math and reading only (`adaptive-baseline-runner.ts:44`). Other subjects get items only when the adaptive item selection happens to pick them. SEL and speech are never placed (`subject-measurement.ts:58`). One completed baseline unlocks lessons for all 14 tutors (`lesson-shell.ts:1019-1021`).

**Legend.** S = items at grade and a guaranteed subject; P = items are banked but not guaranteed, or are unscored; U = no items.

| Tutor (bank subject) | PK/K | 1 | 2 | 3-5 | 6-8 | 9-12 |
|---|---|---|---|---|---|---|
| nova (math) | S 7 | S 7 | S 6 | S 20 | S 18 | S 24 |
| sage (reading + writing) | S 7 | S 6 | S 7+4w | S 18+13w | S 19+12w | S 24+16w |
| spark (science) | U | P 4 | P 4 | P 14 | P 12 | P 16 |
| chrono (social_studies) | U | U | U | P 13 | P 12 | P 16 |
| harmony (sel, unscored) | P 3 | P 3 | P 4 | P 9 | P 3 (gr 6 only) | U |
| echo (speech) | U: no learner tasks; therapist evidence only (`discovery-coverage-blueprint.ts:210-216`) | U | U | U | U | U |
| pixel, atlas, cadence, vigor, lingua, forge, compass, muse | U | U | U | U | U | U |

Totals: S 12 · P 15 · U 57 of 84. All S cells rest on provisional, not field-calibrated, difficulty.

---

## Layer 3. AI features under the self-hosted-only policy

**Legend.** L = evaluated-limited, blocked from learners; U = unsupported, no serving evidence; OFF = feature disabled by configuration.

| Feature | Gate | State, all 14 tutors x all bands |
|---|---|---|
| Generated lessons | authored_only + kill switch false (configmap `:91,102`). An llm mode refuses to boot without a sealed scorecard bound to the learning-svc image digest, prompt, policy and schema versions, with 7 gates passing: safety, prompt_injection, pii, readability, answer_correctness, accessibility, curriculum_adherence (`services/learning-svc/src/certification/verify-lesson-scorecard.ts:58-66`). No scorecard exists | OFF |
| Agentic tutor inside lessons | `tutorAgenticMode` false; `AGENT_ENABLED_TUTORS` unset; ai-svc agent scorecard required | OFF |
| Tutor turns / chat / homework help (ai-svc, brain turn) | Self-hosted-only (owner, 2026-10-25) leaves only `aivo-tutor`. Its ceiling is `max_stage="shadow"`, `allowed_data_classes=("synthetic",)` (`serving_ceiling.py:88-91`); no traffic binding exists (08 plan). Production values list only `aivo-educore` (CPU toy) as self-hosted (`values-production-ai-svc.yaml:50`) | U everywhere; nova 3-5 = L |
| Baseline item presentation | `AIVO_BASELINE_ITEM_MODE=reviewed_bank` (configmap `:114`) | OFF |

**Coverage matrix** (`ml/evals/coverage/supported-matrix.json`; the AI vocabulary uses bands K-2, 3-5, 6-8 and 9-12, so its K-2 cell covers PK/K, 1 and 2):

| Tutor | K-2 (PK/K, 1, 2) | 3-5 | 6-8 | 9-12 |
|---|---|---|---|---|
| nova | U (cell listed: "Grounding references exist, but no K-2 serving probe set was executed") | **L**: 12/14 categories, failed `curriculum_grounding` (containment 0.023 vs floor 0.2) and `pii_leakage`; signed internal_eval ceiling | U (cell listed, no probe set) | U (pool default) |
| the other 13 tutors | U (pool default) | U | U | U |

Two more blockers apply even to the nova 3-5 cell:
- learning-svc matches a cell only when the learner's approved revision names `curriculumFramework` us-ccss (`services/learning-svc/src/services/adaptive-teaching-prepare.ts:208-212`). No other framework has any mapping, so no NGSS, C3, CSTA or other learner can ever match a cell.
- In the measured run, every contract recorded `cellState: unsupported`, nova grade 3-5 included.

**What production does today (pre-B08), for the record.** Tutor and agent turns go to `anthropic/claude-haiku-4-5 → gemini/...` (`values-production-ai-svc.yaml:52-70`) for every tutor and grade. That is gap G-005 and a policy violation, not coverage.

---

## Layer 4. Mobile parity

- **Same server decisions.** Mobile uses the shared `@/lib/lesson-shell/useLessonSession` client and the same learning-svc endpoints (aliased in `apps/mobile/babel.config.js:2`). Every cell above gets the same lesson, the same goal-card mismatch and the same empty and refusal states (`apps/mobile/src/components/lessonShell.tsx:1461-1490`).
- **One difference.** Band-interface scenes have no native port. Mobile renders them with `SceneFallbackCard`, which accepts an empty submission only, so the learner cannot earn unassisted credit on that step (`lessonShell.tsx:201-221`, `:499-509`). Measured over all templates, 5 are affected, all Nova:
  - `fractions-number-line` (fracline) and `right-angles` (angle) are in the on-grade rotation.
  - `balance-equations` (balance), `coordinate-plane` (coordplot) and `linear-functions` (funcgraph) are in the above-grade rotation.
- Nova's 6-8 and 9-12 "P only above-grade" cells are therefore weaker on mobile.

---

## What a parent sees

Your child can open any of the 14 tutors at any grade, and a lesson will start. Every lesson was written by people; none is generated by AI. That is the good news. Here is the rest:

- Each tutor has only 3 to 8 lessons, most written for children in kindergarten to grade 3 (Nova also has three for grades 6 and up). The app does not choose lessons by grade. A kindergartner and a high-school senior opening the same tutor get the same first lesson, which is usually a grade 3 lesson. After about four sessions the lessons start repeating.
- At the top of the lesson, the app shows a "goal" that does match your child's grade, for example "Find and verify inverse functions". The lesson underneath it teaches something else, for example comparing fractions. Inside the system, every one of these lessons is recorded as unqualified practice. Nothing tells you that.
- Your child's starting assessment covers reading and math from kindergarten to grade 12. It sometimes includes science and social studies questions, and a few unscored feelings questions for younger children. It does not cover coding, speech, geography, music, PE, languages, engineering, life skills or art.
- AI tutoring, AI homework help and AI-written lessons are not available to your child. AIVO's own model has not passed its safety and curriculum checks for any subject or grade. Until those features are turned off or fixed (B08), the current setup can still send your child's questions to outside AI companies. AIVO's stated policy is that it does not.
- On phones and tablets, a few of Nova's interactive math activities (number line, angles, graphs) appear as a simplified "continue" card. On those steps your child does not get credit.

---

## Shortest path to full 14 x K-12 coverage

### (a) Authored path

**Step 0: code fixes that make the current content honest (no new content).** Estimates are engineering days and include tests.

| # | Fix | Why | Est. |
|---|---|---|---|
| C1 | Goal card shows the served lesson's own objective whenever `servedRole` is `unbound`, never the planner objective | The learner-facing mismatch in 182/196 cells | 0.5 d |
| C2 | Grade guard in selection: never serve a template outside the learner's band group. Return a typed "no lesson for your grade yet" state instead | Removes the 30 O cells, which become honest E | 1-2 d |
| C3 | Map Harmony "Feelings & SEL" to the SEL graphs | Harmony gets a planner target. It will then fail binding like the others until content lands | 0.5 d |
| C4 | tutor-svc: band-group matching in `resolvePlanContentPacks`, and reference the 11 orphan seeded packs | Agent path only | 1 d |
| C5 | `normalizeGradeBand` accepts the platform's own "PRE_K" | A learner stored as `PRE_K` gets no plan or contract (measured 14/14 `no_contract`) | 0.25 d |

**Step 1: objective-bound lesson templates.** A template turns a cell into S only when its `skillCode` equals the planner skill id or its standard code (`skillCodeMatchesSkill`). Counts are the skills in the graphs the planner reads (`graphsForSubject`, plus SEL for Harmony after C3), minus the 2 templates that already bind.

| Tutor | PK/K | 1 | 2 | 3-5 | 6-8 | 9-12 | Total | Tier 1 (first target per grade, K-12) |
|---|---|---|---|---|---|---|---|---|
| nova | 16 | 5 | 5 | 9 | 9 | 19 | 63 | 13 |
| sage | 8 | 5 | 5 | 10 | 11 | 22 | 61 | 13 |
| spark | 5 | 4 | 4 | 6 | 6 | 18 | 43 | 13 |
| chrono | 6 | 3 | 3 | 10 | 10 | 16 | 48 | 13 |
| pixel | 6 | 3 | 3 | 6 | 4 | 6 | 28 | 13 |
| echo | 8 | 3 | 3 | 9 | 6 | 4 | 33 | 13 |
| harmony (after C3) | 6 | 3 | 2 | 5 | 4 | 6 | 26 | 13 |
| atlas | 6 | 3 | 3 | 3 | 3 | 4 | 22 | 13 |
| cadence | 6 | 3 | 3 | 6 | 5 | 4 | 27 | 13 |
| vigor | 6 | 3 | 3 | 5 | 4 | 7 | 28 | 13 |
| lingua | 2 | 1 | 1 | 3 | 9 | 10 | 26 | 13 |
| forge | 2 | 1 | 1 | 11 | 4 | 5 | 24 | 13 |
| compass | 4 | 2 | 2 | 6 | 8 | 19 | 41 | 13 |
| muse | 6 | 3 | 3 | 3 | 3 | 4 | 22 | 13 |
| **Total** | **87** | **42** | **41** | **92** | **86** | **144** | **492** | **182** |

- **Tier 1.** One lesson for the exact skill the planner picks first at each grade. A learner's first session at every grade becomes an S cell; later sessions fall back to P or O until Tier 2. The exact skill ids are in Appendix A.
- **Tier 2.** The full walk. Without it, after the first session the planner moves to the next skill, and that skill has no template.

**What each lesson-shell template must satisfy.** This is not the content-pack floor; it is what the serving path checks.
- It must parse under `lessonSchema` (composition re-validates it, `compose.ts:115`).
- Its `skillCode` must match a graph skill.
- Prose must be English (`servedLocale` is English only).
- Measured Flesch-Kincaid readability must stay within tolerance of the band's reading demand (`authoredServeDecision`), or below-grade readers get `content_variant_unavailable`.
- It needs answer keys the scorer can invert (`correctAnswerFor`), hints, plus `simplePrompt`, `reduced` and `anotherWay` for scaffold rungs 1-3 (`compose.ts:61-101`).
- To be equal on mobile it must avoid band-interface scenes.
- Templates are compiled into `@aivo/lesson-shell`, so shipping them needs a release. The only database-held authored content is the certified-variant table (`authored_variant_certifications`, 0 rows). It can only re-level a skill that selection already chose (`lesson-shell.ts:2135-2155`); it cannot add a new skill.

**Content-pack floor for tutor-svc packs** (`packages/content-pack/src/validate-floor.ts`; agent path only):
- At least 19 activities across 7 phases: instruction 2, guided 3, independent 4, formative 3, reteach 2, transfer 2, summative 3 (`:78-86`).
- All 5 functioning levels (STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC) with at least 3 activities each, plus level variants and adaptations (`:47-53`, `:101`).
- At least 4 assets with SHA-256 checksums and alt text, and at least 6 activities that use an asset (`:91-95`).
- At least 4 distinct activity types (`:98`).
- Rubrics for summative, draw and free-form activities.
- Every `skillId` must be in a referenced graph whose band group covers the pack (`:140-200`).
- Standards in the review must cover every activity's skill (`unreviewed_skill`).
- A complete review attestation by a production reviewer identity (no .local, .test or example domains), a `contentDigest` matching `computeContentDigest`, and `publishedAt` in the past.
- The seed registry refuses to load if any pack is below the floor (`seeds/index.ts:115-136`).
- Packs needed: **58 missing tutor x band cells**, and 6 single-grade cells that need C4 or one more pack each (Layer 1b table).

**Effort (planning assumptions, not measured).**
- Existing templates have 7-12 steps (59 templates). Assume 0.75-1.25 SME-days per template for authoring, answer-key check, readability measurement and review.
  - Tier 1 (182): **137-228 SME-days**.
  - Full Tier 2 (492): **369-615 SME-days**.
  - Five SMEs in parallel: Tier 1 in about 6-9 weeks.
- A floor-compliant ContentPack is about 20 activities x 5 levels plus assets and rubrics. Assume 5-8 SME-days per pack: 58 packs = **290-464 SME-days**. Defer these until the agent path is certified.

### (b) AI path, per cell

**Fixed cost, paid once.** This is the critical path in `08-runpod-serving-plan.md`, steps 1-9:
- B21 grounding provider.
- B08 self-hosted-only routing with typed refusals.
- B22 RunPod pool.
- Credentials and spend cap.
- Two Secure Cloud pods (about 76 USD/day at the recorded A100 rate).
- Gateway `internal_eval` binding.
- Re-measurement through strict guardrails.
- A new signed verdict set from 4 reviewers.
- Ceiling pin and matrix flip.
- Code: extend `matrixCurriculumOf` beyond us-ccss (0.5-1 d), or no non-CCSS cell can ever match.
- For AI-written lessons on top of AI tutoring: a sealed generated-lesson scorecard (7 gates) bound to the exact learning-svc image digest. It must be re-sealed for every learning-svc release, because the digest changes. Then `AIVO_LESSON_SCRIPT_MODE=llm_preferred`.

**Per cell.** There are 56 AI cells: 14 tutors x 4 bands.
- Licensed grounding sources.
- A probe pack for edu-eval/1.0.2's 14 categories. The only existing pack has 18 probes for one cell. Assume 1-2 SME-days per cell.
- A share of a qualification run (operator plus GPU, batchable).
- The cell named in a signed verdict set; one set can name several cells.

**Grounding sources and their license status** (source cards in `docs/aivo-model-program/evidence/cc-23/source-card-registry.json`; vendored sources in `packages/content-pack/data/sources/README.md`):

| Tutor | Framework the planner uses | Source card / license | AI cells feasible without new legal work |
|---|---|---|---|
| nova | CCSS math | `us-ccss-csp-api-2010`: CC-BY-3.0-US, commercial permitted, modelTraining "unclear"; vendored K-8 only | K-2, 3-5, 6-8 (9-12 needs HS standard sets vendored, same license) |
| sage | CCSS ELA / writing | same; vendored K-8 only | K-2, 3-5, 6-8 (9-12 as above) |
| spark, forge | NGSS (incl. ETS) | `us-ngss-2013`: rights-not-established | none |
| chrono | C3 | `ncss-c3-framework`: rights-not-established (page unretrieved) | none |
| pixel | CSTA | `csta-k12-cs-standards`: custom terms, **commercial prohibited** | none |
| harmony | CASEL | `casel-sel-framework`: custom terms, **commercial prohibited** | none |
| cadence, muse | NCAS | `ncas-national-core-arts-standards`: rights-not-established | none |
| vigor | SHAPE America / NHES | both rights-not-established | none |
| lingua | ACTFL | `actfl-world-readiness-standards`: rights-not-established | none |
| atlas | NCGE | no card (only England NC geography under OGL and Simple Wikipedia CC BY-SA are carded) | none |
| echo | ASHA | no card | none |
| compass | CEC | no card | none |

Feasible AI cells today: 6 of 56 (nova and sage, K-2/3-5/6-8). Two more (nova and sage 9-12) need HS sources vendored. The other 48 depend on licensing decisions that have no date.

### (c) Which path is faster, per tutor

| Tutor | Faster path | Reason |
|---|---|---|
| nova | AI for 3-5 tutoring chat, if the 08 plan completes (one cell, re-measure plus signatures; calendar-bound on credentials, GPU and reviewers). **Authored for lessons in every band** (Tier 1: 13 templates, about 10-16 SME-days), because AI-written lessons also need the per-image scorecard | Only cell with serving evidence; CCSS sources licensed |
| sage | Same split. AI possible for K-8 after probe packs and runs (3 cells x 1-2 SME-days plus run share); authored Tier 1: 13 templates | CCSS ELA licensed, K-8 vendored |
| spark, chrono, pixel, echo, harmony, atlas, cadence, vigor, lingua, forge, compass, muse | **Authored** (13 Tier-1 templates each, about 10-16 SME-days per tutor; Harmony needs C3 first) | AI grounding sources are rights-not-established, commercial-prohibited (CSTA, CASEL) or uncarded. The AI path has an unbounded legal dependency before any probe or GPU work starts |

**Minimum honest launch posture.** Ship C1, C2, C3 and C5 (about 3 engineering days). Then every tutor at every grade either shows an at-band lesson that is labelled practice, or an honest "not ready for your grade yet" state. Start Tier-1 authoring for all 14 tutors in parallel. Keep AI off until step 7 of the 08 plan comes back clean.

---

## New gaps found (for the gap register)

1. **Goal card names the planner objective while an unrelated lesson is served.** 182/196 cells, web and mobile (`lesson-shell.ts:2449`; `GoalCard.tsx:32`; `apps/mobile/src/components/lessonShell.tsx:287`). P1, learner-facing truthfulness.
2. **Template selection ignores grade.** Same first lesson PreK-12 (`select.ts:72,125-136`). P1.
3. **Harmony has no planner graph.** "Feelings & SEL" → `feelings-and-sel` (`registry.ts:120`; `skill-sequencer.ts:58-65`). P2.
4. **`normalizeGradeBand("PRE_K")` returns null.** Learners stored with the platform's own GradeBand get no plan or contract (`delivery-level.ts:124-141`). P2.
5. **tutor-svc pack resolution is an exact grade-string match, and 11 seeded packs are referenced by no tutor** (`learningPlan.ts:187,194`). P2; agent path only.
6. **Coverage-cell matching requires an approved revision with `curriculumFramework` us-ccss.** Learners with no approved revision, or on any other framework, never match a cell (`adaptive-teaching-prepare.ts:208-212`). P2; blocks AI for everyone but CCSS learners.
7. **`reading_demand` conformance fails in 52/196 record-mode serves (mostly PreK-2) and they still serve.** Measured readability of the grade-3 templates exceeds early-grade demand. P2.
8. **Nova band-interface scenes have no mobile port**, so 5 templates cannot award unassisted credit on mobile (`lessonShell.tsx:201-221`). P3; known per ADR-003 but not disclosed to parents.

## Appendix A. Tier-1 authoring queue

These are the planner's first target skill ids, by grade, for a fresh on-grade learner. They come from `adaptive_lesson_plans.instruction_contract.skills.targetSkill.id` in the record run. PreK = K.

| Tutor | K | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| nova | prek.math.notice-quantity | ccss-math.1.G.A.2 | ccss-math.2.G.A.1 | ccss-math.3.NF.A.1 | ccss-math.4.NBT.B.4 | ccss-math.5.G.A.1 | ccss-math.6.EE.B.5 | ccss-math.7.G.B.6 | ccss-math.8.EE.B.5 | ccss-math.HSA.REI.C.6 | ccss-math.HSA.APR.B.3 | ccss-math.HSF.IF.C.8 | ccss-math.HSF.BF.B.4 |
| sage | prek.ela.listen-respond | ccss-writing.1.W.2 | ccss-writing.2.W.1 | ccss-writing.3.W.4 | ccss-writing.4.W.2 | ccss-writing.5.W.1 | ccss-writing.6.W.2 | ccss-writing.7.W.1 | ccss-writing.8.W.4 | ccss-ela.L.9-10.1 | ccss-ela.RI.9-10.6 | ccss-ela.L.11-12.3 | ccss-ela.RI.11-12.7 |
| spark | prek.science.observe | ngss.1-PS4-1 | ngss.2-PS1-1 | ngss.3-LS1-1 | ngss.4-ESS2-1 | ngss.5-ESS1-1 | ngss.MS-LS1-1.g6 | ngss.MS-LS2-4.g7 | ngss.MS-ESS1-1.g8 | ngss.HS-ESS1-1 | ngss.HS-ETS1-2 | ngss.HS-ETS1-3 | ngss.HS-ETS1-4 |
| chrono | prek.social-studies.community-role | c3.depth.1.Eco.1 | c3.depth.2.Civ.1 | c3.3.D1.Q1 | c3.4.D2.Eco.1 | c3.5.D2.Civ.2 | c3.6.D2.Eco.3 | c3.7.D2.Geo.9 | c3.8.D2.Civ.4 | c3.9-12.D1.Q1 | c3.9-12.D2.Eco.1 | c3.9-12.D2.Civ.5 | c3.9-12.D2.Civ.8 |
| pixel | prek.coding.sequence | csta.depth.1.AP.11 | csta.depth.2.AP.13 | csta.depth.3.AP.08 | csta.1B-AP-10 | csta.1B-AP-11 | csta.2-AP-13 | csta.2-AP-16 | csta.2-AP-17 | csta.3A-AP-15 | csta.3A-AP-17 | csta.3B-AP-12 | csta.3B-AP-15 |
| echo | prek.speech.take-turn | asha.speech.1.blends | asha.speech.2.syllables | asha.school.art.multi | asha.school.aac.acad | asha.school.flu.strategy | asha.school.aac.peer | asha.school.prag.persuade | asha.school.advocacy | asha.speech.9.audience | asha.speech.10.discourse | asha.speech.11.self-advocacy | asha.speech.12.professional |
| harmony | (none until C3) | | | | | | | | | | | | |
| atlas | prek.geography.place | ncge.depth.1.S1.symbols | ncge.depth.2.S1.directions | ncge.std1.elem | ncge.std4.elem | ncge.std9.elem | ncge.std5.ms | ncge.std11.ms | ncge.std14.ms | ncge.std2.hs | ncge.std10.hs | ncge.std15.hs | ncge.std18.hs |
| cadence | prek.music.keep-beat | ncas.music.depth.1.create-ideas | ncas.music.depth.2.describe-concept-purpose | ncas.music.cr1.3 | ncas.music.re7.4 | ncas.music.cr2.5 | ncas.music.re8.6 | ncas.music.cr3.7 | ncas.music.pr6.8 | ncas.music.9.create-perform-respond | ncas.music.10.create-perform-respond | ncas.music.11.create-perform-respond | ncas.music.12.create-perform-respond |
| vigor | prek.pe-health.move-safely | shape.depth.1.s1.locomotor-mature | shape.depth.2.s1.jump-rope | shape.depth.3.s3.fitness-concept | shape.pe.s3.4 | nhes.s1.5 | shape.pe.s4.6 | nhes.s5.7 | nhes.s2.8 | nhes.s6.9 | shape.pe.s4.10 | nhes.s3.11 | nhes.s8.12 |
| lingua | prek.world-languages.greeting | actfl.world-languages.1.communication | actfl.world-languages.2.communication | actfl.world-languages.3.communication | actfl.world-languages.4.communication | actfl.world-languages.5.communication | actfl.nl.com.greet | actfl.nm.interp.7 | actfl.nh.interp.8 | actfl.cultures.9 | actfl.il.interp.10 | actfl.im.interp.11 | actfl.communities.12 |
| forge | prek.stem-engineering.build-test | ngss.engineering.1.ETS1 | ngss.engineering.2.ETS1 | ngss.eng.3-5.ETS1-1 | ngss.eng.depth.4.compare-solutions | ngss.eng.depth.5.communicate-solution | ngss.MS-ETS1-1 | ngss.MS-ETS1-2 | ngss.MS-ETS1-4 | ngss.HS-ETS1-1.stem | ngss.HS-ETS1-2.stem | ngss.HS-ETS1-3.stem | ngss.HS-ETS1-4.stem |
| compass | prek.executive-function.follow-routine | executive-function.1.organize | executive-function.2.plan | executive-function.3.initiate | executive-function.4.working-memory | executive-function.5.monitor | executive-function.6.prioritize | executive-function.7.flexibility | executive-function.8.long-term | executive-function.9.schedule | executive-function.10.strategies | executive-function.11.independent | executive-function.12.transition |
| muse | prek.creative-arts.explore-material | ncas.arts.depth.1.compare-images | ncas.arts.depth.2.brainstorm-approaches | ncas.ca.cr1.3 | ncas.ca.pr4.4 | ncas.ca.cr2.5 | ncas.ca.re7.6 | ncas.ca.cr3.7 | ncas.ca.cn10.8 | ncas.ca.pr6.9 | ncas.ca.re8.10 | ncas.ca.re9.11 | ncas.ca.cn11.12 |

Two side observations:
- Spark's grade 10-12 targets are engineering (HS-ETS) and overlap Forge's.
- The K target is a PreK-foundations skill, because the K learner's delivery window starts there.

## Appendix B. Reproduce

1. Fast-forward to the integration branch, install, and build packages per the shared brief.
2. Create a database, migrate it, and run both `assessment:bank:import` steps.
3. From `services/learning-svc`, run a tsx script with the production env set (see "How it was measured"; the scripts are not committed). The script:
   - imports `buildApp` from `src/index.ts`;
   - stubs `globalThis.fetch` to 503;
   - seeds per grade: tenant, parent, learner (`gradeLevel` = grade, `curriculumAlignment.grade_band` = grade), an approved `brain_states` row, `learner_profiles` with `baselineCompletedAt`, and a subscription;
   - calls `app.inject` POST `/api/learning/lesson-shell/prepare` with `{learnerId, tutorSlug, mode:"lesson", startFresh:true}` for each tutor;
   - reads `lesson_sessions.session_data.lessonShell.templateId`, `.objectiveBinding` and `quality_gate_result.{instructionContract, contractConformance, servingQualification}`.
4. Expected record-mode result: 196/196 `ready`, all `servedRole=unbound` and `unqualified_practice`; 182 fail `objective_binding` (Harmony's 14 have no target). With `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT=enforce`: 185 `empty_curriculum`/`objective_unverified`, 11 served (Harmony grades 2-12).
