# Access-Level Resolution

**Access is HOW material is presented so the learner can engage — never a
statement about ability.** The access resolver turns evidence into a
subject-specific `AccessPlan`; it cannot touch the curriculum target.

Resolver: `resolveAccessLevel` — `packages/pedagogy/src/adaptive/access-plan.ts` (pure function).
Consumed by: the adaptive lesson planner (per lesson), the live
`GET /api/learning/learners/:learnerId/access-plan` API, and ai-svc's
prompt/gate layer. Persisted per lesson to `adaptive_lesson_plans.access_plan`.

## Inputs (evidence only — never diagnosis)

| Evidence | Effect |
|---|---|
| Per-subject delivery band (θ-derived, ≤ enrolled; moves with a parent-approved delivery change on that subject) | `languageComplexity` |
| Adult-set language cap (`accessProfile.languageComplexityLevel` WITH an adult `languageComplexitySource`: parent / teacher / therapist / iep / parent_approved_recommendation) | caps `languageComplexity` (never raises it). An unattributed value — what pre-D7 baselines stored from their GLOBAL θ band — is not a cap and is ignored; the baseline now records that band as `baselineLanguageLevel` (evidence only) |
| Reading access level (reading-subject placement) | floors `readingDemand` — text difficulty follows what the learner can READ, while objectives stay at the target |
| Baseline `modalityFit` | visual/audio support ordering |
| Baseline `frustrationTolerance` | choice count, break policy, session length |
| Active accommodations (sourced; `required` never auto-faded) | read-aloud, reduced text, visual schedule, sensory breaks, AAC |
| Persisted scaffold rung (0–3) | `scaffoldLevel` via `RUNG_TO_TIER` (3→high, 2→moderate, 1→light, 0→independent) |
| Functioning level | shapes ACCESS fields only — never the language band, never the target |

Explicitly rejected inputs: diagnosis labels, AAC-as-comprehension,
response mode as a cognitive signal. Pinned by negative tests in
`packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts`.

## Output: the 13-field `AccessPlan`

`languageComplexityLevel`, `readingDemand`, `visualSupport`, `audioSupport`,
`responseMode`, `choiceCount`, `stepSize`, `examplesRequired`, `hintPolicy`,
`promptHierarchy`, `breakPolicy`, `estimatedSessionLengthMinutes`,
`scaffoldLevel` — plus an `AdaptationExplanation[]` trail: every field that
deviates from defaults carries the evidence that caused it, and those
explanations are persisted to `adaptive_explainability_events` with
learner-, parent- and teacher-facing summaries.

## Two-axis leveling (the core mechanic)

For a Grade-4 target with Grade-2 reading access:

- `languageComplexityLevel` = the delivery band (sentence structure and
  vocabulary the learner can process);
- `readingDemand` = floored to the reading access level (what the learner
  can decode), independent of the subject band — a strong-math/weak-reading
  learner gets grade-band math with low-reading text;
- the OBJECTIVE (standard, unit, skill) stays anchored to the target grade.

Downstream this becomes the generation instruction "teach the grade-4
objective, write it at a grade-2 reading level", enforced by the
Flesch-Kincaid readability gate with corrective regeneration
(`services/ai-svc/src/ai_svc/services/quality_gate.py`).

## Motor/assisted response modes

`aac`, `switch`, `eye_gaze`, `partner_assisted` set `responseMode` and
response affordances ONLY. The resolver never lowers the language band for
them, and the tutor prompt contract adds: "NEVER treat the response mode as
a signal of comprehension" (`prompt_builder.py::_build_access_plan_block`).

## Known limits

- `hintPolicy`, `promptHierarchy`, `breakPolicy` and
  `estimatedSessionLengthMinutes` are resolved and persisted but not yet
  enforced by a downstream gate (rendered into the prompt contract only).
- The learner client renders scaffold supports and read-aloud; it does not
  yet vary the response surface by `responseMode`.
