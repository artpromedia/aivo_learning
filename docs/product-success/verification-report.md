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

### F2 — F7

Filled in from the implementing slices' executed results (see sections appended below as each lands). Until then the rows in [delivery-matrix.md](delivery-matrix.md) stay at `IMPLEMENTED (pending report)` or `queued`.

## 3. Integration (cross-service, real services)

| Item | Status |
|---|---|
| F1 outbox `learning.evidence_corrected` → recommendation-svc internal route | row shape verified in F1-B1 (outbox row audience/path/payload); delivery through the drain is the existing, already-certified outbox path; end-to-end delivery HOLD (staging) |
| F1 owner HTTP hop (learning-svc → mastery-svc) | HOLD (staging) — see note above |
| Browser / native verification | HOLD (no frontend surface implemented in this slice; Devin owns UI journeys) |

## 4. Deployed execution (staging)

HOLD. Required: deploy the candidate to staging, run the F1 lifecycle against real mastery-svc / recommendation-svc, capture the incident id, job ids and receipt counts. Executable next step: `scripts/ci/db-certification.mjs run --service learning-svc` on the staging DB plus the F1 lifecycle via the platform-admin BFF once Devin's console lands (or `curl` against the learning-svc ingress with a PLATFORM_ADMIN token).

## 5. Operational qualification

HOLD. Required humans/policies: content authority decision on who may adjudicate evidence (today PLATFORM_ADMIN/`content:manage` + tenant admins for their own tenant); review of the adult explanation wording; confirmation that quarantined-content completions count as "saved work" for engagement metrics (implemented) — a product decision to record.

## Honest gaps

- Correcting an **official teacher grade** is explicitly out of scope of the job (never touched); F1 only re-derives the server-derived projections. This matches the brief.
- Impact scans of `rubric_version` incidents rely on `session_data.stagePlan.grading.rubricVersion` being present; sessions served before that field existed classify as `uncertain_lineage`.
- Scorer-version incidents can only adjudicate observations that carry an `event_id`; legacy rows without one are reported `uncertain_lineage`.
