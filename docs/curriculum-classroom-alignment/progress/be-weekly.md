# be-weekly progress

Branch: `devin/1794335004-sca-be-weekly` (base `devin/1794335004-syllabus-classroom-alignment`).
Scope: contract §5, SG07, SG09 (weekly-plan part).

## Done

- **Stable objective ids (SG07).** `packages/db/src/weekly-plan-objectives.ts`
  (`assignWeeklyObjectiveIds`, `weeklyObjectiveContentHash`,
  `compareWeeklyPlanPrecedence`, `weeklyPlanServableOn`) — one definition used
  by the family-svc writer and the learning-svc reader. An objective's `id`
  follows its wording: a reorder keeps it, a rewrite mints a new one
  (`supersedesId` records what it replaced), an id the client invents is
  ignored. Written on create, PATCH, retry and by the parser bridge.
- **Migration 0394** `weekly_plan_objective_ids`: backfills an `id` into every
  existing `weekly_plans.objectives` element. No column change. The down keeps
  the ids (nothing destroyed → no destructive-exports entry).
- **Evidence bound to objective id + revision (SG07).**
  `services/learning-svc/src/services/weekly-plan-target.ts`: sessions persist
  `weeklyPlan.planObjectiveId` + `objectiveContentHash` next to the plan
  revision; `fetchWeeklyObjectiveEvidence` reconciles persisted evidence onto
  the plan's current revision by identity (`currentObjectiveForEvidence`).
  Pre-0394 evidence is matched by the wording the session recorded; a position
  is trusted only inside the exact revision it was earned in. The teacher
  coverage read uses the same rule.
- **`expectedRevision`** on PATCH and withdraw; **`POST /:planId/retry`**;
  **resolve-conflict** with `keepPlanId` / `otherPlanId` / `expectedRevisions`.
  A stale revision answers 409 `{ code: "revision_conflict", currentRevision,
  plan }` and changes nothing; the compare is in the UPDATE (resolve-conflict:
  both rows locked in one transaction).
- **Unreadable files.** `documentSourceText` decides what a document's
  extraction is worth as source text. A filename-only extraction (extractor
  `source: "filename"`, or stored text that is just the filename's words) is
  unreadable → `objectives: []`, `needsCorrection.reason = "extraction_failed"`,
  through create, the bridge, the real parse worker and retry. The filename
  the legacy extractor prepends to the body no longer opens the first objective.
- **Missing week**: `needsCorrection = { missing: ["weekOf"], reason:
  "missing_week" }`; never inferred from the document or the clock.
- **Reads**: `GET /api/teacher/weekly-plans` returns `readOnly`; every plan
  (list, `GET /:planId`, and write responses) carries `inUse`, computed with
  the resolver's own rule and precedence.
- Tests added: `services/family-svc/test/weekly-plan-recovery.test.ts` (14),
  `services/learning-svc/tests/sg07-weekly-evidence-identity.test.ts` (9),
  `packages/db/src/__tests__/weekly-plan-objectives.test.ts` (10), plus one
  case each in `learning-svc/tests/bx06-syllabus-steering.test.ts` (7b, real
  resolver) and `learning-svc/tests/ix03-objective-coverage.test.ts` (teacher
  coverage route). Existing fixtures updated to the contract shape:
  `family-svc/test/weekly-plans.test.ts` (reason + two-plan resolve body),
  `learning-svc/tests/weekly-plan-target.test.ts` and
  `bx06-syllabus-steering.test.ts` (evidence now carries the plan revision,
  as the lesson shell has always written it).

## Verified locally (Postgres 127.0.0.1, database migrated through 0394)

- family-svc: weekly-plans 7/7, weekly-plans-hardening 8/8,
  weekly-plan-parse-bridge 5/5, weekly-plan-recovery 14/14,
  bx06-objective-mapping 13/13, c01-fix3-canonical-teacher-surfaces 5/5,
  c01-verify2-probe-legacy-lists 4/4, ix03-contract-mappings-and-settings 4/4.
- learning-svc: sg07-weekly-evidence-identity 9/9, weekly-plan-target 6/6,
  bx06-syllabus-steering 9/9, ix03-objective-coverage 8/8,
  bx06-objective-binding 15/15, sessions.curriculum-topic 17/17.
- `@aivo/db`: weekly-plan-objectives + schema-migration-parity 11/11;
  `db:check:down` OK; `tsc --noEmit` clean in family-svc and learning-svc.
- Local trial merge with `be-ingestion` at `c76464b96` (schema 0392 + new
  extractor; its parse-runner changes were not pushed yet): only
  `_journal.json` conflicted; the four family weekly suites passed on the
  merged tree against a fresh database.
- Not run: browser, native, deployed, real parser model, the full service
  test suites, CI.

## In progress

- Nothing.

## Next (not in this branch)

- Clients must send `expectedRevision` and the two-plan resolve body
  (web-parent already does; native not checked from here).
- Regenerate `packages/api-client` (family-svc OpenAPI) after merge.
- After be-ingestion's parse runner lands, re-run
  `test/weekly-plan-recovery.test.ts` on the merged tree (see
  `contracts/be-weekly.md`, "Integration notes").
