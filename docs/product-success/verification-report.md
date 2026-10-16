# Verification report

Evidence is recorded separately for **design**, **code**, **integration**, **deployed execution** and **operational qualification**. A row is never promoted past the evidence it cites. Candidate identity: branch `claude/funny-feynman-mogycf` on top of `6c6d94cbd87ea3e84168c609e46e5cdd86272bab`; local environment: PostgreSQL 16.15, Node 22.22, pnpm 10.26.1, Python 3.13 (mastery-svc venv).

## 1. Design

| Item | Evidence | Status |
|---|---|---|
| Existing-owner inventory | [existing-owner-map.md](existing-owner-map.md) (file:line evidence from current source) | done |
| Contract v1 (F1–F7) | [feature-contracts.md](feature-contracts.md) | published |
| Frontend designs (Devin) | design handoff folders per feature | HOLD (Devin) |

## 2. Code (local / CI-equivalent execution)

All commands were executed on the branch; counts are the runner's own summary lines.

### Shared schema and migrations (0306–0312)

| Check | Command | Result |
|---|---|---|
| Typecheck `@aivo/db` | `cd packages/db && npx tsc --noEmit -p tsconfig.json` | exit 0 |
| Down files present | `node packages/db/scripts/generate-down-migrations.mjs --check` | `OK — all 330 migrations have a down file` |
| Fresh migrate | `DATABASE_URL=… pnpm --filter @aivo/db run db:migrate` | 313 journal entries applied; 7 new tables present |
| Schema ↔ migration parity | `AIVO_TEST_DATABASE_URL=… pnpm --filter @aivo/db exec vitest run src/__tests__/schema-migration-parity.test.ts` | 1 passed |
| Reversibility | `PGHOST=127.0.0.1 PGPORT=5433 … bash scripts/migrations/test-migration-reversibility.sh 7` | `RESULT: PASS — upgrade → rollback(K=7) → upgrade-again is clean` |

### F1 — learning-error correction and recall

| Suite | Cases | Command | Result |
|---|---|---|---|
| mastery-svc owner replay | F1-A1 retraction replays as if never scored + unaffected learner untouched · F1-A2 correction with corrected truth · F1-A3 idempotent replay converges, one ledger row per (event, incident) · F1-A4 unknown truth ⇒ review_required, posterior preserved, uncertainty raised · F1-A5 refusals (INVALID_PAYLOAD, UNKNOWN_ADJUDICATION, CROSS_LEARNER_EVIDENCE, CROSS_TENANT_ID, UNKNOWN_EVIDENCE) · F1-A6 newer unrelated evidence preserved | `cd services/mastery-svc && python -m pytest -q tests/test_recompute.py` | 6 passed (whole service: 187 passed, 4 skipped; ruff clean; mypy clean) |
| learning-svc lifecycle (real Postgres) | F1-B1 full lifecycle incl. quarantine/revalidation/saved-work completion/adjudication/recompute/reconcile/close/audit chain/adult explanation (F1-B6) · F1-B2 refusals incl. foreign tenant 404 and audited refusals · F1-B3 stale version / illegal transition / jobs incomplete / review pending / authoritative refs required · F1-B4 outage mid-batch ⇒ failed with checkpoint, resume without duplicate receipts, dead-letter after max attempts, operator replay, lease respected · F1-B5 capped scan ⇒ partial | `cd services/learning-svc && DATABASE_URL=… INTERNAL_SERVICE_TOKEN=test-internal-token npx tsx --test tests/f1-learning-corrections.test.ts` | 5 passed, 0 failed |
| learning-svc regression (whole service, real Postgres) | all suites incl. serve/complete hooks | `npx tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts` | 554 cases: 549 passed, 5 failed in `sessions.curriculum-topic` (fake-db returned rows for the quarantine probe) → fixed by shape-strict probe; re-run of the five session suites: 32 passed, 0 failed |
| recommendation-svc owner supersede | service identity only (401/403) · fail-closed without db (503) · supersede open cited finding, withdraw undecided recommendation, suppress pending task, keep APPLIED and uncited rows, replay no-op | `cd services/recommendation-svc && pnpm exec vitest run src/__tests__/internal-evidence-corrections.test.ts` | 3 passed |
| DB certification manifest | `node scripts/ci/db-certification.mjs check-manifest` | manifest matches source discovery (learning-svc: 37 suites) |
| Typecheck | `cd services/learning-svc && npx tsc --noEmit`; `cd services/recommendation-svc && npx tsc --noEmit` (after `pnpm --filter @aivo/audit-svc build`) | exit 0 / exit 0 |

