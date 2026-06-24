# Prioritized Backlog

Ticket-level tasks, grouped by phase. `Cx` = complexity (S/M/L). Each ticket states the acceptance bar.
IDs are stable handles for tracking (`ADM-Pn-xx`).

## Phase 1 — Critical infrastructure & RBAC (security-first)

| ID | Title | Cx | Acceptance |
| --- | --- | --- | --- |
| ADM-P1-01 | Add global auth hook to `admin-svc` + gate `content-cms.ts` | S | Unauthenticated/non-admin call to any `admin-svc` route → 401/403; isolation test green. |
| ADM-P1-02 | Wire `tenant-svc` role auth (use `tenant-policy.ts` preHandlers) | M | `TEACHER`/`PARENT` rejected on create/roster; `district_admin`+ allowed. |
| ADM-P1-03 | Switch `tenant-svc` roster import to `importRosterPersistent` (kill in-memory) | M | Rosters persist to Postgres; no Map path in prod build. |
| ADM-P1-04 | Close IDOR in `admin-svc` classrooms/learner-import/notifications/reports | M | School-A token is 403/404 on school-B `:schoolId`. |
| ADM-P1-05 | Enable + assert `STEP_UP_AUTH` and `DELEGATED_ADMIN_RBAC_V2` in prod | S | Prod startup fails if off; destructive ops require step-up. |
| ADM-P1-06 | Move impersonation session store → DB; step-up `jti` → Redis | M | State survives replica restart; HA test green. |
| ADM-P1-07 | `PostgresConsentStore` + persist deletion-request workflow (+role guards) | M | Consent ledger survives restart; transitions gated + audited. |
| ADM-P1-08 | Create `@aivo/admin-api` package (typed BFF clients + Zod) | M | Three overview pages consume it; malformed upstream rejected. |
| ADM-P1-09 | Create `@aivo/admin-auth` (`requirePlatformPage`/`requirePageRole`/`requireStepUp`) | M | Page gates enforce role+scope server-side. |
| ADM-P1-10 | Create `@aivo/admin-ui` primitives (`AdminPageFrame`/`Card`/`MetricCard`/`Table`/states) | M | `AdminMetricCard` rejects literal KPIs; states standardized. |
| ADM-P1-11 | Restructure `app/admin` → `platform/`·`district/`·`school/` trees | M | Each role lands on its tree; redirect from `/admin`. |
| ADM-P1-12 | Canonical `schools` table + FKs (`users.school_id`,`learners.school_id`) migration | L | Single schools source; dual-read backfill window; FK integrity. |
| ADM-P1-13 | Anti-mock lint rules (`t.raw`-as-data, hardcoded-KPI) on admin paths | S | CI blocks new fixtures/KPIs in admin pages. |
| ADM-P1-14 | Enable opt-in RLS on admin read paths (defense-in-depth) | M | Missing app-layer filter cannot leak cross-tenant rows. |

## Phase 2 — Core workflows (district port, school build, platform de-mock)

