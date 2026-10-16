# Operator handoff — PR 1 (traceability, reproductions, instruction contract, target/bridge separation)

Mission: Devin implementation prompt attached to the 14 Oct 2026 red-team
review. This PR is the first of the seven in the prescribed merge order and
also carries the pure-logic parts of PR 2 (curriculum-grounded selection,
cache binding, evidence preservation), PR 3 (web-local fallback restriction)
and PR 5 (canonical evidence state, scaffold evidence floor) because they
share the same resolver/planner/generator files and splitting them would
have duplicated the contract. Workstream 8 (experience design) landed in
the follow-up commit on the same branch once the design handoff arrived; see
[ws8-design-implementation.md](./ws8-design-implementation.md).

The five states below are kept separate on purpose. Nothing here collapses
them into "ready".

## 1. Source implemented (this PR)

| Area | Change | Files |
|---|---|---|
| Resolver truth (R02) | `targetStatus` / `objectiveGradeBand` / `creditsTargetGrade` / `remediation` on `CurriculumTarget` | `packages/pedagogy/src/adaptive/{types,curriculum-target}.ts` |
| Instruction contract (WS1) | `buildLessonInstructionContract`, `checkLessonConformance`, `contentAccessFingerprint`, `skillCodeMatchesSkill`; `PROGRESSION_POLICY` | `packages/pedagogy/src/adaptive/{instruction-contract,progression-policy}.ts` |
| Planner | bridge labelling of below-target skills; enriched bridge entries; contract + conformance persisted | `services/learning-svc/src/services/adaptive-lesson-planner.ts` |
| Prepare route | contract built before selection; objective-first selection; conformance on every source; `record`/`enforce`; canonical evidence state for mastered set and snapshots | `services/learning-svc/src/routes/lesson-shell.ts`, `services/instruction-contract-enforcement.ts`, `services/skill-evidence-state.ts` |
| Generation + cache (R03/R04) | `curriculumContextFor`, `scriptGroundingKey`, `generation_inputs`, `cached_inputs_mismatch`, `required_sources_missing`, receipt `cacheProvenance` | `services/learning-svc/src/services/{lesson-script-generator,grounding-receipt}.ts` |
| Authored selection (WS3) | `selectLesson({ objective })`, `objectiveBinding` | `packages/lesson-shell/src/{select,types}.ts` |
| Scaffold floor (R07) | evidence-volume floor in both runtimes | `services/learning-svc/src/services/scaffold-fading.ts`, `services/brain-svc/src/brain_svc/services/inbox.py` |
| Web-local restriction (R05) | production refusal unless explicitly opted in | `apps/web/src/server/services/lesson-shell/{serve-policy,store}.ts` |
| Schema | migration `0306_instruction_contract_grounding_key` (+ down, + destructive-exports entry) | `packages/db/drizzle/…`, `packages/db/src/schema/{lesson-shell,adaptive}.ts` |
| Gates | `scripts/check-adaptive-no-bypass.mjs` extended (contract, selection, generator key, scaffold floor, brain mirror, web-local guard, repro tests) | |
| Env | `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT`, `AIVO_WEB_LOCAL_LESSON_SHELL` registered | `docs/devops/environment-credential-matrix.json` |

Rollback: `pnpm --filter @aivo/db run db:migrate:down` reverses 0306
(nullable columns + one index; the runner exports the dropped jsonb first).
All behaviour changes other than the two defaults below are internal
labelling/evidence; reverting the commit restores the prior behaviour.

Learner-visible defaults changed by this PR:
1. In **production**, the web-local lesson mirror now returns
   `tutor_unavailable / learning_service_unavailable` instead of a
   planner-less authored lesson when learning-svc is unreachable
   (`AIVO_WEB_LOCAL_LESSON_SHELL=true` restores the old behaviour for a
   deployment where the mirror is the authority).
2. A skill is no longer "mastered" for sequencing on one old ≥ 70 session;
   a credible later regression removes it, and one-item sessions no longer
   fade scaffolds. Some learners will be re-sequenced onto skills the old
   shortcut had skipped. This is the intended correction, not a regression.

## 2. Integration tested (what was executed here)

- `@aivo/pedagogy` vitest 74/74; `@aivo/lesson-shell` vitest 377/377;
  `@aivo/db` down-migration check (324 files) OK; TypeScript `--noEmit` clean
  for pedagogy, lesson-shell, learning-svc, apps/web.
