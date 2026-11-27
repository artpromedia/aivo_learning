# Red-team review: Learning Studio coverage, functioning levels and participation

Branch reviewed: `release/completeness` at `cd3cc9061`. This includes commit `367984a6e`, which claims to implement workstreams WS1-WS9 from `docs/redteam-adaptive-lesson-generation-2026-11-27.md`. The review was static: the checkout has no installed dependencies, so no tests were run. Every headline claim below was re-checked against the code.

Questions reviewed: can the Learning Studio serve generated lessons in every subject and at every functioning level, and do learners do real work in it rather than tap through?

## 1. Verdict

No, on all three questions.

| Question | Status | Core reason |
| --- | --- | --- |
| Generated lessons in every subject | Not in production; generic where allowed | Generation is refused in production by flags and by a hard-coded check. Where allowed, every subject uses the same 7 generic tools, and six tutors silently fall back to a reading-evidence activity. |
| Every functioning level | Partial, near stub for NON_VERBAL and PRE_SYMBOLIC | The model is never told the functioning level. AAC is a text box. Web switch scanning does not reach Learning Studio tools. |
| Active participation | Mostly tapping | 65% of authored steps are "tap an option", 22% passive, 12% doing. 87% of keyed questions put the correct answer first, and nothing shuffles them. Most constructed work gets no verdict. |
| Commit `367984a6e` (unified studio, story/game, verifier) | Not reachable by learners | `LearningStudioHost` is mounted by no page. Story and game have no renderer. The accommodation verifier and envelope gate runner are called only from tests. |

## 2. Findings

### 2.1 Generation is blocked in production twice

- `AIVO_LESSON_SCRIPT_MODE: "authored_only"` is set in `infra/helm/aivo-service/values-production-learning-svc.yaml:42` and `infra/k8s/base/enterprise/feature-flags-configmap.yaml:113`. Under it, `studioServingRefusal` returns `authored_only_no_studio_equivalent` (`services/learning-svc/src/services/lesson-studio-generation.ts:189`).
- Separately, `lessonStudioCertification` (`:181-183`) returns `studio_prompt_not_certified` whenever the environment looks like production. It has no certification input, so no flag, scorecard or review can lift it.
- Learning Studio assignments come only from the service-only `POST .../internal/assignments` (`services/learning-svc/src/routes/lesson-studio.ts:337`). Nothing in the repo calls it except one integration test. Subject is free text from that caller.

### 2.2 Subject coverage

| Subject (tutor) | Subject-native tools | Automatic correctness check | Main gap |
| --- | --- | --- | --- |
| Math (nova) | Whole-number counters 0-100 only | Answer key from the host or the model | No fraction, negative, equation or graph input; math-recognizer is wired only to scratch-pad |
| Reading and writing (sage) | Short passage, 1-3 compose fields | None for writing (`adult_review_pending`, `lesson-studio-work.ts:368`) | No extended writing; readability check is English only |
| Science (spark) | Bar-chart multiple choice | None | Science activities refused as generated carriers (`packages/lesson-shell/src/generated-activity.ts:123`); science-solver not used |
| Social studies, geography (chrono, atlas) | Text sources | Multiple choice and order only | No maps or timelines |
| Coding (pixel) | None | None | No editor or runner; coding becomes order or multiple-choice tiles |
| Speech, world languages (echo, lingua) | Speak step with no expected utterance | None | speech-eval needs an expected utterance (`routes/lesson-shell.ts:6786`); language check knows only English and Spanish stopwords |
| Music (cadence) | Melody instrument only if the host supplies one | None | Pads and band are not generated carriers |
| Art (muse) | Sketch | None (`scored: false`) | |
| PE (vigor) | Self-report observe | None | |
| SEL, executive function, engineering (harmony, compass, forge) | Compose, reflect, model | Unscored or adult review | |

**Fallbacks and weaknesses that apply across subjects:**

