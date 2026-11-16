# Studio-led lessons: lesson structure first

Checkout `/home/user/AIVO-LEARNING-ENTERPRISE-READY` at 91d1e9d7c, read only. Paths below are relative to that root. Counts come from my read-only scripts against the built `packages/lesson-shell/dist` (built 2026-11-15 15:35, after the last `src` change on 2026-11-14): `scratchpad/studio-led/structure.mjs`, `transform.mjs`, `kcov.mjs`, `ex*.mjs` (full path `/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/a6aa892f-9f0c-57f8-af30-9ca407e49406/scratchpad/studio-led/`). I ran no tests, builds or services.

## 1. The design in ten lines

1. One pure function, `layoutStudioLed()` in `packages/lesson-shell`, decides a served lesson's structure after the server's last studio-removing gate. The 59 authored templates and the 128 practice templates are not edited.
2. If a studio is attached, the lesson becomes: welcome, then the studio (Learn, Try Together and Practice), then any workbench step (manipulate, pads, ink, move, speak), then one server-checked question (Show), then an unscored reflect step.
3. It drops the ready check-in, the warm-up multiple-choice step, the shell guided step, tap-a-choice practice steps, extra text teach steps, and a graded exit ticket when an unscored reflect step exists. Across the 59 authored lessons this takes 504 steps to 284 and graded steps from 232 to 85. Every lesson still parses.
4. The one server-checked question is the lesson's existing show-stage `isCheck` step. 55 of 59 lessons have one; the other 4 are Muse lessons, which are unscored today as well.
5. If no studio is attached, the lesson is served in the old structure, and that is recorded every time (`lesson-layout/v1`, with a reason). A CI gate fails if any registered template stops qualifying. The client reports a studio it cannot render.
6. Two switches turn it on: a tenant-scoped flag `AIVO_FEATURE_STUDIO_LED_LESSONS` (default off) and a client opt-in `acceptsLayouts: ["studio_led/v1"]`. The opt-in uses the same mechanism as `acceptsStatuses`, so an old native binary keeps the old structure.
7. Web and native get the change together. Native imports the web's `useLessonSession` (`apps/mobile/tsconfig.json:9-11`; `apps/mobile/src/screens/TutorStage.tsx:21`), and both render the studio with their own 168-kind registries.
8. Studio presentation: no tutor-speech prompt card over the studio, the roadmap follows the studio's own stage, a failed check reteaches by mounting the studio again, and the "Ask {tutor}" drawer stays as secondary help.
9. Kindergarten: tutor-svc puts a key-free, watch-only studio on each kindergarten `instruction` step and on the routed `reteach` narration step. Captions are read aloud automatically. The step is skipped for pre-symbolic learners and for read-aloud-suppressed skills. Kindergarten's server-scored together, practice, check, transfer and summative steps stay as they are.
10. Ship order: record (shadow) first, then structure, presentation, reteach, fallback visibility, homework, studio watch mode, kindergarten, and last the default flips. Every learner-visible step is behind a switch that defaults off. No database migration is needed.

## 2. What the learner sees

### 2.1 Grade 4, Nova: `nova.right-angles.v1`

Today (`packages/lesson-shell/src/templates/nova-band.ts:248-357`, plus the welcome added at `:93-111`) the learner gets 9 steps:
- welcome;
- check-in "spot a square corner";
- warm-up multiple choice;
- the teach step `ra3`, which mounts the `angle` studio (attached by template hint; the template declares `graphSkillIds: []`, `:258`);
- the guided step "a quarter turn is…";
- the manipulate step "turn the ray";
- the show-stage check "a right angle measures…" (`isCheck`);
- the reflect step;
- the graded exit ticket.

Every card step except the manipulate step opens with `TutorPromptBubble` (`apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:1125-1137`, suppressed only for `manipulate` at `:934`).

