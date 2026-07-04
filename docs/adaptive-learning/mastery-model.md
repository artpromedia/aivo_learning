# Mastery Model

Mastery is WHAT the learner has demonstrated, AT WHAT SUPPORT LEVEL. The
model never conflates "can't yet", "can with help", and "couldn't access the
question" — those are three different facts with three different responses.

Classifier: `classifyMasteryOutcome` — `services/learning-svc/src/services/adaptive-lesson-planner.ts`.
Storage: `adaptive_mastery_evidence` (per session × skill), `learner_skill_mastery` + `mastery_observations` (BKT, flag-gated).
Baseline layer: independent vs supported placement levels — see `adaptive-profile-schema.md`.

## The six honest states (`MasteryEvidenceOutcome`)

| State | Meaning | Classification rule |
|---|---|---|
| `mastered_independent` | met the standard without support | ≥80% unaided, no support signals, rung ≤ 1 |
| `mastered_with_support` | met the standard WITH scaffolds | high ratio at rung ≥ 2 or with supported steps |
| `emerging` | partial success at the target skill | middle ratio band |
| `prerequisite_gap` | the gap is below the target skill | low ratio on a bridge skill |
| `access_barrier` | the presentation failed, not the learner | low ratio + accessibility fallback events; never recorded as low ability |
| `not_assessed` | no evidence this session | zero attempts |

Hard rules:

- **Bridge skills never credit the standard** — their evidence rows carry
  `standard_code = null`. A grade-4 skill is never "mastered" via its
  grade-2 prerequisite.
- **Support is visible everywhere**: solve-together steps flow to BKT as
  `source: "lesson_step_supported"`
  (`services/learning-svc/src/services/mastery-signal-emitter.ts`), and the
  scaffold rung in force is stamped on every evidence row
  (`support_level`).

## Two time-scales

1. **Per-lesson evidence** (`adaptive_mastery_evidence`) — the honest record
   of each session: attempted/correct/hints, modality, outcome, confidence.
   This is what explainability and the adult surfaces read.
2. **Continuous tracing** (BKT, `services/mastery-svc`) — per-(learner,
   skill) probability estimates updated from item-level observations;
   currently behind `AIVO_MASTERY_MODEL_ENABLED`.

## Honest aggregation (adult surfaces)

`GET /api/learning/learners/:learnerId/progress-to-grade-level` aggregates
DISTINCT skills by their LATEST outcome — a skill that moved from
`emerging` to `mastered_independent` counts once, in its current bucket,
never twice. The parent card renders exactly these buckets
("mastered independently / mastered with support / still growing").

## Baseline connection

At intake, the dynamic-assessment pass gives every subject two levels:
`currentIndependentLevel` (θ from unaided answers only) and
`currentSupportedLevel` (one band up when the teach-prompt-retest pass
showed support unlocks the missed items). Lesson evidence then moves the
learner along the support axis: `mastered_with_support` at a rung, fades,
then `mastered_independent` — mastery grows as support fades.

## Known limits

- `modality` is a column on evidence rows but not yet populated by
  `persistMasteryEvidence`; `hints_used` is currently 0.
- The six states are not yet the sequencer's input (it consumes the
  `masteryAfter ≥ 70` fold); wiring the evidence store into selection is the
  top remaining loop-closure item (gap matrix R09).
- No per-standard rollup table yet — rows are per-lesson evidence, and the
  read API computes the rollup on demand.