- **Silent subject fallback (confirmed).** `FAMILY_BY_TUTOR` (`generated-activity.ts:352-356`) maps only 8 of 14 tutors. Echo, harmony, cadence, vigor, compass and muse default to `expressive`. For grades 6-8, the first `expressive` activity is `cite_evidence`. A music or PE lesson therefore becomes a passage "find the evidence" question, and no gate checks that the activity fits the subject.
- **Correctness rests on keys the model writes.** The review policy declares `unkeyed_subject_accuracy` as not judged (`lesson-studio-review.ts:86-93`). A wrong key can be served and scored "correct".
- **Non-English learners get English with no warning.** Nine locales (`packages/content-pack/data/locale-certification/{es,fr,ar,zh,hi,ja,ko,pt,de}.json`) mark every subject unavailable. The readability gate returns `not_run` for non-English text, and `not_run` does not block (`lesson-studio-review.ts:355`, `:411`).

### 2.3 Functioning levels and access

**The functioning level never reaches the model.**

- ai-svc's `CONTEXT_FIELDS` (`services/ai-svc/src/ai_svc/services/lesson_studio.py:88-103`) has no functioning-level or response-mode field.
- In learning-svc, the level only caps choices at 2, forces micro steps and raises visual support (`packages/pedagogy/src/adaptive/access-plan.ts:53-59`, `:184`, `:219`).
- PRE_SYMBOLIC is treated exactly like LOW_VERBAL. There is no cause-and-effect activity, no errorless learning and no facilitator handoff in the Learning Studio, although KStage has one (`KStageClient.tsx:285`).

**Response mode does not follow the functioning level.** A NON_VERBAL learner whose profile has the default `touch` gets type, manipulate and ink modes (`lesson-studio-plan.ts:213`), so compose steps show text boxes.

**Access methods:**

| Access method | Status | Evidence |
| --- | --- | --- |
| AAC symbol board | Missing | The `aac` mode renders a textarea labelled "Words or AAC" (`packages/studio-slices/src/core/servedPresentation.ts:21`, `:62`) |
| Speech input | Missing | `dictate` is also a textarea |
| Switch scanning | Mobile only | Web scan targets cover only the lesson-shell choice grid and the advance control. Board, order, model and mark register none. |
| Eye gaze | Missing | Mapped to `manipulate`; no dwell selection |
| Keyboard and screen reader | Uneven | Good on web tools; weak on native (6 accessibility props against 21 on web) |
| Read-aloud | Partial | Shown only when the read-aloud accommodation is set |
| Dyslexia font | Missing in the studio | |
| Reduced motion, high contrast | Minimal | |

**Mismatch dead end.** When no response mode fits, the learner sees a retryable generic error screen (`ServedLessonScreen.tsx:20-48`). Retrying loops, and no alternative activity is offered.

**The WS4 accommodation verifier never runs outside tests.**

- `verifyStudioLessonAccommodations` (`lesson-studio-plan.ts:546`) is called only from a test.
- Unmapped tokens such as AAC, switch, eye gaze and scribe pass by default (`strictUnknown = false`).
- It checks render-profile fields such as `largeText` and `highContrast` that the live presentation type does not have.

**Accessibility testing.** No axe or Playwright accessibility spec visits `/learner/studio`. AAC devices and eye-gaze systems are recorded as not yet tested (`packages/accessibility-evidence`).

### 2.4 Participation

**Step mix in authored templates** (`packages/lesson-shell/src/templates/*.ts`, 390 steps): passive 22%, selection 65%, arrangement 5%, construction 5%, manipulation 2%. The atlas and sage templates have no construction or arrangement steps at all.

**Answer position bias (confirmed by independent count).**

- 152 of 175 keyed choice sets (87%) put the correct answer first. 26 sets have only two options.
- No shuffle exists in `projectLessonForClient` (`packages/lesson-shell/src/answer-key.ts`) or anywhere in the lesson shell or learning-svc.
- The reduced-choice set is usually `[0, 1]`, so learners with a reduced-choice accommodation nearly always see the answer first, out of two.
- A learner who always taps the first option scores about 87% on the first try.

**Feedback ladder.** Multiple choice, order and manipulate steps give a hint after one miss, then reveal the answer for partial credit (`score.ts:470-539`). That works for keyed items. But together with two-option items, it guarantees credit by the second try.

