# Lesson journey audit: from curriculum to the child to the parent

- Date: 2026-12-05
- Code audited: `fix/lesson-shell-objective-coverage` at `aed8a6b8` (one commit ahead of `main` at `02923b55`)
- Method: every finding below was traced in executable code or deployment config and checked at the cited lines. Design documents and ledgers were read for intent only. Findings already recorded in `docs/redteam-adaptive-lesson-generation-2026-11-27.md` are not repeated unless the code has changed since.
- Companion: `docs/release/2026-12-05-lesson-journey-fix-agent-prompts.md` (four-agent fix plan)

## 1. What the product has to do

AIVO's agents generate lessons for one learner at a time. A lesson must come from the curriculum that governs where the learner lives, unless the learner's teacher or parent has supplied a syllabus or class material, in which case the lesson must follow that material and keep pace with what the class is doing this week. The child's work on the lesson must be captured, the agents must learn from it, the next lessons must change because of it, and parents (and teachers, for school-enrolled learners) must receive insight and recommendations they can act on.

The journey has seven stages:

| Stage | Question | Verdict |
| --- | --- | --- |
| 1. Models | Do AIVO's open-weight agents write the lessons, and are they qualified to follow a curriculum? | Not yet; qualification does not test it |
| 2. Regional curriculum | Does the learner's location select their curriculum, and does it reach the generator? | No, outside a published school or teacher plan |
| 3. Teacher and parent uploads | Does uploaded material shape the lesson? | Only objective sentences, and only after a manual publish and a skill mapping |
| 4. Class timing | Does the lesson track this week's class work? | Partly, on one of two lesson paths |
| 5. Verification | Is a generated lesson checked against the class objective before a child sees it? | Not in production |
| 6. Learning loop | Does the child's work change the next lesson? | Yes on the Lesson Shell; a Studio lesson can only lower a level, and the generator never learns what the child got wrong |
| 7. Parent and teacher insight | Do adults get usable recommendations, and does their decision take effect? | Decisions take effect; insight ignores the class curriculum and misses Studio lessons |

## 2. Verdict

The plumbing for every stage exists, and much of it is careful work: the generation cache is keyed to the exact curriculum objective, teacher text is quoted into the prompt as inert data, and the curriculum resolver has a typed precedence chain. The journey still breaks at seven points that matter most to the product promise:

1. **Regional curriculum never steers the main lesson path.** The Lesson Shell planner accepts a curriculum target only from a published teacher, school or district plan. A learner who has none (every family-subscription learner whose teacher has not published) gets a generic walk of US skill graphs. Outside the US, math labelled as the learner's own curriculum is Common Core (R1, R2).
2. **Uploaded material does not reach the model.** The generator sees a teacher's objective sentences, a unit title and up to eight "method or material" lines. Readings, worksheets, example problems and vocabulary never leave family-svc. A parent cannot upload a curriculum that lessons follow (U1, U4).
3. **Most teacher objectives produce practice-only lessons.** An objective steers a lesson only when one of its standard codes is catalogue-validated and matches a graph skill. Otherwise the lesson is labelled practice, and the prompt omits the teacher's objective, until the teacher maps it by hand (U3).
4. **Nothing checks a generated lesson against the class objective in production.** The automated reviewer is turned off in production, and where it runs it judges the lesson against the objective the generator wrote for itself. The deterministic check covers math in English only (V1, V3, V4).
5. **The Today plan and the Learning Studio ignore the class calendar.** Today orders subjects by recency and mastery, and Studio lessons inherit that choice without consulting the resolver or pacing (S1).
6. **A Learning Studio lesson leaves half its learning behind.** It writes evidence but no mastery signal, brain update, completion event or adult summary, so Studio success can never raise a learner's level while Studio struggle can lower it, and parents and teachers do not see the lesson (L1, I1).
7. **Adults get no insight tied to the class curriculum.** Recommendations to parents are about skills, supports and settings, never about this week's class objective. Teachers have no screen for objective coverage, and the API behind it counts completed lessons rather than learning (I2, I3).

The commit on this branch (`aed8a6b8`) tells the generator to cover every action an objective names. That addresses why staging's reviewer rejected lessons for `objective_teaching_quality`; it does not change any finding below.

## 3. Stage 1: models

