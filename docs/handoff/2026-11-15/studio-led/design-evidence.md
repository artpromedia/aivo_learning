# Studio-led lessons: what a lesson's evidence is afterwards

Checkout `/home/user/AIVO-LEARNING-ENTERPRISE-READY` at `f4b777749` (one commit after `91d1e9d7c`; the diff is `apps/web/Dockerfile` only). Nothing in the repository was changed. Counts were computed by read-only scripts over the built `@aivo/lesson-shell` dist (built after its sources): `scratchpad/studio-led/count.mjs`, `optb.mjs`, `floor.mjs`, `multi.mjs`, `empty.mjs`, `g8.mjs`, `dump.mjs`. Line numbers are for this checkout; several differ from the gap report, which was written on another branch.

Two corrections to the background notes, from this checkout:
- A `?graphSkillId=` or `?topic=` launch no longer goes through the kindergarten switch: `isPlainLessonEntry` returns false when `graphSkillId` is set (`apps/web/src/components/learner/kindergarten/stageRouting.ts:27-37`, commit `bff85a779`; `apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx:93-106`). Only a plain launch by a K-band learner gets the K stage.
- My recount of the 59 authored lessons agrees with the gap report: 214 graded steps if speak and move steps are left out (232 by `isGradedStep` with them in), and 64 removed when the warm-up mcq and the shell guided step go.

## 1. The design in ten lines

1. A studio-led lesson is: welcome, entry check-in, the studio (Learn, Try Together, Practice), a server-checked "Show what you know" block, then reflect and exit. Shell warm-ups and shell guided steps are gone.
2. The block is the post-studio graded steps the lesson already has (the `isCheck` step, the practice items, the exit), all served as independent work. It is not cut down to one question. The reason: one question leaves no lesson able to fade a scaffold (section 4, I3).
3. Every one of the 55 scored authored lessons already has an `isCheck` step after its studio, and none of those checks is among the removed steps. The engineering lead's "one server-checked question" therefore needs no new content for those lessons.
4. A lesson's evidence is keyed to the skill the studio actually taught (`teachingAttachment.modelSkillId`), never to a template's first declared skill. A mismatch is logged first, then refused.
5. Studio work stays unscored and client-asserted. The summary and parent card show it as participation ("worked through the studio"), never as a score.
6. A failed check runs the ADR 0008 reteach through the same studio, reopened at its reteach stage. The ledger, the re-check and the summary line stay as they are.
7. The scored stage inside the studio is a server-held check step that the studio draws in its own frame. It reuses the step key projection, C04 receipts and the reteach trigger. The on-device practice exemption stays, narrowed to named paths.
8. Practice-only work never reaches mastery, scaffold or reconciler evidence, and its summary says "Not scored". This is fixed first, because studio-led serving will put more learners on these paths.
9. Kindergarten keeps its server-scored K steps and adult rubric review. The studio is added as a demonstration with no answer key on the wire. A pre-symbolic learner gets no studio, and the facilitator observation stays the evidence.
10. Every learner-facing increment ships behind a default-off switch, has a web and native counterpart, and falls back to the full current lesson whenever the studio cannot be served.

## 2. What the learner sees

### 2.1 Grade 4 Nova: `nova.right-angles.v1` (web and native)

This template is the only grade-4 Nova lesson. It declares no graph skill on purpose (`packages/lesson-shell/src/templates/nova-band.ts:248-258`), so its evidence is keyed to the legacy code "4.MD.C.5 — Angle measure" (`services/learning-svc/src/services/graph-evidence.ts:61-75`).

| # | Today (9 steps, 5 graded) | Studio-led (I3 on) | Recorded |
|---|---|---|---|
| 1 | welcome | welcome | nothing |
| 2 | `ra1` check-in "spot a square corner" | same | check-in answer, unscored |
| 3 | `ra2` warm-up mcq (graded) | removed | - |
| 4 | `ra3` studio `angle`: model, guided, misconception, reteach, fresh, done | same studio, now the only teaching | `teaching_*` events, client-asserted (`packages/lesson-shell/src/types.ts:1561-1573`); acknowledge with 0 mastery (`apps/web/src/components/learner/lesson-shell/StepActivity.tsx:245`) |
| 5 | `ra4` shell guided (graded) | removed | - |
| 6 | `ra5` manipulate "build one" (graded) | kept, shown under "Show what you know" | server verdict, C04 receipt |
| 7 | `ra6` show mcq, `isCheck` | kept | server verdict; a support result opens the reteach (I4) |
| 8 | `ra7` reflect | same | unscored |
| 9 | `ra8` exit true/false (graded) | same | server verdict |

