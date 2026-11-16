# Studio-led lessons: final design

Built from the structure design (`scratchpad/studio-led/design-structure.md`), with ideas taken from the evidence and coverage designs, and with every fault the three judges found corrected or removed. Section 6 lists the corrections.

Checkout `/home/user/AIVO-LEARNING-ENTERPRISE-READY`, read only. HEAD is `f4b777749`, one commit after `91d1e9d7c`; `git diff --stat 91d1e9d7c HEAD` touches only `apps/web/Dockerfile`, so every line number below holds for both. Paths are relative to the repository root. My counts come from read-only scripts over the built `packages/lesson-shell/dist` and `packages/content-pack/dist`, in `/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/a6aa892f-9f0c-57f8-af30-9ca407e49406/scratchpad/studio-led/final/` (`layout.mjs`, `g8.mjs`, `ra.mjs`) and the judge's `scratchpad/studio-led/judge/kkey.mjs`, which I re-ran. I ran no tests, builds, installs or services.

## 1. The design in ten lines

1. One pure function, `layoutStudioLed()` in `packages/lesson-shell`, sets the structure of every lesson learning-svc serves. It runs after the last server gate that can remove a studio. No template is edited.
2. A studio-led lesson runs: welcome, then the studio (Learn, Try Together, Practice), then "Show what you know" (server-graded steps the lesson already has after its studio: one check by default, all of them under the other setting), then reflect.
3. Dropped: the ready check-in, the warm-up question, every learn-stage and guided-stage step after the studio, extra text teach steps and ungraded practice check-ins. Across the 59 authored lessons, 504 steps and 232 graded steps today.
4. The graded block after the studio is a setting with two pinned variants. The build default is the lead's: one server-checked question (the first post-studio `isCheck` step) plus any graded exit, giving 276 steps and 81 graded. The other variant keeps every post-studio graded step: 358 steps and 157 graded. Scaffold fading needs 4 independent items in a session: under the lead's default no lesson can fade a scaffold; keeping the block leaves 13 that can. All 55 scored lessons keep an `isCheck` step under both. Owner question Q1.
5. No card on a studio-led lesson carries the "with {tutor}" kicker. The studio has no prompt card above it, the graded steps are plain question cards, the roadmap follows the studio's own stage, and "Ask {tutor}" stays as secondary help. The prompt text of kept steps is still written as tutor speech in more than 20 lessons until educators rewrite it (section 5).
6. Two switches turn it on: a tenant flag (default off) and a client opt-in `acceptsLayouts` (same mechanism as `acceptsStatuses`). Web and native ship together, because native runs the web's `useLessonSession`.
7. If the studio cannot render, the client says so and the server puts the old post-studio steps back, in authored order, through the existing `replacementSteps` protocol. A lesson never loses its teaching.
8. Mastery is keyed to the skill the studio taught (`modelSkillId`), recorded first, enforced later. Studio-practice and own-skill studio lessons never reach mastery, scaffolds or the reconciler, and (behind a default-off switch) are labelled "Not scored". Homework is not touched.
9. A skill with no authored lesson gets a studio lesson for that skill, practice-only, in place of today's band pick (which teaches another skill) or refusal. Production waits for a recorded per-tutor review.
10. Kindergarten: a watch-only studio, with a tap-to-hear control per beat, on each instruction and reteach narration step, served from a new route and refused when any value in it matches a K answer, number words included. The existing K steps response and its key test stay unchanged. In K the studio carries Learn and reteach only; Together to Show me stay K tap cards (owner question Q5).

## 2. What the learner sees after each lane ships

Lane ids are from section 3. Lanes L1 to L7 change nothing a learner sees while their switches are at the default; L1's "Not scored" label is behind a default-off switch. Unless stated, web and native show the same thing.

### 2.1 Grade 4, Nova: `nova.right-angles.v1`

The only grade-4 Nova template (Nova templates: comparing-fractions@3, fractions-number-line@3, right-angles@4, balance-equations@6, coordinate-plane@6, linear-functions@9-12, two K-2 templates, unit-fractions@3; `ra.mjs`). It declares `graphSkillIds: []` on purpose (`packages/lesson-shell/src/templates/nova-band.ts:248-258`). Its `angle` studio attaches by template hint (`reason: attached_template_hint`, `modelSource: template_hint`).

**Today and after L1 to L7.** There are 9 steps, 5 of them graded:
- `welcome`, then `ra1` check-in "Quick look around you: can you spot a square corner", then `ra2` warm-up multiple choice;
- `ra3`, the angle studio;
- `ra4` guided "Together first: a full turn is 360°", then `ra5` manipulate "Your turn to build one";
- `ra6` show multiple choice "Show what you know: a right angle measures…" (`isCheck`);
- `ra7` reflect, then `ra8` exit "a right angle is half of a full turn. True or false?".

Every card except the manipulate step opens with `TutorPromptBubble`, framed "{stage} · with {tutor}" (`apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:1125-1137`; suppressed for `manipulate` at `:934`). On native this is the W2 `PromptCard` (`apps/mobile/src/screens/TutorStage.tsx:1022-1031`). Native skips it for every workbench step (manipulate, pads, ink and code order, `:970-974`); web skips it only for manipulate.

**After L8 (structure).** The flag is on for the tenant and the client sends `acceptsLayouts`. Under the default graded block (`one_check`) there are 5 steps, 2 of them graded:
1. `welcome`;
2. `ra3`, the angle studio. Its 4 beats run "One ray starts at zero degrees.", "Turn a quarter turn: a right angle is 90°.", "A smaller turn is 30°: an acute angle." and "A wider turn is 110°: an obtuse angle.". Then come the guided pick "Which picture shows the square corner of a right angle?", the misconception claim "Do longer sides make a bigger angle?", the reteach and the fresh pick;
3. `ra6`, the check, graded by the server;
4. `ra7` reflect;
5. `ra8` exit, graded by the server.

With the graded block set to `all`, `ra5` manipulate ("Turn the ray until the corner is square", server-graded) is kept between `ra3` and `ra6`: 6 steps, 3 graded. An old native binary or a flag-off tenant keeps the 9 steps.

**After L9 (presentation).**
- No prompt card on `ra3`.
- `ra6` and `ra8` (and `ra5` under `all`) show under the kicker "Show what you know", as plain question cards with read-aloud. The "with Nova" kicker is gone, but `ra5`'s text "Your turn to build one" is still tutor speech until the educator rewrite in section 5.
- The welcome button reads "Start with Nova", with the line "Watch, try it together, then show what you know."
- The roadmap moves Learn, then Try Together, then Practice inside the studio, then Practice and Show.
- The "Ask Nova" drawer is unchanged (`LessonShellClient.tsx:1552`).

**After L10 (reteach).** A support result on `ra6` mounts the angle studio again as the reteach card. The re-check `ra6~recheck` follows, the same item with `isCheck` (`packages/lesson-shell/src/reteach.ts:155-215`).

**After L3 and L16.** Nothing changes for this lesson's evidence. It declares no graph skill, so its evidence keeps the legacy code key (`services/learning-svc/src/services/graph-evidence.ts:52`, `:70-81`).

### 2.2 Grade 8, Spark (no Spark lesson above grade 5)

The example skill is `ngss.MS-PS3-1.g8`.

**Today.** Prepare refuses with `empty_curriculum / no_lesson_for_grade` (`services/learning-svc/src/routes/lesson-shell.ts:3447-3458`). Spark has no empty-grade practice rotation either: the rotation's cells are Atlas 6, Cadence 3, 4, 5 and 8, Echo 7, Muse 3, Pixel 6 and Pixel 9 (`packages/lesson-shell/src/select.ts:398-457`; `s16-map-3-backend.md` section 2).

