# Python Learning Runtime — Gap Audit & Scope Decision

> Audit date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Companion to `docs/adaptive-tutor-lesson-shell-gap-audit.md`.

## Scope decision: extend the existing Python learning backend, don’t duplicate it

The brief allowed two paths: “If a Python backend or learning service already exists, **extend it
using the repo’s conventions**. If no Python learning backend exists, add a new service.”

This repo **already has a Python learning backend**, split across four FastAPI services that share
the Drizzle-owned Postgres schema (`packages/db`, no Alembic — migrations are Drizzle SQL):

| Service | Language | Learning-model responsibility today |
|---|---|---|
| `services/brain-svc` | Python/FastAPI/SQLAlchemy | The **learning brain**: versioned `brain_states` (mastery levels, functioning profile, IEP profile, accommodations, curriculum alignment), built by `clone_pipeline.py` from parent assessments + the completed baseline (`discovery_adventure`), parent approve/amend/rollback, richest read `GET /api/brain/{learner}/context` |
| `services/mastery-svc` | Python/FastAPI/SQLAlchemy | **Skill-mastery estimation**: BKT (default) / DKT knowledge tracing over `learner_skill_mastery` + `mastery_observations`; `POST /observe`, `GET /next-skill`, `GET /difficulty-target` |
| `services/ai-svc` | Python/FastAPI/LiteLLM | LLM generation gateway (lesson prose, baseline items, parent summaries) with quality gates |
| `services/curriculum-svc` | Python/FastAPI | Curriculum frameworks/skills/prereq graph lookup |

Standing up a **new** `services/learning-runtime` Python service that owns session rows,
entitlement checks and scoring would have created a *second* session store and a *second*
entitlement enforcement path parallel to the production ones (session lifecycle + weekly-usage
ledger live in `services/learning-svc` + `@aivo/entitlement-runtime`, exercised by DB-backed CI),
and a *third* copy of the lesson engine (the default e2e topology runs the web app’s in-process
PGlite backend, which cannot call a Python process). That violates the repo’s own “extend rather
than duplicate” rule and the brief’s “do not bypass the current web/BFF/auth system”.

**What this pass does instead:**

1. **brain-svc (Python) gains the tutor-adaptation model** — a new versioned, deterministic,
   testable model (`adaptation-profile-v1`) exposed at
   `GET /api/brain/{learner_id}/tutor-adaptation/{tutor_slug}`:
   inputs `brain_states` (+ snapshot provenance), `learner_profiles` (adaptive-baseline θ,
   modality fit, frustration/attention), parent/teacher/therapist assessment linkage;
   outputs the `TutorAdaptationProfile` + **learner-safe render profile** consumed by lesson
   composition. Raw diagnoses/IEP labels never leave the service.
2. **mastery-svc (Python) remains the mastery estimator** — lesson completion keeps feeding
   per-skill observations through the existing `emitMasteryObservations` seam (BKT update per
   graded answer), now with real per-skill evidence from the shell instead of beat counts.
3. **ai-svc (Python) remains the generation/summarization seam** — deterministic script
   composition never blocks on it; parent-note composition reuses `agent/parent_summary.py`
   patterns where enabled.
4. **Session orchestration, entitlement gating, scoring and persistence** live in the
   TypeScript learning runtime (`packages/lesson-shell` engine + `services/learning-svc`
   routes + the web in-process fallback), where the production gates already are.

## Gap table

Format: `Area | Existing Implementation | Gap | Required Fix | Files/Modules | Test Coverage | Status`

