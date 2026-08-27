# Curriculum Sync + Holiday Learning — baseline call graph (pre-program)

Snapshot of how curriculum decisions flowed BEFORE the syllabus-sync
program landed (verified against `main` at program start, 2026-08-27).
The gap ledger (`gap-ledger.json`) indexes each defect; the target
architecture (`target-architecture.md`) describes the shipped state.

## Call graph as found

| Flow | Entry | Path (as found) | Defect |
|---|---|---|---|
| Teacher publication | `POST /api/teacher/curriculum/versions/:id/publish` (family-svc `curriculum-workspace.ts`) | route-local INSERT/UPDATE sequence, no lock, no idempotency key, no outbox; superseded windows overlapped the cutover day | GAP-5 |
| District publication | identity-svc `district.ts` publish route | separate route-local sequence duplicating (and drifting from) the teacher path | GAP-5 |
| Curriculum resolver | brain-svc `services/curriculum_resolver.py` | candidate query keyed on scope ids only; source `verification_status` fetched but not applied; broad `except Exception` collapsed store failures into `[]` → grade-level fallback | GAP-4 |
| General sessions | learning-svc `routes/sessions.ts` | called brain-svc curriculum-context + tutor external focus inline (route-local policy) | GAP-3 |
| Adaptive Lesson Shell | learning-svc `routes/lesson-shell.ts` | planned from `brain_states.curriculum_alignment` + internal skill graph; never consulted the live resolver; wrote none of the ten `lesson_sessions` curriculum columns | GAP-1, GAP-2 |
| Tutor sessions | tutor-svc `chat.ts` / `homework.ts` | resolver-first read added in GEN-ED Phase 7 BUT with an unconditional legacy `curriculum_uploads` fallback | GAP-6 |
| Classroom Sync focus | integration-svc `internal-instructional-focus.ts` | consumed by sessions.ts only — the Lesson Shell never saw approved focus | GAP-1/3 |
| Parent curriculum hub | family-svc `curriculum-hub.ts` → web/mobile hubs | truth-table read only; no holiday-plan workflow existed | GAP-9 |
| Pacing generation | brain-svc `routes/pacing.py` | manual generate only; publication events never created/rebased plans; calendars strictly learner-scoped | GAP-7, GAP-8 |
| Mobile TutorStage | `apps/mobile/src/screens/TutorStage.tsx` | shared `useLessonSession` machine (good) — inherited the same missing curriculum plane as web | GAP-1 |
| CI gate | `scripts/check-adaptive-no-bypass.mjs` | pinned planner wiring but not canonical-target resolution or provenance pins | GAP-11 |

## Stores as found

- `curriculum_sources / curriculum_versions / curriculum_version_units /
  curriculum_unit_objectives / curriculum_objective_standards /
  curriculum_assignments` — the canonical lifecycle (present, underused).
- `curriculum_uploads` (tutor-svc legacy weekly focus) and family-svc
  `syllabus` route — still runtime-authoritative in tutor flows (GAP-6).
- `school_calendars(+terms/breaks)` — learner-scoped only (GAP-8).
- `learner_pacing_plans / learner_pacing_weeks` — manual generation only.
- `lesson_sessions` — carried the ten curriculum columns, all NULL from
  the Lesson Shell path (GAP-2).
- No holiday-learning tables existed (GAP-9).

## What was already sound (and was extended, not replaced)

- The shared `useLessonSession` client machine (web + mobile parity).
- The adaptive planner two-axis separation (target grade vs delivery
  level) with its `adaptive:no-bypass` gate.
- The transactional outbox (`adaptive_event_outbox`) + hash-chained audit
  (`appendAudit`).
- The Classroom Sync import/alignment/review model in integration-svc.
- The zero-tolerance release-gate engine (`scripts/run-all-audits.mjs`).
