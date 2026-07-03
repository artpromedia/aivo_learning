# Learning Brain → Tutor Adaptation

How the versioned, parent-approved learning brain feeds the lesson shell: the `adaptation-profile-v1` model, the learner-safe render profile, and the deterministic fallback.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Code: `services/brain-svc/src/brain_svc/{services/adaptation_profile.py, routes/adaptation.py}` · `packages/lesson-shell/src/adaptation.ts` · consumer: `services/learning-svc/src/routes/lesson-shell.ts` (`fetchAdaptationProfile`)
> Companions: [adaptive-tutor-lesson-shell](./adaptive-tutor-lesson-shell.md) · [lesson-selection-composition](./lesson-selection-composition.md) · [python-learning-runtime-gap-audit](./python-learning-runtime-gap-audit.md)

## The learning brain: `brain_states`

The learning brain is the versioned `brain_states` row per learner: `mastery_levels` (per-subject 0–1 or 0–100), `functioning_level_profile` (`STANDARD / SUPPORTED / LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC`), `active_accommodations` (machine tokens), `curriculum_alignment` (incl. `grade_band`), IEP/sensory profiles, and an `approval_status`. It is **parent-governed**: rows are created as `pending_parent_review` and only `approved` or `amended` brains admit a lesson — anything else surfaces the `missing_brain` prepare state with `stateContext.reason: "pending_parent_approval"` (see [adaptive-lesson-api](./adaptive-lesson-api.md)). Versions increase on rebuilds; the highest version wins on read.

### The assessment → brain pipeline (already exists)

Brains are built by brain-svc's `clone_pipeline.py` (`clone_brain`), which already existed before this pass:

- **Parent assessment** intake seeds the functioning level (`derive_functioning_level`), accommodations, active tutors, IEP profile backfill and sensory profile — via per-level `SEED_TEMPLATES` (e.g. `SUPPORTED` seeds `extended_time, text_to_speech, simplified_language`).
- **The adaptive baseline** ("Discovery Adventure") folds in as `source: "discovery_adventure"` — `_compute_mastery_from_discovery` seeds `mastery_levels`, and completion is recorded in the episodic log (`discovery_adventure_completed`). The baseline's per-subject θ placements land in `learner_profiles.subject_thetas` / `baseline_completed_at`.
- **Collaborator insights** (accepted caregiver/therapist/teacher input) fold into accommodations + tutors with an XAI explanation record.
- Rows insert as `pending_parent_review` with version 1; parents approve/amend/rollback (see `docs/brain-clone-state-machine.md` and `docs/brain-profile-provenance.md`).

This pass adds no new brain-building; it adds a **read model** over the existing brain.

## `adaptation-profile-v1` — the versioned tutor-adaptation model

`GET /api/brain/{learner_id}/tutor-adaptation/{tutor_slug}` (brain-svc, `routes/adaptation.py`) derives a `TutorAdaptationProfile` per (learner × tutor). The derivation itself (`services/adaptation_profile.py`) is **pure** — the route loads rows, the module computes. It deliberately **mirrors the TS engine fallback line-for-line** (same flag map, same floors, same banding, same pacing, same authored strings) so both pathways emit the same camelCase shape defined in `packages/lesson-shell/src/types.ts`.

### Inputs

| Input | Source | Used for |
|---|---|---|
| `brain_states` (latest version) | `mastery_levels`, `functioning_level_profile.level`, `active_accommodations`, `curriculum_alignment.grade_band`, `version` | flags, floors, mastery banding, grade resolution, provenance |
| `learner_profiles` | `subject_thetas`, `baseline_completed_at`, `frustration_tolerance` | θ banding (wins over mastery), pacing supports, provenance |
| `learners` | `tenant_id`, `grade_level` | tenancy + grade fallback |
| Informant assessments | presence-only probes of `parent_assessments` / `teacher_assessments` / `therapist_assessments` | `provenance.informantAssessments` (the payloads never leave brain-svc) |

### Flag derivation

1. Start from all-false flags except `voiceSupport: true`.
2. Map normalized accommodation tokens → flags (`ACCOMMODATION_FLAGS`): e.g. `read_aloud/text_to_speech → readAloudAuto`, `chunking/smaller_steps → chunking`, `reduced_choices/fewer_choices → reducedChoices`, `large_text/large_print → largeText`, `visual_supports/picture_supports → visualsFirst`, `simplified_language → simplifiedCopy`, `frequent_breaks/movement_breaks → breakReminders`, `extended_time → extraWaitTime`, `voice_input/speech_support → voiceSupport`. Tokens are normalized to lowercase snake_case; string or `{type}`/`{name}` object forms both accepted.
3. **Functioning-level floors** (supports apply even when accommodations were never itemized):
   - `SUPPORTED | LOW_VERBAL | NON_VERBAL | PRE_SYMBOLIC` → `chunking`, `visualsFirst`, `breakReminders`;
   - `LOW_VERBAL | NON_VERBAL | PRE_SYMBOLIC` additionally → `readAloudAuto`, `reducedChoices`, `largeText`, `simplifiedCopy`, `confidenceGoal`.
