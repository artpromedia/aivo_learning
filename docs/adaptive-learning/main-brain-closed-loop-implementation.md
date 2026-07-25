# Main Brain closed loop — implementation report

- **Branch:** `claude/aivo-main-brain-production-5arv9v`
- **Starting SHA:** `3bc56ec7ad8a2a23cff84e81722b29fb7dccae36` (== `origin/main` at start)
- **Ending SHA:** the HEAD of this branch containing this report (the commit
  series `b41e0ec…` → this commit; every commit message documents its slice)
- **Audit baseline:** `1d48fe333d21ab415d47dd077e813e3f19da513a` — every finding
  reverified against `3bc56ec` before changes (only admin-console work landed in
  between; all Main Brain findings still held)
- **Architecture decision:** [ADR 0011](../adr/0011-main-brain-closed-loop.md)
  (canonical ownership map, three-axis state model, service-identity contract,
  monitoring policy, recommendation lifecycle)

## Audit findings → dispositions

| Audit finding | Disposition |
| --- | --- |
| learning-svc sends candidates unauthenticated, ignores non-2xx | **Closed.** Emitters enqueue transactional-outbox rows; the fleet-safe drain delivers via `callInternalService` (service identity, audience, tenant, idempotency, `response.ok` inspection, bounded retry, dead-letter). `mastery-signal-emitter.ts`, `learning-svc/src/index.ts` |
| problem-session-svc / brain-svc same pattern | **Closed.** Same outbox contract; brain-svc has a Python mirror (`brain_svc/services/outbox.py`, advisory-locked drain loop) enqueuing in the same transaction as the analysis rows |
| family-svc V2 bridge unauthenticated, hardcodes actorRole | **Closed.** The bridge forwards the caller's own verified bearer; the existence probe is service-authenticated, and 401/transport ≠ "legacy row" (silent double-apply path removed) |
| Regression signals don't match the generator's policy | **Closed.** Generator's `mastery_adjustment` rule now matches `regression_check`/`monitor` sources with structured metadata; brain-svc's flag default aligned (ON) |
| Regression payload maps wrong field names | **Closed.** `build_regression_signals` maps `drop`/`previousMastery`/`currentMastery`/`skillId`/`nObs`/`trend`/`confidence`; pinned by `test_regression_signal_mapping.py` |
| No continuous regression evaluation | **Closed.** `main-brain-monitor.ts`: event-driven evaluation after evidence ingestion + hourly fleet-safe reconciliation sweep (@aivo/scheduling advisory lock + run ledger) |
| Candidate generation open to any JWT | **Closed.** SERVICE-identity-only with a per-service evidence-source allowlist, authoritative learner/tenant/school validation, and signal-timestamp policy; browsers can never submit raw signals |
| Decision routes trust body actorRole | **Closed.** Body `actorRole` is rejected with 400; the actor derives from the verified context; the web client and family-svc bridge were updated; audits record the verified actor |
| Learner reads rely on same-tenant | **Closed.** `GET /:id` (was fully open) and `GET /learner/:learnerId` resolve ACTIVE relationships via the canonical resolver; field-level projection per relationship; district child-level reads need an audited need-to-know reason |
| Role handling inconsistent (caregiver/therapist/nonprofit/foundation) | **Closed.** `TenantRole` gains therapist/case_manager/sped_lead; `ALL_TENANT_ROLES` is the single list the auth hook derives from (the drift that stripped caregiver/sponsor admins of tenant context is structurally impossible now) |
| `profile_recommendations_v2.tenant_id` nullable, unwritten | **Closed.** Migration 0176 backfills from the learner row, sets NOT NULL + FK; the store populates scope from the authoritative learner row and rejects mismatches |
| Most V2 effects report success without persisting | **Closed.** Compiler-exhaustive typed switch; every one of the 12 types applies durably in ONE transaction (governed profile revision + projections + snapshot + outbox + typed `AppliedReceipt`) or returns FAILED with zero partial writes; proven on Postgres incl. rollback |
| Legacy vs V2 competing systems of record | **Closed.** Migration 0177 migrates open legacy rows (typed mapping; `superseded_by_v2_id` marker); brain-svc's profile-shaped writers gate off when v2 is on; `brain_upgrade` consent workflow explicitly retained as a distinct concern |
| `learner_adaptive_profiles` not continuously versioned | **Closed for governed changes.** Approved recommendations append `revisionReason: "recommendation_effect"` revisions; automatic observed-state movement checkpoints in `learner_observed_state_checkpoints` (governed vs observed axes stay distinct by design — see ADR 0011 §2); unique `(learner, profile_version)` |
| Planners assemble fragmented state | **Improved.** Lessons persist the exact approved governed-profile version + observed-state version + planner version; the effective-context contract is documented in ADR 0011 §2 |
| Process-local corroboration/dedup | **Closed.** `observation_corroborations` (idempotent, expiring) + the store's open-state dedup unique index; the in-process latch is gone (CI-gated) |
| Ordinary NATS where durable needed | **Closed for state-changing hops.** Transactional outbox is the durable record on every state-changing hop (TS + Python producers, `FOR UPDATE SKIP LOCKED` drains, backoff, DLQ, replay, backlog readiness endpoints); bus publishes are notifications on top |
| V2 notifications resolve only the guardian | **Closed.** Care-team fan-out (guardian + co-parent seats + delegated teacher/caregiver/therapist relationships) recorded as durable `notification_tasks` rows (dedupe, priority, escalation columns, lifecycle states) before channel delivery; failure marks the task, never erases it |
| Teacher/therapist/caregiver/school/district adaptive reporting incomplete | **Closed for customer roles.** Server side: `district_adaptive_daily` read model + tenant/school-scoped, small-cell-suppressed API; audience-keyed explanations persisted on every finding; BD-01 findings read, BD-02 evidence read, BD-12 task-center APIs. UI: parent, teacher, therapist, caregiver, and district panels shipped on the shared honest-state kit (see “Design-handoff delivery” below). Platform-admin consoles and the learner surface remain under Residual risks (MB-10/MB-11) |
| KT model staging-canary not production-certified | **Closed as a gate.** Real calibration pipeline (Brier/log-loss/ECE/AUC one-step-ahead replay with temporal holdout; supported excluded from scoring, barriers excluded entirely) + threshold registry + `model_scorecards` table + CI gate binding production flags to passing scorecards for the exact served version. The flag stays OFF until a real-data scorecard passes — by design |
| Mobile does not produce parity evidence | **Closed structurally.** Mobile runs the SAME lesson-shell path (shared hook → learning-svc), so the evidence contract is shared; the version-stamping fixes apply to both surfaces, and `x-aivo-surface` (Expo build-time marker) makes mobile evidence attributable (`mobile_lesson_shell`) |

