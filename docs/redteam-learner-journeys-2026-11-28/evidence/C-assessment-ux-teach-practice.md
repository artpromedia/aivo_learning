# Red team C: learner assessments and teach-then-practice (UX/UI)

Repository: `AIVO-LEARNING-ENTERPRISE-READY`, head `32cfd1e7`. All paths are repository-relative. No repository files were changed.

Method: code reading of web, mobile, services and packages; Playwright screenshots of the design handoff HTML; one static reconstruction of the shipped baseline item screen (class names copied verbatim from the component, real design tokens loaded, sample item text invented). The platform was not booted. Design documents were treated as intent, not as evidence of shipped behaviour.

Screenshots (all in this folder):

- `design-BaselineAssessment-1280.png`, `design-BaselineAssessment-390.png`: the design handoff for the child baseline (`design_handoff_aivo_lms/designs/BaselineAssessment.dc.html`).
- `design-AivoLearnerStage-1280.png`: the learner stage design (`design_handoff_learner_stage/designs/AivoLearnerStage.dc.html`).
- `recon-baseline-item-1280.png`, `recon-baseline-item-390.png`: reconstruction of the shipped item screen (`AdaptiveBaselineRunner.tsx` item phase, learner context). Web fonts were blocked, so headings fall back to a serif face; layout, sizes and colours are from the real classes and `packages/design-tokens/src/generated/tokens.css`.

## Verdict: journey 1, learner assessments (discovery / baseline)

| Area | Verdict | Short reason |
| --- | --- | --- |
| Which player learners actually get | Plain text quiz | Web defaults to the legacy server-authoritative runner; the richer Discovery Studio player is opt-in on web and forced off by the server wherever canonical brain writes are on (staging) |
| Feels like a game vs a test | Test-like | White card, text prompt, 2 to 4 text-only choice tiles, confirm button. No world, no character in the scene, no illustrations, no progress path |
| Session length and pacing | Partial | Breaks every 5 answers and on demand (web). Run is 6 to 20 items by default and can reach 36; the learner never learns how many are left |
| Progress feedback | Weak | "3 done" counter plus a four-area chip strip |
| Age adaptation (K-2 vs 6-8 vs 9-12) | Missing in shipped runner | Same layout, copy and defaults for every grade |
| Read-aloud | Partial | Prompt only, browser TTS, off unless the child taps a small grey header button. Choices are never read |
| Response modes | Tap / keyboard only in practice | Voice, AAC, switch and helper are selectable labels; nothing changes in the item |
| Encouragement without correctness | Yes | Neutral toast ("Got it, thank you"), no red/green, no score |
| Recovery from mistakes | Partial | Skip is always offered on web, but two skips in a row end the whole run, and "Can't access this item" counts as a skip |
| Accessibility | Partial | Big targets and focus rings; no large-text, switch scanning, AAC board or OS reduced-motion handling |
| Spanish / i18n | Partial | Core copy is translated; about 15 strings in the item screen are hard-coded English; the studio player is all English; placement language is ignored |
| Empty / error / offline | Weak for learners | A dropped connection mid-run lands on "We couldn't start the baseline" with only a "Back to my tutors" button; the retry modal exists for school staff only |
| Match to design handoff | Large drift | See A2 and the screenshots |
| Mobile parity | Drift | Single-tap commit, no skip, different break cadence |

## Verdict: journey 2, teach, then guided practice, then independent practice

| Requirement | Verdict | Short reason |
| --- | --- | --- |
| Explicit teach phase before practice | Yes for production authored lessons, by test not by schema | Template store tests require all six stages in order; `lessonSchema` itself does not require a teach step |
| I do / we do / you do enforced | Labels only, in most lessons | `guided` renders and scores exactly like `mcq`; a real model, then guided, then fresh cycle exists only where a teaching segment attaches |
| After a wrong answer | Good in the lesson shell | Wrong 1: hint; wrong 2: solve together with the answer shown; failed check: one reteach then re-check. K and Studio behave differently |
| Scaffolds fade with success | Across sessions only | Persisted scaffold rung changes what the next lesson composes; nothing fades inside a lesson |
| Mastery check and end summary | Yes in the lesson shell | `isCheck` steps in the show stage; completion overlay shows independent vs supported |
| Learner can skip teaching | Cannot jump; can tap through | Server rejects out-of-order answers; a teach card is one tap |
| Authored production lessons follow the structure | Mostly | 48 of 50 learn-stage steps are `teach`; the 2 homework templates put a quiz question in the learn stage |
| One renderer with one set of rules | No | Lesson shell, kindergarten stage, Studio sequence and homework still have separate hosts and separate feedback models |