**L8 to L12.** No change.

**After L13 (own-skill studio lessons).** The flag is on for the tenant, and the learner opens Spark with the objective `ngss.MS-PS3-1.g8`. The objective arrives by planner target, or on web by `?graphSkillId=`; native has no `graphSkillId` entry (`TutorStage.tsx:1533-1547`, no `graphSkillId` read).
- The learner gets a compiled `spark.studio-skill.<skill>.v1` lesson with 3 steps:
  1. welcome;
  2. Spark's `energy_bar` studio for that skill. `g8.mjs` gives `modelSkillId: ngss.MS-PS3-1.g8` and `modelSource: bound`. Its beats are "Two-kilogram moving cart. This is a simulated energy account, not a heating activity to perform.", "A 2 kg cart moves at 3 m/s." and "½ × 2 kg × (3 m/s)² = 9.00 J…";
  3. the reflect exit, on which every choice is accepted.
- The summary reads "Not scored" (L1). Nothing reaches mastery, because the lesson is `practice_only`.
- Production serves it only after Spark's `studio_lesson_content` review is recorded (L6).

**After L15**, which waits on human-authored checks: a server-checked block is added between the studio and reflect.

**Cadence, grade 8, for contrast.**
- Today: the 7-step empty-grade practice lesson `cadence.studio-practice.practice_loop.v1` (`packages/lesson-shell/src/templates/studio-practice-manifest.ts:76`). Its steps are `sp-ready`, `sp-checkin`, `sp-model`, `sp-together`, `sp-try`, `sp-show` and `sp-reflect` (`packages/lesson-shell/src/studio-practice.ts:127-181`).
- After L8: `sp-ready`, `sp-model`, `sp-reflect`.

### 2.3 Kindergarten, Nova, `ccss-math.K.CC.A.1` (pack `math-k-lessons-fall-2026`)

**Today.** A K-band learner on a plain launch gets the K stage. A `?graphSkillId=` or `?topic=` launch skips it (`apps/web/src/components/learner/kindergarten/stageRouting.ts:27-37`, commit `bff85a779`). The pack has 8 activities per skill (`packages/content-pack/src/seeds/math-k-lessons-fall-2026.ts:87-175`). On the roadmap (`apps/web/src/components/learner/kindergarten/kModel.ts:71-87`) they sit as follows:
- instruction narration: Learn;
- guided tap: Together;
- formative check: Check;
- the routed reteach narration: Check;
- two independent practice steps: Your turn;
- transfer tap: New place;
- summative: Show me.

Scoring is on the server (`services/tutor-svc/src/lib/k-lesson-steps.ts:312-350`):
- multiple choice, tap and drag are keyed;
- narration always scores correct;
- draw is rubric-only and returns `isCorrect: false` for adult review;
- voice is `interaction_unsupported`.

Nothing in a K lesson moves mastery (`services/tutor-svc/src/routes/kLessons.ts:19-23`).

**After L12 (K studio).** The flag is on for the tenant, and the session was opened after the switch.
- **Learn.** The narration step shows Nova's studio for the skill, watch-only, when a segment passes L12's answer guard. For this skill it does not: the generator picks kind `pattern` with the beat "The next term after 50 is 60." (`g8.mjs`), and the scored independent item "…10, 20, 30, 40, 50. Which number do we say for the next string?" has the key "Sixty" (`math-k-lessons-fall-2026.ts:109-113`). L12's guard refuses it, and the learner keeps today's narration with reason `k_answer_conflict` recorded. I did not determine whether the generator can offer another kind for this skill. Where a segment passes:
  - Each beat has a "Hear it" control that speaks the caption on tap, as K prompts are spoken today (`apps/web/src/components/learner/kindergarten/KLessonStep.tsx:109-115`); nothing is spoken automatically. There are two large controls, Again and Next, and Done on the last beat.
  - The authored narration stays under "Hear the words".
  - Done posts the same empty narration answer as today (`apps/web/src/components/learner/kindergarten/KStageClient.tsx:224-237`), so the server's routing is unchanged.
- **Together, Check, Your turn, New place, Show me.** As today.
- **Reteach.** A miss routes, as today, to the reteach narration, which mounts the same studio in watch mode.
- **No studio for** (each recorded with a reason on the opened audit row, owner question Q5): `PRE_SYMBOLIC` (the facilitator screen stays: `KStageClient.tsx:247-269`; native `apps/mobile/src/components/kindergarten/KStageNative.tsx:219-229`); `NON_VERBAL` until the speech-language pathologist's review, behind its own default-off switch; read-aloud-suppressed decoding and phonics skills (`k-lesson-steps.ts:131-140`); skills where the generator attaches nothing (Pixel 2 and Spark 2 in the checker's re-run of `kkey.mjs`) or the guard refuses.
- **Native.** The same, in `KStageNative.tsx:199-254` and `KLessonStepNative.tsx:256`.

## 3. Build lanes in ship order

"Fails on old code" names new tests that fail before the change. Existing tests stay unchanged unless a lane says otherwise. Every new flag goes in `packages/feature-flags/src/enterprise-flags.ts` beside `:438-440`, with a tenant override where stated. Each is listed for `pnpm ci:flag-parity`, and its default is added to `src/__tests__/enterprise-flags.test.ts:122-130`; adding a pin is an addition, not a change.

### Group A. No owner answer and no human review needed: start now

**L1. Studio-practice work is reported and folded honestly** (gap report stage 3, defects 2.6.1 to 2.6.3)
- **Scope.** Only studio-practice lessons (`template.studioPractice`, `packages/lesson-shell/src/types.ts:1841`, set at `studio-practice.ts:207`) and, later, L13's own-skill lessons. `evidenceRole: "practice_only"` is not the key, because homework frames and the homework program carry it too (`templates/homework.ts:25`, `:99`; `homework-program.ts:1142`), and their graded hw-check and scaffold command (`lesson-shell.ts:7115-7124`) stay as they are.
- **Changes:**
  - persist `studioPractice: true` in the session's evidence at prepare;
  - `packages/lesson-shell/src/summary.ts:132-136`: return `scored: false` for such a session when the switch is on;
  - `services/learning-svc/src/services/completion-reconciler.ts:201-204`: add `!evidence.studioPractice` to the mastery-fold and scaffold keys, and the same check in `backfillSession`;
  - `services/learning-svc/src/routes/lesson-shell.ts:7115-7124`: skip the scaffold command for such sessions.
- **Switch:**
  - The reconciler and scaffold parts have none; a learner never sees them.
  - The summary label sits behind `AIVO_FEATURE_PRACTICE_ONLY_SUMMARY` (tenant, default off). Today a practice lesson reports "Independent practice: 1 of 1" for an accept-all exit (gap report 2.6.1); production turns it on after the owner sees the label (L16).
- **Size:** small. **Depends on:** nothing.
- **Fails on old code:**
  - `packages/lesson-shell/tests/summary-projection.test.ts`: with the switch on, a walked studio-practice lesson has `scored === false`; with it off, today's projection;
  - `services/learning-svc/tests/completion-reconciler.test.ts`: `{graded:1, independent:1, studioPractice:true}` expects no `brain-cmd:mastery-fold:` key and no scaffold key;
  - `services/learning-svc/tests/studio-practice-prepare.integration.test.ts`: no scaffold command row for a practice session.
- **New pins that hold on old and new code:** a homework-program session with a graded hw-check keeps `scored: true` and its scaffold command row. The checker found no test that pins this today, so it is added.
- **Existing tests:** `packages/lesson-shell/tests/studio-practice.test.ts:328-339` pins the accept-all exit and stays as it is; the exit is not touched.
- **Staging proof:** complete `/learner/stage/cadence?graphSkillId=aivo.music.3.one-or-two-sounds`. The parent card reads "No scored work was recorded", and no fold command exists for the session.
- **Can start now.**