Studio-led, on web:
1. **Entry.** The welcome card (title, objective, "By the end you'll…"). The Start button reads "Start with {tutor}". A new line says "Watch, try it together, then show what you know."
2. **Studio (Learn).** No prompt card above it. The `angle` studio plays its 4 model beats, starting "One ray starts at zero degrees." and "Turn a quarter turn: a right angle is 90°." The roadmap shows Learn.
3. **Studio (Try Together).** The guided pick "Which picture shows the square corner of a right angle?", then the misconception claim and the reteach. The roadmap shows Try Together.
4. **Studio (Practice).** The fresh pick. The roadmap shows Practice. `teaching-done` hands back to the shell.
5. **Practice workbench.** "Turn the ray until the corner is square." This is server-scored and keeps its own prompt treatment.
6. **Show.** One question card: "Show what you know: a right angle measures…". The answer goes to the server, and the verdict appears in `FeedbackBanner`. If the solve-together ladder had to carry the learner, the reteach branch mounts the `angle` studio again, then asks the same question as a re-check.
7. **Reflect.** "Where will you spot a right angle next?" (unscored). Then `CompleteOverlay`.

That is 5 steps instead of 9, with 2 graded steps instead of 5.

Native: the same 5 steps.
- The studio mounts through `apps/mobile/src/components/lessonShell.tsx:249-274`.
- The prompt card is the W2 prompt card in `TutorStage.tsx:966-1000`; it is hidden on the studio step.
- The roadmap is `StageRoadmap` (`TutorStage.tsx:1233`, `:1423`). It reads the shared `stageIndex`, so it follows the studio's stage with no native-only code.

### 2.2 Grade 8, a tutor with no authored lesson

**Cadence, grade 8.** Cadence has no authored lesson above K-2. Grade 8 is one of the 12 empty-grade practice cells. `selectStudioPracticeForEmptyGrade` (`packages/lesson-shell/src/select.ts:398`) serves `cadence.studio-practice.practice_loop.v1`, for skill `aivo.music.8.faster-syncopation` (`templates/studio-practice-manifest.ts:76`).

Today it has 7 steps (`packages/lesson-shell/src/studio-practice.ts:124-193`): welcome, check-in, studio, "How did it go?" check-in, a "Your turn, your way" text card, "How did your own try go?" check-in, and an exit ticket on which every choice is accepted.

Studio-led, web and native:
1. **Entry.** The welcome card, with the practice label it has today.
2. **Studio.** The `practice_loop` studio: model (3 beats, starting "Read this separate plan for 3 bars at a target of 120 beats per minute."), together, misconception, reteach, fresh, then Cadence's `create` stage. The roadmap goes Learn, then Try Together, then Practice.
3. **Reflect.** "What would help most next time?" Then a summary that must read "Not scored" (increment S0).

There is no server-checked question, because the lesson is `practice_only` by contract (`types.ts:1800-1808`).

**Spark, grade 8.** Today the learner gets `empty_curriculum / no_lesson_for_grade` (`services/learning-svc/src/routes/lesson-shell.ts:3447-3458`). This design does not change that: a cell with no lesson is coverage work (D7). Any lesson that coverage work adds later goes through the same `layoutStudioLed()`. The CI gate in S1 covers every registered template, so a new lesson that cannot be studio-led fails CI rather than shipping in the old structure unnoticed.

### 2.3 Kindergarten, Nova, skill `ccss-math.K.CC.A.1`

**Today.** A learner whose planning band is K gets the kindergarten stage on a plain launch.
- The routing is `apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx:95-117`.
- A launch with `?graphSkillId=` stays on the lesson shell at this commit (`apps/web/src/components/learner/kindergarten/stageRouting.ts:27-36`). This corrects the gap report, which said the parameter was ignored.
- tutor-svc opens a `k_lesson` session (`services/tutor-svc/src/routes/kLessons.ts:518-662`).
- Each skill has 8 activities (`packages/content-pack/src/seeds/math-k-lessons-fall-2026.ts:84-185`), and each sits on a stage of the six-stage kindergarten roadmap (`apps/web/src/components/learner/kindergarten/kModel.ts:71-87`):

| Phase | Activity type | Roadmap stage |
|---|---|---|
| instruction | narration | Learn |
| guided_practice | tap | Together |
| independent_practice | multiple choice | Your turn |
| independent_practice | match | Your turn |
| formative_check | multiple choice | Check |
| reteach (routed on a miss) | narration | Check |
| transfer | tap | New place |
| summative | multiple choice, checked by an adult | Show me |

