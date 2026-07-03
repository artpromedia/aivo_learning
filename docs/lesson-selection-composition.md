# Lesson Selection & Composition

How the runtime deterministically picks the next lesson template (selector v1) and shapes it into a shell-ready script (composer v1), and how an LLM composer could slot behind the same contract.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Code: `packages/lesson-shell/src/select.ts` · `packages/lesson-shell/src/compose.ts` · templates: `packages/lesson-shell/src/templates/`
> Companions: [learning-brain-tutor-adaptation](./learning-brain-tutor-adaptation.md) (the adaptation input) · [lesson-script-schema](./lesson-script-schema.md) (the output contract) · [adaptive-tutor-lesson-shell](./adaptive-tutor-lesson-shell.md)

Both stages are versioned model constants, recorded per session:

```ts
export const SELECTOR_MODEL = { name: "lesson-selector", version: "1" };
export const COMPOSER_MODEL = { name: "lesson-composer", version: "1" };
```

The composer identity is persisted in `lesson_sessions.session_data.lessonShell.composer` and logged on the `lesson_started` event; the selection rationale is stored as `selectionRationale`. A future model bump is therefore diagnosable per session.

## Selector v1 (`selectLesson`)

Inputs: `tutorSlug`, the `TutorAdaptationProfile`, `mode` (`lesson | homework`), and `recentTemplateIds` (learning-svc passes the template ids of the learner's last 3 COMPLETED sessions for that tutor).

1. **Homework routing**: `mode === "homework"` short-circuits to `HOMEWORK_TEMPLATE` (the guided-support script, `homework.guided-support.v1`) with rationale `"homework mode: guided-support template"` — no band matching; the real assignment anchors the level. See [homework-tutor-flow](./homework-tutor-flow.md).
2. **Band matching**: templates for the tutor are sorted by distance between their authored `difficultyBand` and the learner's band (order: `below_grade → approaching_grade → on_grade → above_grade`), ties broken by template id for stability.
3. **No immediate repeat**: the first template *not* in `recentTemplateIds` wins. If every candidate was recently done, the nearest-band template is reused and the rationale notes `"(repeat: all templates recently done)"` — repetition is allowed, silence is not.
4. `null` return (tutor has no templates) maps to the `empty_curriculum` prepare state — never a chat fallback.

Output is a `SelectedLessonContext` carrying **two rationales**: an internal one for logs/adult surfaces (e.g. `band=approaching_grade (mastery math:62); template=nova.comparing-fractions.v1`) and a learner-safe one rendered on the welcome card (e.g. "You were ready for a challenge, so I picked a stretch for you." / "Practice makes strong brains — let's make this one even smoother." on a repeat).

Current template inventory: exactly one full six-stage script per tutor (all authored `on_grade`) plus the homework template — so band distance today always resolves to that script, and the no-repeat rule engages once more templates per tutor land. The mechanism is band-general by design; adding a `below_grade` variant is a pure content change.

## Composer v1 (`composeLesson`)

Inputs: the selected `LessonTemplate`, the adaptation profile, `mode`, and the learner-safe rationale. Steps are copied (never mutated in the store) and shaped:

1. **Difficulty-band shaping.** Challenge items are authored as above-band practice steps (identified by their `brainWhy` mentioning "challenge" / "usually appears" / "Grade 4"). For `below_grade`/`approaching_grade` learners, those steps swap to the steadier path: the `simplePrompt` is promoted to the prompt, `brainWhy` becomes "We're taking the steady path today — strong roots first.", and `masteryDelta` is scaled ×0.8 (floor 6) so the steadier item still moves mastery honestly.
2. **Slow-pacing `anotherWay` floor.** When `pacing === "slow"`, every step that has hints but no `anotherWay` gets one (the last hint), guaranteeing solve-together always has a second representation.
3. **`brainWhy` floor.** Every non-welcome step without an authored `brainWhy` receives the default ("Warm-ups start from something you've seen before.") so the personalization-transparency chip ("Why this?") is never empty.
4. **Render-profile morphing is preserved, not baked.** `reduced` choice subsets, `simplePrompt` variants and `chunks` stay on the step; the *client* applies them from the `RenderProfile` flags. This matches the prototype's "same script, two renderings" behavior — a guardian changing flags mid-week re-renders the same script without recomposition.
5. **Schema re-validation.** The composed lesson is re-parsed against `lessonSchema` (`lessonSchema.parse`). An invalid composition throws — learning-svc catches it and returns the `tutor_unavailable` prepare state (`stateContext.reason: "composition_failed"`), never a broken shell and never a chat fallback.

Homework-mode framing is inherent to the homework template (intake-first, guardrail copy); the composer does not add or remove guardrail steps.

### What the composer does NOT do

- It does not filter steps by `RenderProfile` flags (client-side rendering concern).
- It does not generate copy — all learner-facing strings are authored template content or the fixed constants above (leak-audited, see [lesson-script-schema](./lesson-script-schema.md)).
- Post-answer adaptivity (dropping remaining challenge steps after two solve-togethers) lives in the runtime's `continueLesson`, not the composer — see [tutor-session-state-machine](./tutor-session-state-machine.md) §Adaptive continuation.

## Slotting an LLM composer behind the same contract

The seam is deliberately narrow. A model-backed composer must:

1. accept the same `ComposeInput` (`template | curriculum context`, `TutorAdaptationProfile`, `mode`, learner rationale) and return a `ComposedLesson` (`lesson`, `composer: {name, version}`, `templateId`, `lessonVersion`);
2. **pass `lessonSchema.parse`** — the runtime re-validates every composition regardless of producer, so a hallucinated shape fails loudly server-side;
3. keep learner-facing strings within the leak-audit rules (the same forbidden-vocabulary regex applies; `brainWhy` remains reviewed copy);
4. bump `COMPOSER_MODEL.version` so sessions record which composer produced them;
5. keep the deterministic composer as the fallback: composition already degrades to `tutor_unavailable` on failure, and prepare's structure (select → compose → validate) means a model timeout can fall back to `composeLesson` with zero contract change. This is the documented interface from [python-learning-runtime-gap-audit.md](./python-learning-runtime-gap-audit.md) — a Python composer can implement the same contract behind `prepare` without any schema change.

## Tests

`packages/lesson-shell/tests/engine.test.ts` — "selects a template for every tutor at every band", "avoids immediate repeats when alternatives exist", "homework mode always selects the guided homework template", "composition emits a schema-valid lesson and softens challenge items below grade". Template-store guarantees: `tests/templates.test.ts`. End-to-end (gates → select → compose → ready payload): `services/learning-svc/tests/lesson-shell.test.ts`.