- If `ra6` resolves as `support`, the reteach card today is a text card built from the teach step's prompt (`packages/lesson-shell/src/reteach.ts:155-185`). After I4 it reopens the angle studio at its reteach stage, then the guided rep, then the re-check `ra6~recheck`.
- Completion card and parent card after I2: "Got 1 of 1 show-what-you-know checks right" (`packages/lesson-shell/src/summary.ts:37-41`), "Independent practice: 3 of 3 responses" (`apps/web/messages/en.json:112`), and a new line saying the learner worked through Nova's studio and that studio work is practice, not scored.
- Native renders the same server-composed steps. The studio mounts at `apps/mobile/src/components/lessonShell.tsx:252-273`, and the roadmap and completion screens come from the same `useLessonSession` machine (`apps/mobile/src/screens/TutorStage.tsx:21`).

### 2.2 Grade 8 Sage (no Sage lesson exists for grades 6-8)

- **Today:** prepare answers `empty_curriculum / no_lesson_for_grade` (`services/learning-svc/src/routes/lesson-shell.ts:3455`), and the stage shows the "being prepared" state (native: `TutorStage.tsx:153-163`).
- **After I6 with the switch on:** the learner's objective, for example `ccss-ela.8.RI.4` (a node in `packages/skill-graphs/src/seeds/k12w1-reading-k-8.ts`), selects a compiled studio lesson for that skill.
  - Sage's generator does attach a `word_meaning` studio bound to `ccss-ela.8.RI.4`, with `modelSource: "bound"`. I checked this by composing a Sage host template with that objective (`g8.mjs`). The route itself was not run.
  - The learner sees: welcome; the studio; a "Show what you know" block of approved `domain_items` aligned to that skill at grade band 6-8, with keys server-only (`packages/db/src/schema/domain-items.ts:4-7,44-45`); then reflect.
  - Recorded: answers in `domain_item_responses` (idempotent, `domain-items.ts:9-11`), and observations tagged `source: "item_bank"` (`lesson-shell.ts:7106-7107`).
- **If no approved aligned item exists:** the lesson is served as practice-only, the completion card reads "Not scored" (after I0), and nothing reaches mastery. Or it is not served at all, per D4. The owner chooses.
- **A trap this design closes (I1):** for some skills the generator teaches a *different* skill. Composing `spark.what-plants-need.v1` for `ngss.MS-LS1-6` attaches a `life_process` studio whose `modelSkillId` is the grade-3 `ngss.3-LS1-1` (`reason: attached_declared_alternate`). A check after that studio is not evidence that the studio taught MS-LS1-6.

### 2.3 Kindergarten (Nova, K-band learner, plain launch)

- **Today:**
  - The page mounts `KStageClient` (`page.tsx:107-110`), served by tutor-svc's K routes (`services/tutor-svc/src/routes/kLessons.ts:5-14`). Steps arrive by phase: instruction, guided_practice, independent_practice, formative_check, reteach, transfer, summative (`packages/content-pack/src/types.ts:86-93`).
  - Every answer is scored on the server (`services/tutor-svc/src/lib/k-lesson-steps.ts:312-350`). A guided miss is "support", never "incorrect" (`:352-357`). A miss on practice or check routes once to the skill's reteach step (`:359-370`).
  - The summative goes to an adult rubric review (`kLessons.ts:19-22`; `services/learning-svc/src/routes/domain-items.ts:12-19`; review screen `apps/web/src/components/learner/kindergarten/KRubricReview.tsx:3-6`).
  - Nothing moves mastery (`kLessons.ts:19-20`). Parents see K progress, PreK observations and try-at-home tasks (`KParentProgress.tsx:3-6`).