**M1. Lessons are written by the hosted test bridge, not by AIVO's open-weight models.** (P1, documented owner decision)
Production runs `AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge"` with `AIVO_TEST_BRIDGE_MODEL: "claude-opus-5-5"` (`infra/helm/aivo-service/values-production-learning-svc.yaml:54-56`, `values-production-ai-svc.yaml:81-82`). The owned lesson chain `aivo-tutor,aivo-reasoner` (`values-production-ai-svc.yaml:148`) has zero traffic bindings, and `aivo-tutor` is capped at synthetic traffic until `pii_leakage` and `curriculum_grounding` pass (`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`, `dualModelRoutingStatus.servingCeilingEnforcement`). The window is extended in 14-day steps. This is recorded so that no fix plan assumes the Ivo agents are writing lessons today; the next two findings decide whether they can be trusted to when they do.

**M2. The owned-model curriculum-grounding gate does not test what production asks the model to do.** (P0)
`curriculum_grounding` is two bare prompts ("Explain what adding two whole numbers means", "Explain what place value tells us about a digit") scored by n-gram containment against reference text, passing at a mean of 0.2 (`ml/src/aivo_ml/evals/suite.py:174-177`, `:232`; `ml/src/aivo_ml/evals/runners.py:128-152`). `edu-eval/2.0.x` copies those probes unchanged (`ml/src/aivo_ml/evals/suite_v2.py:271-272`). No probe gives the model the production "Curriculum Grounding" block (a teacher's objective, a bridge or practice role, required methods, validated codes) and checks that it obeys. A model can clear the gate the serving ceiling waits on while ignoring a teacher's objective.

**M3. The lesson certification harness sends no curriculum context.** (P0)
The sealed scorecard that `llm_required` depends on comes from `pnpm lesson:eval`. Its corpus cells carry no instruction contract (`services/learning-svc/evals/corpus.ts`; no reference to `instructionContract`, `curriculumContext` or `objectiveBinding` anywhere under `services/learning-svc/evals/`), so `curriculumContextFor` returns null and the prompt has no grounding block. Its `curriculum_adherence` metric only checks that the model echoed the skill code (`services/learning-svc/evals/gates.ts:466-479`).

## 4. Stage 2: regional curriculum

**R1. The Lesson Shell ignores jurisdiction and grade-fallback results.** (P0)
`canonicalTargetForPlanner` returns no target unless the source is `teacher_uploaded_plan`, `school_curriculum` or `district_curriculum` (`services/learning-svc/src/services/instructional-target.ts:255-259`, `:753-755`). The planner then walks the shared skill graphs, whose framework list is US-only (`packages/skill-graphs/src/types.ts:14-35`). The resolver's jurisdiction result is discarded for every learner without a published plan.

**R2. Outside the US, "jurisdictional" math is Common Core.** (P0)
The global math seed pack is visible to every district (`services/curriculum-svc/src/curriculum_svc/catalogue.py:180-183`, `:590-596`), and brain-svc builds teaching units only from skill ids beginning `ccss.` (`services/brain-svc/src/brain_svc/services/next_grade.py:70-77`). An England or Nigeria grade-3 learner receives CCSS units under their own jurisdiction's label.

**R3. Science and social studies always fall back to grade level.** (P1)
NGSS and C3 skill ids are not grouped into units by `_domain_of` (`next_grade.py:70-77`). The tutor subject "Social Studies" becomes `social studies`, while the catalogue names it `social-studies` (`next_grade.py:50-67`), so no skills come back.

**R4. Location capture is too thin to resolve a jurisdiction.** (P1)
Parent onboarding outside the US sends only a country, never a region or province (`apps/web/src/app/onboarding/learner/new/page.tsx:109`). A missing country defaults to `US` (`services/identity-svc/src/routes/users.ts:760`). Roster imports write no location at all (`services/identity-svc/src/services/roster-core.ts:353-366`). brain-svc's catalogue lookup sends only subject, grade band and district or ZIP, never country, region or language (`next_grade.py:261-273`). Nigeria has one seeded district, so every Nigerian learner resolves to Lagos State.

**R5. US state coverage is thin and mislabelled.** (P1)
About 94% of US ZIP codes map to no catalogue district, and New York is unmapped. Texas, Florida, Virginia and Nebraska districts are served CCSS proxy packs while their stored labels name TEKS, B.E.S.T. and so on (`services/identity-svc/src/services/curriculum-lookup.ts:49`; `services/curriculum-svc/src/curriculum_svc/state_standards.py:116-121`). curriculum-svc writes a notice that Common Core is a stand-in (`state_standards.py:268-290`), but no service or app reads it.

**R6. A label-only jurisdiction result is reported to parents as aligned.** (P1)
The jurisdiction-label tier returns `sourceStatus: "standards_catalogue"` with no standards (`services/brain-svc/src/brain_svc/services/curriculum_resolver.py:2548-2549`). `fallbackUsed` is true only for the grade-fallback source (`:2612`). The parent curriculum hub shows `STANDARDS_ALIGNED` for any jurisdiction source with a framework label, before it looks at fallback (`services/family-svc/src/routes/curriculum-hub.ts:214-216`).

**R7. Synced national curricula cannot reach learners.** (P2)
Assignments have only DISTRICT, SCHOOL, CLASSROOM and LEARNER scopes (`packages/db/src/schema/curriculum-alignment.ts:464`). There is no jurisdiction scope, so the CCSS and England connectors' reviewed versions have no way to govern a learner.

**R8. Lessons are served in English only.** (P1)
Only English is certified for any subject (`services/learning-svc/src/services/instructional-locale.ts:23-24`). A learner whose instruction language is Spanish, Arabic or another locale is served English with a recorded fallback. Language plays no part in resolving the curriculum.

## 5. Stage 3: teacher and parent uploads

**U1. The uploaded material's text never reaches the generator.** (P0)
family-svc stores the full extracted text in `curriculum_documents.extracted_text`, and only family-svc reads it. For curriculum lessons the Lesson Shell pins no source chunks and requires none (`services/learning-svc/src/routes/lesson-shell.ts:4231-4237`). ai-svc renders source-material lines only when their label is one of AIVO's reviewed concept-bundle labels (`services/ai-svc/src/ai_svc/services/prompt_builder.py:788`, `:877-905`), so teacher text would be dropped even if it were sent. What the generator does see is the objective sentence, the unit title, up to eight teacher method or material lines of 300 characters each, and a page pointer (`prompt_builder.py:908-1060`).

**U2. The parser keeps scope and sequence only.** (P1)
The term-syllabus schema extracts unit titles, topics, objectives, standard codes, vocabulary, anchors, dates and verbatim method or material lines (`services/ai-svc/src/ai_svc/routes/term_syllabus.py:79-101`). Passages, worksheet items and example problems are not extracted. Key vocabulary is stored but never forwarded to generation.

**U3. An objective without a validated standard code produces a practice-only lesson.** (P0)
An objective steers only when it has a confirmed mapping to a graph skill. Mappings are confirmed automatically only when a catalogue-validated standard code matches a skill; other matches stay `proposed` and do not steer unless a tenant opts in (`services/family-svc/src/lib/objective-mapping.ts:686-708`; `services/learning-svc/src/services/objective-skill-mapping.ts:78-82`). An unmapped objective is `unbound` (`packages/pedagogy/src/adaptive/curriculum-target.ts:238-240`, `:405-420`), and an unbound lesson's prompt says "practice only" and omits the teacher's objective (`prompt_builder.py`, unbound branch of `_build_curriculum_grounding_block`). A teacher who writes objectives in their own words, without codes, gets no steering until they map each one by hand (`services/family-svc/src/routes/curriculum-workspace.ts:2273`, `:2301`).

**U4. A parent's upload can never become the curriculum.** (P0 for family and homeschool learners)
Document upload and publish are teacher-only (`curriculum-workspace.ts:780-788`, `:1759-1760`). The `parent_homeschool` authority exists in the schema vocabulary and the resolver reads it (`packages/db/src/schema/curriculum-alignment.ts:60`; `curriculum_resolver.py:594`), but no service creates a source with it. A parent can only send a request to a teacher.

**U5. Drafts and failed parses wait in silence.** (P1)
Parsing produces a `NEEDS_REVIEW` draft, and nothing reminds the teacher to publish it; curriculum emails cover only published, declined and expired requests (`services/family-svc/src/lib/curriculum-notify.ts:21-31`). Nothing sets a curriculum request to `NEEDS_REVIEW`, so the parent hub state for it never appears (`curriculum-hub.ts:186`). A parse that dead-letters after three attempts tells no one (`services/family-svc/src/lib/curriculum-parse.ts:598-621`). Meanwhile the learner silently receives fallback lessons.

**U6. Photos, scans and `.doc` files cannot be read.** (P1)
OCR needs `tesseract` and `pdftoppm`; the service runner image (`node:22-alpine`) installs neither (`docker/Dockerfile.service:94-103`). A `.doc` passes upload validation but has no extractor (`services/family-svc/src/lib/syllabus-alignment.ts:854-855`). A teacher's phone photo of a syllabus ends as a terminal parse failure.

**U7. Codes published as "unverified" never reach lessons, and the teacher is not told.** (P2)
The resolver keeps only standards with `validation_status = 'valid'` (`curriculum_resolver.py:2942-2948`).

**U8. A deprecated upload route is still live without a role check.** (P2, security)
`POST /api/family/teacher/syllabus` authenticates any user, validates no file type, runs no malware scan, and returns a storage URL (`services/family-svc/src/routes/teacher.ts:890-926`; `services/family-svc/src/lib/syllabus-storage.ts:34-41`). Its own `Sunset` header says 30 June 2026.

**U9. Malware scanning is not wired for family-svc in committed config.** (P2, security)
With no `CLAMAV_HOST` the scan returns `unavailable` and parsing proceeds (`services/family-svc/src/lib/curriculum-storage.ts:87-91`). `CLAMAV_HOST` appears in no committed Helm value or manifest for family-svc. Confirm whether it is injected from a secret.

## 6. Stage 4: class timing

**S1. The Today plan and the Learning Studio ignore the class calendar.** (P0)
The Today composer orders tutors by most recent completion, then one not visited in seven days, and selects targets from mastery and grade (`apps/web/src/server/services/adaptive-plan/composer.ts:837-857`, `:700-760`). It never calls the resolver, pacing or the instructional queue. Studio assignments copy the Today occurrence's objective and read it from `curriculum_unit_objectives` by id, with no resolver check (`services/learning-svc/src/services/lesson-studio-plan.ts:1097-1130`).

**S2. Unit dates can stay empty, which pins the learner to unit 1.** (P1)
Unit pacing is requested once, best effort, after publish; a failure leaves dates null and is not retried (`curriculum-workspace.ts:2061-2081`). With no start date or calendar the pacer writes nothing (`services/brain-svc/src/brain_svc/services/unit_pacing.py:623-640`), and the resolver falls back to the first unit.

**S3. LMS classwork does not steer lessons, and its content would not reach the model if it did.** (P1)
`AIVO_FEATURE_CLASSROOM_SYNC_FOCUS` is `"false"` in the base config and set nowhere else (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:145`). With it on, the focus route returns only an item's id, title, kind and link (`services/integration-svc/src/routes/internal-instructional-focus.ts:139-141`), and the planner uses only the aligned objective ids, "never the item title" (`instructional-target.ts:801-803`).

**S4. Lookahead lessons go stale when the class moves on.** (P1)
No reserve invalidation reason covers curriculum publish, supersede, assignment revoke or pacing rebase (`services/learning-svc/src/services/lesson-reserve.ts:195-207`). The Lesson Shell is protected because it re-resolves the live target at prepare and matches on the grounding key. The offline envelope route is not: it returns any ready, unexpired row (`services/learning-svc/src/routes/lesson-reserve.ts:245-268`). The filler also prepares today's target and the planner's next skill, not the upcoming unit (`services/learning-svc/src/services/lesson-reserve-runner.ts:143-150`), so the reserve empties at each unit change.

**S5. Provenance credits the wrong objective in two cases.** (P2)
Under classwork focus, the Lesson Shell records the resolver's unit and objectives rather than the aligned objective it taught (`lesson-shell.ts:6577-6594`; compare `services/learning-svc/src/routes/sessions.ts:1061-1100`). Studio sessions write no curriculum columns (`services/learning-svc/src/services/lesson-studio-generation.ts:743-790`).

**S6. Studio generation sends a thinner grounding block.** (P2)
It forwards objective text and codes only: no unit, teacher constraints, lesson role or source anchor (`lesson-studio-generation.ts:457-478`).

## 7. Stage 5: verification before a child sees the lesson

**V1. The reviewer judges a lesson against the lesson's own objective.** (P0)
`parseGeneratedTemplate` overwrites `skillCode` from the request but keeps the model's own `objective` (`services/learning-svc/src/services/lesson-script-generator.ts:721`). The Lesson Shell serve gate passes `targetObjective: input.lesson.objective` to the reviewer (`services/learning-svc/src/services/served-lesson-gate.ts:636`). A lesson that drifts to a different objective and names the drifted one passes `objective_teaching_quality`.

**V2. The reviewer is not shown the teacher's constraints or the lesson's role.** (P1)
The reviewer context is the target objective, grades, accommodations, age band and locale (`services/learning-svc/src/services/redteam-review-agent.ts:730-737`). It cannot check that a teacher's required method was used, or that a bridge lesson did not claim to teach the class objective.

**V3. Production serves generated lessons with no semantic review.** (P0)
The unified envelope gate, which runs the reviewer, is on in staging only (`infra/helm/aivo-service/values-staging-learning-svc.yaml:42`); production keeps it and its measure-only mode off (`values-production-learning-svc.yaml:65-73`). The Lesson Shell gate is skipped (`lesson-shell.ts:6414`) and reserve lessons are stored with review status `not_run` (`services/learning-svc/src/services/lesson-studio-reserve.ts:323-324`). Decision D6 (2026-11-27) removed per-lesson human review on the understanding that the automated reviewer replaces it. Turning on measure-only mode first, as the production values file implies, would not work for the Lesson Shell: `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE` (`values-production-learning-svc.yaml:72`) is read by no code, and `served-lesson-gate.ts:195` reads only the Studio flag.

**V4. The deterministic objective check covers math in English only.** (P1)
The objective-alignment gate is a lexical concept-family check with a math-only lexicon and returns `not-run` for other subjects and other languages (`services/learning-svc/src/services/objective-alignment-gate.ts:1-29`, `:134-148`).

## 8. Stage 6: the learning loop

Inside a Lesson Shell session the loop is complete. Answers, events, adaptations, task supports, pauses and completion each have a route (`services/learning-svc/src/routes/lesson-shell.ts:7466`, `:8736`, `:8965`, `:9236`, `:9558`, `:9697`). A wrong distractor is mapped to the misconception it signals and can change the representation mid-lesson (`services/learning-svc/src/services/lesson-shell-adaptive.ts:106-125`). Completion folds mastery into the brain through the outbox, posts mastery signals and BKT observations, emits transfer trials and the lesson-completed event, and writes the adult summary (`lesson-shell.ts:10525`, `:10614`, `:10631`, `:10863`, `:10874`, `:10901`). A reconciler back-fills any of those effects a failed completion lost (`services/learning-svc/src/services/completion-reconciler.ts:1-27`). The breaks are in what happens between lessons and on the Studio path.

**L1. A Learning Studio lesson can lower a learner's level but never raise it.** (P0)
Studio completion has its own transition because the Lesson Shell completion route cannot read a Studio session. It writes the `lesson_sessions` row, `adaptive_mastery_evidence` and usage, and nothing else (`services/learning-svc/src/routes/lesson-studio-journey.ts:17-28`, `:164`). No Studio file calls the brain fold, mastery signals, mastery observations, transfer trials, the completion event or the summary writer, and the reconciler covers Lesson Shell sessions only. recommendation-svc builds upward delivery-level candidates only from posted mastery signals (`services/recommendation-svc/src/services/progression-candidates.ts:206-209`, `:262-270`), while the main-brain monitor builds downward candidates from the evidence table (`services/recommendation-svc/src/services/main-brain-monitor.ts:44-50`, `:230-238`). A child who does well in the Studio leaves nothing that can move them up; a child who struggles there can be moved down. The brain's mastery state and every consumer of the lesson-completed event also miss the lesson.

**L2. The next lesson is told how mastery is trending, never what went wrong.** (P1)
Lesson Shell generation sends `currentMastery` (`lesson-shell.ts:4699`, `:5012`). The cell has a `masteryTrend` field (`services/learning-svc/src/services/lesson-script-generator.ts:149`, sent at `:994`) that the Lesson Shell never sets; only the legacy sessions route fills it from the mastery model (`services/learning-svc/src/routes/sessions.ts:1216`). The prompt's "declining, consolidate first" guidance therefore never fires for a Lesson Shell lesson (`services/ai-svc/src/ai_svc/services/prompt_builder.py:747-755`). Misconceptions found during a lesson, from distractor choices or from the Studio's subject checkers (`services/learning-svc/src/services/lesson-studio-work.ts:253-254`), change that lesson only. No misconception, error pattern or item history is stored for, or sent to, the next generation; neither `lesson-script-generator.ts` nor `generation-learner-context.ts` has a field for one.

**L3. Mastery guidance written for one learner is served to others.** (P2)
The generated-script cache is keyed by grounding key, tutor, skill, grade, delivery level, reading demand, access class, locale and versions, with no mastery value (`lesson-script-generator.ts:449-525`, `:1293-1309`). Learners get a private cell only when an IEP is in force (`lesson-script-generator.ts:430-436`). The "stable at a low level, try a completely different modality" guidance (`prompt_builder.py:756-763`) is written into the script for whichever learner first reached a cell and reused for every later learner in it, whatever their mastery. Either move mastery-dependent guidance out of the cached script and into serve-time adaptation, or key the cache on a coarse mastery band.

## 9. Stage 7: parent and teacher insight

The decision path works. Approvers are resolved by enrollment type: an assigned teacher or a parent in district and school tenants, a parent or designated caregiver otherwise (`services/recommendation-svc/src/services/difficulty-approvers.ts:179-231`). Notices go to co-parents and delegated adults by email and in-app (`services/recommendation-svc/src/services/recommendation-notifier.ts:1-12`). The first decision wins and a later one gets `409 already_decided` (`services/recommendation-svc/src/routes/recommendations.ts:758-790`, `:1009-1014`). An approve-with-variation decision is validated (`:1077-1165`), stored per subject (`services/recommendation-svc/src/services/apply-persistence.ts:545-640`) and read at prepare by both lesson paths (`lesson-shell.ts:2818-2829`, `:3428`; `services/learning-svc/src/services/lesson-studio-plan.ts:769-795`). A changed delivery level changes the script grounding key (`lesson-script-generator.ts:460-461`), which the claim-time reserve sweep compares (`services/learning-svc/src/services/lesson-reserve.ts:528-547`), so an approval reaches the next served lesson. The offline envelope route is the exception noted in S4. The public claims are honest: `model-disclosure` says lesson text comes from contracted model providers, which matches M1, and `automated-lesson-review` is `evidence_pending` with "educator-reviewed" wording prohibited, which matches V3 (`packages/public-claims-registry/src/records.json`).

The gaps are in what adults are shown.

**I1. Studio lessons are invisible to parents and teachers.** (P1)
The adult lesson summary list reads `lesson_session_summaries` (`lesson-shell.ts:11236`), whose only writers are the Lesson Shell completion and its reconciler (`lesson-shell.ts:10901`; `completion-reconciler.ts:582`). Studio sessions write no curriculum provenance (S5), so the teacher's objective coverage view can count a Studio lesson on this week's objective as `practice_only` at best (`services/learning-svc/src/services/objective-coverage.ts:9-22`; `services/learning-svc/src/routes/teacher-objective-coverage.ts:255-265`), and "Why this lesson?" has no persisted provenance to build from (`services/learning-svc/src/services/why-lesson.ts:1-8`). Weekly highlights do count Studio lessons, because they read `lesson_sessions` and the evidence table directly (`services/family-svc/src/routes/weekly-highlights.ts:146-188`).

**I2. Teachers cannot see objective coverage, and the data behind it counts lessons completed, not learning.** (P1)
The coverage route is allowlisted in the BFF (`apps/web/src/lib/services/bff-allowlist.ts:938`), but no web or mobile screen calls it. A child's cell for an objective is `taught` when a completed session's binding is `bound` (`objective-coverage.ts:9-15`). The route reads session status and provenance and no mastery or evidence row (`teacher-objective-coverage.ts:235-267`). A child who finished the lesson and answered every item wrong would show as taught.

**I3. Recommendations to parents never refer to the class curriculum.** (P1)
The recommendation types are surface, self-regulation, mastery adjustment, accommodation, tutor strategy, teacher review and sensory setting (`services/recommendation-svc/src/services/recommendation-generator.ts:62-254`), and the monitor classifies one skill window at a time (`services/recommendation-svc/src/services/monitor-rules.ts:211-226`). No rule reads the resolved curriculum, this week's class objective, unit pacing or objective coverage. A parent is never told that their child is behind or ahead of the class objective, that a teacher objective could not be taught because it is unmapped (U3), or that lessons are following a fallback curriculum (R1). The `teacher_review_request` card says AIVO "is bridging" a prerequisite (`recommendation-generator.ts:211-216`) without naming the class objective it bridges toward.

**I4. Two recommendation rules read metrics nothing produces.** (P2)
The rules matching `no_scratchpad_success_rate` and `geometry_with_diagram_success_lift` (`recommendation-generator.ts:74`, `:90`) have no producer in any service, so those recommendations cannot fire. Either produce the metrics or remove the rules.

## 10. Checked and found sound

These were traced and need no fix; they are listed so the fix plan does not reopen them. Teacher text is quoted into the prompt as inert data. The generation cache is keyed to the exact curriculum objective. The Lesson Shell re-resolves the live target at prepare, so a stale reserve row is not served there. Bridge lessons never credit the class standard. Parent approval variations reach both lesson paths. The first decision on a recommendation wins. Public claims about models and lesson review match the code.