| mastery-svc route contract (FastAPI TestClient) | user JWT refused 403 `UNAUTHORIZED_SOURCE` before any read · closed rejection 422 with `error.details.reasonCode` · accepted verdict shape + idempotent redelivery | `cd services/mastery-svc && python -m pytest -q tests/test_adjudicate_route.py` | 3 passed |

**Not proven locally (truthfully):** the real HTTP hop learning-svc → mastery-svc runs through `callInternalService` with the shared token; locally the learning-svc job uses a test double that mirrors the verdict shape the FastAPI contract test pins on the Python side (same envelope: `{ error: { code, details: { reasonCode } } }` on refusal, verdict body on success). The staging run is the first place both processes execute together.

### F3 — content sufficiency (admin-svc)

| Suite | Cases | Command | Result |
|---|---|---|---|
| engine (pure) | F3-B1 seeded shortage at teaching/day 30 and practice/day 59; exclusions `license_expired`, `quarantined`, `unreviewed_generation`; language / response-mode / accommodation gating; approved replenishment shifts the first shortage (30→33) as a declared assumption, eligible unchanged · F3-B3 partial coverage + `prerequisite_band_unresolved` · F3-B4 determinism (order and asOf invariance, change sensitivity) | `cd services/admin-svc && node --test --import tsx tests/content-sufficiency-engine.test.ts` | 7 passed |
| routes (real Postgres) | F3-B1 end-to-end create → replay → run 1 opens 4 tasks → run 2 confirms 4 / opens 0 → approve → run 3 recovers cell with assumption → fulfil → run 4 reopens 1; seeded rows: published pack counted, draft ignored, bank item `license_unknown`, generated script `unreviewed_generation` · F3-B2 refusals (401 anon; 403 PARENT/DISTRICT_ADMIN/SCHOOL_ADMIN/TEACHER; SUPPORT without `curriculum.read`; ENGINEERING reads but cannot write; revoked bag / impersonation refused) · F3-B5 stale PATCH 409, pinned old scope version 409, archived scope 409 | `cd services/admin-svc && DATABASE_URL=… node --test --import tsx tests/content-sufficiency-routes.test.ts` | 5 passed (re-run by the integration owner after linking `@aivo/item-bank` + `@aivo/skill-graphs`: 12/12 incl. engine) |
| regression | `tests/platform-capability-authz.test.ts tests/content-cms.test.ts` | 27 passed |
| typecheck | `cd services/admin-svc && npx tsc --noEmit` | exit 0 |

Inventory sources today: REAL reads — assessment bank (approved+frozen), content packs (`published`), certified authored variants, active generated scripts, F1 quarantine registry, item bank and skill graphs (workspace links added). Honest consequences: assessment-bank items, certified variants and item-bank fixtures carry no license attribution and are excluded as `license_unknown` (reported as `license_attribution_absent` in every forecast); generated scripts have no human-review marker and are `unreviewed_generation`; packs have no language field (declared assumption `pack_language_undeclared`).

### F4 — learning-outcome measurement (research-svc)