- **After I7:** the first instruction step is replaced by the tutor's studio for the plan's K skill, in demonstration mode (model and reteach beats only, no task and no key). It is followed by the unchanged server-scored K guided, check and summative steps. A later increment (I5) can draw the K guided steps inside the studio frame, still scored on the server.
- **Pre-symbolic K learner:** no studio. The facilitator screen stays (`KStageClient.tsx:247-258`; native `apps/mobile/src/components/kindergarten/KStageNative.tsx:219-229`). The adult records a ladder level, which is "adult-reported and never the learner's own score" (`KFacilitatorObservation.tsx:3-7`).
- **K learner on a `?graphSkillId=` link:** gets the lesson shell, not the K stage (`stageRouting.ts:27-37`), so the grade 1+ path in 2.1 applies.

### 2.4 Failure paths

| Case | Learner sees | Recorded |
|---|---|---|
| Studio withheld at prepare (reading demand `lesson-shell.ts:4006-4046`, isolation re-check `:4331-4382`) | The full current lesson: studio-led composition runs only when the final `teachingAttachment.status` is `attached` | `qualityGateResult.studioLed = {applied:false, reason}` |
| Client cannot render (registry miss; renderer returns null) | TeachPanel text (`StepActivity.tsx:251-260`), then the restored removed steps | Ack `{acknowledged:true, studioUnavailable:true}`; the server inserts the stored removed steps through the existing `replacementSteps` protocol; `studio_unavailable` event |
| Stored segment fails validation on resume | `withoutInvalidTeaching` strips it (`lesson-shell.ts:817-844`); the server reinserts the removed steps it stored at prepare | `studioLed.restored: true` on the session |
| Resumed session from before the switch | The lesson exactly as stored (`storedLessonFor`, `:817-832`); no restructure of stored lessons | unchanged |
| Offline (native) or network loss | The studio runs from the payload already held. A check answer shows no verdict while `awaiting` and is resent with the same attempt key (`apps/web/src/lib/lesson-shell/useLessonSession.ts:390-398`) | Verdict only when the server commits it; an answer to a version quarantined while offline is set aside (`TutorStage.tsx:230-236`) |
| learning-svc unreachable (web) | Non-production: the web mirror composes the lesson (`apps/web/src/server/services/lesson-shell/store.ts:737-769`), so it must read the same switch. Production: `tutor_unavailable` | Mirror sessions in its own store |
| Content quarantine at completion | Completion saved as work | "saved as work, not scored" (`lesson-shell.ts:6574-6582`) |
| Pre-symbolic profile (grade 1+) | `PreSymbolicLesson` replaces the shell (`apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:871-900`; native `TutorStage.tsx:607-611`); no studio | `presym_cause_effect` events only; no score. A gated exception, listed in the parity table |

## 3. Code changes, by package and file

### `packages/lesson-shell`
- **New `src/studio-led.ts`, pure:** `studioLedLesson(lesson, attachment) -> {lesson, removed: Step[]} | null`.
  - Applies only when `attachment.status === "attached"`, exactly one teach step carries `teaching`, and the template is not a teaching program. Programs mount no studio (`StepActivity.tsx:213-216`).
  - Removes `ready` steps of kind mcq and every `guided`-stage step after the studio. Re-stages post-studio `practice` steps as `show`.
  - Leaves Muse lessons (`unscored_reflective`) with no scored block. That is their design today.
- **`src/compose.ts:76`:** no change. Composition stays as it is and the route applies `studioLedLesson` last. This keeps the attach and isolation precedence (`compose.ts:138-141`; `teaching-generators.ts:1235-1242`).
- **`src/reteach.ts`:**
  - `composeReteachSteps` (`:155-215`): when the teach source carries `teaching`, the reteach-teach step copies it with `teachingEntry: "reteach"`. That is the same segment already on the wire, so it adds no key.
  - `diagnoseCheckFailure` (`:87-106`): its `modality_mismatch` evidence line says "Worked earlier steps independently". When no graded outcome precedes the check, use a new line, "No scored work before the check; taught in the studio".
- **`src/summary.ts:32-140`:**
  - `BuildSummaryInput` gains `practiceOnly` (forces `scored:false` and drops `independent`) and an optional `studio: {tutor, kind, reached, skipped}`, passed in by the route from stored events.
  - Audience projection lists (`:197-226`) gain `studio` for family and teacher only.