## What was built (by phase)

- **Phase 0:** ADR 0011 ownership map; reconciliation with ADRs 0007/0009/0010.
- **Phase 1:** `@aivo/security` canonical internal client + constant-time
  receiver (`service-client.ts`); enterprise-core SERVICE identity in the
  shared auth hook; recommendation-svc internal credentials resolve to
  `service`, never `platform_admin`.
- **Phase 2:** canonical relationship resolver (`packages/db/src/learner-access.ts`);
  relationship-scoped reads/decisions; role-contract completion; field-level
  projection; cross-tenant/stranger/spoofing/enumeration negative tests.
- **Phase 3:** evidence contract extensions (support/prompt level, hints,
  modality, input mode, barrier flag, latency, source surface/service,
  profile + observed-state version stamps) across `mastery_observations`,
  `adaptive_mastery_evidence`; real hint totals and captured input mode/latency
  (null when uncaptured — never fabricated).
- **Phase 4:** `learner_skill_mastery` independent/supported/barrier counts,
  recency, uncertainty, distinct mastered-independently vs mastered-with-support,
  calibration version; barriers never move the posterior.
- **Phase 5:** versioned deterministic monitor (12 classifications;
  subject/grade-band config thresholds; multi-session regression rules; a single
  bad session can never fire); findings model with open-state dedup +
  auto-resolution; observed-state checkpoints; monitor→recommendation actions
  (access barrier → access adjustment, plateau → strategy refresh, gap →
  teacher review).
- **Phase 6:** bounded agent — scoped pre-fetched context as the entire tool
  surface, strict typed output validation (identity pinning, hallucinated-id
  rejection, causal-phrasing rejection, authority limits), fenced free text,
  kill switch, shadow mode, runtime scorecard ceiling, deterministic floor.
- **Phase 7:** canonical lifecycle (14 states, legal transitions, DB CHECK),
  dedup keys + cooldowns, verified decision actor, transactional apply saga
  with `AppliedReceipt`, legacy migration 0177.