| Suite | Cases | Command | Result |
|---|---|---|---|
| export engine (pure) | F4-B1 denominators incl. `invited: "unknown"`, k / minimum-observation suppression never drops cells, insufficient exposure + attrition next to every result, correction listed, claim withdrawn, no per-learner value / pseudonym / efficacy field · F4-B3 all-missing measure reports missingness, no mean · F4-B4 digest determinism | `cd services/research-svc && pnpm exec vitest run tests/measurement-export.test.ts` | passed (vitest) |
| routes (real Postgres) | F4-B1 end-to-end protocol → activate (digest frozen) → participants (pseudonyms) → service-identity observations (idempotent) → reviewer / analyst assignment → export with exposure from `lesson_sessions` → HMAC-signed attributed review (tamper fails) → correction supersession · F4-B2 refusals (parent 403, anon 401, foreign district admin 404 / 403, `GOVERNANCE_REFS_REQUIRED`, `NOT_A_HUMAN_REVIEWER` for model/tutor/service ids, unassigned reviewer 403, service identity on protocol routes 403, wrong secret/audience 401, no keyring 503) · F4-B5 stale version 409, direct edit `AMENDMENT_REQUIRED`, amendment row auditable | `cd services/research-svc && DATABASE_URL=… pnpm exec vitest run tests/measurement-routes.test.ts` | 21 passed |
| whole service on Postgres (integration owner re-run) | all research-svc suites | `pnpm exec vitest run` with `DATABASE_URL` | 5 files, 39 passed |
| typecheck | `npx tsc --noEmit` | exit 0 |

Analytics stub literals removed: engagement duration / sessions-per-week / completion rate are computed from `tutor_sessions` / `lesson_sessions` or `null` + `unavailable`; mastery growth is always `unavailable` (growth is efficacy-shaped and only measured under a protocol).

### F5 — human case resolution (recommendation-svc)

| Suite | Cases | Command | Result |
|---|---|---|---|
| in-memory store | F5-B1…F5-B7 (lifecycle with real receipt and outcome; refusals incl. assignee without access; revoked relationship; reviewer unavailable + safe policy recorded; sweep idempotency; stale/illegal 409; reopen only on new evidence) | `cd services/recommendation-svc && pnpm exec vitest run src/__tests__/support-cases.test.ts` | 7 passed |
| real Postgres | F5-B1 (+B6, +B7) through the real app, resolver and unique index · F5-B2/B3 learner 403, unlinked teacher 403, parent projection, owner's `learner_teachers` row deleted → 403 + sweep escalates · F5-B4/B5 sweep twice → one escalation event, one task under the DB dedupe index; route exhausted → `reviewer_unavailable` + `safePolicyApplied` · monitor wiring: a `sustained_regression` finding raises exactly one `repeated_uncertainty` case; re-evaluation merges, no duplicate | `DATABASE_URL=… pnpm exec vitest run src/__tests__/support-cases.pg.test.ts` | 4 passed |
| whole service on Postgres (integration owner re-run) | all recommendation-svc suites | `pnpm exec vitest run` with `DATABASE_URL` | 24 files, 187 passed |
| typecheck | `npx tsc --noEmit` (after `pnpm --filter @aivo/audit-svc build`) | exit 0 |

### F6 — full service cost (billing-svc)

| Suite | Cases | Command | Result |
|---|---|---|---|
| read model (pure) | F6-B1 seeded month with retries, fallback, shared allocation, refunds unavailable, missing provider data and a currency conversion: totals by status, margin `null` with reasons while anything is pending/unavailable, numeric once all known, estimates stay labelled · F6-B3 one source unavailable ⇒ completeness shows it, nothing becomes zero · F6-B4 determinism | `cd services/billing-svc && node --test --import tsx tests/service-cost-read-model.test.ts` | 3 passed |
| routes (real Postgres) | F6-B1 end-to-end period → collect → labelled components → revenue → reconcile (variance → matched after provider record) → read model → close refused while pending → close after FX declaration + provider record · F6-B2 refusals (SUPPORT/DISTRICT_ADMIN/SALES 403, anon 401) · F6-B5 stale version 409 · F6-B6 no learner-level keys in any response | `DATABASE_URL=… node --test --import tsx tests/service-cost-routes.postgres.test.ts` | 4 passed (integration owner re-run with `internal-reports` + `plans-rbac`: 13 passed) |
| typecheck | `npx tsc --noEmit` | exit 0 |