## Findings: journey 1

### A1. P0. Young pre-readers cannot hear the answer choices

- Evidence: `apps/web/src/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner.tsx:475` speaks only the text passed in; every call site passes `item.prompt` (header button and auto-read after each answer). Choices are rendered as text only (`:2038` onward, `{c.label}`). `RenderChoice` has only `id` and `label` (`apps/web/src/lib/api/baseline-new.ts:30-33`), so the server cannot send a picture or audio for a choice. Read-aloud defaults to `"onRequest"` (`:342`), and the "Read to me" control is a `text-sm text-muted` button among five header buttons (`:1890-1925`). Mobile has the same gap: `apps/mobile/src/screens/Baseline.tsx:779` speaks the prompt only, choices are text (`:793-805`).
- Contrast: the kindergarten lesson step already gives every choice its own "hear" button (`apps/web/src/components/learner/kindergarten/KLessonStep.tsx:284`).
- Learner impact: a kindergartner or first grader who cannot yet read hears the question but has to guess which tile says what. The result measures reading, not the skill, and the child experiences it as a test they cannot do.
- Fix: speak prompt plus each choice ("A: 6. B: 8 ..."), add a speaker icon to each tile, default read-aloud to `always` for grade 2 and below (the server knows `gradeBand`), and extend `RenderChoice` with optional `image` / `audio` so K-2 items can be picture choices. Keep the existing `readAloudSuppressed` rule for letter-sound items.

### A2. P1. The shipped assessment is a plain text quiz; the richer player and the design are not what learners see

- Evidence:
  - Web default path: `AdaptiveBaselineRunner.tsx:2222-2227` renders `LegacyAdaptiveBaselineRunner` unless `?discoveryMode=studio` or `NEXT_PUBLIC_AIVO_DISCOVERY_PLAYER_ENABLED === "true"`. That variable is not set anywhere under `infra/`.
  - Server: `services/assessment-svc/src/routes/discovery-player.ts:55-60` returns `{status:"legacy"}` for every K-12 learner when `AIVO_BRAIN_CANONICAL_WRITES` is true, which `infra/helm/aivo-service/values-staging.yaml:93` sets. Mobile follows this server state (`apps/mobile/src/discovery/Player.tsx:467-468`), so in staging both clients show the legacy runner. In an environment without that variable, mobile would show the studio player while web still shows the legacy runner.
  - Item screen: `STAGE = SHELL` plain light background (`:172`), white card, text prompt, 2-column text tiles, "That's my answer" confirm button. See `recon-baseline-item-1280.png`.
  - Design: `design-BaselineAssessment-1280.png` shows a named world ("The Reading Forest"), a large cloud character beside the question, progress dots, icon tiles per choice and a highlighted key word. None of these is in the runner. Code comments cite `Baseline Warm-up.dc.html` and `AivoBaselineStage` as the design source; neither file exists in the repository.
- Learner impact: the first thing a new child does on the platform looks and feels like a worksheet on a screen. Nothing signals play, story or reward for effort.
- Fix: keep the server-authoritative runner (it is the safe path) but re-skin its item phase with `packages/stage-ui` (`TutorCharacter`, `StagePlayfulCard`, `ProgressPath` without XP, `StageBreakCloud`) and picture/icon choice tiles. See "Design improvements" 1 to 6.

### A3. P1. The learner never knows how long it will take; runs can be long

- Evidence: `packages/adaptive-baseline/src/index.ts:218-219` (`MIN_ITEMS = 6`, `MAX_ITEMS = 20`), `:230` (`ABSOLUTE_ITEM_CAP = 36`); `services/assessment-svc/src/services/adaptive-baseline-runner.ts:72,116` widens the budget to `floors + 8`, capped at 36, when the bank covers several subjects. The only counter is `t("done", { count })` = "3 done" (`AdaptiveBaselineRunner.tsx:1915-1917`). The respond payload has no remaining-items field.
- Learner impact: an open-ended run of up to 36 text questions with no end in sight is the classic source of fatigue and disengagement, especially for K-2 and for learners with attention needs.
- Fix: server returns a coarse `remaining` band per section (for example "a few more", or dots per section from the four-area blueprint caps in `services/assessment-svc/src/services/discovery-coverage-blueprint.ts:66-70`); client shows dots or a path, and "about N minutes left" for grades 6 and up.

