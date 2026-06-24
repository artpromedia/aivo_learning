# Implementation Roadmap (Phased, End-to-End)

Four phases, **security-first**. Each phase lists frontend, backend, DB, RBAC, testing, acceptance criteria, and
risks/dependencies. Ticket-level tasks are in [`09-PRIORITIZED-BACKLOG.md`](./09-PRIORITIZED-BACKLOG.md).

---

## Phase 1 — Critical admin infrastructure & RBAC (security-first foundation)

**Goal:** close the enforcement holes and stand up the shared admin architecture, before adding features.

**Frontend**
- Create `@aivo/admin-api`, `@aivo/admin-auth`, `@aivo/admin-ui` workspace packages (port from `AIVO-LMS/web-admin`).
- Restructure `app/admin/` into `platform/` · `district/` · `school/` route trees; `app/admin/page.tsx` redirects to the caller's home tree.
- `AdminMetricCard` accepts real values only (remove hardcoded-KPI affordance).

**Backend**
- Add a **global auth hook** to `admin-svc`; gate `content-cms` (`requirePlatformAdmin`).
- Wire `tenant-svc` role auth (`tenant-policy.ts` as preHandlers); switch roster import to `importRosterPersistent`.
- Add tenant/school scope checks to `admin-svc` `classrooms`/`learner-import`/`notifications`/`reports` (close IDOR).
- Enable `ADMIN_ENTERPRISE_STEP_UP_AUTH` + `…_DELEGATED_ADMIN_RBAC_V2`; add prod startup assertion.
- Move impersonation session store + step-up `jti` cache off in-memory (DB / Redis).

**Database**
- Migration: single canonical `schools` table; add FKs `users.school_id`, `learners.school_id`.
- Migration: durable `consents` ledger (`PostgresConsentStore`).

**RBAC**
- Adopt `@aivo/security` as the single role/permission source; page gates via `@aivo/admin-auth`.
- Enable opt-in RLS (`withTenantContext`) on admin read paths as defense-in-depth.

**Testing**
- Cross-tenant isolation tests for every scoped route (school admin cannot read another school; district cannot read another district).
- Auth tests proving `content-cms`/`tenant-svc` reject unauthorized callers.
- Step-up enforcement tests on all destructive ops.

**Acceptance criteria**
- No admin route reachable without the correct role + scope (verified by automated isolation suite).
- Step-up required (and enforced) for `tenant:suspend`, `user:delete`, `user:impersonate`, `role:change`, `district:create`, `data:export`.
- `tenant-svc` writes persist to Postgres; no in-memory production paths.
- Shared admin packages consumed by at least the three overview pages.

**Risks / dependencies**
- Turning on step-up changes admin UX (MFA prompts) — coordinate with ops; provide recovery codes.
- Canonical-schools migration touches four table families — do it behind a backfill + dual-read window.

---

## Phase 2 — Core platform / district / school workflows

**Goal:** real, deep consoles for all three roles by porting proven legacy UIs onto existing endpoints.

**Frontend**
- **District:** port the 23-page console from `aivo-ai-learning/app/dashboard/district/*` (schools, learners, staff, families, classrooms, IEP, interventions, usage, activity, integrations, settings·admins/branding/sso/scim, rostering). Replace mock `DistrictOverview` with the real `GET /admin/districts/:id/overview`.
- **School (greenfield):** build overview, classes, learner caseload, IEP oversight, interventions, teachers, rostering, reports on the real `school-overview` + scoped endpoints. Reuse district primitives.
- **Platform:** de-mock overview; enhance tenant detail (entitlements + policy); add impersonation console (backend ready).

**Backend**
- De-stub `admin-svc/reports.ts` (real school reports) and `district.ts` analytics `engagement`/`mastery`.
- De-mock `platform-overview-demo.ts` fields.

**Database**
- Extend `iep_records`/`iep_goals` with data-points; add `escalations` table.

**RBAC**
- `SPED_LEAD` read-write on IEP, read elsewhere; counselor/intervention-team via `staff_assignments.roleAtSchool`.

