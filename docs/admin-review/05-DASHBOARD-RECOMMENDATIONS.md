# Dashboard-by-Dashboard Recommendations

For each console: the target page set, what to **port** vs **build**, the backing endpoint, and the
production-readiness bar. Every page must ship: **loading**, **error (+retry)**, **empty**, **permission-denied**
states, **permission-gated actions** (`useHasWriteAccess`), **responsive** layout, and **a11y** (keyboard, ARIA,
focus management, WCAG-AA contrast — the sibling `settings/branding` already computes contrast).

---

## A. Platform Admin Console (`/admin/platform`)

Mostly wired already — the work is **de-mocking summary data**, **adding depth ported from `aivo-platform/web-platform-admin`**, and **fixing the content-cms auth defect**.

| Page | Action | Backing endpoint | Notes |
| --- | --- | --- | --- |
| Overview | **Fix** | `/api/admin/overview/*` | De-mock `flags`, `role-cards`, `districts`, `MRR` in `platform-overview-demo.ts`; replace hardcoded KPI fallbacks. |
| Tenants / Tenant detail | **Enhance** | `identity-svc /api/admin/tenants/*` | Port `web-platform-admin` tenant-detail fan-out (entitlements + effective/override **policy**). |
| Users / User detail | Keep | `identity-svc` | Already real (`PlatformUsers`). Add role-grant audit view. |
| **Billing → Contracts/Vault/FinOps** | **Build (port)** | new `billing-svc` endpoints | Port CPQ→contract→renewal + License Vault + FinOps from `aivo-platform`. Largest new platform surface. |
| **Governance → Policies/DSAR/Legal-Holds/Retention/Consent** | **Build** | `data-governance-svc` + new `policy` store | Surface DSAR/DPA/retention (real today, no UI). Add `ts-policy-engine` policy CRUD UI. Move consent ledger to DB first. |
| Safety / Moderation | Keep/enhance | `admin-svc/moderation` | `TrustSafety` real; add incident triage from `web-platform-admin`. |
| Audit | **Enhance** | `audit-svc /events` | Surface cross-tenant + policy + vault + impersonation + research audit (hash-chain + WORM already real). |
| SOC-2 evidence | **Build (port)** | `admin-svc/soc2-evidence` | Real generator exists; build the control-matrix/evidence-browser UI. |
| Feature flags | Keep | `admin-svc/feature-flags` | Real. Add risk-band metadata view (already in `@aivo/feature-flags`). |
| AI costs / orchestration | **Enhance** | `admin-svc/platform/ai-*` | Add health/cost/latency + manual failover (port from `web-platform-admin`). |
| **Support → Impersonation console** | **Build (port)** | `identity-svc/impersonation` | Backend complete (RBAC matrix + consent + audit); build the search/start/sessions/history UI. |
| Content / Assessments | **Fix + enhance** | `admin-svc/content-cms` | **Add auth to the service first.** Then `ContentStudio` + item-bank admin. |

**Security-gated:** all destructive actions behind step-up; `content-cms` and `tenant-svc` gated (see Phase 1).

---

## B. District Admin Console (`/admin/district`) — biggest depth gap

**Port the 23-page console from `aivo-ai-learning/app/dashboard/district/*` largely as-is** — it already targets
the same `/api/district/*` endpoints this repo runs. Replace the current mock `DistrictOverview`.