### A4. P1. Engineering provenance text is shown to children on every item

- Evidence: `AdaptiveBaselineRunner.tsx:1958-1966` renders `provenanceChip(item)` in monospace in the item card. `apps/web/src/lib/api/baseline-new.ts:144-164` produces strings such as `reviewed_bank · frozen item 4` and `llm_preferred · presentation individualized · verified vs blueprint`. Not gated by context or role.
- Learner impact: confusing jargon on a child's screen, English only, and it reads as "you are being tested by a machine". See `recon-baseline-item-1280.png`.
- Fix: render the chip only when infrastructure diagnostics are allowed (the lesson shell already has `canSeeInfrastructureDiagnostics`). Keep the friendly area chip.

### A5. P1. "Can't access this item" is recorded as a normal skip, and two skips end the whole run without warning

- Evidence: `AdaptiveBaselineRunner.tsx:2094` calls the same `skip()` as "Skip this one", only with a different toast; `skipAdaptiveBaselineItem` sends `skipped: true` and never `accessBarrier` (`baseline-new.ts:597-631`), although the server accepts `accessBarrier` and treats it as transparent to the skip streak (`services/assessment-svc/src/routes/baseline-run.ts:1814-1828`). `SKIP_STREAK_STOP = 2` (`packages/adaptive-baseline/src/index.ts:637`) ends the run. The learner gets only "No problem, we'll move on" before the run stops.
- Learner impact: an AAC or switch user who hits two inaccessible items in a row is told "That's plenty, thank you" and their discovery ends at the current level. A child who taps Skip twice out of curiosity also ends the run.
- Fix: send `accessBarrier: { kind: "cannot_access", responseMode }` from that button (the studio player already does this with `reason: "access_barrier"`, `apps/web/src/components/discovery/player/DiscoveryLearner.tsx:733-737`). After the first skip, tell the learner in plain words that another skip will finish this part for now and offer "Try a different one" or "Take a break" instead.

### A6. P1. Voice, AAC, switch and helper modes are labels that change nothing in the item

- Evidence: the access check offers six modes (`AdaptiveBaselineRunner.tsx:175-182`). Choosing Voice calls `getUserMedia` (`:376-377`) and asks for the microphone, but answers are always taps and are reported as `actualResponseMode: "touch"` (`:779`). The item then says "Voice not working or quiet? Use touch or keyboard instead" (`:1979`). `switch` is sent as `keyboard` (`:574-576`) with no scanning. There is no AAC board in the runner, although `packages/learner-ui` ships `AacQuickBar` and `scanTarget`. `BaselineAccessContextWire.sensory` carries only `reducedMotion` and `reducedAudio` (`baseline-new.ts:172-182`), so large text and switch scanning from the learner's approved supports never reach the baseline. Mobile is more honest: it shows `speechCaptureUnavailable` (`apps/mobile/src/screens/Baseline.tsx:786-791`).
- Learner impact: a learner told they can answer by voice gets a microphone permission prompt and then cannot use their voice. Switch and AAC users get no support beyond keyboard focus, in the assessment that sets their starting level.
- Fix: until capture exists, do not request the microphone and relabel the option ("Say it, a helper taps"). Pass `largeText` and `switchScan` in the access context and reuse `learner-ui` `scanTarget` and `AacQuickBar` in the item phase.

### A7. P1. Mobile baseline drifts from web: one-tap commit, no skip, different breaks

- Evidence: `apps/mobile/src/screens/Baseline.tsx:796` `onPress={() => pick(c.id)}` submits on the first tap; no confirm step. No "Skip this one" or "Can't access" control exists in the file. Breaks are offered only when the server sends `offerBreak` (`:449`) and the "Take a break" button only renders when a discovery bundle is present (`:807-811`). `BASELINE_BREAK_EVERY` is not imported by either client; its doc comment cites paths that do not exist (`packages/adaptive-baseline/src/index.ts:233-243`, `apps/web-v2`, `apps/mobile/app/(learner)/baseline/run.tsx`).
- Learner impact: on a phone or tablet a slip of the finger is a committed answer, a child who does not know cannot say so, and a long run may never offer a pause.
- Fix: mirror web: select then confirm (or a 2-second undo for K-2), skip and access-barrier buttons, import `BASELINE_BREAK_EVERY`, always show "Take a break".