**Constructed work mostly gets no verdict:**

- Speak steps are recorded, not scored. The typed fallback says "Saved! Tapping the words counts as taking part" (`services/learning-svc/src/services/speech-response.ts:330-335`).
- Ink, draw and explain are unscored.
- Compose is scored only for 4 registered objective families. Everything else goes to `adult_review_pending`, which under decision D6 (no per-lesson human review) means never.
- Learning Studio feedback is the same static question whatever the learner wrote (`lesson-studio-work.ts:415-416`).

**Generated lessons cap the doing.**

- `planLessonActivities` uses a fixed 8-slot shape with "one unscored production step at most" (`generated-activity.ts:456`).
- For AAC-first learners every carrier becomes a two-option multiple choice (`:434`), so an AAC learner can do nothing but tap.
- "Investigate" is a check-in plus a multiple choice. Cite-evidence is a multiple choice.

**Rewards and gaming:**

- Stars reward correct taps, including second-try correct. Speaking, moving, writing and reflecting earn zero stars (`score.ts:498-538`).
- There is no rapid-guess or tap-through detection. Client latency is recorded but "never used to grade".
- Check-in, reflect and exit steps (about 19% of steps) pass on any option.

**If `LearningStudioHost` were mounted, it would make things worse.** Its envelope step has only a prompt and choices (`packages/lesson-studio/src/envelope.ts:98-110`). "Next" is always enabled, and the step pills jump past any step without a submission.

### 2.5 Notes on commit 367984a6e

- **Never mounted:** `LearningStudioHost` (web and mobile) and `ContentPackMediaActivity` are imported by no page or screen.
- **Flag never set:** `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` appears in no infra file.
- **The "web and mobile wiring" test never renders anything.** It reads source files and checks they contain certain strings (`packages/lesson-studio/tests/ws5-lesson-envelope-contract.test.ts:402-431`).
- **Story and game have no renderer.** No generator produces these step kinds. They fall to `unknownFallback` on web (`apps/web/src/components/learner/lesson-shell/StepActivity.tsx:555`) and to the default case on mobile (`apps/mobile/src/components/lessonShell.tsx:492`).
- **Test-only code:** the envelope gate runner and the accommodation verifier are imported only by their tests.

Treat the WS1-WS9 commit as unverified until each workstream's acceptance test runs against a real page, route or service path.

## 3. Remediation guideline

### 3.1 Rules for whoever fixes this

1. **A feature exists only when a learner can reach it.** Every change must show the page, screen or route that uses it, and include a test that renders it or calls it through that path. A test that greps source files is not evidence.
2. **The learner does the thinking.** Every practice phase needs the learner to produce something: arrange, build, write, speak, draw, move, predict or explain. Selection checks understanding but cannot be the whole lesson.
3. **Every response gets a verdict and specific feedback, automatically.** Under D6 there is no human to review work, so "saved for review" is a dead end. Constructed work is scored by an automated scorer that is calibrated and independent of the generator (the WS9 pattern), with feedback about what the learner actually produced.
4. **Subject-native or refuse.** A lesson uses tools that fit its subject. If a subject's tools or checker are missing, the lesson is refused and the gap is logged. It never silently becomes a generic reading question.
5. **Every functioning level gets a lesson it can operate.** The level and access method shape what is generated and how it renders. A mismatch produces an alternative activity, never an error loop.
6. **No flag flips by engineers.** Build the code and the evidence; owners flip flags.

### 3.2 Workstreams

| LS | Goal | Depends on |
| --- | --- | --- |
| LS1 | One Learning Studio that learners actually reach, with a real certification path | WS5, WS9 |
| LS2 | Subject-native tools and automatic checkers for all 14 tutors, plus languages | LS1 |
| LS3 | Generation and rendering for every functioning level and access method | LS1 |
| LS4 | Active participation: shuffled choices, minimum doing, automated scoring and feedback, anti-gaming | LS1, LS2 |
| LS5 | Release gate: subject x functioning level x participation matrix | all |

### 3.3 Acceptance criteria