- **`src/types.ts`:** `Step.teachingEntry?: "model" | "reteach"`. In I5, `Step.studioHost?: {teachStepId, scene}`. Teaching event types gain `studio_unavailable` (`:1561-1573`).
- **`src/answer-key.ts:350-377`:** `projectStepForClient` passes `studioHost` through after a kind-aware scene projection, and keeps stripping `choices[].correct` (`:371`).

### `services/learning-svc`
- **`src/routes/lesson-shell.ts`:**
  - After the final isolation re-check (`:4331-4382`) and before the session is stored with its content pin (`:4456`): apply `studioLedLesson` behind the switch. Store `removed` and `studioLed` under `session_data.lessonShell` and `qualityGateResult`.
  - `storedLessonFor` / `teachingWireForStored` (`:817-844`): reinsert `removed` when the studio is withheld.
  - Answer route: a teach ack with `studioUnavailable` inserts `removed`.
  - **I1 evidence tie:** `servedGraphSkillIds` (`:3824`) is today `template.graphSkillIds` in declared order, while the studio is bound to `selection.context.boundSkillId` (`:3831-3842`), which can be the second declared id. 33 of 60 templates declare two (`multi.mjs`). Persist `evidenceSkillId = attachment.modelSkillId` and pass it to `resolveGraphEvidenceKeying` as the primary. When `modelSource` is `declared_alternate` or `template_hint`, record `evidenceTie: "not_taught_by_studio"` and leave the keying as it is.
  - **I0:** gate the scaffold command (`:7114-7124`) on `!evidenceKeying.practiceOnly`, and pass `practiceOnly` to `buildSessionSummary`.
- **`src/services/completion-reconciler.ts:201-204`:** add `!evidence.practiceOnly` to the brain-fold and scaffold expected keys. Add the same check in `backfillSession` (`:355-375`).
- **`src/services/graph-evidence.ts:44-82`:** an optional `evidenceSkillId` overrides `primaryGraphSkillId`.
- **New `src/services/studio-check-binding.ts` (I6):** modelled on `bindTaskSupportStep` (`src/services/task-support/runtime.ts:262-300`). Approved rows only, schema `STUDIO-CHECK@v1`, aligned to the bound graph skill and grade band, unanswered items preferred.
- **Migration `packages/db/drizzle/0413_domain_items_graph_skill.sql` (with a down file):** a nullable `graph_skill_id` column and index on `domain_items` (`packages/db/src/schema/domain-items.ts:33-72`).

### `services/tutor-svc` (I7)
- **`src/lib/k-lesson-steps.ts:237` `projectKSteps`:** the first instruction step gains `teaching`, a segment generated for the plan skill with `guided` and `misconception` dropped (demonstration only), so the K key scan needs no exemption.
- **`package.json`:** add `@aivo/lesson-shell`. Today it depends on `@aivo/content-pack` only (`:18`).
- **`src/routes/kLessons.ts`:** the switch is read at open. Answers to the instruction step are unchanged (narration counts as correct, `k-lesson-steps.ts:315-316`).

### `apps/web` and `apps/mobile` (each change on both)
- **Studio host.** Web `StepActivity.tsx:216-246`, native `lessonShell.tsx:252-273`:
  - pass `entryStage` from `step.teachingEntry`;
  - on a null registry result, send the `studioUnavailable` ack;
  - in demonstration mode, end the studio after the model beats.
- **Studio renderers (I4, I5).** Web `apps/web/src/components/learner/lesson-shell/teaching/**`, native `apps/mobile/src/components/teaching/**`:
  - accept `entryStage`;
  - in I5, render a `studioHost` check in "question mode", send `{choiceIndex}` through `onAnswer` and show the server verdict.
  - Today these files read `.correct` or `claimHolds` on 62 non-test lines on web and 56 on native (my grep). The gap report counted 73 and 64 sites by another method.