- Every prompt is read aloud, and nothing requires reading (`seeds/k-shared.ts:88-117`).
- A PRE_SYMBOLIC step hands the screen to the facilitator (`KStageClient.tsx:247-269`).

**Studio-led, on web.**
1. **Learn.** The narration step shows the Nova studio for the skill in watch-only mode. The attached kind is `pattern`, with beats "The pattern begins 10, 20, 30, 40.", "The rule changes 40 to 50." and "The next term after 50 is 60."
   - Each beat's caption is spoken automatically, and the existing "Hear it again" button repeats it.
   - The controls are two large buttons, Again and Next. The last beat shows Done.
   - The authored narration (the reviewed kindergarten copy) is still available under "Hear the words".
   - Done posts the same empty narration answer the step posts today (`KStageClient.tsx:226-235`), so the server's `nextStepId` routing is unchanged.
2. **Together, Your turn, Check, New place, Show me.** Exactly as today: server-scored, with no key on the wire.
3. **Reteach.** A miss on the check routes, as today, to the reteach narration step. That step mounts the same studio in watch mode, starting at its reteach beats when the segment has them.

**Native.** The same flow in `KStageNative` (`apps/mobile/src/components/kindergarten/KStageNative.tsx:199-254`) and `KLessonStepNative` (`KLessonStepNative.tsx:100-110`).

**Facilitator and level rules.**
- PRE_SYMBOLIC: the studio is never mounted; the facilitator observation stays.
- SUPPORTED, LOW_VERBAL and NON_VERBAL: the studio mounts. The level's `supports` lines, for example "adult reads the prompt and models one example first" (`k-shared.ts:73-76`), show above it for the adult.
- A skill whose prompts are read-aloud-suppressed (`k-lesson-steps.ts:131`) keeps its narration step, because a pre-reader cannot read captions.

## 3. Code changes, by package and file

### 3.1 `packages/lesson-shell`

- **New `src/studio-led.ts`.** Exports `layoutStudioLed(input: { lesson; attachment; mode; templateKind: "authored" | "studio_practice" | "homework_program" | "homework_frame" | "teaching_program"; shell })`. It returns `{ lesson, outcome: LessonLayoutOutcome }`.
  - `LessonLayoutOutcome` is `{ version: "lesson-layout/v1", layout: "studio_led" | "shell", reason, studioStepId, checkStepId, droppedStepIds }`.
  - Reasons: `studio_attached`, `switch_off`, `client_not_capable`, `not_attached:<TeachingAttachmentReason>` (from `teaching/domains/types.ts:58-73`), `teaching_program`, `homework_frame`, `pre_symbolic`, `resumed_as_stored`.
  - It uses `isGradedStep` (`src/score.ts:241-262`) to decide what is graded.
- **Selection rules for authored lessons.** Keep:
  - the welcome step;
  - the studio step;
  - practice-stage steps of kind manipulate, pads, ink, move or speak;
  - the first show-stage step that is `isCheck` and graded, or failing that the first graded show-stage step, or failing that the authored show steps;
  - the reflect-stage steps that are not graded, or every reflect step when none is ungraded.

  Drop everything else before the show stage. My simulation of this rule on all 59 lessons:
  - kept: welcome 59, studio 59, show check 55 (mcq 54, order 1), other show steps 4, workbench 31, reflect 41, exit 35;
  - dropped: ready check-in 56, warm-up mcq 24, guided-stage steps 61, practice-stage tap steps 51, extra text teach steps 4, graded exits 24, extra show speak steps 2;
  - lesson length: 4 to 6 steps (4 steps: 17 lessons; 5: 36; 6: 6);
  - graded steps per lesson: 0 in 4 lessons (all Muse, unscored today), 1 in 27, 2 in 26, 3 in 2. The two with 3 are `pixel.putting-steps-in-order.v1` and `compass.plan-a-big-task.v1`, whose only reflect step is a graded exit;
  - authored `masteryDelta` on graded steps: 2,244 summed across all 59 lessons, down to 974.