**L2. Layout function, shadow record and CI gate**
- **Changes:**
  - New `packages/lesson-shell/src/studio-led.ts`:
    - `layoutStudioLed({ lesson, attachment, templateKind, shell, clientAccepts, servedLocale, gradedBlock })` returns `{ lesson, removed: Step[], restoreRemainder: Step[], outcome }`. `restoreRemainder` is the original steps after the studio, in authored order (L4).
    - `outcome` is `lesson-layout/v1`: `{ layout: "studio_led" | "shell", reason, studioStepId, removedStepIds, gradedBlock }`.
    - Reasons: `studio_attached`, `switch_off`, `client_not_capable`, `not_attached:<reason>` (from `teaching/domains/types.ts:58-73`), `language_not_supported`, `teaching_program`, `homework_frame`, `resumed_as_stored`. Pre-symbolic presentation is a client decision (`LessonShellClient.tsx:873`, `TutorStage.tsx:607`), so the server does not record it here; L4's event counts it.
  - Rules for authored lessons:
    - keep the welcome step and the studio step;
    - drop every step before the studio, and every learn-stage or guided-stage step after it;
    - `gradedBlock: "one_check"` (default, the lead's): keep the first post-studio graded `isCheck` step, any graded exit, and ungraded show-stage and reflect-stage steps other than check-ins; drop every other step after the studio;
    - `gradedBlock: "all"`: keep practice-stage steps other than check-ins and every show-stage and reflect-stage step. This keeps `spark.sink-or-float-lab.v1` `sf8`, a graded guided-kind card at practice stage, as a plain question card.
    - Graded status uses `isGradedStep` (`packages/lesson-shell/src/score.ts:241-262`).
    - The setting is `AIVO_STUDIO_LED_GRADED_BLOCK` (`one_check` or `all`), read by L8; switching is a configuration change, not a new lane.
  - Rules for practice lessons: keep `sp-ready`, `sp-model` and `sp-reflect`.
  - Rules for the homework program: drop `hw-guided` only (`packages/lesson-shell/src/homework-program.ts:1052-1064`).
  - Not touched: homework frames and the teaching program, which are recorded as such.
  - Language: if `servedLocale` (`lesson-shell.ts:1756`) is not English, return `shell` with `language_not_supported`, because studio captions are English only (gap report 6.8; owner question Q5).
  - `src/types.ts`:
    - add an optional `layout: { version: "studio_led/v1"; studioStepId: string }` to `lessonSchema` (`:450`). It is optional, so stored lessons parse unchanged. `projectLessonForClient` spreads the lesson, so it passes through (`src/answer-key.ts:405-407`);
    - add `PREPARE_LAYOUTS = ["studio_led/v1"]` next to `OPT_IN_PREPARE_STATUSES` (`:917`).
  - Route `lesson-shell.ts`:
    - call it after the final answer-isolation re-check (`:4331-4382`) and before the content pin (`:4429-4436`);
    - store `qualityGateResult.lessonLayoutShadow`;
    - serve the old structure.
- **Switch:** none; the learner sees nothing new. **Size:** small. **Depends on:** nothing.
- **Fails on old code:**
  - new `packages/lesson-shell/tests/studio-led-layout.test.ts`, covering all 59 authored and 128 practice templates plus homework-program fixtures:
    - each is `studio_led`, or `shell` with a reason listed in the test's reviewed `STUDIO_LED_EXCEPTIONS` table (template id, reason, owner of the exception);
    - each output parses with `lessonSchema`;
    - under both variants, every scored lesson keeps a graded `isCheck` step;
    - golden lists for right-angles: `one_check` `[welcome, ra3, ra6, ra7, ra8]`, `all` `[welcome, ra3, ra5, ra6, ra7, ra8]`;
    - totals in a committed snapshot, `tests/__snapshots__/studio-led-layout.json`: today 504 steps and 232 graded; `one_check` 276 and 81; `all` 358 and 157 (`final/layout.mjs`, `final2/onecheck.mjs`);
  - new `services/learning-svc/tests/lesson-layout-shadow.integration.test.ts`: the stored shadow for one authored and one practice prepare.
  - The CI gate is that unit test. The invariants (parse, `isCheck` kept, studio-led or listed exception) are fixed. The totals are a snapshot: a pull request that adds or edits a template updates the snapshot in the same change, and its reviewer sees the diff. A template that cannot be studio-led is registered by adding a row to `STUDIO_LED_EXCEPTIONS` in the same pull request; the owner question Q5 decides which reasons may be listed.
- **Staging proof:** `quality_gate_result.lessonLayoutShadow` on new staging sessions, counted by reason on the diagnostics read.
- **Can start now.**

**L3. Evidence tied to the skill the studio taught (record only)**
- **Today:**
  - evidence keys to `graphSkillIds[0]` (`services/learning-svc/src/services/graph-evidence.ts:52`; set from `template.graphSkillIds` at `lesson-shell.ts:3824`);
  - the studio is bound to `selection.context.boundSkillId` (`:3830-3835`), which can be a template's second declared id;
  - 33 of 60 non-practice, non-homework templates declare two (`scratchpad/studio-led/multi.mjs`, re-run).
- **Changes:**
  - persist `evidenceSkillId = teachingAttachment.modelSkillId` when `modelSource` is `bound`;
  - log `lesson_shell.evidence_skill_mismatch` when it differs from the primary;
  - record `evidenceTie: "not_taught_by_studio"` for `declared_alternate` and `template_hint`.
  - Keying is unchanged until L16 sets `AIVO_EVIDENCE_SKILL_TIE=enforce` (default `record`). Under enforce, `resolveGraphEvidenceKeying` takes `evidenceSkillId` as the primary.
- **Size:** small. **Depends on:** nothing.
- **Fails on old code:**
  - new `services/learning-svc/tests/studio-evidence-tie.integration.test.ts`: an objective bound to a second declared skill records the mismatch; under enforce, `masteryAfter` is keyed to that skill;
  - a unit case in `packages/lesson-shell/tests/teaching-segment-ownership.test.ts`.
- **Staging proof:** a week's count of `evidenceTie` and mismatches on the diagnostics read.
- **Can start now.**

**L4. Studio fallback signal and restore**
- **Changes:**
  - `packages/lesson-shell/src/types.ts`: append `teaching_render_unavailable` as the last member of `SHELL_EVENT_TYPES` (the array is `:1488-1574`; the client-postable teaching members are `:1561-1573`). It is client-postable, and `validateTeachingEvent` checks `{ kind, domain, reason }`, with `reason` one of `unknown_kind`, `invalid_segment`, `render_error`, `pre_symbolic_presentation`. The last one only counts; it restores nothing.
  - The teach ack accepts `{ acknowledged: true, studioUnavailable: true }`. On a layout lesson the answer route answers with `replacementSteps = restoreRemainder` (`lesson-shell.ts:5404-5411`, `:5591`). That field is the full remainder after the answered step (`applyReplacementSteps`, `apps/web/src/lib/lesson-shell/useLessonSession.ts:650`, contract at `:645-649`), so the learner gets the authored post-studio steps in authored order. The removed pre-studio steps (ready check-in, warm-up) are not teaching and stay removed.
  - On resume, if `withoutInvalidTeaching` strips the studio (`storedLessonFor`, `lesson-shell.ts:817-834`) and the cursor is at or before the studio step, the server replaces the steps after the studio with `restoreRemainder` and logs `lesson_shell.studio_led_resume_degraded`. A cursor past the studio is left as it is.
  - Clients, only when `lesson.layout` is set: web `StepActivity.tsx:216-260` posts the event, then renders `TeachPanel` (the teach step's own text); the learner's one Continue sends the ack with `studioUnavailable: true`. Native `apps/mobile/src/components/lessonShell.tsx:251-274` does the same with `TeachCard`. The step is answered once; no ack is sent before the fallback renders.
- **Switch:** `lesson.layout`, which is absent until L8. **Size:** small. **Depends on:** L2.
- **Fails on old code:**
  - the event is accepted and validated;
  - web and native host tests with an unknown kind under `layout`: the event is posted, the fallback card renders, exactly one answer is sent and it carries `studioUnavailable`;
  - route tests: the ack's `replacementSteps` equals the authored post-studio steps in order (right-angles: `ra4, ra5, ra6, ra7, ra8`); a stripped studio on resume with the cursor at the studio restores the same order; with the cursor past it, nothing changes.
- **Existing test that changes, and why:** `packages/lesson-shell/tests/response-methods-and-events.test.ts:91-118` pins the exact ordered list and length of `SHELL_EVENT_TYPES`. `ADDED_TEACHING_EVENT_TYPES` gains `teaching_render_unavailable` after `speak_model_revealed`. Every pre-existing name keeps its position, which the test's first case still proves.
- **Staging proof:** zero `teaching_render_unavailable` events across the studio journeys (L7).
- **Can start now.**

**L5. Studio watch mode and its key-free projection** (needed by L12)
- **Changes:**
  - New `packages/lesson-shell/src/teaching-watch.ts`: `projectTeachingWatch(segment)` returns `teaching-watch/v1`, `{ domain, segmentId, model }`. The model keeps only `kind`, `family`, `focus`, `construct`, `themes`, `beats` and the reteach beats. Every task (`guided`, `misconception`, `fresh`, `create`, `apply`, `practice`, `bridges`) is removed by an allow list per domain schema, not a deny list.
  - Every kind renderer accepts `watchOnly` (Again, Next, Done; never a task) and `speakCaption?: (text) => void` (a "Hear it" control per beat; never automatic). On web that is the 67 non-test `.tsx` files under `apps/web/src/components/learner/lesson-shell/teaching/domains/` plus Nova's `teaching/TeachingStudio.tsx` and `teaching/MathSceneStudio.tsx` (`domains/nova` holds only `index.tsx`); on native the 68 under `apps/mobile/src/components/teaching/domains/`. Together they render the 168 tutor:kind rows.
  - An optional `autoNarrate` (speak each caption once as it is shown) keeps today's auto-read rule: a host may pass it only when `readAloudPermitted(step)` and the profile or step asks for it (`LessonShellClient.tsx:1133`, `TutorStage.tsx:1029`). The K host never passes it (L12).
  - Learner strings: `learner.teaching.watch.again`, `.next`, `.done`, `.hearIt` in all 10 `apps/web/messages/*.json` files, which native reads too.
  - Registry guards: `isRenderableTeachingWatch` on both platforms.
- **Switch:** none; nothing serves a watch segment until L12. **Size:** large. It ships as one pull request per tutor (14), each with its web and native renderers and tests, after a shared first pull request for the projection and the guards.
- **Depends on:** nothing. Audit first whether any renderer reads task fields during the model stage. The gap report counts key reads at 73 web and 64 native sites; the evidence design's grep found 62 and 56 lines. I did not determine which ones run in the model stage.
- **Fails on old code:**
  - new `packages/lesson-shell/tests/teaching-watch.test.ts`, over all 168 tutor:kind rows and over the 359 attachable K instruction segments (`kkey.mjs`):
    - the projection's model keys are exactly the allow list, so no task subtree (`guided`, `misconception`, `fresh`, `create`, `apply`, `practice`, `bridges`) survives;
    - given the host lesson's scored answer tokens, none appears as a value anywhere in the projection, beats included (the K form of this check is L12's guard).
    - It does not ban key names such as `answer` or `value` inside beats: served beats carry `state.derived.answer` as demonstrated data (`spark.what-plants-need.v1` `life_process` beats hold `derived.answer` "Tadpole"; `judge2/paths.mjs` finds it in 3 served segments and in `misconception.reteach[].state.derived.answer`), and renderers draw from it;
  - per-studio render tests, web and native: a watch segment renders every beat, then Done, never a task; `speakCaption` is called only on tap;
  - `pnpm i18n:audit` and `pnpm i18n:call-sites` with the four keys present in 10 files.
- **Staging proof:** none needed; L12 carries it.
- **Can start now.**

**L6. Review gate for generated studio content**
- **Changes:**
  - `services/learning-svc/src/services/content-review/registry.ts:31-54`: add kinds `studio_lesson_content` (one item per tutor: topic-map rows, segment digests, frame copy) and `k_studio_kind` (one item per tutor:kind allowed for K).
  - Migration `packages/db/drizzle/0413_studio_lesson_review_kinds.sql`, with its down file. It re-states the content-kind check the way `0393_studio_practice_review_kinds.sql` does.
  - A pure `studioContentServable(tutor, env)`: true without a review row only when `ENV` is exactly `staging`, `development` or `test`; any other value, unset included, needs an approved review row. It does not reuse `isProdLike` (`services/learning-svc/src/services/lesson-script-mode.ts:81-84`), which counts staging as production for another purpose.
  - Recording stays human-only (`services/learning-svc/src/routes/content-reviews.ts:6-12`: a service token, and so an agent, can never record a review).
- **Switch:** none by itself; L12 and L13 read the gate. **Size:** medium. **Depends on:** nothing.
- **Fails on old code:**
  - a DB test that the constraint accepts the new kinds;
  - a route test that production config with no approved row does not serve L13's lesson or L12's studio.
- **Existing tests:** `src/__tests__/shadowed-constraint-reassert-migration.db.test.ts` and `learning-migration-compatibility.integration.test.ts` reference this constraint (the coverage design names them; I did not read them). They are extended, not relaxed.
- **Staging proof:** staging serves as before; a production-config test environment shows the gate refusing.
- **Can start now.**

**L7. Journey proof on web and device**
- **Changes:**
  - the S16 studio-journey lanes B to E (`scratchpad/handoff/work/s16-design.md` section 7; `e2e/studio-journeys/` does not exist yet);
  - with the switches on, each walk asserts:
    - the step after the studio is a graded or reflect step, never a guided card;
    - the verdict comes from the BFF response, not the mirror (`s16-map-3-backend.md` section 1);
  - `apps/mobile/.maestro/helpers/drive-teaching-studio.yaml` (Nova only today) extended to all 14 tutors;
  - a K lane with tutor-svc running, which S16 lacks.
- **Existing tests that change, and why:** when journey evidence lands, the checklist pins that S16 lists change: `packages/lesson-shell/tests/studio-kind-checklist.test.ts:182-184` (empty `journey_evidence`, 0 journey-tested on web and native); `apps/web/src/components/learner/lesson-shell/teaching/domains/studioKindChecklist.test.ts:34`, `:36` and `:47`; `services/learning-svc/tests/studio-practice-copy-attestation.test.ts:333` and `:335-336` (the test starts at `:321`). The planted negatives at `studio-kind-checklist.test.ts:199` and `:201` stay unchanged. They change because rows become `journey-tested` with evidence, as S16 section 6 designs.
- **Switch:** none (test only). **Size:** medium. **Depends on:** grows with L8, L12 and L13.
- **Can start now** for today's lessons.

### Group B. Build now, ship to staging with the default; production waits for an owner answer or a review

**L8. Studio-led structure**
- **Changes:**
  - the route serves the output of L2's `layoutStudioLed()` and stores `removed` under `session_data.lessonShell` and `lessonLayout` in `qualityGateResult`;
  - it gates on `studioLedLessonsEnabledForTenant`, a copy of `services/learning-svc/src/services/lesson-explainer.ts:181-191`, and on `acceptsLayouts` (prepare body, beside `acceptsStatuses` at `lesson-shell.ts:1595`);
  - it re-measures reading demand on the served lesson; if the studio-led lesson fails while the full one passed, it serves `shell` with reason `reading_demand_studio_led`;
  - resume, replay and reuse serve the stored lesson as stored;
  - web `apps/web/src/lib/lesson-shell/useLessonSession.ts:1915` sends `acceptsLayouts: [...PREPARE_LAYOUTS]`; native gets this through the same hook (`apps/mobile/tsconfig.json:8-11`; `TutorStage.tsx:21`);
  - the web mirror `apps/web/src/server/services/lesson-shell/store.ts:737-769` applies the same function under the same environment flag.
- **Switch:** `AIVO_FEATURE_STUDIO_LED_LESSONS` (tenant, default off) plus `acceptsLayouts`; `AIVO_STUDIO_LED_GRADED_BLOCK` (default `one_check`) picks the variant and is stored in `lessonLayout.gradedBlock`, so a resumed session keeps its variant. **Size:** medium. **Depends on:** L1, L2, L4.
- **Fails on old code:**
  - flag on with `acceptsLayouts` gives right-angles `[welcome, ra3, ra6, ra7, ra8]` and `reason: studio_attached`; with `AIVO_STUDIO_LED_GRADED_BLOCK=all`, `[welcome, ra3, ra5, ra6, ra7, ra8]`;
  - flag on without the opt-in gives `client_not_capable` and 9 steps;
  - flag off gives 9 steps;
  - a walked lesson's summary reports 2 of 2 graded (3 of 3 under `all`);
  - a stored old-structure session resumes unchanged;
  - mirror-store tests with the same assertions.
- **Existing tests that must pass unchanged:**
  - `services/learning-svc/tests/lesson-shell-answer-keys.test.ts`, with one added layout variant of the keyless prepare and reteach cases;
  - `lesson-shell-answer-receipts.test.ts`, `studio-practice-prepare.integration.test.ts`, `studio-authored-only-prepare.integration.test.ts`;
  - `e2e/tests/ui/teaching-studio-journey.ui.spec.ts`.
- **What it does to evidence:** see the table under Q1.
  - The confidence check-in is gone. `confidenceStart` is seeded only from a ready-stage check-in (`packages/lesson-shell/src/machine.ts:128-133`), so it is absent on studio-led summaries. The field is optional, so nothing breaks, but adult views lose it.
- **Staging proof:** a test tenant with the override on. A grade 4 Nova learner gets 5 steps (6 under `all`) on web and on a native build with this hook, and `lessonLayout.layout` is `studio_led`.
- **Can start now** (staging). **Production waits for:** Q1, Q2, and educator review of the 59 restructured lessons.

**L9. Studio-led presentation, web and native**
- **Changes:**
  - web `LessonShellClient.tsx:1125-1137`: when `lesson.layout` is set, no `TutorPromptBubble` on the studio step. Every other card step renders a plain question card with the stage kicker and read-aloud, without "with {tutor}" framing.
  - native `TutorStage.tsx:1022-1031` (`promptCard`): the same, keeping native's existing workbench suppression (`:970-974`).
  - roadmap: `useLessonSession.ts:1831` derives `stageIndex` from `step.stage`. On the studio step under `layout`, it uses `teachingCursor.stage` (`packages/lesson-shell/src/teaching-runtime.ts:45-54`, whose comment lists `model`, `guided`, `misconception`, `reteach`, `fresh`): `model` is Learn; `guided`, `misconception` and `reteach` are Try Together; anything else is Practice. `create`, `apply` and `practice` appear as stage strings in only 2 to 3 studio files per platform (grep), so most studios reach Practice through `fresh`. Native emits the cursor with its stage (`apps/mobile/src/components/lessonShell.tsx:538`), and native `StageRoadmap` reads `session.stageIndex` (`TutorStage.tsx:1233-1235`, `:1423`), so it needs no native-only code.
  - web `WelcomeCard.tsx` and native `WelcomeCard` (`apps/mobile/src/components/lessonShell.tsx:422`): the call to action and plan line.
  - `apps/web/messages/*.json`, 10 locales: `learner.lesson.studioLed.start`, `.plan`, `.checkKicker`. Native reads the same files.
  - Prompt text is not rewritten here. Kept prompts written as tutor speech (`ra5` "Your turn to build one", lingua `l6`, cadence `ec6`, atlas `a6`, more than 20 lessons by the checker's `check/after.mjs`) are rewritten by educators as template copy in a later content change (section 5).
- **Switch:** `lesson.layout`, present only under L8. **Size:** medium. **Depends on:** L8.
- **Fails on old code:**
  - a `LessonShellClient` test: no prompt bubble on the studio step, the plain card on graded steps;
  - a `useLessonSession` roadmap test;
  - native `apps/mobile/src/__tests__/components/lesson-shell-w2.test.tsx` and `lesson-chrome.test.tsx` cases, including the native welcome card's call to action and plan line;
  - `pnpm i18n:audit` and `pnpm i18n:call-sites` with the keys present in 10 files.
- **Staging proof:** screenshots on both platforms at each studio stage, and the roadmap moving.
- **Can start now** (staging). **Production waits for:** Q2, translator review (9 locales), and visual and assistive-technology sign-off.

**L10. Reteach mounts the studio again**
- **Changes:** `packages/lesson-shell/src/reteach.ts:155-215`. When `lesson.layout` is set and `findTeachStep` returns the studio step, `reteachTeach` copies its `teaching`. The step id `~reteach-teach` gives it a fresh cursor. The guided rep (masteryDelta 0) and the re-check are unchanged.
  - No new key reaches the wire: it is the segment already served, and `scoredAnswerTokens` skips reteach ids (`teaching-generators.ts:789-799`).
  - Resume. Stored segment text is keyed by step id and written only at prepare (`teachingSegmentTextOf`, `lesson-shell.ts:4471`; read back by `withStoredTeachingSegmentText`, `packages/lesson-shell/src/served-content-pin.ts:180-200`). In the same transaction that stores the reteach insert, the answer route writes the studio step's stored text under `<id>~reteach-teach` too. Without that, segments that fail validation after JSONB key reordering (Spark's fair test, Pixel, Atlas, `served-content-pin.ts:158-166`) would be stripped from the reteach on resume.
- **Switch:** `lesson.layout`. **Size:** small. **Depends on:** L8.
- **Fails on old code:**
  - new cases in `packages/lesson-shell/tests/reteach.test.ts`; the existing cases pass unchanged;
  - a route test: a Spark fair-test lesson, missed on its check, then resumed, still serves the reteach studio and logs no content-pin mismatch.
- **Staging proof:** miss `ra6` on staging; the studio reappears, then the re-check.
- **Can start now** (staging). **Production waits for:** an educator check that rewatching is a fair reteach.

**L11. Homework program**
- **Changes:** the layout drops `hw-guided` in homework-program lessons. It keeps the bridge teach step, the learner's own attempt, the self-check and the exit, which are the learner's task, not teaching.
- **Switch:** the L8 flag. **Size:** small. **Depends on:** L8.
- **Fails on old code:** a homework-program prepare with task text drops only `hw-guided`; a prepare without task text records `homework_frame`.
- **Staging proof:** one homework upload session.
- **Can start now** (staging); production with L8.

**L12. Kindergarten studio Learn surface**
- **Changes:**
  - `services/tutor-svc/package.json`: add `@aivo/lesson-shell`. tutor-svc already depends on 23 `@aivo` workspace packages (`:14-36`), plus `@aivo/item-bank` in devDependencies (`:47`), and `@aivo/lesson-shell` is not one of them.
  - `src/lib/k-lesson-steps.ts`:
    - `KStep` (`:47-61`) gains `studio?: true`, a marker with no segment;
    - `projectKSteps` (`:237`) takes `{ studio: boolean, nonVerbal: boolean }` and sets the marker on `instruction` and `reteach` narration steps, except for `PRE_SYMBOLIC`, for `NON_VERBAL` unless `nonVerbal` is on, and for read-aloud-suppressed steps (`:131-140`, `:224`).
  - A new pure `kStudioSegment(plan, pack, served)`:
    - it calls `attachTeachingSegmentsWithOutcome` (`packages/lesson-shell/src/teaching-generators.ts:1243`) on a neutral frame, as studio-practice does, and accepts only `status: attached`, `modelSource: bound` and `modelSkillId` equal to the skill;
    - then a new K answer guard, `kStudioConflicts(projection, kAnswers)`. The existing guard is not enough: `segmentConflictsWithAvoid` (`:839-853`) compares only task answers, never beats, and `normalizeTeachingAnswerToken` (`:748-751`) does not map number words, while K keys are words ("Sixty", `math-k-lessons-fall-2026.ts:113`). The new guard collects the skill's keyed answers (correct choice labels and drag `value`s, `k-lesson-steps.ts:331-349`), turns number words from zero to one hundred into digits, and refuses the segment if any string or number anywhere in the projection, beats included, or any number inside a caption, equals one of them;
    - it returns `projectTeachingWatch(segment)` or a refusal reason.
  - `src/routes/kLessons.ts`:
    - new `GET /api/tutor/k-lessons/:sessionId/steps/:stepId/teaching`, behind `openLesson` authorization (`:674-695`), returning the watch projection or 404 with `{ reason }`;
    - at open (`:518-662`), resolve the switches, store `kLayout` in `agentState` (`:588-594`) and in the opened audit row, with a reason per step that gets no studio: `k_pre_symbolic`, `k_non_verbal`, `k_read_aloud_suppressed`, `k_not_attached`, `k_answer_conflict`, `k_language`;
    - `loadKLesson` (`:169-184`) reads it, so one session keeps one layout. Answer, skip, complete and receipt are unchanged.
  - Language. Studio captions are English only (gap report 6.8), and I found no locale or language handling in `kLessons.ts`. The marker is set only when the session's content language is known to be English; until the lane finds where K resolves language, every step records `k_language` and gets no studio unless the learner's profile locale is `en`.
  - Narration. Nothing is spoken automatically, because K prompts are spoken only on tap today (`KLessonStep.tsx:109-115`, `KStageClient.tsx:283`). The host passes `speakCaption` only when speech is supported and the step is not read-aloud-suppressed.
  - Strings: `learner.kindergarten.studio.again`, `.next`, `.hearIt`, `.hearWords` in all 10 locale files; Done reuses the existing `learner.kindergarten.done`.
  - Web: `apps/web/src/lib/api/k-lessons.ts` gains `getKStepTeaching`. `KLessonStep.tsx:265` mounts the studio with `watchOnly` when `step.studio`, the projection is renderable, and the kind is allowed. "Hear the words" keeps `step.prompt`. Done calls `onContinue(null)`.
  - Native: `KLessonStepNative.tsx:256` and `KStageNative.tsx` do the same through the `@/lib/api/k-lessons` module `KStageNative.tsx` already imports (`:26`). I could not determine whether `pnpm mobile:parity:strict`'s `api_drift` rule (`scripts/check-mobile-parity-strict.mjs:30-50`, page and screen pairs, one import hop) sees these calls, so the native component test below is the parity proof.
  - Allowed kinds: on staging, every attached kind; in production, only `k_studio_kind` rows approved through L6.
- **Why a separate route.** The steps response keeps no segment, so `KEY_RE = /"correct"|"value"|expectedAnswer/` (`services/tutor-svc/tests/k-lessons-route.test.ts:41`, asserted at `:238` and `:305`) stays unchanged and passes. Inlining the watch projection would fail that test: in 77 of the 359 attachable K instruction segments, beat state carries `"value"` after every task field is removed (Nova `measurement`, Echo `listening_timeline`, Forge `forge_design_cycle`, Lingua `lingua_register_roleplay`; `kkey.mjs`: `n 359, hitSt 77`). Those values are demonstration data; the new guard checks them by value against K answers.
- **Switch:** `AIVO_FEATURE_K_STUDIO_TEACHING` (default off), pinned per session at open; `AIVO_FEATURE_K_STUDIO_NON_VERBAL` (default off) for `NON_VERBAL` learners after the SLP review. tutor-svc reads flags through `resolveEnterpriseFlags` (`services/tutor-svc/src/agent/agentic-availability.ts:26`); I found no tenant override resolver in tutor-svc, so these are environment-level until the lane adds one. **Size:** medium. **Depends on:** L5, L6.
- **Fails on old code:**
  - new cases in `k-lessons-route.test.ts`:
    - with the flag on, an English-locale learner's instruction step carries `studio: true` for a skill whose segment passes the guard;
    - `ccss-math.K.CC.A.1`'s `pattern` segment ("next term after 50 is 60" against key "Sixty") is refused with `k_answer_conflict`; old code has no such check;
    - a guard unit test: "Sixty", "sixty" and "60" conflict, inside a beat caption and inside beat state;
    - `PRE_SYMBOLIC`, `NON_VERBAL` (switch off), suppressed and non-English steps carry no marker, get 404 and record their reason;
    - a session opened with the flag off keeps narration after it is turned on;
    - the steps response still does not match `KEY_RE`;
  - web `KStageClient.test.tsx` and native `apps/mobile/src/__tests__/components/kindergarten-screens.test.tsx`: the studio mounts, speaks a caption only on tap, and posts the narration answer on Done;
  - `pnpm i18n:audit` and `pnpm i18n:call-sites` with the new keys in 10 files.
- **Existing tests:** `k-lessons-route.test.ts:221-283` and `:285-360` pass unchanged.
- **Staging proof:** a K test learner on a test environment sees the studio on web and native, then the same scored steps; the summative reaches adult review; the audit row shows `kLayout` and the per-step reasons, counted.
- **Can start now** (staging). **Production waits for:** Q3, Q5, early-childhood educator review per kind, SLP review, facilitator workflow review and translator review.

**L13. Own-skill studio lessons for skills with no authored lesson**
- **Today:**
  - an objective that no authored or practice lesson binds gets the unbound band pick, which teaches another skill (`packages/lesson-shell/src/select.ts:276-310`, `objectiveBinding: "unbound"` at `:306`);
  - with nothing in band, it gets the refusal.
- **Changes:**
  - New `compileStudioSkillTemplate({ tutor, skillId, gradeBand })` in `packages/lesson-shell/src/studio-skill.ts`. It reuses `compileWith` (`studio-practice.ts:124`) with a synthesized entry, id `<tutor>.studio-skill.<skillId>.v1`, and `evidenceRole: "practice_only"` (as `studio-practice.ts:204`), and it carries L1's studio-practice marker, so its session gets the "Not scored" label and no fold or scaffold command. It returns null unless the dry-run attach gives `modelSource: bound` and `modelSkillId === skillId`.
  - `select.ts`: an `SelectInput.studioSkillLessons` branch after the practice branch (`:235-260`) and before the band pick and the grade guard.
  - The route resolves the flag beside `studioPracticeOn` (`lesson-shell.ts:3148-3149`) and passes `studioContentServable` (L6).
  - The planner: `authoredLessonPreference` (`services/learning-svc/src/services/skill-sequencer.ts:135-160`, used at `adaptive-lesson-planner.ts:492-498`) scores a studio-servable skill like a bridged one (1, not 0). Plain launches, the only entry on native, can then reach these skills, but authored skills still come first.
  - Lessons go through L2's layout, so they are studio-led.
- **Switch:** `AIVO_FEATURE_STUDIO_SKILL_LESSONS` (tenant, default off). **Size:** medium. **Depends on:** L1, L2, L6.
- **Fails on old code:**
  - a prepare integration test: grade 8 Spark with `ngss.MS-PS3-1.g8` gets `ready`, studio `energy_bar`, `modelSkillId` equal to the target, and summary `scored:false`; old code answers `no_lesson_for_grade`;
  - a grade 4 Nova objective with no authored lesson gets its own-skill lesson, not the unbound band pick (I did not run `selectLesson` to see which template the band pick returns today);
  - flag off is identical to today;
  - the completion enqueues no mastery fold.
- **Staging proof:** a staging tenant with the flag on; diagnostics show `modelSkillId` equal to the target.
- **Can start now** (staging). **Production waits for:** Q3, Q4, and each tutor's `studio_lesson_content` review.

### Group C. Waits for an owner answer or human-authored content

**L14. The graded block drawn inside the studio frame**
- **Changes:**
  - `Step.studioHost?: { teachStepId }` on post-studio multiple-choice steps of a studio-led lesson. The studio renders the question in its own visual frame.
  - The answer goes through the ordinary answer route. `projectStepForClient` already strips `choices[].correct` (`packages/lesson-shell/src/answer-key.ts:350-377`), and C04 receipts and the reteach trigger are unchanged.
  - A per-kind scene comes later, with a new kind-aware scan beside the C03 scanner. The studio exemption `TEACHING_PRACTICE_KEY` (`services/learning-svc/tests/lesson-shell-answer-keys.test.ts:240`, used at `:225`) is not changed: narrowing it to three paths would fail on content served today, which carries `model.misconception.claim.params.answer` and `state.derived.answer` under a `SERVER_HELD_KEYS` scan of `correct`, `answer` and `masteryDelta` (`:201`; `scratchpad/studio-led/judge2/paths.mjs`).
- **Switch:** `AIVO_FEATURE_STUDIO_HOSTED_CHECKS`, per tutor, default off. **Size:** large. **Depends on:** L9.
- **Fails on old code:**
  - a route test: a `studioHost` step's verdict, receipt and `isCheck` count;
  - a test that a wire-derived guess earns nothing;
  - web and native renderer tests per tutor.
- **Waits for:** Q1 and Q2, plus subject-specialist review of each question scene.

**L15. A server-checked block for own-skill lessons**
- **What it needs:** a check source whose key is held on the server and whose content a human has approved. None exists yet:
  - the generators have no check task (`packages/lesson-shell/src/teaching/domains/types.ts:31-42` has only `attach` and `resolveTopic`);
  - no approved studio-check items exist;
  - 18,609 of the 18,810 items in `packages/item-bank/data/assessment-bank-v3/*.json` have no `answerKey` (201 do; a read-only count over the 17 files), and v3 is `pending_review` to the importer (`docs/curriculum/k12-3/README.md:48-51`).
- **Changes:** bind approved items to the bound skill. The lesson keeps `practice_only` evidence until the owner answers D9.
- **Size:** large. **Depends on:** L13.
- **Waits for:** Q3, Q4, owner D9, and authored, approved items.

**L16. Default flips**
- **Changes:** environment defaults for L1's label, L8, L9, L12 and L13, `AIVO_STUDIO_LED_GRADED_BLOCK` as the owner answers Q1, and `AIVO_EVIDENCE_SKILL_TIE=enforce`. Staging first; production after the reviews in section 5.
- **Existing tests that change, and why:** the pins in `enterprise-flags.test.ts:122-130` change because the defaults change; any lane test written as "flag off by default" changes for the same reason. Each change is named in its pull request.
- **Staging proof:** the L7 journeys pass with no tenant override.
- **Waits for:** Q1 to Q5 and section 5.

## 4. Owner questions

**Answered by the owner on 2026-11-15 at about 21:25 UTC, all through the question dialog.**

| Question | Answer |
|---|---|
| Q1 graded work kept | (c): keep every graded step after the studio now (`gradedBlock: "all"`), and later draw the block inside the studio (L14). The build default is therefore `all`, not `one_check` |
| Q2 presentation | (a): plain question cards, no tutor-speech card, check-in removed, "Ask {tutor}" kept |
| Q3 unreviewed generated content | (a): staging and opted-in tenants only until a human review is recorded and the L6 gate opens |
| Q4 skill with no authored lesson | (a): a studio lesson for that skill, practice-only and "Not scored" |
| Q5 what may stay outside the studio | (a): accept both groups for now, each counted with a recorded reason |
| Q6 teaching programs | (a): keep the flag off and record those lessons as `teaching_program` |
| Build scope | "L1 to L13": everything that can be built now, the learner-visible lanes behind switches that default to off |

Where the text below or in sections 1 to 3 says the default graded block is `one_check`, read `all`: the owner's answer to Q1 replaces the lead's default. `one_check` stays a pinned variant of the setting.

The questions as they were asked:

The owner's three instructions settle D1 (at least option (b)), D6 (kindergarten is in scope) and the scope of D7. These remain.

**Q1. How much server-graded work does a studio-led lesson keep?** (D3, D9, and the lead's default.) Blocks production of L8, and L14.

| Shape, over the 59 authored lessons (55 scored) | Steps | Graded steps | Graded excluding speak and move | Lessons with 4 or more, which can fade a scaffold |
|---|---|---|---|---|
| Today | 504 | 232 | 214 | 26 |
| (a) Keep every post-studio graded step (`all`) | 358 | 157 | 143 | 13 |
| (b) The first post-studio check plus any graded exit (`one_check`, the lead's default and the build default) | 276 | 81 | 79 | 0 |

Counts: `final/layout.mjs` for today and (a); `final2/onecheck.mjs` for (b), which matches the checker's `check/b.mjs` (81 and 79 over the 55 scored lessons). Both variants are built and pinned in L2 and L8, so the answer is a setting.

Fading needs at least 4 independent items in a session (`packages/pedagogy/src/adaptive/progression-policy.ts:94`; `services/learning-svc/src/services/scaffold-fading.ts:112-116`). One supported session raises a rung whatever its count (`:106-111`). So under (b), scaffolds only ever rise.

- Options:
  - (a) keep the block;
  - (b) one check, the lead's default;
  - (c) (a) now, and later draw the block inside the studio (L14);
  - (d) (b) and lower the fading floor.
- **Default until answered:** (b), the lead's. **Recommended:** (c), because (b) stops every scaffold from fading.

**Q2. Presentation of the non-studio steps** (D2). Blocks production of L9, and L14.
- Options:
  - (a) no tutor-speech card on any step of a studio-led lesson, plain question cards for graded steps, check-in removed, "Ask {tutor}" kept as secondary help;
  - (b) (a) and remove the drawer;
  - (c) keep tutor prompt cards on the graded steps.
- **Recommended:** (a).

**Q3. Serving generated, unreviewed studio content as teaching** (D5), for own-skill lessons and kindergarten. Blocks production of L12 and L13, and L15.
- Options:
  - (a) staging and opted-in tenants only, until a per-tutor or per-kind review is recorded and the L6 gate opens;
  - (b) production now, labelled practice;
  - (c) not served.
- **Recommended:** (a).

**Q4. What does a learner get for a skill with no authored lesson?** (D4.) Blocks L13 production and L15.
- Options:
  - (a) a studio lesson for that skill, practice-only and "Not scored", in place of today's band pick and refusal;
  - (b) the band pick of another skill (graded, but it teaches a different skill), with a studio lesson only where nothing is served;
  - (c) as today.
- **Recommended:** (a).

**Q5. What may stay outside the studio while "every lesson" is being met?** Blocks L16, and production of L12.
- Two groups fall short of D1(b) after L8 to L13 ship:
  - Practice not carried by the studio. Grades 1 and up: server-graded Practice and Show steps stay plain cards after the studio until L14. Kindergarten: Together, Check, Your turn, New place and Show me stay K tap cards; the studio carries Learn and reteach only. No K counterpart of L14 is designed here.
  - Learners and lessons with no studio: no studio attached, an old client, a non-English served language (captions are English only), pre-symbolic learners (grade 1 and up keep `PreSymbolicLesson`, K keeps the facilitator screen), K read-aloud-suppressed decoding and phonics skills, K `NON_VERBAL` until the SLP review, and K skills where the generator or L12's guard refuses.
- Each keeps today's teaching, with a recorded reason (L2, L4, L12) counted on the diagnostics read; `NON_VERBAL` has its own switch.
- Options:
  - (a) accept both groups for now, counted, and close them with L14, a K hosted-check lane and localized captions;
  - (b) as (a), but do not flip production defaults (L16) until the first group is closed;
  - (c) serve English studios to every locale and refuse lessons that cannot be studio-led.
- **Recommended:** (a).

**Q6. Teaching programs** (D8). Blocks no lane.
- Options:
  - (a) keep `AIVO_FEATURE_TEACHING_PROGRAMS` off and record those lessons as `teaching_program`;
  - (b) merge their phase order into studios;
  - (c) retire the path.
- **Recommended:** (a) for now.

## 5. Human reviews an engineer cannot supply

| Review | Who | Lanes that wait for it (production only; staging can ship without it) |
|---|---|---|
| The 59 restructured lessons under both graded-block variants: removed steps, and a rewrite of the kept prompts still written as tutor speech (more than 20 lessons, e.g. "Your turn to build one") | certified teacher or curriculum specialist | L8, L9, L16 |
| Echo lessons: the guided speak steps are dropped; K studios for `LOW_VERBAL` and `NON_VERBAL` learners | speech-language pathologist (`docs/teaching-first/echo.md:99,115`) | L8 (Echo), L12 |
| Each K studio kind's fit for kindergarten (for example, Nova `pattern` counting by tens for K.CC.A.1), recorded as `k_studio_kind` | early-childhood educator, special-education specialist | L12 |
| The K facilitator and adult workflow with a studio on Learn | early-childhood educator | L12 |
| Generated segments and topic-map bindings per tutor, recorded as `studio_lesson_content` | subject specialist per tutor: Vigor PE, health and safety (`vigor.md:251-258`); Cadence (`cadence.md:119`); Chrono (`chrono.md:181-184`); Compass (`compass.md:124`) | L12, L13 |
| Rewatching the studio as a reteach | educator | L10 |
| Question scenes inside the studio; items for own-skill checks | subject specialist; four-eyes approval (`services/learning-svc/src/routes/domain-items.ts:380`) | L14, L15 |
| New learner strings in 9 non-English locales | translator | L9, L12 |
| Visual and assistive-technology sign-off, including tap-to-hear captions and watch controls | accessibility reviewer | L5 (before L12), L9, L12 |
| Health and SEL content before `AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL` (Harmony, Vigor) | health and SEL specialist | L13 for those tutors |

Recording any of these is human-only (`services/learning-svc/src/routes/content-reviews.ts:6-12`).

## 6. What the design leaves out, corrections made, and what could not be determined

**Left out.**
- Teaching programs (Q6).
- Homework frames, which have no teach step (`packages/lesson-shell/src/templates/homework.ts`).
- Pre-symbolic learners. A gated exception on both platforms, counted and put to the owner in Q5: grade 1 and up keeps `PreSymbolicLesson` (`LessonShellClient.tsx:871-900`; `TutorStage.tsx:607-611`), and K keeps the facilitator screen.
- Moving the K Together to Show me steps into the studio. That needs a K counterpart of L14's server-scored hosting, not designed here (Q5).
- Rewriting kept prompts out of tutor speech. That is educator-authored copy (section 5), not an engineering lane.
- Studio entry at the reteach stage. L10 remounts from the start.
- A native `graphSkillId` entry. It is an existing gap, not new.
- Grade cells that L13 cannot reach: skills with no topic-map row (248) or refused by the generator (27), per the gap report section 2.5.

**Corrections to the three designs, each re-checked against the code.**
- **The K key test.** Both K designs said the K steps could carry the studio with `KEY_RE` unchanged. That is false for 77 of 359 segments (`kkey.mjs`). L12 now serves the projection from a separate route.
- **Scaffold fading.** The structure design's one-check shape ends fading, which it did not say; its count of 85 was also wrong (81, `final2/onecheck.mjs`). L2 and L8 build both variants, default to the lead's, and Q1 puts the choice to the owner.
- **Coverage's own-skill lessons.** The coverage design served them with `evidenceRole: "graph"` while labelling them "not counted". A graph role does emit graph evidence (`packages/lesson-shell/src/types.ts:1795-1808`). L13 uses `practice_only`.
- **Narrowing the studio key exemption.** The evidence design's narrowing would fail on served content. L14 keeps the exemption as it is.
- **Dependencies.** tutor-svc depends on 23 `@aivo` packages at runtime plus one in development, not one; only `@aivo/lesson-shell` is missing.
- **`SHELL_EVENT_TYPES`** starts at `types.ts:1488`; the teaching members are `:1561-1573`.
- **Empty-grade practice.** There are 12 empty-grade practice lessons, spread over 7 tutor and grade-group cells; Cadence grade 8 is one of the rotation's single-grade cells.
- **Four-eyes approval** is enforced at `services/learning-svc/src/routes/domain-items.ts:380`.
- **Checker corrections (this revision).** `applyReplacementSteps` is in `useLessonSession.ts:650`, not `types.ts`; the journey pins are at the lines now in L7; the native prompt card is `TutorStage.tsx:1022-1031`; `TEACHING_PRACTICE_KEY` is at `:240`; the studio renderers are 67 web and 68 native files, not 28 shells; the bank v3 count comes from the data files, not the README; the K answer guard did not catch number words or beats (L12 adds one); L1 no longer keys on `practice_only` and its label defaults off; L4 restores in authored order and names the event-list test it changes; L5 drops the key-name ban that served beats fail; L10 stores the reteach segment text for resume.
- **K scoring.** Not every K non-narration step is machine-scored: draw is adult-reviewed and voice is unsupported (`k-lesson-steps.ts:317-321`). The no-mastery rule is at `kLessons.ts:19-23`.

**Could not determine.**
- How brain-svc weighs a fold with 1 to 5 items (Python, not read).
- Whether the reading-demand re-measure (L8) ever flips a lesson.
- Which studio renderers read task fields during the model stage (L5 audits this first).
- How the K planner chooses between the hand-authored K packs and the 16 lesson packs, so how many K sessions L12 reaches.
- How K content resolves the learner's language (L12 serves English-profile learners only until this is found).
- How many K skills L12's answer guard refuses, and whether the generator offers another kind when one is refused.
- Whether tutor-svc can read a tenant override for the K switches; I found only `resolveEnterpriseFlags`.
- Which template today's unbound band pick returns for a grade-4 Nova objective with no authored lesson.
- How tutor-svc's build and lockfile take the new dependency, since I could not run an install.
- Whether `api_drift` in `scripts/check-mobile-parity-strict.mjs` scans K components or only page and screen pairs.
- The contents of the two migration tests named in L6.
- Staging's deployed commit, flags and tenant overrides.
- Whether lessons generated in LLM modes mount studios.
