# Feature Matrix

Maturity of each admin feature across **legacy best-in-class** vs the **current repo** (split by the three
roles). Legend: ✅ FULLY-WIRED · 🟡 PARTIAL · 🟠 MOCK/PLACEHOLDER · 🔵 BACKEND-ONLY (real endpoint, no UI) ·
🟣 FRONTEND-ONLY · ⬜ MISSING · 🚫 not recommended for carryover.

Columns:
- **Legacy best** — strongest legacy implementation + source repo.
- **Cur · Plat / Dist / Sch** — current repo, platform / district / school admin.
- **Cx** — implementation complexity to reach FULLY-WIRED in current repo: **S**(mall) / **M**(edium) / **L**(arge).

---

## 1. Platform Admin

| Feature | Legacy best | Cur·Plat | Cur·Dist | Cur·Sch | Cx | Notes (value / dependency) |
| --- | --- | --- | --- | --- | --- | --- |
| Tenant management | ✅ aivo-platform | ✅ | n/a | n/a | S | `TenantsView`+`identity-svc`; solid. |
| District management | ✅ aivo-platform | ✅ | — | — | S | `create-district` (step-up) wired. |
| School management | 🟡 AIVO-LMS | 🔵 | 🟠 | ⬜ | M | Real `school-overview` endpoint unused by UI. |
| Org onboarding / provisioning | ✅ aivo-platform (wizard) | 🟠 | 🟠 | ⬜ | M | Current has `provisionPilot`/`onboardEnterprise` only; no guided wizard. |
| Subscription / plan mgmt | ✅ aivo-platform (CPQ) | 🟡 | n/a | n/a | L | Current: `subscriptions` table + 2 code-plans; no contracts/price-books. |
| Billing / invoices | ✅ aivo-platform (FinOps) | 🟡 | 🔵 | 🔵 | L | Current billing page real table + **hardcoded KPIs**; no invoice lifecycle UI. |
| Entitlement / seat mgmt | ✅ aivo-platform (vault) | 🟡 | 🟡 | ⬜ | L | Current: `seatPools`/`seatAllocations`; no license vault / bundles. |
| User mgmt (all roles) | ✅ aivo-platform | ✅ | 🟡 | ⬜ | S | `PlatformUsers` real; district staff real in legacy sibling. |
| RBAC / permission boundaries | ✅ current (model) | ✅ | ✅ | 🟡 | M | Best model in portfolio; **enforcement gaps** in tenant-svc/content-cms. |
| System-wide analytics | ✅ aivo-platform (warehouse) | 🟡 | 🟠 | 🟠 | L | Current overview KPIs partly fabricated; no dim/fact warehouse. |
| Audit logs / activity history | ✅ current (WORM) | ✅ | ✅ | 🔵 | S | Hash-chain + WORM is best-in-class; surface it per role. |
| Support / impersonation console | ✅ aivo-platform (audited) | 🟡 | ⬜ | ⬜ | M | Current has banner+modal; no full search/sessions/history console. |
| Account recovery / escalation | 🟡 sibling | 🟡 | 🟡 | ⬜ | M | Reset-password/reactivate exist; no escalation workflow. |
| Content / curriculum mgmt | 🟡 aivo-platform | ✅* | ⬜ | ⬜ | M | `ContentStudio` wired but `content-cms` service **unauthenticated** (*security defect). |
| Assessment / item-bank mgmt | 🟡 AIVO-LMS (baseline-items) | 🟡 | ⬜ | ⬜ | M | `packages/item-bank` exists; thin admin UI. |
| Intervention mgmt | 🟡 aivo-ai-learning | 🔵 | 🟡 | ⬜ | M | Interventions table real in sibling district UI. |
| Compliance / privacy / governance | ✅ aivo-platform (policy engine) | 🟡 | 🟡 | 🔵 | L | Current: DSAR/DPA/retention real backend; **no policy/governance UI**, consent ledger in-memory. |
| Feature-flag admin | ✅ aivo-platform | ✅ | 🟡 | ⬜ | S | `feature-flags` per-tenant overrides wired. |
| AI cost / model ops | ✅ aivo-platform (orchestration) | 🟡 | ⬜ | ⬜ | M | `ai-costs`/system-health wired; no failover ops UI. |

## 2. District Admin