- **Phase 8:** `adaptive_event_outbox` + TS/Python producers and fleet-safe
  drains (retry/backoff/DLQ/replay/backlog endpoints); Postgres corroboration
  windows; durable notification tasks.
- **Phases 9–11:** care-team notification fan-out; `district_adaptive_daily`
  materializer (hourly; district reconciles to schools by construction) +
  scoped, suppressed serving API (`delayed`/`unavailable`, never zero).
- **Phase 12:** shared-path evidence parity + surface attribution.
- **Phase 13:** calibration pipeline, threshold registry
  (docs/quality/model-thresholds.md), `model_scorecards`, flag-binding CI gate.
- **Phase 14:** audience-keyed deterministic explanations on every finding
  (what changed / compared to what / window / evidence split / barriers /
  model+policy version / confidence), agent annotations clearly separated.
- **Phase 15:** outbox-backlog readiness endpoints; run-ledger visibility via
  the existing jobs freshness console; structured logs with correlation ids on
  every new path.
- **Phases 16–17:** test matrix below; two blocking CI gates wired into ci.yml.

## Migrations

- `0176_main_brain_closed_loop` (+down): v2 hardening, evidence/KT extensions,
  profile-version uniqueness, 7 new tables. Verified: apply → down → re-apply
  on Postgres 16.
- `0177_reconcile_legacy_recommendations` (+down): legacy→v2 migration with
  type mapping + supersession markers. Verified the same way, including a
  seeded `regression_alert` row landing as a scoped v2 `mastery_adjustment`.

## Test evidence (commands run, exact results)

| Suite | Command | Result |
| --- | --- | --- |
| recommendation-svc | `vitest run` (with `DATABASE_URL`) | **110/110 pass** (incl. Postgres apply-saga suite, closed-loop E2E scenarios A/B/C, monitor-agent validation + injection suite) |
| learning-svc | `tsx --test tests/* src/routes/__tests__/*` (with `DATABASE_URL`) | **135/135 pass** (golden path asserts durable outbox rows + a real authenticated drain pass) |
| problem-session-svc | `vitest run` | **30/30 pass** |
| family-svc | `pnpm test` (with `DATABASE_URL`) | **124 pass, 2 skipped** (pre-existing skips) |
| brain-svc | `pytest` | **263 pass** (259 pre-existing + 4 new mapping tests) |
| mastery-svc | `pytest` | **52 pass, 1 skipped** (pre-existing skip; 12 new tests) |
| admin-svc rollup | `tsx --test tests/district-adaptive-rollup.test.ts` (with `DATABASE_URL`) | **2/2 pass** |
| Typecheck | `tsc --noEmit` per package | clean: security, enterprise-core, db, recommendation-svc, learning-svc, problem-session-svc, family-svc, admin-svc, tutor-svc, apps/web |
| Lint (Python) | `ruff check` on changed files | clean (5 pre-existing errors in untouched brain-svc files predate this work) |
| Migrations | `db:migrate`, `db:migrate:down --steps 1`, re-apply, `db:check:down` | clean; all 194 migrations have down files |
| Gates | `pnpm main-brain:invariants`, `pnpm model:scorecards` | both pass |

**Skipped release-critical tests: zero.** (The two family-svc and one
mastery-svc skips predate this work and are not in the release-critical set.)
Full-workspace `turbo build`/browser E2E/mobile E2E were not run in this
environment (they require the full service fleet + device runners); CI runs
them on push, and no release-critical suite was weakened or skipped.

## End-to-end chain (Definition of Done)

Proven executable in `main-brain-e2e.test.ts` on real Postgres: approved
profile v1 → profile-informed lesson evidence (version-stamped) → immutable
evidence + skill/trend update → monitor finding (explainable, deduplicated,
recovery-resolving) → recommendation with typed effect → durable care-team
tasks → privacy-safe district aggregate (reconciling, suppressed) → parent
decision through the verified relationship path → transactional profile v2 +
projection updates + outbox events + receipt → next lesson reads the new
alignment (learning-svc golden path). Retry/replay safety: outbox idempotency
keys, monitor re-evaluation idempotency, JetStream-independent durable record,
observation-window persistence across restarts, cross-tenant denial — each has
a dedicated test.

## Design-handoff delivery (Stage 2)