- **Selection rules for practice lessons.** Keep the welcome, the studio and the accept-all exit. Drop `sp-checkin`, `sp-together`, `sp-try` and `sp-show`.
- **Selection rules for the homework program.** Drop only `hw-guided` (`src/homework-program.ts:1052-1062`). Keep the bridge teach step, the learner's own attempt, the self-check and the exit, because they are the learner's task, not teaching.
- **No change for** the homework frame (`templates/homework.ts:18-90`, no teach step) or the teaching program. They are recorded as `homework_frame` and `teaching_program`.
- **`src/types.ts`.** Add an optional `layout: { version: "studio_led/v1"; studioStepId: string; checkStepId: string | null }` to `lessonSchema` (`:450-487`). It is optional, so stored lessons parse unchanged, and `projectLessonForClient` passes it through (`src/answer-key.ts:405-407`).
  - Add `"teaching_render_unavailable"` to `SHELL_EVENT_TYPES` (`:1565-1573`). It is client-postable, with its payload checked by `validateTeachingEvent`.
  - Add a `PREPARE_LAYOUTS = ["studio_led/v1"]` constant next to `OPT_IN_PREPARE_STATUSES` (`:914-917`).
- **`src/reteach.ts:154-215`.** When `lesson.layout` is set and `findTeachStep` returns the studio step, `reteachTeach` copies `teaching` from it, so the reteach card mounts the studio. Its new step id gives it a fresh cursor key. The re-check stays the same item (`:205-212`). Without `layout`, behaviour is unchanged.
- **New `src/teaching-watch.ts`, for kindergarten.** `projectTeachingWatch(segment)` returns `teaching-watch/v1`: `{ domain, segmentId, model }`, with the model's task fields (guided, misconception, fresh, create, apply, practice) removed. The field list per domain schema has to be enumerated in the code. `isRenderableTeachingWatch()` is the client guard. The result carries no `correct`, `claimHolds` or any other key.

### 3.2 `services/learning-svc/src/routes/lesson-shell.ts`

- **Prepare body schema (`:1588-1595`).** Accept `acceptsLayouts`: an array of up to 4 strings from `PREPARE_LAYOUTS`.
- **Calling the layout.** Call `layoutStudioLed()` once, after the final answer-isolation re-check (`:4331-4382`) and before the served-content pin (`:4429-4436`).
  - The re-check runs before the layout, because removing scored steps can only reduce collisions; a test asserts that ordering. The reading-demand withholding (`:3995-4045`) and the re-check therefore remove a studio before the layout runs, and a lesson that loses its studio there is served `shell` with the reason recorded.
  - Gate the call on the flag through the tenant resolver, `studioLedLessonsEnabledForTenant` (pattern at `services/learning-svc/src/services/lesson-explainer.ts:181-191`), and on `acceptsLayouts`.
- **Recording the outcome.** Persist `qualityGateResult.lessonLayout` beside `teachingAttachment` (`:3859-3862`), log `lesson_shell.lesson_layout`, and return `lessonLayout` on the ready response.
- **Conformance.** Recompute the measured readability on the served lesson (`conformanceOf`, `:3959`). If the studio-led lesson fails reading demand while the full one passed, serve `shell` with the reason `reading_demand_studio_led`. The instruction-contract checks I found are objective binding, grade credit, language, equivalence and sources (`packages/pedagogy/src/adaptive/instruction-contract.ts:656-750`), plus reading demand in the route. None of them checks step structure.
- **Resume, replay and reuse (`:1696`, `:1839`, `:2272`).** Serve the stored lesson as stored; `layout` is part of it. If a stored studio-led lesson loses its studio in `storedLessonFor` (`:817-834`, `withoutInvalidTeaching`), log `lesson_shell.studio_led_resume_degraded`. If the client lists `resume_unavailable` in `acceptsStatuses` (web and native both send `OPT_IN_PREPARE_STATUSES`, `apps/web/src/lib/lesson-shell/useLessonSession.ts:1915`), answer that refusal so a fresh studio-led lesson is prepared. Otherwise serve as stored with `resumeOutcome`.
- **Diagnostics.** Count `lessonLayout.layout` and its `reason` on the existing diagnostics read of `qualityGateResult` (gap report stage 1), along with `teaching_render_unavailable` events.
- **No migration.** `lesson_shell_events.event_type` is `text` (`packages/db/src/schema/lesson-shell.ts:30-38`), and the outcome lives in the JSONB `quality_gate_result`. If a migration proves necessary, it is numbered 0413 or later (the last is `packages/db/drizzle/0412_tutor_addon_grace_provision.sql`).