- From the Today screen on web and mobile, a learner opens a generated lesson in each of the 14 subjects. Each uses at least one tool native to that subject.
- For each functioning level, STANDARD through PRE_SYMBOLIC, the same objective produces a different, operable lesson. A NON_VERBAL learner completes it with a symbol board. A switch user completes it on web and mobile.
- In every lesson, at least 40% of practice and check steps need the learner to produce something.
- Correct-answer positions are uniform across serves (chi-square p > 0.05 over 1,000 serves). Always tapping the first option gets about 1/n of first tries right.
- Every constructed response gets an automatic verdict and work-specific feedback within the step. `adult_review_pending` is never the end state.

## 4. Fix prompts

Each prompt stands alone and can be pasted into a fresh coding-agent session on this repository. Run Prompt T0 (the interim Anthropic test bridge, in `docs/redteam-adaptive-lesson-generation-2026-11-27.md`) first, so the Studio can be tested against a live model before the owned models go live.

### Prompt LS1: one reachable Learning Studio with a real certification path

```
You are working in the AIVO monorepo on branch release/completeness. Goal: generated lessons reach
learners through one Learning Studio on web and mobile, and production can serve them once they are
certified, without any engineer flipping flags.

Facts established (verify first):
- apps/web/src/components/learner/studio/LearningStudioHost.tsx and
  apps/mobile/src/components/studio/LearningStudioHost.tsx are imported by no page or screen. Their
  flag NEXT_PUBLIC_/EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO is set in no infra file. The host
  renders only prompt + choices (packages/lesson-studio/src/envelope.ts ~98-110). "Next" is always
  enabled and the step pills skip steps.
- The live route is apps/web/src/app/learner/(app)/studio/[occurrenceId]/page.tsx ->
  StudioSequenceClient -> @aivo/studio-slices; mobile apps/mobile/src/screens/StudioSequence.tsx.
  The lesson shell renders steps in apps/web/.../lesson-shell/StepActivity.tsx and
  apps/mobile/src/components/lessonShell.tsx.
- services/learning-svc/src/services/lesson-studio-generation.ts ~181-183: lessonStudioCertification
  refuses whenever the environment is production-like, with no certification input.
- Studio assignments are created only by POST .../internal/assignments
  (routes/lesson-studio.ts ~337), which nothing calls.
- story/game step kinds (packages/lesson-shell/src/templates/story-and-game.ts) have no renderer and
  fall to unknownFallback (StepActivity.tsx ~555) and the mobile default case (lessonShell.tsx ~492).
- ws5-lesson-envelope-contract.test.ts ~402-431 only greps source text.

Do:
1. Make LearningStudioHost delegate every step to the existing renderers: studio-slices tools
   (mark, order, model, board, compose, sketch, observe, instruments) and lesson-shell step kinds.
   Do not keep a second choice-only renderer. "Next" stays disabled until the step has a submission
   or an allowed skip with a recorded reason. Step pills may revisit completed steps only.
2. Mount the host on the live studio route and the lesson-shell stage, on web and mobile, behind the
   existing flag. Old hosts stay until the parity tests in step 6 pass.
3. Add real renderers for story (reading with embedded decision or retell tasks) and game (a rule-based
   practice loop with scored moves) on web and mobile, and teach the generator to produce them.
4. Replace the hard prodLike refusal with a certification check that reads a signed certification
   record: prompt version, model roles, WS9 review-agent calibration result, and LS5 gate result.
   Refuse when the record is missing or stale. Keep the AIVO_LESSON_SCRIPT_MODE kill switch.
   Accept a test_bridge certification record only for tenants on the Anthropic test bridge
   (Prompt T0 in docs/redteam-adaptive-lesson-generation-2026-11-27.md), so the Studio can be
   tested end to end before owned models are live.
5. Create Studio assignments from the planner and the lesson reserve (WS6), not only from the
   internal route. The subject comes from the objective's curriculum record, not free text.
6. Replace the string-grep test with render tests: React Testing Library on web, and React Native
   Testing Library on mobile. The same envelope must render the same step sequence on both
   platforms, for every step kind and tool.

Done when a learner in staging opens a generated lesson from Today on web and mobile through the
new host, every step kind renders, and production stays refused until a certification record
exists.
```

