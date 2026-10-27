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

## 6. Holiday learning (BX08) — staged rollout

BX08 makes breaks preview what comes next at the child's own level, without a
parent having to start anything: pacing plans exist for every school-bound
learner, the resolver steers on break days, the system proposes a plan seven
days before a break and the family decides once. All of it ships **dark**:
`AIVO_FEATURE_HOLIDAY_PLANS` stays `"false"` in
`infra/k8s/base/enterprise/feature-flags-configmap.yaml` and
`infra/k8s/web/base/feature-flags-configmap.yaml` (no BX08 change touched a
configmap value).

What runs regardless of the flag, and what the flag gates:

| Piece | Gate | Kill / tuning |
|---|---|---|
| Pacing plans generated/refreshed on calendar publish/import/save, curriculum publish, classroom join, family learning period (brain-svc `pacing_refresh.py`, deterministic, never the AI scope generator) | always on (it only lays existing curriculum onto existing calendars) | per-call best effort; failures left to the repair job |
| Nightly pacing repair (`run_pacing_repair_loop`, fleet-safe advisory lock) | always on | `BRAIN_PACING_REPAIR_ENABLED=false`; `BRAIN_PACING_REPAIR_INTERVAL_SECONDS` (default 86400) |
| Break-mode resolver target (`breakTarget`, `holiday_prep` / `summer_bridge`) in brain-svc `curriculum-context` | computed always; learning-svc teaches it only when `holidayPlans` is on | `AIVO_KILL_HOLIDAY_PLANS` |
| Holiday plan lifecycle cron in family-svc (propose 7 days ahead → activate → end on the first school day) | no-op unless `holidayPlans` | `AIVO_KILL_HOLIDAY_PLANS`; `HOLIDAY_LIFECYCLE_PERIOD_MS` (default 1 h) |
| Per-learner setting `holidayLearning: automatic \| ask_me \| off` (`learner_settings.alignment_preferences`) | read only by the lifecycle cron | tenant default `tenants.settings.holidayLearningDefault`; platform default **`ask_me`** (D-28) |
| Holiday and planning assistants (`planningAssistant`, `holidayLearningAssistant`) — plan tier `aivo-reasoner`, self-hosted only, `self_hosted_unavailable` fallback | **stay off** in every stage below | until B08 and the reasoner's serving evidence land |

### Stages (per tenant)

1. **H0 — dark (default, today).** Flag false everywhere. Pacing triggers and
   the nightly repair already run: watch `brain_pacing_plans_*` counters and
   the repair pass summary (learners seen / plans created / re-laid / skipped
   by reason). Nothing reaches a learner or a parent.
2. **H1 — internal tenant, `ask_me`.** Enable `holidayPlans` for one internal
   tenant ≥14 days before its next break, tenant default `ask_me`. Proposals
   appear as DRAFT plans (`proposed: true`) with a parent notification; nothing
   activates without the parent's approval.
3. **H2 — pilot districts, `ask_me`.** Enable for pilot tenants whose
   Readiness Center shows a verified calendar WITH TERMS (district calendars
   suffice; a family learning period adds break days and never replaces the
   district's terms). Hold one full break.
4. **H3 — `automatic` where the tenant chooses it.** A tenant may set
   `holidayLearningDefault: automatic` (D-28 decides the platform default; the
   code reads the tenant policy and works either way). Parents can still
   choose `ask_me` or `off`, and a declined proposal is never re-proposed.
5. **H4 — wide.** Flip the configmap default only after two breaks pass in
   pilot with the go criteria below holding, and a human signs the flip.

### Go criteria (each must be green, on the commit being rolled out)

These are the BX08 acceptance tests; a stage advances only when all pass on a
fresh migrated database and the live checks hold for the pilot tenants.

| # | Criterion | Evidence |
|---|---|---|
| G1 | A calendar with a 2-week winter break and a June–August summer gives the learner's pacing plan `break` weeks in Dec/Jan and `summer` weeks Jun–Aug (trailing breaks walked; no invented instruction weeks). | brain-svc pacing-engine tests (`test_bx08_*`); live: repair pass reports every pilot learner with a terms calendar holds a plan |
| G2 | On a break day, a grade-5 child at math delivery level 3 is prepared a **grade-4** math skill with mode `holiday_prep` (preview = delivery level + 1, capped at enrolled + 1; provenance records both). | brain-svc resolver tests + learning-svc `bx08-break-target` suite |
| G3 | In summer with the summer bridge opted in, the target is `summer_bridge` and next-band standards are accepted (validated at the preview band, not the current grade). | brain-svc summer-bridge tests |
| G4 | With `holidayLearning: automatic`, the proposed plan activates on the break's first day and ends itself (`ENDED`, reason `break_over`) on the first school day — in the learner's timezone (the governing term calendar's), never UTC. `ask_me` keeps the parent's approve step; `off` proposes nothing. | family-svc `bx08-holiday-lifecycle` suite (incl. the America/Los_Angeles boundary case) |
| G5 | A family learning period adds break days to the learner's effective calendar; the district's terms and timezone are still present. | family-svc + brain-svc effective-calendar tests |
| G6 | A homeschool learner with no calendar is unchanged: no break target, no proposal, no pacing plan written. | brain-svc resolver + lifecycle tests |
| G7 | No model call in pacing generation, the proposer or the resolver; the holiday/planning assistants resolve their plan tier to `aivo-reasoner` with no hosted vendor reachable, and fail closed with `self_hosted_unavailable`. | ai-svc `test_bx08_agent_tiers_self_hosted.py`, `test_planning_loop.py` |
| G8 | Child-facing copy never says "the AI", never uses grade-gap language and never claims a decision the server did not make; parent notifications name the break and its dates and say what the parent can do. | learning-svc + family-svc copy tests |
| G9 | Live, per pilot tenant: zero `holiday_plan_*` dead-letters, no plan ACTIVE after its first school day, and no proposal for a learner whose setting is `off`. | family-svc lifecycle logs + `holiday_learning_progress_events` |

**No-go / rollback:** `AIVO_KILL_HOLIDAY_PLANS=true` stops proposals,
activation and break-mode teaching at once; existing plans freeze in place
(§3). The pacing triggers and repair stay on (`BRAIN_PACING_REPAIR_ENABLED=false`
stops the repair alone). Email for holiday-plan notifications waits on a
comms-svc template (`holiday_plan_update`); until then the in-app parent
notification is the delivery and the `email_outbox` rows stay `pending`.