- **Completion and parent surfaces (I2).** Web `CompleteOverlay.tsx`, `apps/web/src/components/parent/views/LessonShellSummaryCard.tsx:36-114`; native `apps/mobile/src/screens/SessionReview.tsx`, `LearnerSessionReview.tsx`. Strings in `apps/web/messages/*.json`, ten locales, read by mobile too (`apps/mobile/src/i18n-format.ts`).
- **K stage (I7).** Web `KStageClient.tsx` and `KLessonStep.tsx`; native `KStageNative.tsx` and `KLessonStepNative.tsx`.
- **Roadmap.** `LessonRoadmap.tsx:26` always draws the six `LESSON_STAGES` (`types.ts:41`). Jumping from learn to show marks Try Together and Practice done. Mapping the studio cursor's stage to the roadmap index is a D2 option, not built by default.

### Switches (`packages/feature-flags/src/enterprise-flags.ts`, beside `:438-440` and `:1102-1121`)
All default `false`, per-tenant override like `studioPracticeLessons`. Each is read by learning-svc and the web mirror (`store.ts`); K is read by tutor-svc.
- `AIVO_FEATURE_STUDIO_LED_LESSONS` (I3, and I4 with it)
- `AIVO_FEATURE_STUDIO_SUMMARY` (I2)
- `AIVO_FEATURE_STUDIO_SCORED_STAGE`, with a tutor allowlist (I5)
- `AIVO_FEATURE_STUDIO_SKILL_LESSONS` (I6)
- `AIVO_FEATURE_K_STUDIO` (I7)

`pnpm ci:flag-parity` must list them.

## 4. Increments in ship order

Each row names the tests that fail on the old code. "Staging proof" means a named session on staging with the switch on for one test tenant.

### I0. Practice-only work is reported and folded honestly
- **Size and switch:** small. No switch for the reconciler and scaffold parts, which a learner never sees. The summary part changes the learner completion chip and the parent card, so it sits behind `AIVO_FEATURE_PRACTICE_ONLY_SUMMARY`. My default is on, because the safe state is the honest one. Owner question 1.
- **Change:**
  - `summary.ts:136` returns `scored:false` when `practiceOnly`.
  - `completion-reconciler.ts:201-204` and the route's scaffold command `:7114` exclude practice-only work.
  - `studio-practice.test.ts:328-339` stays as it is: it pins the all-correct exit (`:337`), and this fix does not touch the exit.
- **Fails on old code:**
  - `packages/lesson-shell/tests/summary-projection.test.ts` (a new case: a walked practice lesson has `scored === false`);
  - `services/learning-svc/tests/completion-reconciler.test.ts` (a new case: `expectedOutboxKeys` for `{graded:1, independent:1, practiceOnly:true}` holds no `brain-cmd:mastery-fold:` and no scaffold key);
  - a route case in `studio-practice-prepare.integration.test.ts` (no scaffold command row for a practice session).
- **Staging proof:** complete `/learner/stage/cadence?graphSkillId=aivo.music.3.one-or-two-sounds`. The parent card reads "No scored work was recorded." (`en.json:114`), and no fold command exists for the session.

### I1. Evidence is tied to the skill the studio taught
- **Size and switch:** small. Record-only first. Enforcing is a second flip of `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT`-style config, owner question 2.
- **Change:** persist `evidenceSkillId = modelSkillId`; `graph-evidence.ts` uses it; log `lesson_shell.evidence_skill_mismatch` when the old primary key differs.
- **Fails on old code:**
  - new `services/learning-svc/tests/studio-evidence-tie.integration.test.ts`: an objective bound to a template's second declared skill gets its `masteryAfter` keyed to that skill, not to the first;
  - new unit test in `packages/lesson-shell/tests/teaching-segment-ownership.test.ts`: `declared_alternate` yields `evidenceTie: "not_taught_by_studio"`.
- **Staging proof:** `qualityGateResult.evidenceTie` on served sessions; a count of mismatches over a week.

### I2. Summary and parent card show the studio honestly
- **Size and switch:** medium, `AIVO_FEATURE_STUDIO_SUMMARY`.
- **Change:** the server derives `studio.reached` and `skipped` from stored `teaching_cursor` and `teaching_skipped` events. They are client-postable (`types.ts:1561-1573`), so they are shown as participation, never as a score. New strings in all ten locale files; web and native cards.
- **Fails on old code:**
  - `summary-projection.test.ts` (a `studio` block appears for family and teacher, not for therapist or district: `summary.ts:162-226`);
  - web `LessonShellSummaryCard` test and native `SessionReview` test (the line renders, and is absent when the switch is off);
  - `pnpm i18n:audit` (keys present in ten locales).