### Prompt LS2: subject-native tools and checkers

```
You are working in the AIVO monorepo on branch release/completeness. Goal: each of the 14 tutors'
subjects gets generated lessons with tools and automatic correctness checks native to the subject,
in the learner's language; a subject without them is refused, never turned into a generic activity.

Facts established (verify first):
- packages/lesson-shell/src/generated-activity.ts ~352-356 FAMILY_BY_TUTOR maps 8 tutors. echo,
  harmony, cadence, vigor, compass and muse fall to "expressive", whose grade 6-8 default is
  cite_evidence (a passage MCQ).
- Science activities, pads and band are refused as generated carriers (~123).
- Math tools are whole-number counters 0-100 (generated-studio-v1 model-kit prompt.ts).
  math-recognizer-svc is wired only to scratch-pad.
- science-solver-svc is used only by tutor and homework.
- Generated speak steps have no expected utterance (lesson_shell_activities.py ~128-135).
- Pixel (coding) has no editor or runner.
- lesson-studio-review.ts: unkeyed_subject_accuracy is not judged. The language check knows EN/ES
  stopwords only. not_run does not block.
- packages/content-pack/data/locale-certification: all 9 non-English locales are UNAVAILABLE.

Do:
1. Write a subject capability registry (one file) that lists, for each tutor: its subject, its
   allowed tools and instruments, at least one required native tool for practice, and its checker.
   The generator receives only that subject's tools. Add a gate that rejects any lesson whose
   practice steps use no native tool for its subject.
2. Build the missing tools and checkers on web and mobile:
   - Math: fraction, decimal, negative and expression input; number line; area model; coordinate
     graph. Check answers with math-recognizer-svc (symbolic equivalence, not string match).
   - Science: predict-observe-explain with a parameterised simulation or data set, data table and
     graph construction. Check with science-solver-svc and rule-based data checks.
   - ELA: passages with reading-level control; extended writing with planning scaffolds. Use rubric
     scoring by the automated scorer from LS4.
   - Social studies and geography: map tool (locate, label, compare) and timeline ordering,
     with primary-source excerpts.
   - Coding: code editor plus a sandboxed runner (no network, CPU/time limits) with test cases as
     the checker. Block-based mode for younger bands.
   - World languages and speech: speak steps always carry an expected utterance or acceptance set
     for speech-eval-svc; add listening comprehension.
   - Music: rhythm grid and pads as generated carriers, checked against the target pattern.
   - Art: sketch with rubric scoring (LS4).
   - PE: movement tasks with a count or pattern, self-report plus an optional on-device pose
     check, never camera upload.
   - SEL, executive function and engineering: structured reflection, plan-and-check, and a
     design-test-improve loop with model-tool checks.
3. Map all 14 tutors explicitly and remove the silent default. An unknown tutor or subject refuses
   with subject_capability_missing.
4. Answer keys: for every keyed item, independently verify the key (checker service or WS9
   independent solve) before serving. A disagreement rejects the item.
5. Languages: add stopword and readability measures per supported language. For generated content,
   not_run must block. Add a locale certification pipeline per subject that the WS9 agent can run.
   Until a locale is certified, tell the learner and guardian plainly that the lesson is in English.

Done when a staging lesson in each subject uses its native tool and checker on web and mobile, and
music, PE and speech lessons never become passage MCQs.
```

### Prompt LS3: every functioning level and access method

