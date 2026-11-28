---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Integration handoff (backend ↔ frontend)

Contract version: `product-success/v1` ([feature-contracts.md](feature-contracts.md)). Backend lead: Claude. Frontend lead: Devin. Coordinate through this file and scoped PRs; one agent edits shared schema/contract files at a time.

## File ownership

| Area | Backend (Claude) | Frontend (Devin) |
|---|---|---|
| Schema + migrations | `packages/db/src/schema/{learning-corrections,learner-continuity,content-sufficiency,outcome-measurement,support-cases,service-cost,school-deployments}.ts`, `packages/db/drizzle/0310–0316*.sql` + `down/` | — (read-only) |
| F1 | `services/learning-svc/src/routes/corrections.ts`, `src/services/corrections/*`, hooks in `src/routes/sessions.ts`, `services/mastery-svc/src/mastery_svc/services/recompute.py`, `routes/observations.py` (`/adjudicate`), `services/recommendation-svc/src/routes/internal-evidence-corrections.ts` | platform-admin "Corrections" console (incident list/detail, impact preview table, quarantine + adjudication forms, job/receipt views); learner stage: `contentStatus` on resume + `POST /api/learning/content/revalidate` before replaying an offline completion; adult explanation card (parent/teacher) |
| F2 | `services/family-svc/src/routes/continuity.ts`, `src/services/continuity/*` | parent "Share with school / leave programme / change payer" flows; destination-tenant admin continuity inbox with field-level preview and decision; platform "Duplicate review" and "Account recovery" consoles |
| F3 | `services/admin-svc/src/routes/content-sufficiency.ts`, `src/lib/content-sufficiency/*` | platform-admin "Content sufficiency" (scopes, 30/60/90 cells, first shortage, replenishment task review) |
| F4 | `services/research-svc/src/routes/measurement.ts`, `src/services/measurement/*` | platform/district "Measurement protocols" (protocol editor with amendments, participant funnel, reviewer assignment, signed review, export viewer with suppression shown); guardian participation and withdrawal view (protocol summaries and observation counts only) |
| F5 | `services/recommendation-svc/src/routes/support-cases.ts`, `src/services/support-cases/*` | SPED lead / school admin case queue (assign, acknowledge, action receipt, outcome, handoff, close); relationship-scoped guardian/teacher case list and projection |
| F6 | `services/billing-svc/src/routes/service-cost.ts`, `src/lib/service-cost/*` | platform-admin "Service cost" (finance role only): periods, labelled components, reconciliation lines, read model with completeness badges |
| F7 | `services/admin-svc/src/routes/school-deployments.ts`, `src/lib/school-deployments/*`, billing-svc entitlement preview | platform-admin "Deployments" (checklist with observed vs attested milestones, blockers, tasks, review wizard with entitlement preview) |
| Docs | `docs/product-success/*` | design handoff folders per feature (`design_handoff_product_success_*`) |

Frontend adapters may add thin BFF proxies that forward the contract unchanged. They must not compute grades, permissions, ledger truth or success states client-side — every state shown comes from a server response (`status`, `coverage`, `valueStatus`, receipts).

## Dependencies

| Feature | Depends on | Status |
|---|---|---|
| F1 | mastery-svc `/adjudicate` (done), recommendation-svc evidence-corrections (done), `@aivo/db` 0310 (done) | contract v1 ready for UI |
| F2 | family-svc continuity routes (done), billing-svc provider transition with service identity (done), identity-svc internal affiliation path for service callers (done — `POST /api/curriculum/internal/learners/:learnerId/affiliation`), recommendation-svc reassessment input (done — `POST /api/recommendations/internal/rebaseline-requests`) | contract v1 ready for UI; receipts show effect availability |
| F3 | admin-svc routes (in progress); inventory sources available today: item bank (package), assessment bank, content packs, variant certifications, generated scripts, F1 quarantines | contract v1 ready for UI |
| F4 | research-svc routes (protocol list and guardian participation added); observation producers (mastery-svc / assessment-svc) call the service route — producer wiring is a follow-on | contract v1 ready for UI |
| F5 | recommendation-svc learner-scoped case discovery; monitor wiring remains in place | contract v1 ready for UI |
| F6 | billing-svc routes (in progress); provider billing exports are imported by an operator (no automatic provider pull) | contract v1 ready for UI |
| F7 | admin-svc routes (done), billing-svc entitlement preview (done), executed reviews reuse billing `POST /api/billing/internal/pilots/provision` (done; `pause`/`end` are recorded, not executed) | contract v1 ready for UI |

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

