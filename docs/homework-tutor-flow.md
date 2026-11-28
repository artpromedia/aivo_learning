# Homework Tutor Flow

Homework mode end-to-end: intake → deterministic subject detection → the subject tutor's shell in homework mode, with never-do-it-for-them guardrails.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Code: `apps/web/src/components/learner/HomeworkIntakeClient.tsx` · `packages/lesson-shell/src/registry.ts` (`detectHomeworkTutor`) · `packages/lesson-shell/src/templates/homework.ts` · runtime: `services/learning-svc/src/routes/lesson-shell.ts`
> Companions: [tutor-registry](./tutor-registry.md) (homework is a mode) · [adaptive-lesson-api](./adaptive-lesson-api.md) (intake + prepare contracts) · design policy: handoff `specs/02 §Homework`

## Principle

**Homework is a mode, not a 15th tutor.** The homework desk (🎒 "Homework help", promise: "We do the thinking together. You do the learning.") is a shell *frame*; the learner always ends up in a **subject tutor's** shell with guardrails on, so homework practice lands in the same mastery/summary pipeline as lessons.

## Flow

```
/learner/homework  (HomeworkIntakeClient)
  1. Subject chips (Math 🔢 · Reading 📚 · Science 🔬 · Other ✨) or free-text description
  2. POST lesson-shell homework/intake { learnerId, subject?, text? }
       → deterministic detection → { tutorSlug, detectedSubject, confidence, banner }
  3. Detection banner ("Found it: Math · matches Nova's shelf") → "Looks right" / "Start over"
  4. router.push /learner/stage/{tutorSlug}?mode=homework
  5. prepare { mode: "homework" } → homework-desk frame + subject tutor identity
       → the guided homework template (intake-first)
```

## Deterministic detection (v1)

`detectHomeworkTutor({subject, text})` in the engine registry — no model call, fully testable:

1. **Chip wins.** An explicit subject chip resolves through `HOMEWORK_SUBJECT_TO_TUTOR` (`math→nova`, `reading/ela/writing→sage`, `science→spark`, `history/"social studies"→chrono`, `geography→atlas`, `coding→pixel`, `music→cadence`, `languages/spanish→lingua`, `art→muse`, `other→compass`). Confidence: `"chip"`.
2. **Keyword scan.** Free text runs through an ordered regex list (fractions/equations → Nova; read/vocab/essay → Sage; science/experiment → Spark; history/timeline → Chrono; map/capital → Atlas; code/loop → Pixel; music/rhythm → Cadence; spanish/translate → Lingua). First match wins. Confidence: `"keyword"`.
3. **Fallback.** Unknown → **Compass** (planning support — help the learner break the assignment down). Confidence: `"fallback"`.

The intake endpoint (`POST /api/learning/lesson-shell/homework/intake`, mirror `POST /api/lesson-shell/homework/intake`) guards learner access, logs a `chat_message` event with `{kind: "homework_intake", detectedSubject, confidence}`, and returns the banner string. It creates no session — prepare does that.

## Homework mode in prepare

`prepare { tutorSlug, mode: "homework" }` differs from lesson mode in exactly three ways:

- **Identity**: the response's `tutor` is the homework-desk frame (teal, 🎒 shell "Homework desk") carrying the *subject tutor's* name/emoji/subject/slug;
- **Baseline gate skipped**: `baseline_required` is not raised in homework mode — the real assignment anchors the level (the brain-approval, entitlement and curriculum gates still apply);
- **Template routing**: the selector short-circuits to `HOMEWORK_TEMPLATE` (`homework.guided-support.v1`) regardless of band.

Sessions are stored with `contentType: "HOMEWORK"`; resume offers are mode-scoped (a paused homework session never hijacks a lesson prepare). Scoring uses the homework shell definition (`graded`); the mastery meter renders the `homework` label ("Homework power").

## The guided homework template sequence

`homework.guided-support.v1` ("Tonight's homework", skill code `HW.guided-support`) — production copy from the design handoff, six stages, intake-first:

| Step | Stage | Kind | What it does |
|---|---|---|---|
| `w1` | ready | `intake` | "Show me tonight's homework. Snap a photo, upload it, or tell me about it." + subject chips |
| `w2` | learn | `mcq` | *What is the problem ASKING you to do?* (understanding before solving) |
| `w3` | guided | `mcq` | *What do you already know that can help?* — links prior tutor learning ("You learned this with Nova!") |
| `w4` | practice | `mcq` | *Your turn — solve it.* `isCheck: true`; the learner produces the answer ("Solved — by you, not me. That's the deal!") |
| `w5` | show | `mcq` | *Check your work — how can you PROVE it on your worksheet?* |
| `w6` | reflect | `exit` | *What should you submit?* + plan for the remaining questions ("Yes — I've got this" / "One more together first") |

`nextUp`: "Questions 4–6 solo · I'll tell Nova what we practiced"; `homeworkTie` links the assignment — both surface on the learner complete screen and every adult summary card.

Note: the prototype's hardcoded "detected" line is supplied by the runtime detection, not the script (comment in `templates/homework.ts`).

## Guardrails

Policy from handoff `specs/02 §Homework` ("Guardrails"):

- **Never emits a final answer the learner hasn't produced.** Structurally enforced by the template shape: every solving step is the learner's own scored activity; the tutor's contributions are hints, `anotherWay` representations and solve-together support — the same ladder as lessons ([tutor-session-state-machine](./tutor-session-state-machine.md)). There is no free-generation path in the deterministic runtime that could output an answer.
- **Chat drawer guardrail banner** ("I help you learn it — I won't do it for you") — per specs/01 `ChatDrawer` (`guardrail` prop) for homework mode; chat messages are logged as `chat_message` events (length only).
- The lesson's own framing carries the policy in learner copy: `why: "I won't do it for you. I'll make sure you CAN do it."` — asserted verbatim by the learning-svc integration test.
- Adult visibility: completion produces the standard `SessionSummary` with `homeworkTie`, so parents/teachers see which assignment was coached.

## What is deferred (not in this pass) and why

- **Photo/OCR intake in the new flow.** The intake step's copy invites "snap a photo", but the new runtime's detection is chips/keywords only — the intake endpoint now accepts an optional `photoRef` (`services/learning-svc/src/routes/lesson-shell.ts`, topic intake), but routing still uses the text and subject chips. Assignment uploads + OCR remain on the existing tutor-svc/homework-svc assignment path, reachable per assignment at `/learner/homework/[assignmentId]` (see `HomeworkHelperClient`/`HomeworkSessionClient`). Rationale: that path already owns file handling, virus scanning and assignment linkage; duplicating it inside the shell intake would create a second upload pipeline before the deterministic flow has proven the routing. The two flows coexist — the new mode is the default `/learner/homework` entry.
- **Assignment-specific detection** ("Fractions worksheet 12 · due tomorrow" from a live assignment record) — v1's banner is subject-level; the deep-script `homeworkTie` copy demonstrates the target shape.
- **LLM subject detection** — v1 is deterministic by design (same reasoning as the composer, [lesson-selection-composition](./lesson-selection-composition.md)).

## Tests

`packages/lesson-shell/tests/engine.test.ts` ("homework is a mode, not a 15th tutor", "detects homework subjects deterministically", "homework mode always selects the guided homework template") · `tests/templates.test.ts` (homework template is intake-first and schema-valid) · `services/learning-svc/tests/lesson-shell.test.ts` ("homework intake routes to the subject tutor and homework mode uses the guided template").