| Feature | Legacy best | Cur·Dist | Cx | Notes |
| --- | --- | --- | --- | --- |
| District profile / config | ✅ aivo-ai-learning (`settings`) | 🟠 | S | Real `district.ts` settings endpoint; UI is mock landing. |
| School mgmt within district | ✅ aivo-ai-learning (`schools/[id]`) | 🟠 | M | Sibling has list+detail tabs; current shows mock + real tenants table. |
| Staff / teacher mgmt | ✅ aivo-ai-learning (invite+temp pw) | ⬜ | M | Backend `/api/district/staff` real; no current UI. |
| Bulk rostering + SIS/LMS | ✅ aivo-platform / current backend | 🟠 | M | `integration-svc` SIS sync real; only a paste-JSON panel in sibling. |
| Learner visibility across schools | ✅ aivo-ai-learning (`learners`) | ⬜ | M | Backend real; no current UI. |
| District reporting / progress | ✅ aivo-platform (reports-svc) | 🟠 | L | `analytics/engagement`+`mastery` are placeholders (zeros/empty). |
| Intervention outcomes | 🟡 aivo-ai-learning | ⬜ | L | List exists; no pre/post outcome tracking anywhere. |
| License / seat mgmt + usage | ✅ aivo-platform (vault) | 🟠 | L | Sibling `usage` page (seat-request + CSV) real; current mock. |
| Engagement tracking | 🟡 aivo-platform | 🟠 | M | Needs `engagement-svc` equivalent. |
| Announcements / notifications | 🟡 aivo-platform (messaging-svc) | ⬜ | M | `comms-svc` exists; no announcement UI. |
| Compliance exports / audit | ✅ aivo-ai-learning (DPA+audit panels) | 🟠 | M | `activity/export` (step-up) real in sibling. |
| SSO / SCIM config | ✅ aivo-ai-learning (`settings/sso`) | 🔵 | M | Backend SCIM/SSO fully real; sibling has the UI; current lacks it. |
| Branding | ✅ aivo-ai-learning (`settings/branding`) | ⬜ | S | Real endpoint + WCAG-AA contrast UI in sibling. |
| Delegated district-admin mgmt | ✅ current backend (`district-admins.ts`) | ⬜ | M | All step-up; sibling has `settings/admins` UI; current lacks it. |

## 3. School Admin (new role — greenfield frontend)

| Feature | Legacy best | Cur·Sch | Cx | Notes |
| --- | --- | --- | --- | --- |
| School profile / config | 🟡 AIVO-LMS (`school/*`) | 🟠 | S | Backend `school-overview` real; UI mock. |
| Principal/SPED/counselor/team access | ⬜ (none real anywhere) | ⬜ | M | Roles exist (`SCHOOL_ADMIN`,`SPED_LEAD`); no team-management UI. |
| Teacher / classroom visibility | 🟡 AIVO-LMS (`school/classes`) | 🟠 | M | Mock class list; real scoped `classrooms` endpoint (IDOR to fix). |
| Learner caseload visibility | 🟡 aivo-platform (caseload) | ⬜ | M | `ClassLearnerTable` (role-policy-aware) in aivo-platform. |
| Intervention planning / monitoring | 🟡 aivo-ai-learning | ⬜ | L | Tiered model exists; no school-scoped planning UI. |
| IEP / accommodation oversight | 🟡 aivo-agentic* (models) | 🔵 | L | `iepProfiles`/`iepGoals` in `school-overview`; rich models in agentic repos. |
| School analytics (attendance/engagement/homework/baseline/risk) | 🟡 aivo-platform | 🟠 | L | Mock KPIs; needs warehouse + risk signals. |
| Teacher support workflows | ⬜ | ⬜ | M | Greenfield. |
| Parent engagement visibility | 🟡 aivo-platform | ⬜ | M | Greenfield in school scope. |
| Escalation (teacher→school→district) | ⬜ (none real) | ⬜ | L | Greenfield; needs workflow model. |
| SIS connect / roster import | ✅ current (modals) | 🟡 | S | The *one* real thing in `SchoolOverview`. |

---

## Carryover decision per feature cluster

| Cluster | Decision | Source |
| --- | --- | --- |
| Admin app architecture (shared `@aivo/admin-*`, separate trees) | **Carry forward** | AIVO-LMS `web-admin` |
| District console pages | **Carry forward (port)** | aivo-ai-learning `dashboard/district/*` + aivo-platform `web-district` |
| Platform console breadth | **Carry forward (port)** | aivo-platform `web-platform-admin` |
| Billing/contracts/vault/seat data model | **Carry forward (schema)** | aivo-platform `billing-svc` + agentic-learning-app vault |
| ABAC policy/governance engine + UI | **Carry forward** | aivo-platform `ts-policy-engine` |
| COPPA consent / IEP-OCR / content-safety / k-anon models | **Carry forward (schema refs)** | aivo-agentic-ai-platform |
| Audit WORM + hash-chain, SIS sync, LTI 1.3, DSAR, step-up, SCIM/SSO | **Keep (already current)** | current repo |
| `aivo-pro` admin apps | 🚫 Not recommended | — |
| `aivo-virtual-brain` admin/RBAC/gateway | 🚫 Not recommended (anti-pattern) | — |
| Mock `AuthContext`/localStorage RBAC (agentic apps) | 🚫 Not recommended | — |