4. **Baseline refinement**: `frustration_tolerance == "low"` → `breakReminders` + `confidenceGoal`.

### Difficulty banding (`bandFromMastery`)

A numeric baseline θ for the tutor's subject family **overrides** the coarse mastery band:

| θ (subject theta) | Band | | Subject mastery (0–100) | Band |
|---|---|---|---|---|
| ≤ −1 | `below_grade` | | < 35 | `below_grade` |
| −1 < θ < −0.25 | `approaching_grade` | | 35–59 | `approaching_grade` |
| −0.25 ≤ θ < 1 | `on_grade` | | 60–84 | `on_grade` |
| ≥ 1 | `above_grade` | | ≥ 85 | `above_grade` |

No evidence at all → `approaching_grade` (safe middle). Subject family keys via `subjectFamilyKey` (`math`, `ela`, `science`, `social_studies`, else slugified). 0–1 mastery values are scaled ×100; `{mastery: n}` object values accepted.

Pacing: `slow` when heavy-support level or low frustration tolerance; `fast` when `above_grade`; else `moderate`. Preferred scaffolds: `["visual_first","worked_example"]` when `visualsFirst`, else `["worked_example"]`.

### Provenance

Every profile carries its evidence:

```jsonc
"provenance": {
  "model": { "name": "adaptation-profile", "version": "1" },   // fallback: "adaptation-profile-fallback"
  "brainStateVersion": 4,
  "baselineAssessmentId": null,
  "baselineCompletedAt": "2026-06-20T…",
  "informantAssessments": ["parent", "teacher"]                 // presence only
}
```

learning-svc snapshots `adaptationProvenance` + `difficultyBand` into `lesson_sessions.brain_context_snapshot` at prepare, so every session records which model shaped it. Reading the profile as a non-parent role records a FERPA cross-role disclosure (ADR 0042 §5, `_maybe_record_disclosure`).

Route errors: `404` unknown tutor slug; `404` when the learner has no brain state (learning-svc maps brain absence to the `missing_brain` prepare state — it reads `brain_states` directly and gates *before* calling this endpoint). The endpoint itself does not gate on baseline; the `baseline_required` state is enforced in learning-svc's prepare chain.

## The learner-safe render-profile rule

The client **never** receives the `TutorAdaptationProfile`. It receives only the derived `RenderProfile`: ten boolean flags (`readAloudAuto, chunking, reducedChoices, largeText, visualsFirst, simplifiedCopy, breakReminders, confidenceGoal, voiceSupport, extraWaitTime`), up to five learner-friendly support chips ("Read aloud", "Smaller steps", "Fewer choices", "Bigger words", "Picture supports", "Simple words", "Break reminders", "No rush"), and one authored `brainLine` for the Made-for-you card (e.g. "I'll break this into smaller steps with pictures — that's how you learn best.").

**Hard rule (specs/03 §4):** no diagnoses, IEP language, internal functioning levels, or percentiles in any string either derivation produces. `brainWhy`/`brainLine` strings are authored copy, never model output. The single exception is the machine `accommodations` token list, which is server-consumed only. Enforced by leak audits:

- `packages/lesson-shell/tests/engine.test.ts` — "never leaks clinical labels into learner-safe strings" (regex over every derivable output for a heavy-support brain);
- `services/brain-svc/tests/test_adaptation_profile.py` — the mirrored Python leak audit;
- `packages/lesson-shell/tests/templates.test.ts` — the same regex over all authored template copy;
- `services/learning-svc/tests/lesson-shell.test.ts` — asserts the prepare payload's render profile contains no `diagnos|iep|functioning` match.

## Deterministic fallback + degradation

`fetchAdaptationProfile` in learning-svc calls brain-svc first (requires `INTERNAL_SERVICE_TOKEN`; `BRAIN_SVC_URL`, default `http://localhost:3002`; 3-second timeout; response sanity-checked for `renderProfile` + `difficultyBand`). On any failure it logs `lesson_shell.adaptation_degraded` and runs `deriveAdaptationProfile` from `packages/lesson-shell/src/adaptation.ts` against the brain row learning-svc already fetched — **same flags, same floors, same banding, same authored strings**, provenance model `adaptation-profile-fallback/1`. Lesson start therefore never hard-depends on a second Python round-trip, and the in-process (PGlite) topology — which cannot call Python — uses the fallback as its only pathway. When no brain exists at all (sample/non-adaptive contexts), `standardRenderProfile()` provides the clean default (all flags off except `voiceSupport`).