| Area | Existing Implementation | Gap | Required Fix | Files/Modules | Test Coverage | Status |
|---|---|---|---|---|---|---|
| Learning-brain read model | `GET /api/brain/{id}/context` (brain + IEP + sensory + functioning + milestones) | No tutor-scoped adaptation output; consumers re-derive ad-hoc | Add versioned `tutor-adaptation` route + pure derivation module with provenance | `services/brain-svc/src/brain_svc/routes/adaptation.py`, `services/adaptation_profile.py`, `models/schemas.py` | pytest (derivation matrix, leak audit, provenance) | Fixed |
| Render-profile safety | Accommodations stored raw in `brain_states` | Raw IEP/diagnosis labels must never reach learner UI | Derivation emits flags only (`read_aloud_auto, chunking, reduced_choices, large_text, visuals_first, simplified_copy, break_reminders, confidence_goal, voice_support, extra_wait_time`) | same | pytest leak audit | Fixed |
| Difficulty band | `learner_profiles.subjectThetas` + `curriculum_alignment` | No single difficulty-band decision for tutors | `difficulty_band` (below/approaching/on/above grade) from per-subject θ placement with deterministic tie-rules | same | pytest | Fixed |
| Assessment provenance | `brain_states` built from parent assessment + baseline; snapshots versioned | Adaptation output doesn’t cite evidence | `provenance` block: brain version, baseline id/date, informant assessment kinds present | same | pytest | Fixed |
| Mastery estimation | mastery-svc BKT/DKT `POST /observe` | Fed subject aggregates only (beat counts) | Shell completion emits **per-skill** graded observations (existing seam `emitMasteryObservations`) | `services/learning-svc/src/routes/lesson-shell.ts` | learning-svc integration test | Fixed |
| Lesson composition (Python) | ai-svc generates prose; no script composer | Composition v1 is deterministic in the shared TS engine (see companion audit) so the PGlite/e2e topology runs it; brain-svc supplies the adaptation inputs | Documented interface: composition consumes `TutorAdaptationProfile`; a Python composer can implement the same contract later behind `POST /sessions/prepare` without schema change | `packages/lesson-shell/src/compose.ts` (contract), this doc | engine unit tests | Not applicable with reason (deterministic composer lives in the shared engine; Python owns the adaptation model feeding it) |
| Alembic/migrations | No Alembic anywhere; Drizzle SQL owns schema | None — repo convention | New tables via `packages/db` Drizzle migration (see companion audit) | `packages/db/drizzle/*` | migrations CI | Fixed |
| Python QA gates | Ruff configured at root; pytest per service | New Python code must pass both | `ruff check` + `ruff format --check` + `pytest` for brain-svc run in verification | root `pyproject.toml` | verification log | Fixed |

## API contract (Python side)

`GET /api/brain/{learner_id}/tutor-adaptation/{tutor_slug}` → `200`:

```jsonc
{
  "model": { "name": "adaptation-profile", "version": "1" },
  "learnerTenantId": "…",
  "tutorSlug": "nova",
  "subject": "Mathematics",
  "gradeLevel": "3",
  "targetGradeLevel": "3",
  "currentAbilityLevel": "approaching_grade",
  "difficultyBand": "approaching_grade",
  "masteryBySkill": { "math": 0.62 },
  "confidenceBySkill": { "math": 0.7 },
  "strengths": ["…"], "needs": ["…"],
  "accommodations": ["read_aloud_auto", "chunking"],
  "preferredScaffolds": ["visual_first", "worked_example"],
  "pacing": "moderate",
  "renderProfile": {
    "readAloudAuto": true, "chunking": true, "reducedChoices": true,
    "largeText": false, "visualsFirst": true, "simplifiedCopy": false,
    "breakReminders": true, "confidenceGoal": false,
    "voiceSupport": true, "extraWaitTime": false
  },
  "provenance": {
    "brainStateVersion": 4,
    "baselineAssessmentId": "…", "baselineCompletedAt": "…",
    "informantAssessments": ["parent", "teacher"]
  }
}
```

`404` when the learner has no brain state (maps to the shell’s `missing_brain` prepare status);
`409 baseline_required` when the brain exists but the subject baseline is incomplete.

Degradation: learning-svc calls this endpoint through the existing brain-svc client with the
existing `DegradationTracker`; on unavailability it falls back to the engine’s deterministic
derivation from the `brainContextSnapshot` it already fetches — same flags, same safety rules —
and records the degradation, so lesson start never hard-depends on a second Python round-trip.