- learning-svc: `tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts
  evals/__tests__/*.test.ts` against a local Postgres 16 with all
  migrations (0306 included) applied — 564 passed / 3 failed on the first
  run; the 3 were test doubles lacking the new cache inputs record and
  pass after the fix (see the reproductions doc). DB-backed suites that
  need ai-svc / brain-svc stub their HTTP calls; no real model ran.
- brain-svc `pytest tests/test_inbox_adjudication.py` 17/17.
- Gates: `node scripts/check-adaptive-no-bypass.mjs`,
  `node scripts/check-curriculum-target-no-bypass.mjs` pass.
- Not executed here: the web vitest suite beyond the two lesson-shell
  files, mobile Jest, Playwright/e2e, ai-svc pytest, the full
  `pnpm release:gate`.

## 3. Serving qualified — NO

Unchanged from the audited head: `ml/evals/coverage/supported-matrix.json`
has zero `supported` cells; the one `evaluated-limited` cell failed
`curriculum_grounding` and `pii_leakage`; `MODEL_PROGRAM_TRUTH.json` is on
serving/production HOLD. This PR forwards the canonical objective and
standards to ai-svc for the first time (R03), which is a precondition for
re-running the `curriculum_grounding` category, not evidence that it passes.
The contract records `sources.qualification.cellState = "unknown"` for every
serve. Workstream 7 owner action: re-run the served-path evaluation through
the real gateway/guardrail/runtime with the new `curriculum_context` block,
bind the result to model/adapter digest, runtime image, prompt/schema/
evaluator versions, and publish the cell states; expected receipt: a signed
scorecard path listed in `supported-matrix.json` `evidence[]`.

## 4. Production authorized — NO

No flags were enabled. `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT` defaults to
`record` (no refusals); flipping to `enforce` is a product decision because
it can refuse authored lessons whose skill vocabulary does not map to the
bound objective (Harmony resolves no graph at all; most authored templates
are `unbound` today — the record mode makes the exact count visible in
`lesson_sessions.quality_gate_result.contractConformance`). Required
approvals before any traffic change: product owner (enforcement mode and
web-local opt-in per environment), educational-measurement owner
(`PROGRESSION_POLICY` thresholds — `approval.status` is
`pending_owner_approval`), and the model-program signing authority for
anything in §3. Expected receipts: a `PROGRESSION_POLICY.approval`
record with approver + date; ConfigMap diff for the two env vars per
environment.

## 5. Learning outcomes measured — NO

Nothing in this PR measures learner efficacy. Passing software tests does
not establish it; it remains a separately designed pilot outcome.

## Remaining external dependencies (named role → concrete action → expected receipt)

| Role | Action | Receipt |
|---|---|---|
| Curriculum owner / teacher | Pin canonical on-grade objectives for subjects where the sequencer walks below grade (the contract reports `bridge_only` with remediation on every such serve) | `lesson_sessions.quality_gate_result.instructionContract.targetStatus = validated` for those learners |
| Content owner (WS6) | Author or map templates to graph skill ids / standard codes so `objectiveBinding` becomes `target`/`bridge` instead of `unbound`; fix Harmony's subject-key → graph mapping | selection rationale no longer `objective=unbound`; `graphsForSubject("Feelings & SEL")` non-empty |
| Educational-measurement owner | Approve or revise `PROGRESSION_POLICY` thresholds | `approval.approvedBy/approvedAt` set; version bump if numbers change |
| AI quality / model program (WS7) | Re-run served-path evaluation with `curriculum_context`; address PII category | signed scorecard, updated coverage matrix |
| Platform operator | Confirm production values of `AIVO_LESSON_SCRIPT_MODE`, `AIVO_WEB_LOCAL_LESSON_SHELL` (expected unset), `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT` (expected unset/record); run migration 0306 | ConfigMap readback; migration journal entry |
| Curriculum-svc owner (WS3 follow-up) | Chunk-level retrieval so `sources.pinned` is non-empty and `required` can be true for authoritative cells | contract `sources.pinned.length > 0`; source-integrity gate `pass` instead of `not-run` |
| Fallback workstream (PR 3) | Decide whether an approved-profile read failure may still plan (today: plans with null access evidence, visibly `profileReviewStatus: null`) | product decision recorded; route change if refusal chosen |
