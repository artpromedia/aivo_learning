# Product Success programme (F1–F7)

Programme home for the seven additional product workstreams reviewed at
`6c6d94cbd87ea3e84168c609e46e5cdd86272bab` (the review SHA; implementation
lands on `main` after it).

| ID | Workstream | Canonical owner extended | Contract |
|---|---|---|---|
| F1 | Learning-error correction and content/scorer recall | learning-svc (incident lifecycle, quarantine, serving revalidation) + mastery-svc (owner-side retraction and deterministic recompute) + brain-svc projection re-fold | [feature-contracts.md#f1](feature-contracts.md#f1--learning-error-correction-and-recall) |
| F2 | Learner continuity across family / school / payer / account-management changes | family-svc (continuity transitions over `learners`, `learner_parents`, `learner_access_grants`, `learner_plan_assignments`) | [feature-contracts.md#f2](feature-contracts.md#f2--learner-continuity) |
| F3 | Qualified content sufficiency (30/60/90) | admin-svc content platform (forecast over item-bank, assessment-bank, content packs, variant certifications; replenishment tasks) | [feature-contracts.md#f3](feature-contracts.md#f3--content-sufficiency) |
| F4 | Independent learning-outcome measurement infrastructure | research-svc (protocols, participants, reviewer assignments, signed reviews, minimized exports) | [feature-contracts.md#f4](feature-contracts.md#f4--learning-outcome-measurement) |
| F5 | Human resolution of persistent learning/access difficulties | recommendation-svc (support cases over `main_brain_findings`, notification tasks, recommendation receipts) | [feature-contracts.md#f5](feature-contracts.md#f5--human-case-resolution) |
| F6 | Full service cost per active learner / cohort | billing-svc (cost periods reconciled against provider usage, allocation policies, revenue joins) | [feature-contracts.md#f6](feature-contracts.md#f6--full-service-cost) |
| F7 | School implementation, pilot review and renewal | admin-svc platform pilots + billing-svc pilot provisioning (deployment records, milestones, tasks, reviews, entitlement previews) | [feature-contracts.md#f7](feature-contracts.md#f7--school-implementation-and-renewal) |

## Documents

- [existing-owner-map.md](existing-owner-map.md) — what already exists, what needs wiring, what must be added, what needs external evidence (per workstream, file:line evidence).
- [feature-contracts.md](feature-contracts.md) — contract **v1**: IDs, canonical owner, routes, request/response schemas, errors, state transitions, events, permission matrix.
- [delivery-matrix.md](delivery-matrix.md) — feature × persona × surface × producer × acceptance IDs × status.
- [integration-handoff.md](integration-handoff.md) — file ownership, contract version, dependencies, runnable commands (Devin ↔ Claude handoff).
- [verification-report.md](verification-report.md) — executed results and evidence, separately for design, code, integration, deployed execution and operational qualification.
- [runbooks/](runbooks/) — operator runbooks per workstream.

## Rules this programme follows

- **Extend, never duplicate.** No second Brain, no second mastery store, no second billing system, no new microservice. Every table added names the canonical owner that writes it.
- **Migration numbering is reserved centrally** (see [feature-contracts.md § Migration reservation](feature-contracts.md#migration-reservation)). One agent edits shared schema/contract files at a time; a contract change carries compatible fixtures and a handoff note.
- **Prototype fixtures never become runtime fallbacks.** Seeded scenarios live inside the acceptance suites named per feature in [verification-report.md](verification-report.md); no fixture is read by runtime code.
- **Status vocabulary** (per feature, per surface): `IMPLEMENTED` · `VERIFIED LOCALLY/CI` · `VERIFIED IN STAGING` · `OPERATIONALLY QUALIFIED` · `HOLD (<external dependency>)`. The verification report never promotes a row past the evidence it cites.
- **Server-owned state machines and permissions.** UI visibility is never authorization; every route and job enforces role + relationship + tenant + school scope and records source/version/as-of metadata.
