# E: Every subject, and the Learning Studio

Branch: `release/completeness` at `b46ee2a07` plus two docs-only commits (HEAD `a663d9f0e`). Date: 2026-11-28.
Scope: requirement 1 (every subject gets teach, guided, independent, adaptation at the functional level), requirement 2 (the Learning Studio accepts and renders generated lessons), requirement 3 (flags, deployments, tables, RLS behind both).
Method: code and deployment values only. No services, tests or builds were run (no `node_modules`). Docs were used only to find the subject list, never as evidence of behaviour. Known facts from the prior pass are built on, not re-derived: production pins `AIVO_LESSON_SCRIPT_MODE: authored_only` (`infra/helm/aivo-service/values-production-learning-svc.yaml:42`) and `AIVO_FEATURE_GENERATED_LESSONS: "false"` (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:102`); staging runs `llm_test_bridge` (`infra/helm/aivo-service/values-staging-learning-svc.yaml:30`).

## 1. Verdict

| Requirement | Verdict | Core reason |
| --- | --- | --- |
| 1. Every subject gets the same journey | **No** | Authored lessons stop at grade 5 for 12 of 14 tutors. In grades 6 to 8 only Nova and Lingua have an authored lesson; in grades 9 to 12 only Nova has one. Under `authored_only` the rest serve one unscored practice lesson or an empty state (SUB-01). The baseline measures 5 of 16 subjects; 9 fall back to the enrolled grade and a placement probe whose ceiling is the tutor's highest authored lesson (SUB-02). Subject answer checkers exist for 6 subjects and run for none (SUB-04). Teaching studios exist for all 14 tutors on web and mobile. |
| 2. Learning Studio accepts generated lessons | **No in production, partial in staging** | In production the Studio refuses every fresh lesson, yet a nightly job creates Studio assignments for learners' Today tasks, and Today then routes those tasks into the refusing Studio on web and mobile (STU-01). In staging, only bridge tenants get generated Studio lessons, and those come from a raw skill id with no answer key (STU-02, SUB-04). The renderer handles all seven generated tools; it cannot render lesson-shell kinds `manipulate`, `ink`, `move`, `pads` or real `speak`, nor teaching segments (STU-05). |
| 3. Infra and DB support both | **Partial** | No server flag gates the Studio. The unified envelope gate is on only in staging. The web host flag is a `NEXT_PUBLIC_` value set at runtime in staging, probably inert (STU-08). Studio tables enable RLS but do not force it, unlike the reserve table (STU-09). The authored-only reserve writes hollow Studio lessons with hard-coded passing gate receipts (STU-03). |

## 2. The authoritative subject list

There are 14 tutors and 16 subjects. Two tutors cover two subjects each.

- Tutors: `packages/billing-entitlements/src/tutors.ts:14-28` (`TutorKey`, "the 14 AIVO tutors").
- Subjects: `packages/billing-entitlements/src/subjects.ts:3-19` (`SubjectId`, 16 values) and the `SUBJECT_CATALOG` tutor map at `:31-145`. Sage covers `reading` and `writing`. Compass covers `executive-function` and `life`.
- The skill graphs use the same 16 buckets: `packages/skill-graphs/src/types.ts:49-65`.
- The "14 grades x 16 subjects" docs matrix (`docs/curriculum/model-stack-2026-11/full-band-readiness-manifest.json`) uses the same 16 subjects and tutors. It is a static inventory: all 672 platform rows are `untested`, and `passed` is 0. It is not evidence of serving.

## 3. Subject x capability matrix (from code)

Legend: **yes**, **partial**, **no**. Band groups follow `GRADE_BAND_GROUPS = ["K-2","3-5","6-8","9-12"]` (`packages/scoring/src/delivery-level.ts:169`). The selector serves only templates whose `gradeBand` overlaps the learner's group, widened down by a lower delivery level (`packages/lesson-shell/src/select.ts:453-490`).

Every tutor has two K-2 entry lessons: `handoff.ts:77` and `all-tutors.ts:183` (`gradeBand: "K-2"`, one per tutor). K learners on a plain launch get the tutor-svc kindergarten stage instead. Columns:

- **A. Authored shell lessons (can be scored)** by group, listed beyond the two K-2 entry lessons. Paths are under `packages/lesson-shell/src/templates/`.
- **B. Unscored practice fallback** (`studio-practice-manifest.ts:60+`, flag `AIVO_FEATURE_STUDIO_PRACTICE_LESSONS: "true"`, enterprise configmap `:233`). Practice lessons produce no skill-graph evidence (configmap comment `:223-229`, `studio-practice.ts:189`).
- **C. Functional level from the baseline.** Measured from the v2 bank (`packages/item-bank/data/assessment-bank-v2.json`: math 82, reading 81, science 50, writing 45, social_studies 41, sel 22 items). Others are backfilled to the enrolled grade as `not_measured` (`services/assessment-svc/src/services/curriculum-alignment.ts:452-458`), then probed (`services/learning-svc/src/services/placement-probe.ts:58-60`). SEL and Speech are observation only (`curriculum-alignment.ts:50`).
- **D. LS2 subject checker** (`packages/scoring/src/subject-checkers.ts:14-45`). "Defined" means a checker kind exists. None is wired on a live path (SUB-04).
- **E. Teaching studio, web and mobile:** `apps/web/src/components/learner/lesson-shell/teaching/domains/registry.ts:26-30` and `apps/mobile/src/components/teaching/domains/registry.ts` (same 14 keys).
- **F. Generation in ai-svc.** Shell: a persona per SKU (`services/ai-svc/src/ai_svc/prompts/tutor_personas.py:2-244`) and one generic activity catalog for all subjects (`services/ai-svc/src/ai_svc/services/lesson_shell_activities.py:53-147`). Studio: one subject-agnostic system prompt (`services/learning-svc/src/services/generated-studio-v1/model-kit/prompt.ts:2`). Both are off in production.
- **G. Studio subject key** for a Today task: `getSubjectsForTutor(tutor)[0]` (`services/learning-svc/src/services/lesson-studio-plan.ts:1005`).

| Subject (tutor) | A. Authored 3-5 / 6-8 / 9-12 | B. Practice groups | C. Functional level | D. LS2 checker | E. Studio web / mobile | F. Generation | G. Studio key |
| --- | --- | --- | --- | --- | --- | --- | --- |
| math (Nova) | **yes** 3-5 (`nova.ts:46`, `nova-band.ts:127,263`); **partial** 6-8 (2: `nova-band.ts:388,509`); **partial** 9-12 (1: `nova-band.ts:628`) | K-2, 3-5, 6-8, 9-12 | **yes** measured | defined `math_equivalence` `:16`, not wired | yes / yes | partial (generic) | math |
| reading (Sage) | **partial** 3-5 (2: `sage.ts:58,211`); **no** 6-8; **no** 9-12 | K-2 | **yes** measured | defined `ela_evidence` `:36`, not wired | yes / yes | partial | reading |
| writing (Sage) | **no** at any grade. Both Sage lessons are reading (`sage.ts:55-56` `ccss-ela.3.RI.7`, `:208-209` `ccss-ela.3.RL.2`) | Pre-K and K only (`writing_planner`, `revision_lab`, `sentence_builder`) | **yes** measured, but nothing to teach | defined `ela_evidence`, not wired | yes / yes | partial | **never chosen** (Sage resolves to `reading`) |
| science (Spark) | **partial** 3-5 (1: `spark.ts:46`); **no** 6-8; **no** 9-12 | K-2, 3-5 | **yes** measured | defined `science_cer` `:27`, not wired | yes / yes | partial | science |
| social-studies (Chrono) | **partial** 3-5 (2: `chrono.ts:63,198`); **no**; **no** | none | **yes** measured | **no** | yes / yes | partial | social-studies |
| geography (Atlas) | **partial** 3-5 (2: `atlas.ts:38,172`); **no**; **no** | K-2, 3-5, 6-8 (one grade-6 row) | **no**: `not_measured`, enrolled grade, then probe | **no** | yes / yes | partial | geography |
| coding (Pixel) | **partial** 3-5 (1: `pixel.ts:161`); **no**; **no** | K-2, 6-8, 9-12 | **no**: `not_measured` + probe | defined `code_output` `:43`, not wired | yes / yes | partial | coding |
| speech (Echo) | **no** 3-12. One own lesson, K-2 (`echo.ts:18`) | K-2, 6-8 (one grade-7 row) | **no**: observation only, no band (`curriculum-alignment.ts:50`) | **no** | yes / yes | partial; Studio has no speech tool | speech (an ignored key, so the global level is used) |
| SEL (Harmony) | **partial** 3-5 (1: `harmony.ts:133`); **no**; **no** | K-2, 3-5 | **no**: observation only | **no** | yes / yes | partial | social (ignored key) |
| music (Cadence) | **no** 3-12. K-2 only (`cadence.ts:42,178`) | K-2, 3-5, 6-8 | **no**: `not_measured`; the probe can propose at most grade 2 (SUB-02) | defined `rhythm_pattern` `:44`, not wired | yes / yes | partial; Studio has no perform or listen tool | music |
| physical-education (Vigor) | **partial** 3-5 (1: `vigor.ts:186`); **no**; **no** | K-2, 3-5 | **no**: `not_measured` + probe | **no** | yes / yes | partial; Studio has no movement tool | physical-education |
| world-languages (Lingua) | **yes** 3-5 and **partial** 6-8 (2 lessons spanning K-8: `lingua.ts:44,177`); **no** 9-12 | K-2, 3-5 | **no**: `not_measured` + probe | defined `language_acceptance` `:45`, not wired | yes / yes | partial | world-languages |
| engineering (Forge) | **partial** 3-5 (2: `forge.ts:33,189`); **no**; **no** | K-2, 3-5 | **no**: `not_measured` + probe | **no** | yes / yes | partial | engineering |
| executive-function (Compass) | **partial** 3-5 (2: `compass.ts:31-32,124-125`, both `executive-function.*`); **no**; **no** | K-2 (K only) | **no**: `not_measured` + probe. The probe writes `life-skills`, the key the shell reads (SUB-05) | **no** | yes / yes | partial | executive-function |
| life skills (Compass) | **no** at any grade | K only (`compass_money_ledger`, `compass_safe_choice`) | **no**: `not_measured` | **no** | yes / yes | partial | **never chosen** |
| art (Muse) | **no** 3-12. K-2 only (`muse.ts:44,176`) | K-2, 3-5 | **no**: `not_measured`, probe ceiling grade 2 | **no** | yes / yes | partial | art |

Thin, stubbed or unreachable, in short:

- **Unreachable at their own grade for grade 6 to 12 learners in production:** reading, science, social studies, SEL, PE, engineering, executive function and art in grades 6 to 8. In grades 9 to 12, every subject except math, plus coding and art practice.
- **No authored lesson at all:** writing and life skills.
- **No answer checker kind:** social studies, geography, speech, SEL, PE, engineering, executive function, life skills and art.
- **Never measured by the baseline:** nine academic subjects.

## 4. What happens per subject when generation is off or fails

| Host | Generation off (production `authored_only`) | Generation fails (staging bridge, `llm_*`) |
| --- | --- | --- |
| Lesson shell (grades 1 to 12) | Authored template in the learner's band group. If none, an unscored studio-practice lesson. If none, `empty_curriculum` with `no_lesson_for_grade` (`services/learning-svc/src/routes/lesson-shell.ts:4379-4390`). Outcome by subject follows column A then B of the matrix. | `llm_required` returns a typed 503; `llm_preferred` serves authored as `authored_fallback` (`lesson-shell.ts:4689-4706`). |
| Learning Studio | Every fresh lesson is refused with `lesson_generation_unavailable` / `authored_only_no_studio_equivalent` (`services/learning-svc/src/services/lesson-studio-generation.ts:346-347`, `routes/lesson-studio.ts:550-551`). The refusal sits outside the reserve fallback, so no reserve is tried. | The fresh lesson times out or is rejected, then the Studio reserve for that occurrence is tried, then a refusal with an optional `readyTutors` list (`routes/lesson-studio.ts:559-586`). No client reads `readyTutors` (STU-06). |

## 5. Findings

### STU-01 (P0): In production, Today sends lessons into a Studio that cannot serve them, on web and mobile

- Evidence:
  - Nightly cron, unconditional in production: `services/learning-svc/src/index.ts:295` `jobName: "lesson-reserve-nightly-fill"`, which calls `fillStudioReserve` for every learner with a recent lesson (`services/learning-svc/src/services/lesson-reserve-runner.ts:142`, pairs from `lesson-reserve.ts:1596-1617`).
  - `fillStudioReserve` skips its serving check only for `authored_only`: `lesson-studio-reserve.ts:221` `if (decision.state !== "authored_only" && studioServingRefusal(...))`. It then creates an ACTIVE Studio assignment for every upcoming Today occurrence that has a tutor: `:254` `await ensureStudioAssignmentForOccurrence(tx, {...createdBy: "reserve_planner"})`.
  - `GET /api/learning/lesson-studio/today-source` returns every active assignment's occurrence, with no serving check: `routes/lesson-studio.ts:337-351`.
  - Today asks for it on every read (`apps/web/src/lib/api/adaptive-plan.ts:178` `"x-aivo-today-lesson-studio": "1"`). It marks matching tasks (`packages/tutor-surface-protocol/src/today-v1.ts:711-715`) and rewrites the tile link: `apps/web/src/lib/studio-slices/todayLaunch.ts:27` `` ? `/learner/studio/${encodeURIComponent(id)}` ``.
  - Mobile uses the same hook and launcher (`apps/mobile/src/components/today/TodayTasksEntry.tsx:4,15,29`, `@/*` maps to `apps/web/src`) and routes `studio/[occurrenceId]` (`apps/mobile/src/routeParity.ts:84`).
  - The Studio prepare route then refuses (`routes/lesson-studio.ts:550-551`). The contract labels the refusal `retryable: true, state: "preparing"` (`packages/lesson-studio/src/errors.ts:53-57`). Web shows `StudioStatusScreen status="error"` with Retry (`apps/web/src/components/learner/studio/StudioSequenceClient.tsx:178`); mobile does the same (`apps/mobile/src/screens/StudioSequence.tsx:168`).
- Learner impact: after the first nightly run, a child who taps today's lesson on web or mobile gets an error screen with a Retry that can never work. Before the job ran, the same tile opened a normal lesson. Every subject and every grade is affected, including kindergarten. Staging non-bridge tenants are not affected, because the reserve fill skips them at `:221`. The worst case is production.
- Fix:
  - (a) `today-source` returns an empty list whenever `studioServingRefusal(lessonServingDecision(), env, {tenantId})` is non-null.
  - (b) `fillStudioReserve` must not call `ensureStudioAssignmentForOccurrence` in `authored_only`.
  - (c) A migration-free cleanup: set `status='withdrawn'` on `lesson_studio_assignments` rows with `created_by IN ('reserve_planner','prepare_planner')` and no `authorized_generation_id`.
  - (d) Client: on `lesson_generation_unavailable` from a Today launch, fall back to the stage href the task had before the rewrite.
- Lanes: Devin (a, b, c), Codex (d), Claude Code (an e2e test that runs the nightly job in `authored_only` and then taps Today).

### SUB-01 (P0): Authored lessons stop at grade 5 for 12 of 14 tutors

- Evidence: the template `gradeBand` values in section 3, column A.
  - The only authored lessons at grade 6 or above: Nova (`nova-band.ts:388` `gradeBand: "6"`, `:509` `"6"`, `:628` `"9-12"`) and Lingua (`lingua.ts:44,177` `gradeBand: "K-8"`).
  - The grade guard forbids serving lower groups at the enrolled level: `packages/lesson-shell/src/select.ts:458-472`.
  - Empty grade: `routes/lesson-shell.ts:4384-4389` `reason: hasAnyTemplates ? "no_lesson_for_grade" : "no_lesson_available"`.
  - Scored lessons that would add grade 8, 10, 11 and 12 rows are off in production (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:221` `AIVO_FEATURE_SCORED_LESSONS: "false"`).
- Learner impact: a grade-7 learner reading on grade level opens Sage and gets "no lesson for your grade". A grade-10 learner gets the same from 12 tutors. Some get one unscored practice lesson. Only learners measured below grade reach the K-5 lessons, through the delivery-level widening. Measuring the functional level is therefore the only way to get taught.
- Fix:
  - Author at least one scored teach, guided, independent lesson per tutor per band group for 6-8 and 9-12, starting with the measured subjects (reading, writing, science, social studies).
  - Until then, the tutor list should hide or label tutors that have nothing for the learner's band, instead of offering a dead end.
  - Generation is the long-term answer only once the Studio and shell prompts are certified.
- Lanes: Antigravity (templates), Codex (tutor list state), Claude Code (certification path).

### SUB-02 (P1): Functional level is measured for 5 of 16 subjects, and the probe for the rest cannot go above the catalogue

- Evidence:
  - Bank subjects: `assessment-bank-v2.json` has items for math, reading, writing, science, social_studies and sel only.
  - Every other academic key is backfilled: `curriculum-alignment.ts:452-458` `statuses[key] = "not_measured"`, then `levelsNow[key] = gradeBand`.
  - The probe serves the highest template floor at or below the enrolled grade: `placement-probe.ts:82-88`. It proposes a band no higher than that template's top: `:105` `const raw = accuracy >= 0.8 ? span.hi : ...`. The proposal needs adult consent (`:114-117`), and a pending probe is not served again (`:55-57`).
- Learner impact: a grade-9 learner in music, art or speech who aces the only Cadence or Muse lesson (K-2) is proposed for grade 2. Until an adult answers, they are back at the enrolled grade, where there is no lesson (SUB-01). Geography, coding, world languages, engineering, executive function, life skills, art, music and PE never get a measured level.
- Fix:
  - Add baseline sections for the nine unmeasured academic subjects, or at least 4 items per subject per band so the floor in `adaptive-baseline-runner.ts:97-117` picks them up.
  - Cap the probe's claim: when accuracy is 0.8 or more at the catalogue top, record "at least grade N, ceiling not reached" instead of proposing N.
- Lanes: Antigravity (items), Devin (probe rule, alignment).

### SUB-03 (P1): The fallback for empty grades teaches nothing that counts, so adaptation stalls

- Evidence: practice lessons carry `brainWhy: "This is practice. Nothing here is scored."` (`packages/lesson-shell/src/studio-practice.ts:189`). Their task-support binding is disabled (`routes/lesson-shell.ts:5530-5533`). Enterprise flags: "Practice-only (no skill-graph evidence)" (`feature-flags-configmap.yaml:227`).
- Learner impact: where practice is the only lesson (most of grades 6 to 12, writing, life skills), work never moves mastery, so the planner never steps the learner up and the parent sees no progress. Guided and independent practice are not told apart in these lessons.
- Fix: let a practice lesson that has a reviewed answer key record independent evidence at a reduced weight, or replace it with scored authored lessons (SUB-01).
- Lanes: Antigravity, Devin.

### SUB-04 (P1): LS2 subject checkers exist for 6 subjects and run on no live path

- Evidence:
  - Kinds: `packages/scoring/src/subject-checkers.ts:14-45` (math, science, ELA, code, rhythm, language).
  - Shell: `packages/lesson-shell/src/score.ts:371` runs only when a step has `subjectCheck`. No template, scored lesson or practice lesson sets that field (`grep subjectCheck:` finds only `types.ts:476`, `answer-key.ts:388` and `score.ts:373`).
  - Studio: the checker runs only when the assignment's host key has `subject` (`services/learning-svc/src/services/lesson-studio-work.ts:304,315`). Today assignments are created with `scoring: null` (`lesson-studio-plan.ts:1083`). Every `mark`, `order`, `model`, `board`, `sketch` and `compose` step then returns `{ scorer: null }`, which is practice or pending review (`lesson-studio-work.ts:261-264,411`).
- Learner impact: in no subject does a written or constructed answer get scored by its subject's rules. In the Studio, a learner's work is never marked right or wrong. Eight subjects have no checker kind at all: social studies, geography, speech, SEL, PE, engineering, executive function and life skills.
- Fix:
  - Add `subjectCheck` to the constructed-response steps of the existing templates for the six covered subjects.
  - Derive a host key for Today Studio assignments from the skill's reviewed item bank.
  - Add checker kinds for the missing subjects, or record those subjects as rubric-review only.
- Lanes: Antigravity (templates, checker specs), Devin (Studio host key).

### SUB-05 (P1): The Studio reads the wrong per-subject level for several subjects, and only one of each two-subject tutor's subjects

- Evidence:
  - Studio subject: `lesson-studio-plan.ts:1005` `let subjectSlug: string = getSubjectsForTutor(tutorSlug)[0] ?? "math";`. Sage always resolves to `reading` and Compass to `executive-function` (`packages/billing-entitlements/src/subjects.ts:204-206`, catalog order). Writing and life skills are never a Studio subject.
  - A curriculum-backed occurrence is slugged with underscores: `:1029` `rawSubject.toLowerCase().replace(/[^a-z0-9]+/g, "_")`. The lookup is not canonicalised: `:729-731` `const subjectKey = planRecord.subjectSlug; ... deliveryLevels[subjectKey]`. Stored keys are hyphenated canonical keys (`curriculum-alignment.ts:85-100`; `delivery-level.ts:433-500`, for example `"social studies": "social-studies"`, `mathematics: "math"`). So "Social Studies", "Mathematics", "English Language Arts", "World Languages" and "Physical Education" miss and fall to the global level.
  - Compass in the shell canonicalises to `life-skills` (`delivery-level.ts:468-474`). The probe writes that key. The Studio reads `executive-function`.
  - The Studio lesson's `grade` is the enrolled or curriculum grade (`lesson-studio-plan.ts:726-727,868`). The delivery level only lowers reading demand (`:855-857`). This extends A-07.
- Learner impact: a learner whose social studies placement is grade 4 gets a Studio lesson planned at the global level. A Compass learner's approved probe band never reaches the Studio. A writing objective never gets a Studio lesson.
- Fix: run `canonicalSubjectKey()` on both the slug and the lookup. Pick the tutor subject from the occurrence's skill subject (`skill-graphs` `Subject`), not `[0]`. Read the band through `packages/pedagogy` grade-target (A-07).
- Lane: Devin.

### SUB-06 (P2): Studio tools have no speech, listening, movement or performance mode

- Evidence: `generated-studio-v1/src/core/types.ts:18-25` `Tool = 'mark' | 'order' | 'model' | 'compose' | 'sketch' | 'board' | 'observe'`. Today assignments allow `["mark","order","model","compose","sketch","board"]` (`lesson-studio-plan.ts:1068`), which drops `observe`.
- Learner impact: an Echo articulation goal, a Cadence clap-back or a Vigor movement task cannot be done as the subject's own activity in the Studio. The child gets a text or choice stand-in.
- Fix: either keep Echo, Cadence and Vigor out of the Studio (Today keeps the shell, which has `speak`, `pads` and `move`), or add tools with matching review and scoring.
- Lanes: Devin (plan), Antigravity (schema).

### STU-02 (P1): A generated Studio lesson from Today is written from a raw skill id

- Evidence:
  - `lesson-studio-plan.ts:1008-1010` `` `Demonstrate mastery of curriculum skill ${occurrence.graphSkillId}` ``. That text becomes the objective and the only rubric criterion (`:1050-1062`).
  - The model gets `targetSkill: { id }` with no title or description (`lesson-studio-generation.ts:461`).
  - The review policy records that it does not judge `unkeyed_subject_accuracy` or `objective_teaching_quality` (`lesson-studio-review.ts:86-94`), and no second reviewer is registered (`:37-39`).
- Learner impact: in staging (bridge tenants, and production once certified) the model guesses what "ccss-ela.3.RL.2" means. Nothing checks whether the lesson teaches it, and there is no answer key (SUB-04).
- Fix: resolve the skill's `title`, `description` and `frameworkRefs` from `@aivo/skill-graphs` into `objective.text` and `standardCodes` when the occurrence is materialized. Refuse to materialize when the skill does not resolve.
- Lane: Devin.

### STU-03 (P1): In `authored_only`, the Studio reserve stores hollow lessons with hard-coded passing gates

- Evidence:
  - `lesson-studio-reserve.ts:162-178` builds `lessonPayload = { schemaVersion, title, objectiveId, targetGrade, source }` with no `steps`, and stores it as `lesson: lessonPayload as unknown as StoredGeneratedLesson["lesson"]`.
  - Receipts are written without running any gate: `:191-199` and again `:362-372` `readability: { passed: true }, grounding: { passed: true }, safety: { passed: true }, accommodations: { passed: true }, allPassed: true`.
  - The sweep keeps these rows across a switch to `llm_required` (`services/learning-svc/src/services/lesson-reserve.ts:1378-1385`).
  - `publishStudioReserve` inserts and binds with no validation (`lesson-studio-generation.ts:920-976`). Every later reopen fails `stored_invalid`, because the content hash is not canonical and the lesson has no steps (`generated-studio-v1/model-kit/generate.ts:385-418`).
- Learner impact: none today, because nothing serves these rows. The day generation is switched on, a fresh-lesson timeout claims a hollow row and binds it to the learner's occurrence, and that occurrence then fails on every open. Audit data meanwhile claims safety and grounding checks that never ran.
- Fix: delete `defaultMaterializeAuthoredStudio`. Make `fillStudioReserve` a no-op in `authored_only`, as the prepare route already treats it. Invalidate existing `lesson_studio_v1` rows whose `model` is `authored_planner` or `certified_variant`. Validate with `validateLesson` and `compileLesson` in `publishStudioReserve`.
- Lane: Devin.

### STU-04 (P1): No single validation stands between a generated lesson and the screen

- Evidence:
  - Server: `validateLesson` against `model-kit/schema/lesson-v1.json` (`validate.ts`), `compileLesson` (`compile.ts:199-309`) and the pattern review. This is one schema, but for the Studio format only.
  - The unified envelope gate runs only when `AIVO_UNIFIED_ENVELOPE_GATES` is set (`routes/lesson-studio.ts:623-669`). It is set only in staging (`values-staging-learning-svc.yaml:35`).
  - Client: with the host flag off, web renders `document.sequence` through the legacy `LessonSequenceScreen`, whatever the envelope says (`StudioSequenceClient.tsx:121-145`; the flag is read at `page.tsx`, `process.env.NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO === "true"`). The production mobile build has no `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` (`apps/mobile/eas.json:36-47`; preview has it at `:33`).
  - Shell lessons, Studio lessons and offline reserve envelopes take three different gate paths.
- Learner impact: what reaches the child depends on deployment flags, not on one contract. In production, a lesson would render with no envelope gate.
- Fix: make the envelope gate mandatory for every Studio serve, and make the client render only from a validated envelope.
- Lanes: Devin (server), Codex (client), Claude Code (flag values and CI gate).

### STU-05 (P1): The unified host cannot render shell step kinds or teaching segments, and offline lessons use it

- Evidence:
  - Shell step kinds: `packages/lesson-shell/src/types.ts:100-126` (`manipulate`, `ink`, `move`, `pads`, `speak`, `intake`, ...).
  - The host has special cases for `welcome`, `teach`, `story`, `game`, `order`, `model`, `board`, `sketch`, `observe`, `instruments` and `compose` (`apps/web/src/components/learner/studio/LearningStudioHost.tsx:298-754`). `speak` becomes a text box (`:754`) and everything else becomes a choice list (`:785-786`).
  - The offline reserve route mounts the host with no `renderStep` (`StudioSequenceClient.tsx:148-176`). Mobile matches (`apps/mobile/src/screens/StudioSequence.tsx:124-160`).
- Learner impact: offline, a Vigor movement step, a Cadence rhythm pad, a Nova manipulative scene or an Echo "say it" step shows as a list of buttons or a text box. The tutor's teaching studio does not appear at all.
- Fix: route offline shell envelopes through `LessonShellClient` step renderers (the `renderStep` delegate), or refuse kinds the host does not implement.
- Lane: Codex.

### STU-06 (P2): Dead-end recovery in the Studio

- Evidence:
  - A permanent `authored_only` refusal is labelled retryable (`errors.ts:53-57`).
  - `readyTutors` is computed (`routes/lesson-studio.ts:576-584`) but no client reads it (no match under `apps/web/src`, `apps/mobile/src` or `packages/studio-slices/src`).
  - The refusal panel shows the raw code to the child: `LearningStudioHost.tsx:907-909` `{validation.code}: {validation.reason}`.
- Fix: send `retryable:false` for `authored_only_no_studio_equivalent`, render the `readyTutors` offer, and move the code into adult diagnostics.
- Lanes: Devin, Codex.

### STU-07 (P2): Video and audio render only in the unified host

- Evidence: `ContentPackMediaActivity` is mounted only by `LearningStudioHost` (`apps/web/src/components/learner/studio/LearningStudioHost.tsx:175-212`, and the same on mobile). That host is off in production. The kindergarten stage still turns `video` and `audio` into narration: `services/tutor-svc/src/lib/k-lesson-steps.ts:101-103` `case "audio": case "video": return "narration";`.
- Learner impact: authored video and audio still do not play where children use them.
- Fix: mount `ContentPackMediaActivity` in `KStageClient` and the shell `StepActivity`.
- Lanes: Codex, Claude Code (tutor-svc projection).

### STU-08 (P2): The staging web Studio flag is probably inert

- Evidence: staging sets `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` in a runtime ConfigMap (`infra/k8s/web/overlays/staging/kustomization.yaml:95`). `apps/web/Dockerfile` declares no build `ARG` for it, and no deploy workflow passes it. Next.js inlines `NEXT_PUBLIC_*` at build time.
- Learner impact: staging acceptance may believe the unified host is on when it is not.
- Fix: pass the flag as a build arg in `deploy-staging.yml`, or read a server-only variable in `page.tsx`.
- Lane: Claude Code.

### STU-09 (P2): Studio tables enable RLS but do not force it

- Evidence:
  - `packages/db/drizzle/0428_lesson_studio_generations.sql:136-158`: `ENABLE ROW LEVEL SECURITY` plus tenant policies on `lesson_studio_assignments`, `lesson_studio_generations`, `lesson_studio_reviews` and `lesson_studio_step_work`. There is no `FORCE`.
  - The reserve table needed `FORCE` because the app connects as table owner: `0458_lesson_reserve_rls_force_and_context.sql:1-9`.
  - The Studio routes query these tables without a tenant context (`routes/lesson-studio.ts:337-346, 545`).
- Learner impact: none seen. A missing tenant filter in a future query would leak another tenant's assignments or lesson records.
- Fix: a migration in 0470-0499 that adds `FORCE ROW LEVEL SECURITY`, and wrap the Studio route reads in `withTenantContext`.
- Lane: Devin.

## 6. Flags and deployments relevant here

| Item | Production | Staging | Path |
| --- | --- | --- | --- |
| `AIVO_LESSON_SCRIPT_MODE` | `authored_only` | `llm_test_bridge` | `values-production-learning-svc.yaml:42`, `values-staging-learning-svc.yaml:30` |
| `AIVO_FEATURE_GENERATED_LESSONS` | `false` (no effect on `authored_only`; the kill switch pauses only llm modes, `lesson-script-mode.ts:271`) | `true` | enterprise configmap `:102`, staging `:29` |
| `AIVO_UNIFIED_ENVELOPE_GATES` | unset | `true` | staging `:35` |
| `AIVO_FEATURE_STUDIO_PRACTICE_LESSONS` | `true` | inherits | enterprise configmap `:233` |
| `AIVO_FEATURE_SCORED_LESSONS` | `false` | `true` | enterprise configmap `:221`, staging `:41` |
| `AIVO_FEATURE_TEACHING_PROGRAMS` | `false` | not set | enterprise configmap `:215` |
| Web unified Studio host | unset | runtime ConfigMap only (STU-08) | web staging kustomization `:95` |
| Mobile unified Studio host | unset | `true` in the preview build | `apps/mobile/eas.json:33` |
| Studio routes | always registered | always registered | `services/learning-svc/src/index.ts:138` |
| Nightly reserve cron (fills the Studio) | always on when a DB is present | same | `index.ts:294-306` |

Tables: `lesson_studio_assignments`, `lesson_studio_generations`, `lesson_studio_reviews` and `lesson_studio_step_work` (0428; RLS enabled, not forced), and `lesson_reserve_items` (0453 plus 0458; RLS forced).

## 7. Could not verify

- Whether the nightly job has already created `reserve_planner` assignments in production. This needs a read of `lesson_studio_assignments` grouped by `created_by`, and of `learner_plan_task_occurrences` rows with a `tutor_slug`. STU-01 is traced from code. That Today task `occurrenceId` equals `learner_plan_task_occurrences.id` is inferred from the join design (`today-v1.ts:714`, `lesson-studio-plan.ts:989-998`), not from data.
- Whether Next.js inlines `process.env.NEXT_PUBLIC_*` in this server component at build time (STU-08). This needs a build.
- Whether production holds any certified variants or certified generated scripts that would fill the empty grades in SUB-01. The prior pass found zero certified variants.
- Whether the tutor list hides tutors that have nothing for the learner's band, or offers them and then shows `no_lesson_for_grade`.
- Whether the React Native fetch reaches the same Today BFF route, with the same `x-aivo-today-lesson-studio` header.
- The ai-svc `LESSON_STUDIO_V1` serving path and its prompt certification were not traced; production refuses before calling it.
- Teaching-studio depth per tutor: the registries exist for all 14 tutors on both platforms. Which model kinds a given authored lesson attaches at runtime was not traced per subject.