| ID | Title | Cx | Acceptance |
| --- | --- | --- | --- |
| ADM-P2-01 | Replace `DistrictOverview` mock with real `GET /admin/districts/:id/overview` | S | Real KPIs; endpoint no longer BACKEND-ONLY. |
| ADM-P2-02 | Port district pages: schools(+detail), learners(+detail), classrooms, families | M | Each real-wired to `/api/district/*`; states present. |
| ADM-P2-03 | Port district staff mgmt + `settings/admins` (invite/deactivate/reset/force-MFA, step-up) | M | Delegated admin mgmt operational + audited. |
| ADM-P2-04 | Port district IEP dashboard + interventions | M | 8-metric IEP board real; interventions Tier 1/2/3. |
| ADM-P2-05 | Port district usage (seat-request, roster CSV, activity export) | M | Step-up export works; CSV downloads. |
| ADM-P2-06 | Port district settings: branding (WCAG-AA), SSO, SCIM | M | SCIM token issuance + SSO config real. |
| ADM-P2-07 | Replace `SchoolOverview` mock with real `GET /admin/schools/:id/overview` | S | Real school KPIs; endpoint consumed. |
| ADM-P2-08 | Build school console: classes, learner caseload (port `ClassLearnerTable`), teachers | L | School-scoped; parent-private notes hidden per role policy. |
| ADM-P2-09 | Build school IEP/accommodation oversight (SPED_LEAD rw, SCHOOL_ADMIN r) | L | IEP status board; role-correct write access. |
| ADM-P2-10 | Build school intervention planning/monitoring + `escalations` table/queue | L | Teacher→school→district escalation works. |
| ADM-P2-11 | De-stub `admin-svc/reports.ts` (real school reports) | M | No `dataSource:"estimated"`; real aggregates. |
| ADM-P2-12 | De-stub `district.ts` analytics engagement/mastery | M | Real values from analytics/assessment svc. |
| ADM-P2-13 | De-mock `platform-overview-demo.ts` (flags/role-cards/districts/MRR) | M | Real flags + rollups + MRR from billing. |
| ADM-P2-14 | Build platform impersonation console (search/start/sessions/history) | M | Full audited lifecycle UI on existing backend. |
| ADM-P2-15 | Per-role E2E (Playwright) + cross-tenant isolation suite | M | Green in CI; blocking on admin paths. |

## Phase 3 — Analytics, reporting, compliance

| ID | Title | Cx | Acceptance |
| --- | --- | --- | --- |
| ADM-P3-01 | Port `ts-policy-engine` (global+tenant ABAC) + `policy` routes | L | Policy CRUD/override; audited. |
| ADM-P3-02 | Platform governance UI (policies/DSAR/legal-holds/retention/consent) | L | DSAR/DPA/retention surfaced; consent durable. |
| ADM-P3-03 | SOC-2 evidence browser UI (generator already real) | M | Control matrix + evidence download. |
| ADM-P3-04 | Research-export wizard (k-anonymity + IRB + FERPA gating + audit) | L | Sub-threshold cohorts refused; exports audited. |
| ADM-P3-05 | Analytics warehouse (dim/fact + ETL) or wire existing analytics svc | L | Engagement/mastery/risk real for district+school. |
| ADM-P3-06 | District/school risk-signal dashboards + longitudinal progress | L | Risk flags surfaced; cohort comparison. |
| ADM-P3-07 | Report builder + scheduled email delivery (PDF/Excel/CSV) | M | Scheduled reports delivered; snapshot tests. |
| ADM-P3-08 | District announcements (`comms-svc`) | M | Broadcast to school/teacher/parent scopes. |
| ADM-P3-09 | Intervention outcome tracking (pre/post) | M | Outcomes recorded + reportable. |

## Phase 4 — Billing depth, AI ops, automation

| ID | Title | Cx | Acceptance |
| --- | --- | --- | --- |
| ADM-P4-01 | Billing model migration (contracts/seat-entitlements/license-assignments/bundles/price-books) | L | Schema ported from `aivo-platform/billing-svc`; dual-run reconciled. |
| ADM-P4-02 | Platform billing UI: CPQ→contract→renewal | L | Quote→contract→invoice lifecycle operable. |
| ADM-P4-03 | License Vault + redemption-code lifecycle + audit | M | Vault issue/redeem/revoke audited. |
| ADM-P4-04 | FinOps dashboard (Stripe-aware) | M | MRR/ARR/churn from real billing (no hardcoded KPIs). |
| ADM-P4-05 | AI orchestration ops (health/cost/latency + manual failover) | M | Failover demonstrable; cost breakdown real. |
| ADM-P4-06 | Bulk operations + saved views + cross-console search | M | Bulk role/seat ops; saved filters. |
| ADM-P4-07 | LTI 1.3 admin surface (backend already real) | S | Platform registration + launch history UI. |
| ADM-P4-08 | Billing lifecycle E2E + roster-sync load test | M | Green; perf within budget. |

## Quick-win cluster (can front-load inside Phase 1–2)
- ADM-P1-01, ADM-P1-04, ADM-P1-05, ADM-P1-13 (security + anti-mock guardrails — small, high value).
- ADM-P2-01, ADM-P2-07 (swap two mock overviews for real endpoints — immediately visible).