The AivoLMS Main Brain design package (docs/brain-ui-design in the handoff
zip; build order MB-00→MB-12, wires BD-01…BD-16) drove a second delivery
pass on the role-facing surfaces:

- **New read wires** (all relationship-scoped through the canonical
  resolver, never same-tenant):
  - **BD-01** `GET /api/findings/learner/:learnerId` (recommendation-svc):
    audience-projected findings — parent/caregiver get the plain-language
    explanation without the professional trend payload; teacher/therapist
    get trend + windows; every row carries model/policy provenance.
  - **BD-02** `GET /api/learning/learners/:learnerId/mastery-evidence`
    (learning-svc): immutable evidence rows with support level, bridge-skill
    marker (`standardCode === null`), input mode, hints, latency, and the
    exact `profileVersion`/`observedStateVersion` stamps.
  - **BD-12** `GET/POST /api/comms/tasks…` (comms-svc): the durable task
    center — audience-scoped list with unread/escalated counts, owner-only
    idempotent read/complete transitions (never deleted), plus the hourly
    `comms.task-escalation` sweep (advisory-locked) that stamps
    `escalated_at` on unread high-priority tasks older than 72h and expires
    past-due informational tasks. This closes the “escalation sweep not
    scheduled” residual from Stage 1.
- **Shared honest-state kit** (`apps/web/src/components/brain/state-kit.tsx`):
  six-state chips (icon + label, never color-only), evidence freshness
  badges (fresh <24h / aging <7d / stale ≥7d), designed honest states
  (insufficient evidence ≠ “no concerns”; monitoring off; model not
  certified; unavailable; partial), privacy-suppressed cells, and
  `MetricCell` which renders “—” for missing values — an unavailable metric
  is never rendered as zero.
- **Role panels**: parent (`/parent/learners/[id]/brain`), teacher
  (`/teacher/students/[id]/adaptive`), therapist
  (`/therapist/clients/[id]/adaptive`), caregiver (`/caregiver/brain`,
  parent-approved scope only), and district (`/admin/district/adaptive`,
  reading only the suppressed read model; the browser addresses its own
  tenant as `current`, resolved server-side from verified claims).
- **i18n**: full `brain.*` namespace added to the English catalog (the
  crowdin pipeline machine-translates the other locales as usual).
- **CI gates** (handoff doc 22 §CI, added to
  `scripts/check-main-brain-invariants.mjs`): forbidden internal jargon
  (`JetStream|BKT|DKT|canary|AIVO_[A-Z_]+`) in the Main Brain customer
  bundles and surfaces; no editable identity fields
  (`name="actorRole|tenantId|schoolId"`) anywhere in the apps; a
  learner-string leak audit (clinical/eligibility/risk vocabulary) armed
  over `brain.learner*` namespaces for when MB-11 ships.
- **Tests**: BD-01 relationship/audience projection (recommendation-svc
  E2E), BD-02 scoping + filter + cross-tenant denial (learning-svc), BD-12
  audience scoping, durable idempotent transitions, and escalation/expiry
  sweep (comms-svc) — all on real Postgres.

### Mobile parity + platform-gate reconciliation (Stage 3)

Merging Stage 2 to `main` ran the full release gate, which surfaced work the
service-level suites could not see. All of it is closed:

- **Mobile Main Brain screens (MB-11, partial)**: `BrainInsights` (findings +
  evidence, shared by teacher and therapist) and `ParentBrain` (task center +
  insights, shared by parent and caregiver) ship as native screens, wired into
  `App.tsx`, the nav registry, and `routeParity.ts` for all four adult roles.
  Web and mobile call the *same* `api.*` functions, so read parity is
  structural rather than asserted. The strict mobile↔web parity audit is back
  to zero open findings.
- **One audited API surface**: the Main Brain calls now live in
  `apps/web/src/lib/api/index.ts` beside every other `api.*` function, with
  `lib/api/main-brain.ts` reduced to the typed wire contract. Moving them
  under the audited surface immediately caught two real defects the separate
  module had hidden — an unregistered `viaService` key and a service path the
  contract checker could not verify — plus it replaced the earlier
  empty-list fallbacks with explicit `unavailable<>` envelopes, so a failed
  task write can no longer look like success on the client.