### 3.3 `packages/feature-flags`

- `src/enterprise-flags.ts`: add `studioLedLessons` (`AIVO_FEATURE_STUDIO_LED_LESSONS`, default false) and `kStudioTeaching` (`AIVO_FEATURE_K_STUDIO_TEACHING`, default false), next to `:439-440`. Both get tenant overrides.
- `src/__tests__/enterprise-flags.test.ts:128-130` pins the defaults. It gains the two new defaults, and changes again only in S9.

### 3.4 Web: `apps/web`

- **`src/lib/lesson-shell/useLessonSession.ts`, shared with native.**
  - Send `acceptsLayouts: [...PREPARE_LAYOUTS]` beside `acceptsStatuses` (`:1912-1915`).
  - `stageIndex` (`:1831`) is computed from `step.stage`. When `lesson.layout` is set and the step is the studio step, map the shared `teachingCursor.stage` (`packages/lesson-shell/src/teaching-runtime.ts:45-51`, held in the hook at `:3182-3200`) to roadmap stages: `model` to Learn; `guided`, `misconception` and `reteach` to Try Together; `fresh`, `create`, `apply` and `practice` to Practice.
- **`src/components/learner/lesson-shell/LessonShellClient.tsx`.**
  - Hide `TutorPromptBubble` (`:1125-1137`) on the studio step when `lesson.layout` is set.
  - On `layout.checkStepId`, render the prompt with the kicker "Show what you know", without the "with {tutor}" speech framing, and keep the read-aloud button.
  - `ChatDrawer` (`:1552`) is unchanged.
- **`StepActivity.tsx:210-260`.** When `lesson.layout` is set and the studio cannot mount (`isRenderableTeachingSegment` is false or there is no registry entry), post `teaching_render_unavailable` with `{ kind, domain, reason }` through `onTeachingEvent`, then render `TeachPanel` as today.
- **`WelcomeCard.tsx`.** Studio-led CTA and the one-line plan string.
- **`src/server/services/lesson-shell/store.ts:758`.** The in-process mirror applies the same `layoutStudioLed()` under the same environment flag, so development and ui-journey lanes match the service.
- **`messages/*.json`, 10 locales.** New keys under `learner.lesson`: `studioLed.start`, `studioLed.plan`, `studioLed.checkKicker`. English copy is final; the other 9 locales need translator review before production.
- **`components/learner/kindergarten/KLessonStep.tsx:95-116`.** When `step.teaching` (a watch projection) is renderable, the level is not PRE_SYMBOLIC and the step is not read-aloud-suppressed:
  - mount the tutor's studio from the registry with `watchOnly`, `autoNarrate` and `onSpeak`, and with K-sized targets;
  - keep "Hear the words" for `step.prompt`;
  - on Done call `onContinue(null)` (`KStageClient.tsx:224-237`).
  - Mirror the `KStep` type change in `kModel.ts`.
- **`components/learner/lesson-shell/teaching/**`.** Each of the 14 studio shells (7 control dialects, see `s16-map-1.md`) accepts `watchOnly` and a watch segment: at the end of the model stage it offers Done instead of "your turn". It also accepts `autoNarrate`, which speaks each caption when shown.

### 3.5 Native: `apps/mobile`

- The prepare and roadmap changes arrive through the shared hook.
- **`src/screens/TutorStage.tsx:966-1000`.** Hide the prompt card on the studio step and use the check kicker.
- **`src/components/lessonShell.tsx:249-274`.** Post `teaching_render_unavailable` before falling back to `TeachCard`.
- **`src/components/kindergarten/KLessonStepNative.tsx` and `KStageNative.tsx`.** Same as web.
- **`src/components/teaching/domains/registry.ts` and the 14 native shells.** Accept `watchOnly` and `autoNarrate`.
- No new route or screen, so the routes and components that `scripts/check-mobile-parity-strict.mjs` checks are unchanged.