Cost truth today: inference / speech / vision / fallback-retry are REAL reads of `ai_routing_receipts` but labelled **estimated** (ai-svc's `cost_cents` is an internal rate card, not a provider-billed amount; a receipt becomes `actual` only when its route carries `pricing.source ∈ {provider_invoice, provider_ledger, provider_billing}`, which no writer sets yet); storage / other variable only from imported provider records; onboarding / support / content review manual records only; shared infrastructure allocated from provider-record lines under a declared policy; revenue gross invoices and household discounts REAL; coupon amounts, refunds, credits and fees `unavailable` (no ledgers exist — `charge.refunded` only revokes the Focus add-on). Consequence recorded by the tests: contribution margin stays `null` until a refund/credit ledger exists.

### F2 — learner continuity (family-svc)

| Suite | Cases | Command | Result |
|---|---|---|---|
| family-svc continuity lifecycle (real Postgres) | F2-B1 family→school link + later exit: scoped link and district grants, no second learner row, unrelated tenant admin sees nothing, permitted history readable after exit, grants REVOKED with realtime event + outbox mirror · F2-B2 refusals (learner / stranger parent / foreign admin / co-parent cannot open or approve; 401 unauthenticated) · F2-B3 revoked permission mid-flight (assignment removed ⇒ decision refused; guardian lost `parent_id` ⇒ `AUTHORITY_REVOKED`, cancelled) · F2-B4 partial failure: payer transport fails ⇒ `failed` with receipts, re-commit resumes exactly once (one external success) · F2-B5 idempotencyKey replays the draft, concurrent second transition 409 `TRANSITION_IN_FLIGHT`, cancel compensates · F2-B6 409 `STALE_PREVIEW` / `STALE_VERSION` · F2-B7 one signal ⇒ `ambiguous` (reviewer) and indistinguishable from `none` (guardian); raw values refused; two signals ⇒ candidate; parent cannot resolve; resolution opens a `duplicate_review` transition ending in a scoped LINK both ways, never a merge; payer change leaves `parent_id`, grants, seats and history untouched; dismissed path links nothing · F2-B8 account-manager recovery moves `parent_id` with verification + co-parent consent; compensation restores it · F2-B9 compensating a committed link ends what it created, revokes what it granted, marks external disclosures `not_compensable` | `cd services/family-svc && DATABASE_URL=… INTERNAL_SERVICE_TOKEN=test-internal-token npx tsx --test test/f2-learner-continuity.test.ts` | 9 passed, 0 failed |
| family-svc regression (whole service, real Postgres) | all suites | `cd services/family-svc && DATABASE_URL=… pnpm run test` | 610 cases: 605 passed, 0 failed, 5 skipped |
| default transport contract (no db, injected fetch) | family-svc service identity, learner tenant and per-transition idempotency key are presented · 200 ⇒ applied · 409 `TRANSITION_NOOP` on a retried commit ⇒ already applied · 409 other / 401 ⇒ failed, not retryable · 503 ⇒ failed, retryable with bounded retries · unset `BILLING_SVC_URL` ⇒ failed closed, never skipped | `cd services/family-svc && npx tsx --test test/f2-continuity-transport.test.ts` | 3 passed |
| billing-svc owner route (fake db, real route) | provider-transition accepts family-svc as a verified service caller: bad token 401 `SERVICE_TOKEN_INVALID` (never falls through), other service 403 `SERVICE_NOT_ALLOWED`, wrong audience 401, wrong tenant 403 `ADMIN_TENANT_MISMATCH`, missing tenant 400 `TENANT_REQUIRED`, authorised call applies the same money write as the admin path, retry 409 `TRANSITION_NOOP` with no second write | `cd services/billing-svc && node --test --import tsx tests/household-billing.test.ts` | 45 passed (whole household suite) |
| DB certification manifest | `node scripts/ci/db-certification.mjs check-manifest` | manifest matches source discovery (family-svc: 85 suites) |
| Typecheck | `cd services/family-svc && npx tsc --noEmit`; `cd services/billing-svc && npx tsc --noEmit` | exit 0 / exit 0 |

Defect found and fixed during verification: duplicate discovery applied its 50-row cap before scoring, so a flood of single-signal matches (a shared date of birth) could push the one two-signal candidate out of the result set and answer `ambiguous`. Matches are now ordered by signal strength before the cap (F2-B7 reproduces the condition on a populated database).

Effect availability recorded by the receipts (truthfully): `plan_assignment_transitioned` is live (billing-svc owner route, service identity); `affiliation_updated` and `reassessment_routed` are recorded `not_compensable` with status `unavailable` and the reason string — identity-svc exposes no internal affiliation path for service callers and recommendation-svc has no service-caller input that routes a reassessment. family-svc never writes `learners.school_id` or fakes a candidate; the transition still completes with the receipt showing exactly which effect did not run. Closing both is identity-svc / recommendation-svc owner work (see Honest gaps).

### F7

Appended when its slice lands (see below).

## 3. Integration (cross-service, real services)

| Item | Status |
|---|---|
| F1 outbox `learning.evidence_corrected` → recommendation-svc internal route | row shape verified in F1-B1 (outbox row audience/path/payload); delivery through the drain is the existing, already-certified outbox path; end-to-end delivery HOLD (staging) |
| F1 owner HTTP hop (learning-svc → mastery-svc) | HOLD (staging) — see note above |
| F2 payer change (family-svc → billing-svc provider-transition) | both sides executed locally against the same header/body/error contract (transport contract test + billing route test); the live HTTP hop HOLD (staging) |
| F2 affiliation / reassessment effects | not wired (no owner-side service path); receipts record `unavailable` — HOLD (identity-svc, recommendation-svc owner work) |
| Browser / native verification | HOLD (no frontend surface implemented in this slice; Devin owns UI journeys) |

## 4. Deployed execution (staging)

HOLD. Required: deploy the candidate to staging, run the F1 lifecycle against real mastery-svc / recommendation-svc, capture the incident id, job ids and receipt counts. Executable next step: `scripts/ci/db-certification.mjs run --service learning-svc` on the staging DB plus the F1 lifecycle via the platform-admin BFF once Devin's console lands (or `curl` against the learning-svc ingress with a PLATFORM_ADMIN token).

## 5. Operational qualification

HOLD. Required humans/policies: content authority decision on who may adjudicate evidence (today PLATFORM_ADMIN/`content:manage` + tenant admins for their own tenant); review of the adult explanation wording; confirmation that quarantined-content completions count as "saved work" for engagement metrics (implemented) — a product decision to record.

## Honest gaps

- F2 `affiliation_updated` (same-tenant school change) and `reassessment_routed` (framework change) are recorded `unavailable` by the default transport: identity-svc's affiliation routes authenticate human JWTs only and recommendation-svc derives `rebaseline_request` internally. Both are owner-side additions (an internal affiliation path for verified service callers; a reassessment-request input) and are not faked.
- F2 duplicate discovery compares caller-supplied sha256 signals against hashes computed from live rows in SQL; it is a full scan over `learners` bounded by the 50-row cap. Acceptable for review-time use; an expression index is the follow-on if discovery becomes a hot path.

- Correcting an **official teacher grade** is explicitly out of scope of the job (never touched); F1 only re-derives the server-derived projections. This matches the brief.
- Impact scans of `rubric_version` incidents rely on `session_data.stagePlan.grading.rubricVersion` being present; sessions served before that field existed classify as `uncertain_lineage`.
- Scorer-version incidents can only adjudicate observations that carry an `event_id`; legacy rows without one are reported `uncertain_lineage`.