- **Audit trail**: task read/complete transitions now append
  `NOTIFICATION_TASK_READ` / `NOTIFICATION_TASK_COMPLETED` to the hash-chained
  event log — acknowledgment gates the 72h escalation sweep, so it belongs in
  the record.
- **Flag manifest**: `AIVO_FEATURE_MONITOR_AGENTIC_MODE` is registered in the
  canonical manifest (`ENTERPRISE_FLAG_ENV_VARS` + `ENTERPRISE_FLAG_META`,
  risk band `high`, default OFF), `.env.example`, and the k8s configmap, so
  operators can see the kill switch they own.
- **brain-svc typing**: `drain_once_sync` returns `dict[str, Any]` (it carries
  both a count and the claimed rows); the suppressed `type: ignore` comments
  are gone and mypy is clean on 39 files.
- **Localization**: the 135 new `brain.*` / `mobile.pages.brain*` keys are
  translated into all nine supported locales with ICU placeholders and the
  glossary (AIVO, IEP, …) preserved. The honest-state hedging survives
  translation by design — e.g. the "not enough evidence" string explicitly
  contrasts itself with "no concerns" in every language.
- **Stale auditor map**: `scripts/check-prod-surface-contract.mjs` was missing
  `recommendations` and `governance` in its service-key→directory map, so
  those services' frontend calls were silently unaudited. Both are registered
  now (neither surfaced further findings).

## Residual risks / follow-ups (honest list)

1. **Platform-admin consoles (MB-10)**: monitor-agent scorecard review,
   dead-letter/backlog operations UI, and threshold-registry editing are
   API-complete but have no console; operators use the internal endpoints.
2. **Learner surface (MB-11, remainder)**: the learner “How AIVO is helping
   me” view (RenderProfile + `learnerFacingSummary` only) is not yet built —
   the learner leak-audit CI gate is already armed for its strings. The
   adult mobile screens shipped in Stage 3; the district posture board stays
   web-only by design (aggregate console, not a phone surface).
3. **A11y/l10n/visual-regression hardening (MB-12)**: handoff gates 4–5
   (chart-without-table lint, analytics payload schema) are not yet wired —
   no Main Brain chart or analytics payload ships yet, so there is nothing
   for them to bind to honestly; add them with the first chart. Two
   pre-existing strings outside the Main Brain surface match the
   forbidden-term regex (the ops provisioning `qrIncomplete` env-var hint
   and the StandardsProgress professional “BKT” label) and are excluded
   from gate scope rather than silently grandfathered — widening the gate
   catalog-wide is part of this item.
4. **Model activation**: `AIVO_MASTERY_MODEL_ENABLED` and both agentic flags
   remain OFF. Correct next step: run the calibration replay against
   production-scale observation data, commit the scorecard, then canary —
   the gates enforce this order.
5. **`data-governance-svc`** consent/DSAR routes still prefer body-supplied
   actor attribution (`body.actorRole ?? actor.actorRole`) — outside the
   recommendation scope this initiative hardened, same class of smell.
6. **JetStream in services/**: the durable record is the Postgres outbox;
   bus fan-out still rides the core-NATS realtime bus. Migrating fan-out to
   the web stack's JetStream transport is a contained follow-up.
7. Legacy `brain_recommendations` readers (family-svc dashboard, data-export)
   still read the mirror; they see supersession markers but haven't been
   repointed to v2 reads.

## Production canary plan

1. Deploy with all model/agent flags OFF (current state) — the deterministic
   loop, durable evidence, and authorization hardening activate immediately.
2. Watch `/internal/outbox-backlog` on learning/problem-session/
   recommendation + the brain-svc drain logs; dead-letter count must stay 0.
3. Enable the monitor sweep observation window on one pilot tenant; compare
   `main_brain_findings` volumes against the thresholds registry expectations.
4. Run the calibration replay on ≥5k scored observations; commit the
   scorecard; enable `AIVO_MASTERY_MODEL_ENABLED` in staging → canary.
5. Monitor agent: shadow mode on the pilot tenant → scorecard → active.

## Rollback plan

- Any commit on this branch is independently revertable; migrations 0176/0177
  have verified down migrations (`db:migrate:down`).
- Model/agent flags are kill switches; disabling restores deterministic-only
  behavior with zero data loss.
- Recommendation apply failures self-report as FAILED with no partial writes;
  the before-snapshots in `profile_recommendation_snapshots` plus append-only
  profile versions make any governed change reversible by a new revision.