```
You are working in the AIVO monorepo on branch release/completeness. Goal: the Learning Studio
generates and renders lessons that learners at every functioning level (STANDARD, SUPPORTED,
LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC) and with every access method can operate.

Facts established (verify first):
- services/ai-svc/src/ai_svc/services/lesson_studio.py ~88-103 CONTEXT_FIELDS has no functioning level
  or response mode. packages/pedagogy/src/adaptive/access-plan.ts only caps choices, forces micro steps
  and raises visual support. PRE_SYMBOLIC is treated as LOW_VERBAL.
- lesson-studio-plan.ts ~213: response mode comes from the profile default (touch), not the level.
- packages/studio-slices/src/core/servedPresentation.ts ~21, ~62: the aac mode is a textarea "Words or
  AAC". dictate is also a textarea.
- Web switch scanning (aac-bridge) covers only the shell ChoiceGrid and the advance control
  (LessonShellClient.tsx ~284-305). Studio tools register no scan targets. Mobile has
  StudioActionScanContext.
- Eye gaze has no dwell support. Native studio-slices has far fewer accessibility props than web.
  Read-aloud shows only with the accommodation.
- ServedLessonScreen.tsx ~20-48 turns a response-mode mismatch into a looping retry error.
- generated-activity.ts ~434: for AAC-first learners every carrier becomes a 2-option MCQ.
- verifyStudioLessonAccommodations (lesson-studio-plan.ts ~546) is called only from tests,
  strictUnknown=false, and checks render-profile fields the live presentation lacks.
- No axe/Playwright a11y spec covers /learner/studio.

Do:
1. Add functioningLevel and allowed response modes (derived from the level, the IEP and the AAC
   profile; not the touch default) to the generation context, and to ai-svc CONTEXT_FIELDS.
2. Define a generation profile per level, used by the prompt and enforced by a gate:
   - SUPPORTED: symbol-supported text, worked example before each practice.
   - LOW_VERBAL: symbol-first prompts, core-vocabulary responses, short steps.
   - NON_VERBAL: every response is possible through the symbol board or a switch.
   - PRE_SYMBOLIC: cause-and-effect and errorless learning activities with a facilitator handoff,
     reusing the KStage facilitator pattern.
   For AAC learners, keep construction tasks (build an answer from symbols, sequence symbols).
   Do not collapse them to 2-option MCQ.
3. Build a real AAC symbol board response component (core and fringe vocabulary, the learner's
   saved board from aac-bridge, output as a symbol sequence plus text) on web and mobile. Build
   speech input for dictate (on-device recognition where available, with a visible transcript the
   learner confirms).
4. Register switch-scan targets for every studio tool on web (board, order, model, mark, compose,
   symbol board), matching mobile. Add eye-gaze dwell selection with a configurable dwell time.
5. Native accessibility parity: labels, roles, states and live announcements on every native tool,
   matching web.
6. Make read-aloud available on every text block for all learners. Add a dyslexia-friendly font
   option, real reduced motion and high-contrast themes, and captions on all media.
7. Replace the mismatch error with an alternative activity for the same objective in a mode the
   learner has. If none exists, explain this and offer the next lesson from the reserve.
8. Run the accommodation verifier on the serve path for generated and authored lessons. Set
   strictUnknown=true. Map AAC, switch, eye gaze, scribe/partner and dyslexia font to real renderer
   fields, and point every rule at fields the live presentation actually has.
9. Add axe and Playwright a11y specs for /learner/studio for each functioning level, plus
   keyboard-only and switch-scan journeys. Record AAC device and eye-gaze testing as manual items
   in accessibility-evidence.

Done when the same objective renders five different, operable lessons, one per level. A NON_VERBAL
persona must complete theirs with the symbol board on web and mobile. A web switch user must
complete a board and an order step.
```

### Prompt LS4: active participation