**Testing**
- E2E happy-paths per role (district admin manages a school; school admin views caseload; platform admin impersonates).
- Contract tests for every ported page's endpoint.

**Acceptance criteria**
- District & school admins land on **real** data pages (zero `t.raw` fixtures, zero hardcoded KPIs).
- The `school-overview`/`district-overview` endpoints are consumed by the UI (no longer BACKEND-ONLY).
- Impersonation console operational with full audit trail.

**Risks / dependencies**
- District port assumes endpoint parity with the sibling — verify each `/api/district/*` route exists here (most do).
- School console is genuinely new product — needs design + PM sign-off on IA.

---

## Phase 3 — Analytics, reporting, compliance & operational tools

**Goal:** the data-and-trust layer that makes the consoles decision-grade.

**Frontend**
- District/school **analytics** (longitudinal progress, cohort comparisons, **risk signals**), report builder + scheduled emails, intervention **outcome** tracking.
- Platform **governance UI**: `ts-policy-engine` policy CRUD/override; DSAR/DPA/retention/legal-holds/SOC-2 evidence browser; research-export wizard (k-anonymity/IRB/FERPA gating).
- District **announcements** (`comms-svc`).

**Backend**
- Port `ts-policy-engine` (global + per-tenant ABAC) + a `policy` service/routes.
- Stand up an analytics warehouse (dim/fact + ETL) or wire existing `analytics`/assessment services for engagement/mastery/risk.
- Reports service: PDF/Excel/CSV + scheduled delivery.

**Database**
- `policy_documents`/`policy_audit_logs`; analytics fact/dim tables; report schedules.

**RBAC**
- Research export gated by platform-admin + IRB/FERPA checks; policy edits audited.

**Testing**
- k-anonymity enforcement tests (min cohort size); DSAR fulfill round-trip; report-generation snapshot tests.

**Acceptance criteria**
- Engagement/mastery/risk are real (no placeholders); policy changes audited; DSAR exports verifiable (checksum).
- SOC-2 evidence browsable; legal holds enforce retention.

**Risks / dependencies**
- Warehouse/ETL is the largest net-new backend effort; consider phasing analytics behind feature flags.

---

## Phase 4 — Advanced automation, integrations & optimization

**Goal:** scale and polish.

**Frontend**
- Billing depth: CPQ→contract→renewal + **License Vault** + FinOps UI (port from `aivo-platform`).
- AI orchestration ops (health/cost/latency + manual failover); marketplace/vendor review.
- Bulk operations, saved views, cross-console search.

**Backend**
- Billing model migration (contracts/seat-entitlements/license-assignments/bundles/price-books) from `aivo-platform/billing-svc`.
- Deepen SIS sync (delta + webhooks already real in `integration-svc`); LTI 1.3 admin surface.
- Notifications/announcements service hardening.

**Database**
- Billing depth tables; usage metering.

**RBAC**
- `FINANCE`/`SALES` scoped consoles (read FinOps / manage CPQ) using existing internal roles.

**Testing**
- Billing lifecycle e2e (quote→contract→invoice→seat allocation→reclaim); load tests on roster sync.

**Acceptance criteria**
- Enterprise billing operable end-to-end; seat allocation reflects contracts; AI failover demonstrable.

**Risks / dependencies**
- Billing migration is high-blast-radius (money) — dual-run with reconciliation before cutover.

---

## Sequencing summary

```
Phase 1  Security + architecture (RBAC, scoping, shared packages)         ── must precede all
Phase 2  Real consoles (district port, school build, platform de-mock)    ── depends on P1
Phase 3  Analytics + governance + compliance UIs                          ── depends on P2 data flows
Phase 4  Billing depth + AI ops + automation                              ── depends on P3 warehouse/billing model
```

Phases 1–2 deliver the **complete, secure, real** three-role admin the brief asks for; Phases 3–4 add
enterprise depth that the legacy `aivo-platform` already proved out.