- **Staging proof:** a parent account sees the line on a completed Nova session; a district role does not.

### I3. Studio-led composition
- **Size and switch:** medium, `AIVO_FEATURE_STUDIO_LED_LESSONS`.
- **Change:** section 3; the fallbacks in 2.4. Teaching programs and homework frames are not changed.
- **What it does to evidence** (55 scored authored lessons, speak and move steps left out):

| Shape | Graded steps in total | Lessons with at least 4 per session |
|---|---|---|
| Today | 214 | 26 |
| Remove warm-up and shell guided (gap report D2) | 150 | 15 |
| This design (also re-stage practice as "show") | 143 | 13 |
| Check and exit only (one question plus exit) | 79 | 0 |

  Scaffold fading needs at least 4 independent items in a session (`packages/pedagogy/src/adaptive/progression-policy.ts:94`; `services/learning-svc/src/services/scaffold-fading.ts:112-116`). Supports still restore a rung after any session (`:106-111`). So with one question per lesson, scaffolds can only rise. This design keeps 13 lessons able to fade. The rest wait for I5's in-studio items, or for an owner decision to change the policy (owner question 3; not made here).
- **Fails on old code:**
  - new `packages/lesson-shell/tests/studio-led.test.ts`: for all 59 authored templates, the composed lesson with the switch on has no ready-stage mcq, no guided-stage step after the studio, at least one `isCheck` step after the studio in the 55 scored lessons, and `removed` equal to the 64 warm-up and shell guided steps plus the other guided-stage steps;
  - new `services/learning-svc/tests/studio-led-prepare.integration.test.ts`: served lesson structure; reinsertion when the studio is withheld on resume; a `studioUnavailable` ack inserts `removed`; a pre-switch stored session resumes byte-identical.
  - Existing tests unchanged with the switch off. With it on, `lesson-shell-answer-keys.test.ts:430` (failed Show check reteaches keylessly) gains a studio-led variant.
- **Staging proof:** with the switch on for the test tenant, walk the 59 authored lessons by `?graphSkillId=`. The step after `teaching-done` is a `show` step. The S16 journey lane does this once it lands (section 4, I8).

### I4. Reteach through the studio (ADR 0008)
- **Size and switch:** medium, under `AIVO_FEATURE_STUDIO_LED_LESSONS`.
- **Change:** `reteach.ts:155-215`; web and native studios accept `entryStage`. The ledger, the at-most-once fade and the summary lines are unchanged (`reteach.ts:54-70,108-140`; `summary.ts:49-61`).
- **Fails on old code:**
  - `packages/lesson-shell/tests/reteach.test.ts`, new cases: the reteach-teach step carries the original segment with `teachingEntry: "reteach"`; the new diagnosis line when no graded work precedes the check;
  - `lesson-shell-answer-keys.test.ts`: the replacement steps carry no key beyond the segment already served.
  - The 12 existing reteach cases must still pass.
- **Staging proof:** miss `ra6` twice; the studio reopens at its reteach stage; the summary shows "Missed a check, was retaught another way, ...".

### I5. Server-scored stage inside the studio
- **Size and switch:** large, `AIVO_FEATURE_STUDIO_SCORED_STAGE`, enabled per tutor.
- **Change:**
  - A `studioHost` check step (`kind:"mcq"`, `isCheck:true`, `purpose:"independent_check"`, the shape teaching programs compile to: `packages/lesson-shell/src/teaching/compile.ts:15,375-383`), drawn by each of the 14 tutors' studios in question mode on web and native. Verdicts come from the answer route with C04 receipts (`packages/lesson-shell/src/answer-receipt.ts:1-15`).
  - The guided and fresh practice stays on the device and unscored.
  - The exemption in `services/learning-svc/tests/lesson-shell-answer-keys.test.ts:229-241`, now a regex on `].teaching.model.`, is narrowed to the exact paths `guided.correct`, `misconception.claimHolds` and `misconception.fresh.correct`.
  - A kind-aware scan of `studioHost.scene` is added, like the C03 scene scanner (`:200-209`).
