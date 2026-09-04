# Curriculum Sync + Holiday Learning — rollout & rollback

## 1. Flags (manifest: `packages/feature-flags/src/enterprise-flags.ts`)

| Flag | Env var | Default | Kill switch | Gates |
|---|---|---|---|---|
| `curriculumTargetV2` | `AIVO_FEATURE_CURRICULUM_TARGET_V2` | **true** (kill-switch style) | `AIVO_KILL_CURRICULUM_TARGET_V2` | the canonical plane in learning-svc; off → honest `feature_disabled` degraded provenance, legacy behavior |
| `whyLessonPanel` | `AIVO_FEATURE_WHY_LESSON_PANEL` | false | `AIVO_KILL_WHY_LESSON_PANEL` | descriptor ASSEMBLY in learning-svc (one truth for web+mobile); off → legacy chip everywhere |
| `holidayPlans` | `AIVO_FEATURE_HOLIDAY_PLANS` | false | `AIVO_KILL_HOLIDAY_PLANS` | family-svc route family (409), learning-svc learner runtime (calm absence), web tab/pages/cards |
| `districtReadinessCenter` | `AIVO_FEATURE_DISTRICT_READINESS_CENTER` | false | derived | web Readiness Center page (labeled disabled state) |
| `teacherWillTeachPreview` | `AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW` | false | derived | family-svc will-teach route (409) + web page |
| `classroomSync*` family | existing | existing | existing | unchanged; readiness rollup reports their effective state |

k8s configmap parity is enforced by `scripts/ci/check-flag-parity.mjs`
(both configmaps updated in this program).

## 2. Staged activation (per tenant)

1. **Stage 0 — dark (default).** Everything merged; only
   `curriculumTargetV2` active (it hardens existing behavior and degrades
   honestly). Migrations 0239–0241 applied (all reversible, verified
   round-trip).
2. **Stage 1 — staff surfaces.** Enable `districtReadinessCenter` +
   `teacherWillTeachPreview` for pilot tenants. Watch
   `brain_curriculum_resolver_failures_total` and the readiness rollup:
   a tenant is activation-safe only when the 12 rows are READY (the
   Readiness Center IS the single gate GAP-10 demanded; row 12,
   `program_flags`, reports this staged activation itself — the flag
   states are observable per tenant, not a blind default). District
   calendars can be entered by hand or imported from the district's
   ICS/CSV export via the Readiness Center import card (server-parsed
   preview → publish through the same calendar plane).
3. **Stage 2 — learner transparency.** Enable `whyLessonPanel`.
   Descriptor assembly is server-side; verify
   `why_lesson_opened/closed` + `curriculum_degraded_rendered` shell
   events flow and no forbidden-content regressions (contract tests pin
   the filter).
4. **Stage 3 — holiday plans.** Enable `holidayPlans` ahead of the next
   scheduled break for pilot tenants with a verified calendar (hierarchy
   makes district calendars sufficient). Parent approval remains the
   activation gate per plan.
5. **Wide rollout.** Flip defaults per ring once pilot metrics hold for
   two weeks.

## 3. Kill switches & rollback

- Any flag's `AIVO_KILL_<NAME>` env forces it off everywhere at once —
  server-side gating means clients cannot keep a killed feature alive.
- **Data preservation on rollback:** all writes are additive. Killing
  `holidayPlans` freezes plans in place (rows preserved; routes answer
  409; learner card disappears calmly). Killing `whyLessonPanel` stops
  descriptor assembly only — persisted session provenance is untouched.
  Killing `curriculumTargetV2` returns lessons to pre-program selection
  while KEEPING provenance columns written as `feature_disabled`.
- **Migration rollback:** `pnpm --filter @aivo/db run db:migrate:down --
  --steps N --yes` (hand-reviewed downs for 0239/0240/0241). Rollback is
  **lossless-by-default**: the runner reads
  `drizzle/down/destructive-exports.json` and exports every at-risk
  selection (0241: non-learner `school_calendars` + terms/breaks, the
  event log, plan pins, holiday calendar references; 0240: all
  `holiday_learning_*` tables) to JSONL under
  `packages/db/.rollback-exports/<timestamp>/` BEFORE applying any step —
  an export failure aborts the rollback. `--skip-export` /
  `ROLLBACK_SKIP_EXPORT=1` opts out explicitly.
- **Publication rollback:** `endCurriculumAssignments` (the shared
  archive/end primitive) ends live assignments atomically and emits
  `curriculum.assignment.ended`, which detaches pinned pacing plans.

## 4. Sunset obligations — EXECUTED

- The 2026-06-30 legacy-upload sunset has been executed (2026-08-27):
  `AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK` now defaults **off** in both
  tutor-svc and the brain-svc resolver legacy tier, and the legacy write
  routes (`/api/tutors/curriculum/upload`, `/parse-preview`) answer the
  documented terminal 410 `legacy_curriculum_uploads_sunset` with the
  canonical-workspace migration pointer. A tenant still
  mid-reconciliation opts back in explicitly (`=on`) for the remainder of
  its window: run
  `node packages/db/scripts/curriculum-legacy-reconcile.mjs --report`
  then `--migrate`, then remove the env var. DELETE (cleanup of legacy
  rows) remains available either way.

## 5. Health & alerts

Metrics (Prometheus counter names via brain-svc `_observability`):
`brain_curriculum_resolver_failures_total`,
`brain_curriculum_source_rejections_total{reason}`,
`brain_pacing_curriculum_events_total{event_type,outcome}` (alert on
`outcome="store_error"` > 0 for 10m and on rejected > applied),
`brain_pacing_plans_flagged_total{reason}`,
`brain_pacing_calendar_publishes_total{scope}`,
`brain_pacing_calendar_imports_total{format,outcome}` (parse_error /
validation_error trends show districts fighting the importer),
`brain_pacing_plans_rebased_total{pinned}`,
`brain_pacing_plan_pin_failures_total`. Outbox health surfaces in the
readiness rollup (`queue_outbox` row: pending floor + zero dead-letters).
Audit events: every mutation writes the hash-chained audit trail
(publication, calendar publish, holiday lifecycle, pacing event
application) — the audit-trail release gate enforces coverage.

Operational dashboard: the District Readiness Center is the per-tenant
health surface; fleet-level dashboards key off the counters above.
