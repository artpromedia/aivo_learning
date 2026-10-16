# Integration handoff (backend ↔ frontend)

Contract version: `product-success/v1` ([feature-contracts.md](feature-contracts.md)). Backend lead: Claude. Frontend lead: Devin. Coordinate through this file and scoped PRs; one agent edits shared schema/contract files at a time.

## File ownership

| Area | Backend (Claude) | Frontend (Devin) |
|---|---|---|
| Schema + migrations | `packages/db/src/schema/{learning-corrections,learner-continuity,content-sufficiency,outcome-measurement,support-cases,service-cost,school-deployments}.ts`, `packages/db/drizzle/0306–0312*.sql` + `down/` | — (read-only) |
| F1 | `services/learning-svc/src/routes/corrections.ts`, `src/services/corrections/*`, hooks in `src/routes/sessions.ts`, `services/mastery-svc/src/mastery_svc/services/recompute.py`, `routes/observations.py` (`/adjudicate`), `services/recommendation-svc/src/routes/internal-evidence-corrections.ts` | platform-admin "Corrections" console (incident list/detail, impact preview table, quarantine + adjudication forms, job/receipt views); learner stage: `contentStatus` on resume + `POST /api/learning/content/revalidate` before replaying an offline completion; adult explanation card (parent/teacher) |
| F2 | `services/family-svc/src/routes/continuity.ts`, `src/services/continuity/*` | parent "Share with school / leave programme / change payer" flows; district/school admin "Link requests" inbox with field-level preview and decision; platform "Duplicate review" and "Account recovery" consoles |
| F3 | `services/admin-svc/src/routes/content-sufficiency.ts`, `src/lib/content-sufficiency/*` | platform-admin "Content sufficiency" (scopes, 30/60/90 cells, first shortage, replenishment task review) |
| F4 | `services/research-svc/src/routes/measurement.ts`, `src/services/measurement/*` | platform/district "Measurement protocols" (protocol editor with amendments, participant funnel, reviewer assignment, signed review, export viewer with suppression shown) |
| F5 | `services/recommendation-svc/src/routes/support-cases.ts`, `src/services/support-cases/*` | SPED lead / school admin case queue (assign, acknowledge, action receipt, outcome, handoff, close); parent/teacher case card (projection only) |
| F6 | `services/billing-svc/src/routes/service-cost.ts`, `src/lib/service-cost/*` | platform-admin "Service cost" (finance role only): periods, labelled components, reconciliation lines, read model with completeness badges |
| F7 | `services/admin-svc/src/routes/school-deployments.ts`, `src/lib/school-deployments/*`, billing-svc entitlement preview | platform-admin "Deployments" (checklist with observed vs attested milestones, blockers, tasks, review wizard with entitlement preview) |
| Docs | `docs/product-success/*` | design handoff folders per feature (`design_handoff_product_success_*`) |

Frontend adapters may add thin BFF proxies that forward the contract unchanged. They must not compute grades, permissions, ledger truth or success states client-side — every state shown comes from a server response (`status`, `coverage`, `valueStatus`, receipts).

## Dependencies

| Feature | Depends on | Status |
|---|---|---|
| F1 | mastery-svc `/adjudicate` (done), recommendation-svc evidence-corrections (done), `@aivo/db` 0306 (done) | contract v1 ready for UI |
| F2 | family-svc continuity routes (done), billing-svc provider transition with service identity (done), identity-svc internal affiliation path for service callers (**missing** — a same-tenant school change is recorded `unavailable` in its receipt), recommendation-svc reassessment input (**missing** — recorded `unavailable`) | contract v1 ready for UI; receipts show effect availability |
| F3 | admin-svc routes (in progress); inventory sources available today: item bank (package), assessment bank, content packs, variant certifications, generated scripts, F1 quarantines | contract v1 ready for UI |
| F4 | research-svc routes (in progress); observation producers (mastery-svc / assessment-svc) call the service route — producer wiring is a follow-on | contract v1 ready for UI |
| F5 | recommendation-svc routes + monitor wiring (in progress) | contract v1 ready for UI |
| F6 | billing-svc routes (in progress); provider billing exports are imported by an operator (no automatic provider pull) | contract v1 ready for UI |
| F7 | admin-svc routes + billing-svc entitlement preview (queued after F3 in the same service) | contract v1 ready for UI |

## Runnable commands

```
# one-time
pnpm install --frozen-lockfile
pnpm --filter @aivo/db run build && DATABASE_URL=postgres://… pnpm --filter @aivo/db run db:migrate

# schema gates
pnpm --filter @aivo/db run db:check:down
AIVO_TEST_DATABASE_URL=postgres://… pnpm --filter @aivo/db exec vitest run src/__tests__/schema-migration-parity.test.ts
PGHOST=… PGPORT=… bash scripts/migrations/test-migration-reversibility.sh 7

# F1
cd services/mastery-svc && python -m pytest -q tests/test_recompute.py
cd services/learning-svc && DATABASE_URL=postgres://… INTERNAL_SERVICE_TOKEN=test-internal-token npx tsx --test tests/f1-learning-corrections.test.ts
cd services/recommendation-svc && pnpm exec vitest run src/__tests__/internal-evidence-corrections.test.ts
node scripts/ci/db-certification.mjs check-manifest

# F2
cd services/family-svc && DATABASE_URL=postgres://… INTERNAL_SERVICE_TOKEN=test-internal-token npx tsx --test test/f2-learner-continuity.test.ts
cd services/family-svc && npx tsx --test test/f2-continuity-transport.test.ts
cd services/billing-svc && node --test --import tsx tests/household-billing.test.ts
```

Per-feature commands for F2–F7 are appended to this file by the implementing slice when it lands.

## Handoff notes (append-only)

- 2026-10-16 · contract v1 published; migrations 0306–0312 journaled and verified reversible; F1 backend complete (learning-svc, mastery-svc, recommendation-svc) with real-Postgres acceptance cases F1-B1…B5 and owner replay cases F1-A1…A6. UI may start on every feature against the contract; F1 mutations are live.
- 2026-10-16 · F1 response fixtures for UI work: `docs/product-success/fixtures/f1/*.json` (incident, impact preview/records, quarantine, revalidate, job, receipts, explanation, content status, stale-version error). Typed client helpers in `packages/api-client/src/learning` are Devin's to add (the schema-pinning test there belongs to the client).
- 2026-10-16 · F2 backend complete and verified locally (F2-B1…B9 on real Postgres). Transport interface for the three external effects is `ContinuityTransport` in `services/family-svc/src/services/continuity/transport.ts` (`payerTransition` live via billing-svc; `updateAffiliation` / `routeReassessment` answer `unavailable` until identity-svc / recommendation-svc expose a service-caller path — the UI must render the receipt's `outcome`/`detail.status`, never assume the school affiliation changed). billing-svc `POST /api/billing/learners/:learnerId/provider-transition` now admits `x-internal-service: family-svc` with audience `billing-svc` and the learner's `x-tenant-id`; a retried commit gets 409 `TRANSITION_NOOP`, which family-svc records as applied.