### 3.6 Kindergarten backend: `services/tutor-svc`

- **`package.json`.** Add `@aivo/lesson-shell` (not a dependency today; `:14-47`) for the deterministic generators and `projectTeachingWatch`.
- **`src/lib/k-lesson-steps.ts`.**
  - `KStep` (`:46-61`) gains an optional `teaching?: TeachingWatch`.
  - `projectKSteps` (`:237`) takes an option `{ studio: boolean }`. For an `instruction` or `reteach` activity it builds the segment for `(plan.tutorKey, activity.skillId)` by calling `attachTeachingSegmentsWithOutcome` on a minimal lesson. It also passes the session's scored kindergarten answers to the collision guard, so the studio never shows a check's answer. Then it projects the result with `projectTeachingWatch`.
  - It stays pure: no I/O and no model call.
- **`src/routes/kLessons.ts`.**
  - At open (`:518-662`), resolve `kStudioTeaching` for the tenant, store `kLayout: "studio_watch/v1"` or `"narration"` in the session's `agentState` (JSONB), and add it to the `TUTOR_K_LESSON_OPENED` audit details.
  - `loadKLesson` (`:169-184`) reads it, so a session keeps one layout for its whole life.
  - The answer, skip, complete and receipt routes are unchanged.
- **Existing tests.** `tests/k-lessons-route.test.ts:41,238,305` (`KEY_RE` over the served steps) stays unchanged and must pass. That is the reason for the watch projection.

## 4. Increments in ship order

"Fails on old code" names new tests that fail before the change. Existing tests stay unchanged unless stated.

**S0. Practice-only honesty (gap report stage 3, prerequisite).**
- Size: small. Switch: none (it is a fix).
- What: practice summaries read "Not scored"; no mastery fold and no scaffold evidence for `practice_only` (`services/learning-svc/src/services/completion-reconciler.ts:194-206,502-513`).
- Fails on old code: a walked practice lesson asserting `scored: false` and an empty `expectedOutboxKeys`.
- Staging proof: the parent card reads "No scored work was recorded" after a practice lesson.
- Why first: studio-led practice lessons keep only the accept-all exit.

**S1. Layout record (shadow).**
- Size: small. Switch: none; the learner sees nothing new.
- What: `layoutStudioLed()`. Prepare records `lessonLayoutShadow` (what the lesson would be) and serves the old structure.
- Fails on old code:
  - `packages/lesson-shell/tests/studio-led-layout.test.ts` covers all 59 authored lessons, all 128 practice lessons and homework-program fixtures. Each must be `studio_led`; the 4 Muse lessons are allowed `checkStepId: null`.
  - Every output parses with `lessonSchema`.
  - No output drops a graded show `isCheck` step.
  - Golden sequences for `nova.right-angles.v1` and `cadence.studio-practice.practice_loop.v1`.
  - `services/learning-svc/tests/lesson-layout-shadow.integration.test.ts` asserts the stored shadow outcome for one authored and one practice prepare.
- Staging proof: `quality_gate_result.lessonLayoutShadow` on new staging sessions, with the count by reason.

**S2. Studio-led structure.**
- Size: medium.
- Switch: `AIVO_FEATURE_STUDIO_LED_LESSONS` (tenant, default off) and `acceptsLayouts`.
- Fails on old code:
  - an integration prepare with the flag on and `acceptsLayouts` asserts the right-angles steps `[welcome, ra3, ra5, ra6, ra7]`, `lesson.layout.checkStepId === "ra6"`, and `lessonLayout.reason === "studio_attached"`;
  - flag on without `acceptsLayouts` gives `client_not_capable` and the old 9 steps;
  - flag off gives 9 steps;
  - a walked lesson's answer, complete and summary report graded 2 of 2;
  - a resume of a stored old-structure session returns it unchanged;
  - a mirror-store test with the same assertions.