```
You are working in the AIVO monorepo on branch release/completeness. Goal: learners do and
produce, not tap through. Every response gets an automatic verdict and specific feedback (decision
D6: no per-lesson human review exists).

Facts established (verify first):
- In packages/lesson-shell/src/templates/*.ts, 152 of 175 keyed choice sets (87%) put the correct
  answer at index 0. 26 sets have only 2 options. Reduced sets are usually [0, 1]. Nothing shuffles
  choices (packages/lesson-shell/src/answer-key.ts projectLessonForClient).
- Authored step mix: passive 22%, selection 65%, arrangement 5%, construction 5%, manipulation 2%.
- generated-activity.ts ~456 allows "one unscored production step at most". investigate is
  checkin + mcq.
- Speak is recorded, not scored ("Tapping the words counts as taking part",
  services/learning-svc/src/services/speech-response.ts ~330-335). Ink, draw and explain are
  unscored. Compose is scored for only 4 objective families; the rest is adult_review_pending
  (lesson-studio-work.ts ~368). Studio feedback is one static question (~415-416).
- Stars reward correct taps only (score.ts ~498-538). There is no rapid-guess detection;
  clientMs is recorded but unused. Check-in, reflect and exit pass on any option.

Do:
1. Shuffle choices per serve with a seed (learner, step, attempt), mapping keys server-side.
   Reduced-choice sets must be drawn after shuffling and always include the correct answer at a
   random position. Add a content gate rejecting authored or generated sets whose key positions
   are unbalanced, and fix the existing templates.
2. Add a participation gate for generated and authored lessons:
   - at least 40% of practice and check steps are arrangement, construction, manipulation or
     inquiry;
   - no more than one passive step in a row;
   - no lesson is only teach + MCQ;
   - at least 3 options on keyed MCQs, except where an accommodation sets 2.
   Remove the one-production-step cap.
3. Make investigate a real predict-observe-explain: predict (committed before seeing results),
   run the simulation or data, compare, explain. Make cite_evidence highlight-and-justify, not MCQ.
4. Build an automated constructed-response scorer for compose, explain, speak transcripts, sketch
   (vision) and ink:
   - follow the WS9 rules: a different model family from the generator, rubric with anchors,
     evidence quote, confidence;
   - when confidence is low, the response gets a supportive retry prompt, not a verdict;
   - calibrate per rubric against an educator-labelled set before it scores mastery;
   - until calibrated, it gives feedback but no mastery credit;
   - replace adult_review_pending as an end state.
5. Make feedback specific to the work: name what is right, the first thing to fix, and one hint.
   Allow revision and credit improvement.
6. Reward effort and revision: stars for completing construction steps, revising after feedback
   and correct-first-try. No star for a reveal.
7. Rapid-guess detection: flag responses faster than a per-item floor derived from reading length,
   and patterns (same position, repeated taps). Respond in-lesson with a slow-down prompt or a
   switch to a construction task. Exclude flagged responses from mastery. Add a per-learner
   response-mix and rapid-guess metric for teacher and parent dashboards.
8. Reflect and exit: require a short self-explanation (any mode: type, speak, symbols) scored for
   relevance, not correctness.
9. Turn on learner agency already in the code path: choice of context or theme within the
   objective, and a saved creation (portfolio) for construction work, behind its existing flag.

Done when:
- an always-tap-first bot gets about 1/n of first tries right over 1,000 serves;
- every staging lesson passes the participation gate;
- every constructed response gets an automatic verdict and work-specific feedback in the step.
```

### Prompt LS5: release gate for coverage, levels and participation

```
You are working in the AIVO monorepo on branch release/completeness. Goal: one release gate that
proves the Learning Studio serves generated lessons across subjects and functioning levels, with
real participation, through real pages.

Build e2e/learning-studio-matrix.spec.ts (Playwright for web, plus the repo's mobile e2e harness):
- Matrix: 14 tutors x 5 functioning levels (STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL,
  PRE_SYMBOLIC), run in staging on an Anthropic test-bridge tenant (Prompt T0 in
  docs/redteam-adaptive-lesson-generation-2026-11-27.md) until the owned models are live, with the
  WS9 reviewer. Keep a stubbed-model run for fast CI. Sample at least 2
  levels per tutor per run, rotating; all 70 cells run nightly.
- For each cell, open the lesson from Today and assert:
  a. it renders through LearningStudioHost;
  b. the practice steps use the subject's native tool;
  c. the level's generation profile is applied;
  d. the participation gate passed;
  e. axe reports no serious violations;
  f. the lesson can be completed with the level's access method (keyboard, switch scan, symbol
     board);
  g. every constructed response got an automatic verdict.
- Bots:
  - always-tap-first, expected about 1/n first-try accuracy;
  - fastest-possible tapping, expected to be flagged as rapid guessing and get no mastery credit.
- Non-English: one Spanish lesson per subject. It is either certified or shows the
  "lesson is in English" notice.

Make it a required check on release/* branches. It must fail today; record the failing cells as the
baseline.
```