### A8. P1. A dropped connection mid-run is a dead end for the learner

- Evidence: on answer, skip or start failure in learner or parent context, the runner sets `phase = "error"` (`AdaptiveBaselineRunner.tsx:847,885,672`). That card says `startErrorTitle` "We couldn't start the baseline" with one button home (`:1546-1556`). The retry modal that keeps the chosen answer (`connectionLostModal`, `:961`) is built only when `isSchoolProctor` (`handleSchoolProctorWriteFailure` returns false otherwise, `:543`).
- Learner impact: a wifi blip on question 12 tells the child the test "couldn't start", drops their selected answer and sends them home. The session resumes later, but nothing says so.
- Fix: use the same held-answer retry modal for every context, with learner copy ("We lost the internet for a moment. Your answer is still picked. Try again"). Use a mid-run error title, not the start one.

### A9. P1. Spanish and other locales: hard-coded English and ignored placement language

- Evidence:
  - Hard-coded English in the shipped runner: `AdaptiveBaselineRunner.tsx:927,1892` "Discovery"; `:1388,1979` voice fallback lines; `:1432` "Choose a look (or keep it plain)"; `:200-204` theme names; `:1779-1785` saved-supports banner; `:1804` "Theme:"; `:1860,1910` "Take a break"; `:2008` letter-sound note; `:2027-2030` support labels; `:2094,2097` "Can't access this item" and its toast; `:2221` no-learner message; `"Staff"` default `:250`. Also `apps/web/src/app/learner/(app)/baseline/page.tsx` "My discovery readiness".
  - The studio player is English only: `apps/web/src/components/discovery/player/DiscoveryLearner.tsx:34-44,350-740` (43 literal sentences).
  - Placement language: the start response carries `placementLanguage` (`services/assessment-svc/src/routes/baseline-run.ts:1749`), which can be English for a subject when no reviewed Spanish variant exists (`:1229-1246`). Neither runner reads it. Browser TTS is created without `lang` (`AdaptiveBaselineRunner.tsx:475`).
- Learner impact: a Spanish-speaking child sees Spanish buttons around English questions with no explanation, and read-aloud may voice English text with a Spanish voice.
- Fix: move the strings into `assessmentEcosystem.baseline.*` in `apps/web/messages/{en,es}.json`; set `utterance.lang` from the item's measured language; show a learner-safe line when a part is in English ("This part is in English today").

### A10. P1. Phone layout pushes the answer button below the fold

- Evidence: `recon-baseline-item-390.png`. The header's five buttons wrap into four rows (about 200 px). Each choice is `min-h-[110px]` in a single column on phones (`:2037-2062`, `grid-cols-1 sm:grid-cols-2`). With four choices, "That's my answer" and Skip sit below the first screen.
- Learner impact: the child picks an answer and then has to discover that they must scroll to confirm it.
- Fix: move secondary header actions into one "More" menu, keep "Read to me" and "Break" as icon buttons, add a sticky bottom action bar for confirm and skip, and use a 2-column grid for short labels on phones.

### A11. P2. No age adaptation in the shipped runner

- Evidence: the runner never reads grade or band; layout, copy, defaults and chrome are identical from K to 12 (`grep grade` finds only error handling). The studio player does adapt copy by band (`young/middle/older`, `DiscoveryLearner.tsx:351-371`, band from `discovery-player.ts:61`) but is English only and off (A2).
- Learner impact: a 5-year-old and a 16-year-old get the same screen. The young child gets too much text and chrome; the teenager gets a childish cloud mascot with no time estimate.
- Fix: see "Design improvements" item 5.

### A12. P2. The theme picker only tints the background

- Evidence: `DISCOVERY_THEMES` (`AdaptiveBaselineRunner.tsx:197-205`) map Space/Nature/Sports/Art to `bg-indigo-50/70`, `bg-emerald-50/70` and similar.
- Learner impact: a child who picks "Space" sees a faint lavender wash and nothing else, which teaches them the choices are fake.
- Fix: either drop the picker or map each theme to real world art from the learner stage theme packs (Space/Ocean/Dinos in `design_handoff_learner_stage/designs/AivoLearnerStage.dc.html`), with reduced motion respected.

### A13. P2. Visual design drifts from tokens; selected state is faint