- Existing tests that must still pass unchanged: `e2e/tests/ui/teaching-studio-journey.ui.spec.ts` (generic walk), `services/learning-svc/tests/studio-practice-prepare.integration.test.ts`, `lesson-shell-answer-keys.test.ts`.
- Staging proof: one test tenant with the override on. A grade 4 Nova staging learner gets 5 steps on web and on a native build with this hook, and `lessonLayout` shows `studio_led`.

**S3. Studio-led presentation, web and native.**
- Size: medium. Switch: `lesson.layout` is present, which happens only under S2.
- Fails on old code:
  - `LessonShellClient` test: no `TutorPromptBubble` on the studio step, and the check kicker on `checkStepId`;
  - `useLessonSession` test: the roadmap index follows the cursor stage;
  - native `lesson-shell-w2.test.tsx` cases mirroring both;
  - an i18n test that the three keys exist in all 10 locale files.
- Staging proof: screenshots of both platforms at each studio stage, and the roadmap moving through the studio.

**S4. Reteach re-mounts the studio.**
- Size: small. Switch: `lesson.layout`.
- Fails on old code: `packages/lesson-shell/tests/reteach.test.ts` adds a case where, in a studio-led lesson, the reteach teach step carries `teaching` equal to the studio's segment and the re-check keeps `isCheck`. A case without `layout` keeps today's output.
- Staging proof: miss the right-angles check with hints on staging, and see the studio again, then the re-check.

**S5. Fallback visibility.**
- Size: small.
- Switch: none (recording only), or `lesson.layout` for the client event.
- Fails on old code:
  - posting `teaching_render_unavailable` is accepted and validated;
  - a test renders the web and native shells with an unknown kind under `layout`, asserts the event, and asserts that `TeachPanel` or `TeachCard` renders;
  - a resume test where the stored studio is invalid gets `resume_unavailable`.
- Staging proof: the diagnostics panel shows layout counts by reason, and zero render-unavailable events across the 168-kind journeys (s16 lanes).

**S6. Homework.**
- Size: small. Switch: the S2 flag.
- Fails on old code: a homework-program prepare with task text drops `hw-guided` and keeps the attempt and self-check; a homework prepare without task text records `homework_frame`.
- Staging proof: a homework upload session on staging.

**S7. Studio watch mode.**
- Size: large: 14 shells on each of 2 platforms, plus the projection.
- Switch: none; nothing serves a watch segment until S8.
- Fails on old code:
  - `packages/lesson-shell/tests/teaching-watch.test.ts`: for all 168 tutor:kind rows, the projection carries no key, by the same pattern as `KEY_RE`;
  - a per-studio test on web and native: a watch segment renders every model beat, then `teaching-done`, and never a task;
  - `autoNarrate` calls `onSpeak` once per caption.
- Staging proof: none needed; S8 carries it.

**S8. Kindergarten studio Learn surface.**
- Size: medium.
- Switch: `AIVO_FEATURE_K_STUDIO_TEACHING` (tenant, default off), pinned per session at open.
- Fails on old code:
  - `services/tutor-svc/tests/k-lessons-route.test.ts` adds cases: with the flag on, the `instruction` step carries `teaching` of kind `pattern` for `ccss-math.K.CC.A.1`;
  - `KEY_RE` still does not match;
  - PRE_SYMBOLIC and read-aloud-suppressed steps carry none;
  - a session opened with the flag off keeps narration after the flag is turned on;
  - web `KStageClient.test.tsx` and native `kindergarten-screens.test.tsx` assert the studio mounts, auto-narrates and posts the narration answer on Done.
- Staging proof: a K staging learner on a test tenant sees the studio on web and native, and the audit row shows `kLayout`.

**S9. Default flips.**
- Size: small.
- Switch: environment defaults: staging values first, production after the reviews in section 5.
- Tests that change: `enterprise-flags.test.ts:128-130` (the pinned defaults), plus any S2 or S8 test written as "flag off by default". Each such change is named in that pull request.
- Staging proof: S2 to S8 journeys pass with no tenant override.

## 5. What each increment needs from the owner or a human reviewer

