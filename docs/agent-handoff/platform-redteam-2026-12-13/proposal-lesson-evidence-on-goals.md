# Proposal: Lesson Evidence Context on IEP Goals Measured in Another Unit (Gate B — DV2-11 / SE-03)

**Status:** Proposal only — awaiting owner decision (Rule 11). Nothing of this proposal is built.

## Problem

A lesson mastery result from `learning-svc` is a model-estimated probability in `[0, 1]` (`unit: "mastery_probability"`). `iep-svc` deliberately records it into the goal's measured observation series only when the goal's active measurement plan uses `mastery_probability` (`isCompatibleMasteryMeasurement`, `services/iep-svc/src/lib/evidence-ingestion.ts:226-240`). Most team-authored goals are measured in `%`, `words_per_minute`, `trials_correct`, or rubric scores, so even after DV2-11 lets staff attach a real serving lesson skill, lesson completions still do not appear beside those goals.

## Core Invariant (Unchanged — IEP-10)

A model's probability estimate **never** enters a team-measured progress series, **never** changes a goal's progress status (`on_track`, `insufficient_data`, etc.), and **never** prints as a measured figure in a legal progress report.

## Proposed Experience (Teacher & Parent)

Beside any goal whose `skillRefs` match a serving lesson skill and whose active measurement plan uses a unit other than `mastery_probability`, show a clearly separated **"Lesson Practice Context (Estimate)"** card beneath — never inside — the measured progress chart:

- **Label & disclaimer:** "Estimate from independent AIVO lessons — not counted toward IEP goal progress or progress reports."
- **Data shown:** Linked skill title (resolved from `SERVING_GRAPHS`), most recent lesson estimate (`0–100%` rounded display with explicit "model estimate" tag), count of recent independent lesson completions in the last 30 days, and last practiced date.
- **No action / no auto-promotion:** Teachers can use it as instructional context when deciding whether to run a real team probe; parents see the exact same clearly separated context card so both sides share one truthful picture without mistaking lesson estimates for IDEA progress data.

## Required Changes (If Approved)

1. **`iep-svc`:**
   - Do **not** insert lesson estimates into `sped_observations` when the measurement plan unit is incompatible.
   - Add a read-only projection endpoint `GET /api/iep/goals/:goalId/lesson-context` (gated on existing goal read authz) that queries `learning-svc`'s internal read or a small dedicated `sped_lesson_skill_context` summary table keyed by `(tenant_id, learner_id, skill_graph_id, skill_id)` storing only `(latest_probability, completion_count_30d, last_practiced_at, updated_at)`.
2. **Migration?**
   - **Option A (No migration):** `iep-svc` fetches the learner's latest mastery summary for the goal's `skillRefs` from `learning-svc` via an internal service-token read at request time, returning `unavailable` cleanly if `learning-svc` is unreachable. Zero new tables, zero migrations.
   - **Option B (Small migration):** One read-model table `sped_lesson_skill_context` updated by the existing `mastery_evidence` consumer so `iep-svc` stays self-contained during `learning-svc` outages.
   - **Recommendation:** **Option A first** (no migration, no duplicated mastery state, explicit unavailable state on service failure).
3. **Web & Mobile Screens (Codex / Antigravity):**
   - Render the separated "Lesson Practice Context (Estimate)" panel only when `lessonContext.status === "ready"`, never blended into the measured series chart or progress-report PDF.

## Decision Needed from Owner

Approve **Option A** (separate non-progress lesson context card, no migration, never in progress reports) or **Option B** (separate non-progress card backed by a small `iep-svc` summary table), or keep lesson results hidden on non-`mastery_probability` goals.