# F3 / F5 / F6 (see verification-report for the per-suite commands)
cd services/admin-svc && DATABASE_URL=postgres://… node --test --import tsx tests/content-sufficiency-engine.test.ts tests/content-sufficiency-routes.test.ts
cd services/recommendation-svc && pnpm exec vitest run src/__tests__/support-cases.test.ts && DATABASE_URL=postgres://… pnpm exec vitest run src/__tests__/support-cases.pg.test.ts
cd services/billing-svc && node --test --import tsx tests/service-cost-read-model.test.ts && DATABASE_URL=postgres://… node --test --import tsx tests/service-cost-routes.postgres.test.ts

# F4
cd services/research-svc && DATABASE_URL=postgres://… pnpm exec vitest run

# F7
cd services/billing-svc && node --test --import tsx tests/entitlement-preview.test.ts
cd services/admin-svc && DATABASE_URL=postgres://… INTERNAL_SERVICE_TOKEN=test-internal-token node --test --import tsx tests/school-deployments.test.ts

# whole-service regressions (billing needs a local Redis on 6379 for enrollment-certification-transactions)
cd services/admin-svc && DATABASE_URL=postgres://… node --test --import tsx tests/*.test.ts
cd services/billing-svc && DATABASE_URL=postgres://… node --test --import tsx tests/*.test.ts
```


## Handoff notes (append-only)

- 2026-10-16 · contract v1 published; migrations 0310–0316 journaled and verified reversible; F1 backend complete (learning-svc, mastery-svc, recommendation-svc) with real-Postgres acceptance cases F1-B1…B5 and owner replay cases F1-A1…A6. UI may start on every feature against the contract; F1 mutations are live.
- 2026-10-16 · F1 response fixtures for UI work: `docs/product-success/fixtures/f1/*.json` (incident, impact preview/records, quarantine, revalidate, job, receipts, explanation, content status, stale-version error). Typed client helpers in `packages/api-client/src/learning` are Devin's to add (the schema-pinning test there belongs to the client).
- 2026-10-16 · F2 backend complete and verified locally (F2-B1…B9 on real Postgres). Transport interface for the three external effects is `ContinuityTransport` in `services/family-svc/src/services/continuity/transport.ts` (`payerTransition` live via billing-svc; `updateAffiliation` / `routeReassessment` are wired to the new identity-svc / recommendation-svc internal routes (they answer `unavailable` only when IDENTITY_SVC_URL / RECOMMENDATION_SVC_URL are unset). billing-svc `POST /api/billing/learners/:learnerId/provider-transition` now admits `x-internal-service: family-svc` with audience `billing-svc` and the learner's `x-tenant-id`; a retried commit gets 409 `TRANSITION_NOOP`, which family-svc records as applied.
- 2026-10-16 · F7 backend complete and verified locally (F7-B1…B5 on real Postgres; 8 pure preview cases). Routes live under `/api/admin-svc/platform/deployments` (platform namespace; reads `tenants.read`, writes `tenants.manage`); every GET /:id returns deployment + milestones (observed vs attested, `devices_ready` always `unavailable`) + tasks + reviews + signals (counts only). Reviews: `POST /:id/reviews/preview` stores a 24h entitlement preview (digest) and `POST /:id/reviews` requires its digest for `pause`/`end`, seat reductions, destructive previews or `execute: true` (409 `PREVIEW_REQUIRED`). The UI must render `billingReceipt.status` (`applied | skipped_already_applied | skipped | failed`) verbatim — a skipped receipt means billing was NOT changed. Transport for admin-svc → billing-svc is `BillingTransport` in `services/admin-svc/src/lib/school-deployments/billing.ts` (URL from `BILLING_SVC_URL`).
- 2026-10-16 · Final verification pass: all backend repo gates green on the branch head; `ui:backend-values` and `iep:canonical` fail identically on `origin/main` (frontend / IEP owner work, untouched here). The identity-svc and iep-svc OpenAPI dumps in `packages/api-client` were already stale on `main`; only the family-svc dump was regenerated.
- F2 continuity inbox notifications are inserted once per live destination-tenant admin with an admin-specific dedupe key. F4 guardian withdrawal reuses participant PATCH and does not remove observations; the participant schema has no version column, so the optional `expectedVersion` input cannot provide server-side stale-write detection. F5 case-open notifications target the first configured escalation-route role, not relationship holders; the existing deep link carries the case ID, and no relationship-holder notification fan-out was added.