| Inc. | Owner decision | Human review | Ships to staging behind its switch without review? |
|---|---|---|---|
| S0 | none | none | yes |
| S1 | none | none | yes; no learner change |
| S2 | D2: which steps drop (default above); D3/D9: graded steps per lesson fall from 232 to 85, accepting one check as the evidence (the lead's default) or keeping the tap practice steps graded | educator review of the 59 restructured lessons; SLP review for Echo, because Echo's speak steps stay but its guided and tap practice go | yes; production waits for review |
| S3 | D2: drawer kept as secondary help, prompt card removed on the studio | translator review of 3 keys in 9 locales; visual and assistive-technology sign-off on both platforms | yes |
| S4 | none | educator check that watching the studio again is a fair reteach before a re-check | yes |
| S5 | strict mode: serve old-structure lessons with a record (default) or refuse them | none | yes |
| S6 | whether homework keeps its bridge teach step | none | yes |
| S7 | none | assistive-technology check of auto-narration | yes; no learner change |
| S8 | D5: unreviewed generated studios as kindergarten teaching (default: staging and opted-in tenants only); whether the kindergarten together and your-turn steps later move into the studio (needs in-studio server checking, gap stage 5) | early-childhood educator review of each kindergarten studio kind; SLP for Echo; facilitator workflow review; translator review | yes; production waits |
| S9 | the flip itself, per environment | everything above for production | staging yes, production no |

D4 (practice lessons as the default pick) and D8 (teaching programs) are left alone. The program path stays flag-off and is recorded as `teaching_program`.

## 6. Risks and what I could not determine

**Risks.**
- **Evidence per lesson falls.** Graded steps go from 232 to 85, and summed authored `masteryDelta` from 2,244 to 974. A comment says a session gain is capped at 15 points (`lesson-shell.ts:4391`), so the effect on `masteryAfter` may be small. I did not find the cap in code, and I did not check how the upward delivery-level rule reacts to fewer graded items. The S2 integration test must walk a 3-session sequence and compare `masteryAfter` against today's.
- **Confidence capture.** It reads the ready-stage check-in (`packages/lesson-shell/src/machine.ts:129-137`). Dropping the check-in leaves `confidence.start` absent from summaries. The field is optional, so nothing breaks, but the adult view loses it.
- **Kindergarten studio fit.** For 359 of the 363 kindergarten instruction skills the tutor generator returns a studio (`kcov.mjs`; the subject-to-tutor map in that script is mine). Some attached kinds look above kindergarten: Pixel `model_eval` and `access_control`, Sage `revision_lab` and `morpheme_builder`. Some captions ask the learner to read, for example Pixel's "Read the cards in order". The generator does not check grade fit as far as I saw. S8 needs a per-kind allow list set by the reviewers, and is staging-only until then.
- **Studio task keys stay on the wire in grade lessons.** This is the existing, test-exempted contract (`services/learning-svc/tests/lesson-shell-answer-keys.test.ts:229-240`). This design moves more of the practice into those unscored tasks, while the server-checked evidence shrinks to the check. It is not a new key, but the owner should know.
- **Old native binaries.** They do not send `acceptsLayouts`, so they keep the old structure. That is safe, but it means "every lesson" holds only on updated builds. The `client_not_capable` count shows how many serves are affected.
- **Captions are English.** The gap report (section 6.8) says studio captions are English only. A non-English learner sees English studio text in place of authored lesson copy. I did not find a language check in the generators.

**Could not determine.**
- Whether the reading-demand re-measure after the layout ever flips a lesson. I did not run the route.
- Whether the 14 studio shells read `model.guided` or `misconception` during the model stage. S7 must audit all 14 per platform; the gap report counts key reads at 73 web and 64 native sites.
- Whether LLM-generated lessons attach studios.
- How tutor-svc's build and lockfile handle the new `@aivo/lesson-shell` dependency. I could not run an install.
- Staging's deployed commit, flags and tenant overrides.
- Whether `studio-kind-checklist` or s16 journey evidence needs re-running after S2. The s16 journeys walk to `teaching-done` and then `lesson-next`, which S2 does not change.