| Page | Action | Backing endpoint (already real unless noted) |
| --- | --- | --- |
| Overview | **Replace mock → port** | `GET /admin/districts/:id/overview` (currently unused) |
| Schools / School detail (tabs) | Port | `/api/district/schools[/:id]` |
| Learners / Learner detail (IEP/interventions/sensory) | Port | `/api/district/learners[/:id]` |
| Staff / Staff detail (invite + temp pw) | Port | `/api/district/staff[/:id]` |
| Families | Port | `/api/district/families` |
| Classrooms | Port | `/api/district/classrooms` |
| IEP (8-metric dashboard) | Port | `/api/district/iep/{summary,learners,evaluations-in-progress}` |
| Interventions (Tier 1/2/3) | Port | `/api/district/interventions` |
| Analytics | Port + **fix** | `/api/district/analytics/cohorts` (real); `engagement`/`mastery` are **placeholders** — wire to `analytics`/assessment svc |
| Usage (seat-request, roster CSV, activity export) | Port | `/api/district/usage`, `roster.csv`, `activity/export` (step-up) |
| Activity log | Port | `/api/district/activity` |
| Compliance (DPA + audit panels) | Port | `data-governance-svc` + `audit-svc` |
| Integrations (OAuth2/API-key + sync logs) | Port | `integration-svc` |
| Settings · Admins (invite/deactivate/reset/force-MFA) | Port | `identity-svc/district-admins` (all step-up) |
| Settings · Branding (logo + WCAG-AA) | Port | `/api/district/settings/branding/logo` |
| Settings · SSO/SCIM | Port | `/api/district/sso` + `/api/admin-svc/scim-tokens` |
| Rostering (Clever/ClassLink) | Port + **upgrade** | replace paste-JSON panel with `integration-svc` connector flow |

**New depth to add (not in legacy):** longitudinal progress dashboards, intervention **outcome** tracking
(pre/post), district announcements (`comms-svc`), scheduled report emails (`reports` equivalent).

---

## C. School Admin Console (`/admin/school`) — greenfield, highest product value

No repo has a real school-admin product; `AIVO-LMS/web-admin/app/school/*` is the only skeleton. **Build it** on the
already-real scoped endpoints, reusing district primitives.

| Page | Build on | Notes |
| --- | --- | --- |
| Overview | `GET /admin/schools/:id/overview` (real, unused) | Real KPIs: learners, classrooms, lesson sessions, gradebook, IEP profiles/goals. Replace `SchoolOverview` mock. |
| Classes / Class detail | `admin-svc/classrooms` (**fix IDOR**) | Teacher + roster + mastery; school-scoped. |
| Learner caseload | `school-overview` + learner read | Port the role-policy-aware `ClassLearnerTable` from `aivo-platform` (hides parent-private notes). |
| IEP / accommodation oversight | `iepProfiles`/`iepGoals` + agentic models | School-scoped IEP status board; `SPED_LEAD` read-write on IEP, `SCHOOL_ADMIN` read. |
| Intervention planning/monitoring | interventions (Tier model) | School-scoped; pre/post outcomes. |
| School analytics | `analytics`/assessment svc | Attendance, engagement, homework, baseline, progress, **risk signals**. Needs warehouse (Phase 3). |
| Teachers / Teacher support | staff (school-scoped) | Caseload load-balancing, support flags. |
| Parents / engagement | family/comms | School-scoped parent engagement visibility. |
| Escalations | new workflow model | teacher→school→district escalation queue (greenfield). |
| Rostering / Reports | `learner-import` (**fix IDOR**), `reports` (**replace stub**) | Roster import is the one real thing today; reports are synthetic. |

**Roles within school:** `SCHOOL_ADMIN` (general), `SPED_LEAD` (IEP-focused, read-write on IEP). Counselor/
intervention-team access = additional `staff_assignments.roleAtSchool` values surfaced in nav.

---

## Cross-cutting UI requirements (apply to every page)

- **Loading:** skeletons via `AdminCard`/`AdminTable` placeholders (don't block first paint).
- **Error:** `AdminError` with retry + "get help"; **never** swallow upstream errors into silent zeros
  (the `web-platform-admin` dashboard's anti-pattern).
- **Empty:** purpose-built `AdminEmpty` (the sibling repos do this well).
- **Permission:** server gate (`requirePageRole`) + `useHasWriteAccess()` to hide/disable mutating actions for
  read-only roles (`SUPPORT`, `SPED_LEAD` on non-IEP).
- **Responsive:** the current design system is already responsive (Tailwind); verify tables collapse to cards on
  mobile (the legacy district pages do).
- **A11y:** keyboard nav, focus traps in modals (current `Modal` primitive supports it), ARIA on tables/filters,
  WCAG-AA contrast (reuse the contrast util from `settings/branding`).
- **i18n:** keep `next-intl`, but **i18n is for copy, not data** — the current mock overviews abuse `t.raw()` to
  ship fixture data; that must be replaced with real fetches.