- **Fails on old code:**
  - the narrowed exemption rejects any new `teaching.model.*` key;
  - a per-kind test that a question scene holds no field equal to its item's key;
  - a route test that a wire-derived guess earns nothing (pattern at `:357`);
  - web and native renderer tests per tutor.
- **Staging proof:** a Nova session with an in-studio check: its verdict row, receipt, and `isCheck` count in the summary.

### I6. Studio lessons for cells with no authored lesson
- **Size and switch:** large, `AIVO_FEATURE_STUDIO_SKILL_LESSONS`, staging cohort only by default.
- **Change:** studio-check binding; migration 0413; a compiled `studio-skill/v1` lesson (welcome, studio for the objective skill, bound check block, reflect). With no approved item, it is practice-only (after I0) or not served, per D4.
- **Fails on old code:**
  - new integration test: a grade-8 Sage objective gets `ready` and no longer `no_lesson_for_grade`;
  - only `status = 'approved'` rows bind;
  - `answer_key` never appears on the wire, using the existing key scans and `services/learning-svc/tests/task-support-answer-key-leaves.test.ts` as the pattern;
  - `declared_alternate` studios do not serve as scored.
- **Staging proof:** the cell table in the gap report, section 2.1, has no "-" in the agreed cells for the test cohort.

### I7. Kindergarten studio (demonstration)
- **Size and switch:** medium, `AIVO_FEATURE_K_STUDIO`.
- **Change:** section 3. PRE_SYMBOLIC steps are untouched.
- **Fails on old code:**
  - `services/tutor-svc/tests/k-lessons-route.test.ts`, new case: the first instruction step carries `teaching` with no `guided` or `misconception`, and the existing no-key assertion still passes with no exemption;
  - `KStageClient.test.tsx` and its native counterpart mount the studio;
  - `stageRouting.test.ts` is unchanged.
- **Staging proof:** a K-band test learner on a plain launch sees the studio, then server-scored K steps; the summative reaches the adult review queue.

### I8. Proof in a browser and on a device
- **Size and switch:** medium. Test-only; no product switch.
- **Change:**
  - The S16 studio-journey lane (`scratchpad/handoff/work/s16-design.md`, lanes B to E; not on main: `e2e/studio-journeys/` does not exist) with the switches on. Per walk it asserts that the wire step after the studio is `show`, that no shell guided card renders, and that a check verdict arrives from the BFF response, not the mirror.
  - Maestro: `apps/mobile/.maestro/helpers/drive-teaching-studio.yaml` today drives Nova only. Extend it to all 14 tutors, plus a flow beside `flows/learner-lesson-complete.yaml`.
  - A K lane with tutor-svc running, which the S16 design does not have (its K rows bypass the K stage).
- **What it proves:** every served tutor and grade cell, web and native, reaches a studio as its teaching step; `docs/teaching-studios/studio-kind-checklist.json` `journey_evidence` filled by the S16 `apply` step.

## 5. What each increment needs from the owner or a human reviewer

| Inc. | Owner decision | Human review | Without review it may ship to |
|---|---|---|---|
| I0 | Q1: switch default for the summary part | none | production |
| I1 | Q2: when to move from record to refuse | none | production (record-only) |
| I2 | wording of the studio line | translator for nine locales | staging (English, plus locale keys pending translator review) |
| I3 | D2 (what stays around the studio; roadmap), D3 (minimum graded items per lesson) | educator review of the 59 restructured lessons, because re-staged practice prompts say "Your turn" | staging and opted-in tenants |
| I4 | none beyond D3 | educator check of the reteach flow | staging |
| I5 | D3, D9 (studio checks as mastery evidence) | subject specialist per tutor for question scenes; SLP for Echo; PE, health and safety for Vigor (`docs/teaching-first/vigor.md:251-258`) | staging, per tutor allowlist |
| I6 | D4, D5, D7 | subject specialist approves each `STUDIO-CHECK` item (approve requires reviewer to differ from author: `domain-items.ts:7`); reviewing a generated segment needs a registry kind that does not exist (`services/learning-svc/src/services/content-review/registry.ts:31-54`) | staging cohort |
| I7 | D6 is settled (K in scope); still open: may K studios ship before K content review | early-childhood educator; SLP for Echo; translator | staging |
| I8 | whether the lane becomes a required job | visual and assistive-technology sign-off of journeys | n/a |