- Evidence: raw Tailwind palette classes (`violet-50`, `amber-50`, `slate-200`, `indigo-50`) throughout the item screen, and hex colours in `apps/web/src/app/onboarding/baseline-adaptive/DiscoveryProgress.tsx` (`bg-[#DCFCE7] text-[#166534]`). A selected tile is `border-action bg-surface` (`#F8FAFC` on white), with no icon (`recon-baseline-item-1280.png`, tile "8").
- Learner impact: low-vision learners may not see which answer is picked; the screen does not look like the rest of the learner app.
- Fix: use semantic tokens; selected tile gets a 3 px action border, tinted fill and a check icon.

### A14. P2. Copy mismatches and adult jargon

- Evidence: learner intro promises '"Not sure yet" is always a fine answer' but the button says "Skip this one" (`apps/web/messages/en.json`, `assessmentEcosystem.baseline.learner.introBody` vs `skipThisOne`). Parent intro says questions adapt "from the Brain service". The mid-run error says "baseline".
- Fix: rename the button "Not sure yet", drop service names and "baseline" from family and learner copy.

### A15. P2. The design handoff itself is not ready for phones and conflicts with product rules

- Evidence: `design-BaselineAssessment-390.png`: choice tiles overflow off the right edge at 390 px. The design shows "12 Stars", while the runner's rule is no XP or reward during discovery (`AdaptiveBaselineRunner.tsx:166-171` comment, item phase comment `:1766`).
- Fix: product decision on effort-based rewards in discovery; a responsive revision of the design before it is implemented.

## Findings: journey 2

### B1. P1. Teach-first is guaranteed by tests on the template store, not by the lesson schema

- Evidence: `packages/lesson-shell/src/types.ts:588-600` (`lessonSchema.superRefine`) requires only: first step `welcome` or `intake`, at least one `reflect`-stage step, at least one scored step. No rule requires a `learn` stage, a `teach` step, a `guided` stage, or stage order. Order and presence are checked in tests: `packages/lesson-shell/tests/templates.test.ts:36-50` ("every template covers all six stages in roadmap order"), plus `all-tutors-acceptance.test.ts:83` and the phase-5 workbench tests. `docs/lesson-script-schema.md:84-98` documents this split correctly.
- Production today: `AIVO_LESSON_SCRIPT_MODE: "authored_only"` (`infra/helm/aivo-service/values-production-learning-svc.yaml:42`), so served lessons come from the tested template store. Across `packages/lesson-shell/src/templates/*.ts`, 48 learn-stage steps are `teach` and 2 are `mcq` (B3).
- Learner impact: none today for templates. Any lesson that enters through another path (generated lessons when enabled, imported or content-pack lessons, a new template added without the test) can skip straight to practice and still validate.
- Fix: move the rule into `lessonSchema`: stages non-decreasing, at least one `learn`-stage step whose kind is `teach` (or a teaching segment) before the first `practice`/`show` scored step, at least one `guided` step before the first `practice` step. Homework scripts can carry an explicit, typed exemption.

### B2. P1. "We do" is mostly a label: guided steps look and score like independent ones

- Evidence: `apps/web/src/components/learner/lesson-shell/StepActivity.tsx:383-397` renders `mcq`, `guided` and `exit` through the same `ChoiceGrid`; `packages/lesson-shell/src/score.ts:236-240` scores them the same way. No UI reads `stage === "guided"` outside the teaching studios. The real model-then-guided-then-fresh cycle exists in `apps/web/src/components/learner/lesson-shell/teaching/TeachingStudio.tsx:331-349` (and the Math, Vigor and Pixel studios) when a teaching segment attaches (`packages/lesson-shell/src/compose.ts` via `attachTeachingSegmentsWithOutcome`). On the evidence side, guided-stage answers are already treated as not mastery-eligible (`packages/lesson-shell/src/teaching/evidence.ts:39,60`).
- Learner impact: in lessons without an attached teaching segment, the "together" step is a plain multiple-choice question with the same hint ladder as practice. The learner does not see a partly worked problem, a shared first step, or an up-front hint.
- Fix: give `guided` steps a distinct presentation in `StepActivity`: show the tutor's first move filled in, open hint 1 by default, label "Let's do this one together", and keep the evidence rule as is. Track how many served lessons actually attach a teaching segment, and surface that rate.

### B3. P1. Homework lessons put a quiz in the "learn" stage

