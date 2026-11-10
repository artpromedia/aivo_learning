# be-serving progress

Branch: `devin/1794335004-sca-be-serving` (base `devin/1794335004-syllabus-classroom-alignment`).
Scope: contract section 6 — SG08, SG11, SG12, SG13.

## Done

- **SG08 prompt** — `services/ai-svc/.../prompt_builder.py` renders the lesson role
  (bound / bridge / unbound), target skill, prerequisite bridge, teacher constraints and
  source anchor. Source text is normalised, bounded, quoted data; the prompt says it is
  not instructions. Unknown binding fails closed to practice-only.
- **SG08 propagation** — `teacherConstraints` + `sourceAnchor` flow resolver
  (brain-svc `curriculum_resolver.py`, learning-svc `instructional-target.ts`) →
  `@aivo/pedagogy` `CurriculumTarget` / `LessonInstructionContract` →
  `lesson-script-generator.ts` AI context **and** the script grounding (cache) key.
  Each objective keeps its own constraints; unbound targets carry none.
- **SG13** — `services/learning-svc/src/services/objective-alignment-gate.ts`: a
  deterministic concept-family gate in the grounding chain (`grounding-gates/3`). A
  lesson whose scored steps are a different concept than the requested objective is
  rejected (`grounding_gate_failed`, not cached, not served) even when the ids are
  echoed; undecidable cases are `not-run` and the receipt says
  `semanticAlignment: "unverified"`. The fake generator is source-discriminating and has
  a `wrongConcept` hook that reproduces the audited defect.
- **SG11 store + brain-svc** — migration `0395_pacing_application_receipts` (+ down,
  journal, destructive export, drizzle schema). brain-svc writes a `pending` receipt in
  the event transaction, drives the fan-out from it, resumes on replay, reconciles in a
  5-minute loop and via `POST /api/brain/pacing/internal/pacing-receipts/reconcile`,
  waits for a scheduled assignment's effective date, halts on supersede/end and treats a
  published event delivered after `ended` as stale.

## In progress

- SG11 family-svc `GET /api/teacher/curriculum/versions/:versionId/application-status`.

## Next

- SG12 tutor-svc agent session open: achieved `rung` + `degradedReason`.
- Contract notes, final checks.

## Evidence not run

- Real model generation (every generator used is the deterministic fake).
- Real parser, real outbox drain worker / broker, browser, native, deployed.