D8 (teaching programs): default is to leave `AIVO_FEATURE_TEACHING_PROGRAMS` off and exclude program templates from I3. Merging their phase order into studios waits on the owner.

## 6. Risks, guards that must not regress, and what I could not determine

### Must not regress (existing tests and gates)
- **Keys and verdicts:**
  - `services/learning-svc/tests/lesson-shell-answer-keys.test.ts` (keyless prepare, resume, GET and list `:287-357`; reteach `:430`; scene C03 `:595-815`)
  - `services/learning-svc/tests/lesson-shell-answer-receipts.test.ts`
  - `services/learning-svc/tests/task-support-answer-key-leaves.test.ts`
  - `services/learning-svc/tests/banked-domain-answer-route.test.ts`
  - `apps/web/src/server/__tests__/lesson-shell-answer-key-boundary.test.ts`
  - `packages/lesson-shell/tests/answer-key.test.ts`, `p7-answer-key.test.ts`, `answer-receipt.test.ts`, `teaching-isolation.test.ts`
  - `services/tutor-svc/tests/k-lessons-route.test.ts`
- **Evidence:**
  - `packages/lesson-shell/tests/reteach.test.ts`, `score.test.ts`, `practice-evidence.test.ts`, `summary-projection.test.ts`, `studio-practice.test.ts`
  - `services/learning-svc/tests/completion-reconciler.test.ts`, `lesson-shell-quarantine.test.ts`, `lesson-shell-worked-example-practice.test.ts`, `lesson-shell-d01-practice-on-wire.test.ts`, `k-summative-reviews.test.ts`
- **Studios and content:**
  - `packages/lesson-shell/tests/studio-kind-checklist.test.ts`, `teaching-segment.test.ts`, `teaching-segment-ownership.test.ts`
  - `apps/web/src/components/learner/lesson-shell/teaching/domains/studioKindChecklist.test.ts`
  - `apps/mobile/src/components/teaching/__tests__/studioKindChecklist.test.tsx`
  - `services/learning-svc/tests/studio-practice-copy-attestation.test.ts`, `studio-practice-prepare.integration.test.ts`, `studio-authored-only-prepare.integration.test.ts`
- **Gates:** `pnpm mobile:parity:strict` (`scripts/check-mobile-parity-strict.mjs`), `pnpm i18n:audit`, `pnpm i18n:call-sites`, `pnpm ci:flag-parity`; `e2e/tests/ui/teaching-studio-journey.ui.spec.ts:121`. None is weakened. The only test edits are additions, plus the narrowing of the studio exemption in I5, which is stricter than today.

### Risks
- **Fewer graded items per lesson.** It weakens the mastery fold, and scaffold fading in 42 of 55 lessons. The table in I3 shows the numbers. Accepting fewer items is an owner decision.
- **Studio telemetry is forgeable by design.** Any plan that scores from `teaching_guided_attempt` breaks the rule that verdicts come from the server.
- **The removed steps were authored teaching content.** Restoring them on fallback keeps the lesson whole, but the "Show what you know" block now carries prompts written as practice. Content review is needed before production.
- **A practice answer may be close to the check.** A studio's practice answers may *contain* a scored number; only exact label equality is refused (`lesson-shell-answer-keys.test.ts:236-239`). With the studio right before the check, the check gets less independent of the studio. A per-kind similarity rule needs a subject specialist.

### Could not determine
- How brain-svc weighs a fold with 1 to 3 attempted items (Python, not read).
- Whether the route binds an objective to a template's second declared skill in practice. I read the code path (`select.ts:188-212`; `lesson-shell.ts:3824,3831-3842`); I did not run the route.
- Whether K plan skills map to topic-map rows that generate a K segment for all 14 tutors.
- How native draws the roadmap during a studio.
- Whether the studio-practice copy digests cover `choices[].correct`.
- Staging's deployed commit and flags.
