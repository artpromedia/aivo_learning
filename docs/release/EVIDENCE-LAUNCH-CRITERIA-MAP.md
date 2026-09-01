# AIVO Evidence Program — Launch Criteria → Executable Evidence

Every launch criterion in the mission maps to code that implements it and a test
that proves it. Nothing here is aspirational: each row names a file you can run.

Base SHA for this work: branch `claude/aivo-privacy-analytics-system-ok561g`
(built on the shipped M0 learner-analytics pipeline). Run everything with
`pnpm --filter @aivo/learning-analytics test`,
`pnpm --filter @aivo/accessibility-evidence test`,
`pnpm --filter @aivo/web exec vitest run <file>`, and
`pnpm evidence:launch:meta`.

## 1. Shared event contract (closed, versioned, PII-proof)

| Requirement | Implementation | Executable evidence |
|---|---|---|
| One versioned closed-enum contract, web+native+backend | `apps/web/src/lib/learner-analytics.ts` (shared via `@/lib`), models in `packages/learning-analytics` | `apps/web/src/lib/__tests__/learner-analytics.test.ts` |
| Prohibit names/email/diagnoses/IEP/answers/chat/voice/handwriting/arbitrary metadata | `PROHIBITED_KEY_FRAGMENTS` + closed `ALLOWED_EVENT_PROPS`; whole-batch rejection | `learner-analytics.test.ts` "REQUIRED MUTATION TEST" cases; `learner-analytics-session-hint.test.ts` |
| Opaque ids, reason codes, age-band/support-profile categories, approved locale, device class, input method, bounded numerics | closed enums in the contract + `packages/learning-analytics/src/cohorts.ts` | `packages/learning-analytics/src/__tests__/cohorts.test.ts` |

## 2. Reliable delivery

| Requirement | Implementation | Executable evidence |
|---|---|---|
| Client event ids, idempotent ingestion, dedup | `ingestLearnerBatch` (`onConflictDoNothing` on `(learner_id, idempotency_key)`) | `apps/web/src/server/__tests__/learner-analytics.test.ts` (replay dedup) |
| Offline durable queue, bounded retry, batching, TTL | transport in `learner-analytics.ts` | `learner-analytics.test.ts` (transport suite: 4xx drop, 5xx/429 requeue, overflow, TTL) |
| Server timestamps + client occurrence time | `occurredAt` (client) vs `createdAt` (server) columns | schema `learner_analytics.ts`; projection `learningModels.ts` |
| Schema-version validation | `LEARNER_ANALYTICS_SCHEMA_VERSION` checked in validator + route zod | `learner-analytics.test.ts` (schema_version) |
| Tenant isolation | `tenantCol()` + tenant-scoped queries; cohort read scoped to tenant | `learner-analytics-cohorts.test.ts` (cross-tenant isolation) |
| Replay safety | idempotency dedup + rotating session key | `learner-analytics.test.ts`; `learner-analytics-cohorts.test.ts` |
| Outbox integration / server-owned outcomes authoritative | `events.ts` `SERVER_AUTHORITATIVE_OUTCOMES` + `mayCountAsOutcome`; models keep server-confirmed metrics insufficient-data | `packages/learning-analytics/src/__tests__/server-authority.test.ts`; `evidence-dashboard.test.ts` ("never faked from client events") |
| A client click is not a completion / verified release / saved pref / submission | server-authoritative outcome types are a distinct input from client events | `server-authority.test.ts`; `aggregate.test.ts` (M2 server authority) |

## 3. Event coverage

All required events exist in `LEARNER_EVENT_NAMES` and are consumed by the models
(`EVIDENCE_EVENT_NAMES`): activation (`learner_session_started`), baseline
start/save/finalize, mission shown/started, lesson started/resumed/completed/
abandoned, `current_stage`, support shown/used, `repeated_error_loop`, break
requested/started/completed/returned, `adult_rescue`, recommendation
reason/accepted/rejected, `interest_opt_out`, `regulation_choice`, explainer
played/skipped/fallback, `offline_state`/`reconciliation_state`,
`accessibility_method`/`at_active`/`at_failure`, `safe_unknown_entered`, and Focus
capability/engage/degrade/release/recovery.

Evidence: `learner-analytics.test.ts` (vocabulary closed/unique/snake_case);
`packages/learning-analytics/src/__tests__/aggregate.test.ts` (models over these).

## 4. Analytics models (M1–M20)

`packages/learning-analytics/src/aggregate.ts` + `metrics.ts`; catalogue integrity
in `catalogue.test.ts`; calculations in `aggregate.test.ts`. Server binding:
`apps/web/src/server/services/analytics/learningModels.ts`. Disability is never
inferred from behaviour (no code path; `accessibilityOutcomes` reports AT runtime
health only).

## 5. Dashboards

`apps/web/src/app/admin/evidence/page.tsx` + API `apps/web/src/app/api/evidence/route.ts`
(audit:read-gated) + pure VM `evidenceDashboard.ts`. Exact metric definitions,
cohort filters, sample-size warnings, privacy suppression, freshness (source-as-of
vs generated-at), missing-data states, provenance, release SHA/build, no
fabricated defaults. Evidence: `evidence-dashboard.test.ts`.

## 6. Accessibility evidence

`packages/accessibility-evidence/src/matrix.ts` binds app version, Git SHA, signed
build id, OS/device/browser, AT+version, journey, result, issue refs, evaluator,
date, evidence reference. Untested stays untested; absence is never a pass.
Evidence: `packages/accessibility-evidence/src/matrix.test.ts`.

## 7. Release gates (the exact-SHA launch report — fail closed)

Gate: `scripts/ci/check-evidence-launch.mjs` (`pnpm evidence:launch`), ledger
`docs/release/launch-evidence.json` (ships fail-closed). Exit 0 ready / 3
fail-closed / 1 broken. Meta-test: `scripts/__tests__/evidence-launch.test.mjs`
(`pnpm evidence:launch:meta`); self-test `pnpm evidence:launch:selftest`.

| Fail-closed condition | Criterion id | Proven by |
|---|---|---|
| staging evidence missing | `staging_evidence` | evidence-launch.test.mjs |
| signed mobile artifacts missing | `signed_mobile_artifacts` | evidence-launch.test.mjs |
| post-image certification missing | `post_image_certification` | evidence-launch.test.mjs |
| learner P0 defects remain | `no_learner_p0` | evidence-launch.test.mjs |
| required a11y combinations partial/untested | `a11y_required_combos` | evidence-launch.test.mjs + matrix.test.ts |
| Focus external requirements false for a Focus-inclusive release | `focus_external_requirements` | evidence-launch.test.mjs (+ cross-reads `focus-external-requirements.json`) |
| analytics schema or ingestion unhealthy | `analytics_healthy` | evidence-launch.test.mjs |
| exact-SHA binding (evidence at another commit does not count) | all | evidence-launch.test.mjs "exact-SHA binding" |
| missing evidence cannot render green | all | evidence-launch.test.mjs "missing evidence can never render green" |

## Deliverables

- Data dictionary: `docs/privacy/learning-analytics-data-dictionary.md` (generated; pinned by `evidence-docs-drift.test.ts`).
- Privacy inventory: `docs/privacy/learning-analytics-privacy-inventory.md` (generated; pinned).
- Migration: `apps/web/src/server/db/migrations/0057_learner_analytics_cohorts.sql` (+ down).
- This map: `docs/release/EVIDENCE-LAUNCH-CRITERIA-MAP.md`.