- Evidence: `packages/lesson-shell/src/templates/homework.ts:44` `id: "hw2", stage: "learn", kind: "mcq"` (and `:119` for the second template). The stage-order test passes because the label is present.
- Learner impact: in homework mode the learner is asked a question before anything is taught or modelled.
- Fix: replace with a short `teach` step (restate the task and show one worked example of the method), or make homework an explicit, documented exception in the schema rule from B1.

### B4. P1. Four lesson hosts with four different teach and feedback models

- Evidence: web `apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx` chooses `KStageClient` (K band, plain launch) or `LearnerStageHost` / `LessonShellClient`; `apps/web/src/app/learner/(app)/studio/[occurrenceId]/page.tsx` mounts `StudioSequenceClient`; homework screens are separate. Mobile mirrors this (`apps/mobile/src/screens/TutorStage.tsx:1823` `KStageNative`, `StudioSequence.tsx`, `HomeworkSession.tsx`). The unifying `LearningStudioHost` is behind `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`, set only in `infra/k8s/web/overlays/staging/kustomization.yaml:95`, and on mobile only in the `preview` build (`apps/mobile/eas.json:33`).
  - Lesson shell: six stages; wrong 1 auto-reveals hint 1, wrong 2 opens "solve together" with the answer shown at quarter credit (`score.ts` header); a failed `isCheck` gets one reteach and a re-check (`packages/lesson-shell/src/reteach.ts:19-26`).
  - Kindergarten: phases come from the content pack (`instruction`, `guided_practice`, `independent_practice`, `formative_check`, `reteach`), ordered by plan segments with no instruction-first check (`services/tutor-svc/src/lib/k-lesson-steps.ts:337-361`). A miss routes once to the skill's reteach step and then resumes after the missed step; the child never retries the missed item (`:476-512`).
  - Studio: the step contract has `goal`, `stimulus`, `tool`, one `hint`, `feedback`, `transfer` (`services/learning-svc/src/services/generated-studio-v1/src/core/types.ts:36-62`). There is no teach or worked-example phase. Under `authored_only` the Studio has nothing to serve (`services/learning-svc/src/services/lesson-studio-generation.ts:346-349`).
  - One gate from the prior audit is now aligned: the lesson shell refuses generation when the IEP is unavailable (`services/learning-svc/src/routes/lesson-shell.ts:3612-3617`), like the Studio.
- Learner impact: the same child gets a hint ladder in one tutor, a single reteach card in kindergarten, and one hint in a Studio task. "Teach first" holds only in the lesson shell.
- Fix: as in prior prompt WS5, plus a shared pedagogy contract: every host must render a teach beat before the first scored step, a guided beat, and the same miss ladder (hint, show-me, reteach, fresh item).

### B5. P2. Teaching can be tapped through without engagement

- Evidence: when chunking is off, all chunks render at once and the "Got it" CTA is available immediately (`apps/web/src/components/learner/lesson-shell/TeachPanel.tsx:52-53,139`). The server blocks skipping ahead (`services/learning-svc/src/routes/lesson-shell.ts:6686-6690`, `step_out_of_order`) but accepts the teach acknowledgement at once.
- Learner impact: a learner who taps through lands on the guided step without the idea. The hint ladder then carries them.
- Fix: when a guided step is missed twice, offer "See the idea again" that replays the preceding teach chunk or worked model, rather than only another hint. For K-2, auto-read the teach card.

### B6. P2. Adaptation inside a lesson is reactive and only downward

- Evidence: `decideAdaptiveAction` runs on learner requests (another way, explain again, `/adapt`) (`lesson-shell.ts:7911,8134`), and reteach runs after a failed check. Scaffold fading happens between sessions (`services/learning-svc/src/services/scaffold-fading.ts`, fade ratio 0.8 in `packages/pedagogy/src/adaptive/progression-policy.ts:92`) and changes composition at the next lesson start (`packages/lesson-shell/src/compose.ts:73-118`).
- Learner impact: a learner who gets the guided and first practice steps right on the first try still works through every remaining practice step; no challenge item is offered mid-lesson.
- Fix: after two first-try correct practice answers with no hints, let the runtime offer the authored challenge step (already in templates) or move to the check.

### B7. P2. Summary copy for adults is English-only in places

