# Adaptive Profile Schema

The canonical, persisted, versioned learner profile — the data backbone of the
three-concept separation (curriculum target / access level / mastery level).

Contract owner: `packages/pedagogy/src/adaptive/types.ts` (`LearnerAdaptiveProfile`).
Storage: `packages/db/src/schema/adaptive.ts`, migration `packages/db/drizzle/0151_adaptive_learning_core.sql`.
Writer: `services/assessment-svc/src/services/adaptive-profile-writer.ts`.
Read API: `GET /api/baseline/:learnerId/adaptive-profile` (`services/assessment-svc/src/routes/baseline-run.ts`).

## Design rules

1. **Append-only versioning.** A revision inserts a new row with
   `profile_version = latest + 1` and `revision_reason`
   (`baseline | lesson_evidence | adult_edit | rebuild`). Nothing updates or
   deletes a previous version — every placement decision stays answerable
   against the profile that produced it.
2. **The target is never guessed.** If the enrolled grade cannot be resolved
   to a band, the writer returns `null` and the finalize path logs
   `adaptive_profile_skipped_unresolvable_grade` instead of inventing a
   target (`adaptive-profile-writer.ts` `composeAdaptiveProfileRow`).
3. **Baseline-honest access facts.** The baseline may assert only what it
   measured: reading difficulty ⇒ `requiresReadAloud`/`audioSupportRequired`;
   frustration tolerance ⇒ `choiceCountMax`; attention run length ⇒
   `instructionChunkSize`; processing speed ⇒ `processingTimeMultiplier`.
   Response mode, AAC, and sensory needs are adult-sourced facts (IEP,
   therapist, parent) — they are NEVER inferred from a placement score.

## `learner_adaptive_profiles` columns

| Column | Type | Semantics |
|---|---|---|
| `tenant_id`, `learner_id` | uuid | scoping |
| `profile_version` | int | append-only revision counter |
| `enrolled_grade` | text | normalized band (K…12) |
| `target_curriculum_grade` | text | the never-lowered anchor; equals enrolled band unless an authorized modified target exists |
| `curriculum_framework` | text | default `AIVO` |
| `schooling_mode` | text | `in_school \| homeschool \| hybrid \| not_in_school` |
| `academic_placements` | jsonb | `Record<canonicalSubjectKey, DomainPlacement>` |
| `access_profile` | jsonb | `AccessProfile` (13 presentation fields) |
| `cognitive_profile` | jsonb | `CognitiveLearningProfile` |
| `accommodations` | jsonb | `AccommodationEntry[]` — `required: true` entries are never auto-faded |
| `prerequisite_gaps` | jsonb | `PrerequisiteGap[]` |
| `evidence_provenance` | jsonb | `EvidenceSource[]` — where this revision's facts came from |
| `revision_reason` | text | what produced this revision |

## `DomainPlacement` — the three levels per subject

```ts
interface DomainPlacement {
  targetGrade: string;              // ALWAYS the curriculum anchor
  currentInstructionalLevel: string; // where instruction engages best (the ZPD frontier)
  currentIndependentLevel: string;  // demonstrated WITHOUT support (independent θ)
  currentSupportedLevel: string;    // reached WITH support (teach-prompt-retest)
  confidence: number;               // evidence-volume ramp (0.25 @ 4 items → 1.0 @ 8)
  evidenceSources: string[];        // e.g. ["baseline_adaptive", "supported_retest"]
  lastUpdatedAt: string;
}
```

Composition rules (`composeDomainPlacement`):

- `currentIndependentLevel = deliveryLevelFromTheta(subjectθ, enrolledBand)` —
  supported answers never touched θ, so this is a pure independent read.
- `currentSupportedLevel` rises exactly one band above independent when the
  supported-retest pass showed a boost (≥60% of retested misses answered
  correctly with support), clamped to `targetGrade`. Without a boost it
  equals the independent level — no ability is invented.
- `currentInstructionalLevel` = the supported level (instruction happens at
  the frontier).
- No input in this pipeline can lower `targetGrade`. Pinned by
  `services/assessment-svc/test/adaptive-profile-writer.test.ts`.

## Companion tables (per-lesson adaptation data)

- `adaptive_lesson_plans` — one row per planned lesson: `target_standard`
  (CurriculumTarget), `access_plan` (AccessPlan), `prerequisite_bridge`,
  `scaffold_start/_end`, `mastery_evidence_plan`, `planner_version`.
- `adaptive_mastery_evidence` — honest per-(session, skill) outcomes with
  `support_level`, `standard_code` (null for bridge skills), `outcome`
  (six-state), `confidence`.
- `adaptive_explainability_events` — every adaptation decision with
  learner/parent/teacher-facing summaries (see
  `explainability` section of `adaptive-lesson-planner.md`).

## Known limits

- Lesson evidence does not yet append profile revisions; only baseline
  finalize writes (`revision_reason = "baseline"`).
- `brain_states.active_accommodations` (untyped tokens) is not yet migrated
  into sourced `AccommodationEntry` rows.
- Planners still read the fragmented views (`learner_profiles`,
  `brain_states`) rather than the canonical row; the canonical row is
  currently the system of record for baseline placements only.
