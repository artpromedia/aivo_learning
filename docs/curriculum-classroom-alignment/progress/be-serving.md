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

- **SG11 family-svc** — new route file `routes/curriculum-application-status.ts`:
  `GET /api/teacher/curriculum/versions/:versionId/application-status`, answered from
  the receipts (and the publication outbox row when no receipt exists). Teacher-only,
  owner-only (404 otherwise), 503 instead of a fabricated status.
- **SG12** — `POST /api/tutor/agent/session/open` returns the achieved `rung`
  (`full` only with a bound plan, else `conversation`), a closed `degradedReason` and an
  additive `binding` object; the open audit row records the same.
- Contract notes: `docs/curriculum-classroom-alignment/contracts/be-serving.md`.

## In progress

- Nothing.

## Next / not done

- SG12 second half: the `teacher_assigned` lesson-mode entry losing assignment targeting
  lives in learning-svc (`assignment-entry.ts` / `routes/lesson-shell.ts`), outside this
  lane's files — not changed.
- No client reads the new open `rung` / `degradedReason` / `binding` or the
  application-status route yet (frontend lanes).
- The objective-alignment gate is English, maths concept families only; everything else
  is `unverified`, not judged.

## Tests run locally (Postgres `aivo_sca_serving`, migrated through 0395)

- ai-svc `tests/test_curriculum_grounded_generation.py` — 145 passed.
- learning-svc `tests/sg13-objective-alignment-gate.test.ts` — 12/12; full suite
  1226/1228 (the 2 failures are unbuilt workspace packages, not this change).
- brain-svc full suite — 1003 passed, incl.
  `tests/test_sg11_pacing_application_receipts_realdb.py` (19, real Postgres).
- family-svc `test/sg11-curriculum-application-status.test.ts` — 6/6 (real Postgres),
  plus the existing curriculum publication / lifecycle / bx06 suites — 38/38 total.
- tutor-svc full suite — 1597/1599; `tests/agent-session-route.test.ts` 49/49. The 2
  failures are environmental and in files this change does not touch:
  `agent-domain-code` (the sandbox child inherits this VM's `PYENV_*` / `PATH` vars) and
  `e3-homework-problem-session-complete` (`@aivo/audit-svc` dist not built here).
- `pnpm --filter @aivo/db db:check:down` — OK.

## Evidence not run

- This branch merged with be-ingestion (migration 0392 columns holding real parsed
  constraints/anchors) — column names and stored shape were compared by reading that
  branch, not by running the two together.

- Real model generation (every generator used is the deterministic fake).
- Real parser, real outbox drain worker / broker, a running brain-svc ↔ family-svc
  pair, browser, native, deployed.
- Repo ESLint (binary not installed in this environment); `tsc --noEmit` and `ruff`
  were run instead.
