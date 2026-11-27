---
status: current
owner: learning-platform
last_verified: 2026-11-27
---

# Adaptive Lesson Shell

The learner-facing structured lesson surface at `/learner/stage/[tutorId]` — canonical reference. The full architecture narrative lives in [adaptive-tutor-lesson-shell](./adaptive-tutor-lesson-shell.md); this page is the quick map of what renders, from what contract, in which states.

> Design source of truth: `design_handoff_lesson_shell/specs/00–05` · Umbrella: [agentic-tutor-runtime](./agentic-tutor-runtime.md)

## Contract in, pixels out

The shell renders `PrepareLessonResponse` → `Lesson`/`Step` ([lesson-script-schema](./lesson-script-schema.md)) with a learner-safe `RenderProfile` (boolean accommodation flags + support-chip names, never labels). **The client never invents pedagogy** — scoring, hints, adaptation, and state transitions are server-side.

## UI regions (`apps/web/src/components/learner/lesson-shell/`)

| Region | Component |
|---|---|
| Tutor header (identity, lesson title, stage, minutes, Safe-Space exit) | `LessonHeader` |
| Six-stage progress roadmap | `LessonRoadmap` (rail + chips variants) |
| Objective / prior knowledge / by-end / why-it-matters / brain line | `WelcomeCard` |
| Activity renderers (all 16 step kinds) | `StepActivity` → `TeachPanel`, `ChoiceGrid` (mcq/checkin/reflect/exit/guided), `OrderList`, `SpeakPanel` (voice + type-instead), `IntakePanel` (homework), `StepVisualView` (bars/sentence/scene), plus stage & WS7 step renderers (`manipulate`, `ink`, `move`, `pads`, `story`, `game`) |
| Tutor prompt + read-aloud/auto-read | `TutorPromptBubble` |
| Hint/scaffold panel (💡 hints, 🔄 another way, 💜 encouragement) | `HintPanel` |
| Support tray (I'm stuck · another way · read aloud · break · ask tutor) | `SupportTray` |
| "Ask my tutor" contextual chat (real agent turn, session-aware observation) | `ChatDrawer` + `TalkBar` |
| Break overlay (timer-free, breathing circle, focus-trap) | `BreakOverlay` |
| Completion summary (stars, mastery from→to, next up, homework tie) | `CompleteOverlay` |
| Mastery/confidence meter, made-for-you chips, "Why this?" | `MasteryMeter`, `MadeForYouCard`, `WhyThisChip` |
| Pre-lesson explainer (flag-off in production: `AIVO_FEATURE_LESSON_EXPLAINERS="false"`, welcome step only when enabled, always skippable, never scored) | `explainer/ExplainerCard` + `explainer/ExplainerPlayer` |
| Setup/error states | `LessonStateScreen` |

State + transport: `useLessonSession` (`apps/web/src/lib/lesson-shell/`) owns the per-step feedback machine and calls the dual-transport API layer (`lib/api/lesson-shell.ts`) — learning-svc BFF first, in-process mirror on setup-degrade codes, **same engine on both paths**.

## States (specs/04)

`ready` · `resume` (offer screen — Keep going / Start fresh) · `baseline_required` · `missing_brain` (incl. pending parent approval) · `empty_curriculum` · `subscription_needed` (reasons: `tutor_locked` / `subscription_inactive`; learner copy stays price-free) · `weekly_limit_reached` (shows reset day) · `tutor_unavailable` (retry CTA) · `learner_inactive` — plus loading, saving, break, and complete overlays. Missing context is always a setup state, never a blank chat or 5XX.

## Accessibility & dignity

WCAG focus rings (`identity.ts`), `simplePrompt`/read-aloud per accommodation flags, reduced-choice sets, chunked teach cards, voice-first TalkBar with typed fallback, Esc-to-resume break, no shame copy (specs/04). Accommodation state travels only as booleans.

## Answer order (choice-shuffle/v1, LS4)

Keyed choice sets (`mcq`, `guided`, `exit`, `game`; and a choice scene's `options`) are served in a seeded order: `packages/lesson-shell/src/choice-shuffle.ts`, called by learning-svc prepare before the session is stored. The seed is (learner, step, per-serve attempt id); the attempt id is saved as `lessonShell.choiceShuffle` and the receipt (shuffled and pinned step ids) in the serve provenance as `choiceShuffle`. The stored lesson IS the shuffled lesson, so scoring, reveals and `reduced` subsets (remapped, still holding the key) read the indexes the client submits; a resume keeps the stored order, and continuation / adaptive steps added mid-session are shuffled with the same seed. Sets whose text names another option's place ("both", "all/none of the above") and evidence forms keep authored order. `keyPositionProblems` is the key-position content gate (no more than 2/3 of a lesson's keyed sets at one position). `LESSON_CHOICE_SHUFFLE=off` is an operator kill switch; `services/learning-svc/tests/run-tests.sh` defaults it off for suites written against authored positions, and `tests/ls4-choice-shuffle.test.ts` proves the shuffle on.

## Tests

Engine: `packages/lesson-shell/tests/*` (46). Web: shell suites in `apps/web` (+ `observation-bridge.test.ts` for chat context). E2E: `adaptive-tutor-lesson-shell`, `learner-math-tutor`, `homework-tutor-shell`, `tutor-entitlement-usage`, `tutor-learning-brain-adaptation`, `tutor-progress-dashboard-update` under `e2e/tests/`.