- Evidence: `packages/lesson-shell/src/summary.ts:43-60` builds adult flags as English sentences ("Got 2 of 3 show-what-you-know checks right"); `packages/studio-slices/src/web/StudioRevision.tsx:97` "Hint used".
- Fix: emit codes and counts; translate at render time.

Positive notes (verified in code): server-side answer keys only; no red X or timers in the lesson shell; hint use and "shown" answers lower credit rather than block progress; reteach is recorded for adults; the completion overlay separates independent from supported work; kindergarten choices each have a "hear" button.

## Design improvements for assessments (prioritised, buildable)

1. **Read the whole item, not just the question** (fixes A1). `AdaptiveBaselineRunner.tsx` item phase and `apps/mobile/src/screens/Baseline.tsx`: add a speaker button to each choice tile (copy the `KLessonStep.tsx:284` pattern), add "Read all" that speaks prompt plus lettered choices, default `readAloud` to `always` when the server-reported grade band is K-2. Set `utterance.lang`.
2. **Picture and icon choices for young learners** (A1, A2). Extend `RenderChoice` in `apps/web/src/lib/api/baseline-new.ts:30` and the assessment-svc render projection with optional `icon` / `image` (alt required) / `audio`. Render as the design's icon tiles (`BaselineAssessment.dc.html`). Bank authors add them to K-2 items first.
3. **A visible, finite path** (A3). Server adds a coarse per-section `remaining` to start and respond. Client renders a dots or path strip (reuse `packages/stage-ui/src/ProgressPath.tsx` with the XP label removed) next to the existing four-area chips. At each section boundary (`offerBreak`), show a short non-evaluative "Part done" moment (character wave, sticker for effort, never for accuracy), honouring reduced motion.
4. **Put the character in the scene** (A2). Replace the 30 px header badge with `packages/stage-ui` `TutorCharacter` beside the prompt card, as in the design. The character speaks the prompt (ties to item 1) and reacts the same way to every answer (nod, "thanks"), so it never reveals correctness.
5. **Three age layouts driven by grade band** (A11). Add `band` to the runner from the start response: K-2 (auto read-aloud, 2 to 3 big picture tiles, one tap plus 2-second undo instead of the confirm button, mascot large, no text chrome); 3-5 (current layout, mascot, confirm); 6-12 (compact card, no mascot, "about N minutes left", keyboard shortcuts 1 to 4). Port the band copy from `DiscoveryLearner.tsx:351-371` into `en.json` / `es.json`.
6. **Phone-first item layout** (A10). Header: one "More" menu (theme, finish later, count), icon buttons for "Read to me" and "Break". Sticky bottom bar with "That's my answer" and "Not sure yet". Two-column grid for labels under about 12 characters.
7. **Honest skip and access controls** (A5, A14). Rename "Skip this one" to "Not sure yet". Wire "Can't access this item" to `accessBarrier`. After one skip, show "One more 'not sure' and we'll stop this part for now" with "Try another kind" and "Take a break". Mobile gets both controls (A7).
8. **Remove the provenance chip from learner and parent screens** (A4). Gate on the existing infrastructure-diagnostics flag.
9. **Learner-safe offline recovery** (A8). Reuse `connectionLostModal` for every context with learner copy and the held choice; keep answers idempotent with the existing `operationId`.
10. **Accessibility parity with lessons** (A6, A13). Pass `largeText` and `switchScan` from the access plan into the baseline; use `learner-ui` `scanTarget`, `AacQuickBar` and `useReducedMotion`; stronger selected state (thick border, fill, check icon). Stop requesting the microphone until speech capture exists; relabel Voice as "Say it, a helper taps".
11. **Real themes or none** (A12). Map Space / Nature / Sports / Art to world backgrounds and character costume from the learner stage theme packs, or remove the picker.
12. **Localisation sweep** (A9). Move every literal in `AdaptiveBaselineRunner.tsx` and `DiscoveryLearner.tsx` into the catalog; show a learner line when a part is measured in English.
13. **More response kinds, later and server-side**. The studio player already has order, highlight, group, number line, draw and text editors (`apps/web/src/components/discovery/player/ActivityEditor.tsx`). Do not flip its flag as is (English only, behind a server rule that forces legacy). Instead port one kind at a time (number line and order first) into the server-authoritative runner once the bank can score them.
14. **Design handoff follow-up** (A15). Ask design for a responsive version of `BaselineAssessment.dc.html` and a decision on stars (effort tokens or none) before implementation.
