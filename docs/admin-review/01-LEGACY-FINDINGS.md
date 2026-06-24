# Legacy Repository Findings

Per-repo assessment of the admin layer, ranked by carry-forward value. Each entry: stack, admin
surface, maturity, standout pieces, and what (if anything) to lift.

> **Key relationship:** `AIVO-LMS`, `aivo-ai-learning`, and the current `AIVO-LEARNING-ENTERPRISE-READY`
> are **sibling codebases** — same `@aivo/db` (Drizzle), same `identity-svc` / `admin-svc` / `tenant-svc`,
> same `packages/security`. They are three different *frontend* takes on the same backend. This is why
> the current repo's backend is mature: it inherited it. It also means the proven district frontend in
> `aivo-ai-learning` and the proven `web-admin` architecture in `AIVO-LMS` are **directly portable**.

---

## 1. `aivo-platform` — the richest legacy admin (HIGH carry-forward)

**Stack:** Next.js 15 (App Router) front ends; ~95 Fastify/NestJS services with **Prisma**; Kong gateway; NATS.

### `web-platform-admin` — the GOLD platform-admin console (~95% wired)
Architecture: page → **Next BFF route (`app/api/**`, ~70 handlers) enforcing `requirePlatformAdmin`/`requirePlatformStaff`** → typed `lib/*-api.ts` client → upstream microservice. Two-tier RBAC (`PLATFORM_ADMIN` write, `SUPPORT` read-only). Mocks were *deliberately stripped* (a `mock-cleanup.test.ts` asserts their removal). Genuinely-wired marquee capabilities:

- **Tenant management** — detail view fans out 6 parallel real calls incl. entitlements + effective/override policy; create/suspend tenant.
- **Billing** (deepest area) — CPQ (quotes/POs) → contract → renewal; **License Vault** (license + redemption-code lifecycle + audit); **FinOps** (Stripe-aware).
- **Policy / governance UI** — surfaces `ts-policy-engine`: policy CRUD/activate/override + a `PolicyTab` editor + policy-change audit (on tenant detail, `/compliance`, `/audit/policies`).
- **Audited impersonation console** — search → start → sessions → history; read-only by default; cannot impersonate platform admins.
- **System health** (10s live), **Audit** (cross-tenant + policy + vault + impersonation + research), **AI incidents/usage + orchestration** (manual failover), **Feature flags**, **Ed-Fi**.
- **Compliance suite** — AI-safety/incidents/DSR, **Legal Holds / eDiscovery**, **SOC-2 evidence module**, **Research export wizard** (k-anonymity + IRB + FERPA/COPPA gating + export audit).

**`web-district`** — the richest *district* console: dashboard (multi-service real data), schools, users (+CSV import), billing (entitlements/contracts), onboarding wizard, analytics, compliance, privacy, devices/MDM, AI-model cards, curriculum, marketplace, research, SSO. ~70%+ real; `NotPermitted` RBAC component; loading/error/empty/Suspense states throughout.

**Backend depth worth lifting:**
- `billing-svc` Prisma schema (~3,635 lines): contracts → line items → allocations → **seat_entitlements** → **license_assignments** → **license_bundles** → bulk-invite batches → price books; multi-gateway (Stripe + Paystack/Razorpay/MercadoPago/Flutterwave/PayU/MPesa/Paytm).
- `sis-sync-svc` — multi-provider delta sync (Clever, PowerSchool, Google Classroom, Canvas, Schoology, **Ed-Fi**, SFTP/CSV) on BullMQ.
- `lti-svc` — LTI 1.1 + 1.3 tool provider with grade passback.
- `analytics-svc` — dim/fact warehouse + ETL; `reports-svc` (PDF/Excel/CSV + scheduled delivery).
- **`libs/ts-policy-engine`** — global + per-tenant ABAC over `{safety, ai, retention, features}` with version history + audit. The current repo has no equivalent governance control plane.

**Caveats:** onboarding proxy lacks an auth gate; dashboard cards swallow upstream errors; `next build` ignores TS/ESLint errors.

---

## 2. `AIVO-LMS` — the TARGET admin architecture (HIGH carry-forward)

**Stack:** sibling of current (Drizzle/`@aivo/*`). Standalone **`apps/web-admin`** being deliberately rebuilt (`ADMIN_MIGRATION.md`: "Admin no longer lives in `apps/web-v2` … rebuilt in this standalone app").

**The pattern to adopt:**
- Pages = **thin server components** → shared **`@aivo/admin-api`** (`packages/admin-api`) → `/api/admin-svc/*`.
- **`@aivo/admin-auth`** — page-level RBAC (`requirePlatformPage`, `requirePageRole`) + MFA/session hardening.
- **`@aivo/admin-ui`** — shared primitives (`AdminPageFrame`, `AdminCard`, `AdminMetricCard`).
- **Separate route trees**: `app/platform/*` (17 pages), `app/district/*`, **`app/school/*` (8 pages: overview, learners, classes, billing, compliance, audit, reports, rostering)**.
- Wave-1 already landed & wired: platform system-health/tenants/users/learners/billing/compliance/audit/safety/ai-costs/settings/api-keys; district audit/billing/compliance; **school audit/billing/compliance/learners**.

This is the single best architectural blueprint in the portfolio, and it includes a **dedicated school-admin console** — exactly what the current repo lacks.

---

## 3. `aivo-ai-learning` — proven district console (HIGH carry-forward, direct port)

Sibling of current. `app/dashboard/district/*` = **23 real pages**, ~21 fully wired to `/api/district/*`
(the same `identity-svc` `district.ts` the current repo already runs):
dashboard, schools (+`[id]` tabs), learners (+`[id]` IEP/interventions/sensory tabs), staff (invite w/ temp
password), families, classrooms, **iep** (8-metric dashboard: active / reviews-due / overdue / drafts /
evals-in-progress / awaiting-signatures / finalized / unread-parent-updates), interventions (Tier 1/2/3),
analytics, usage (seat-request + roster CSV + activity export via `fetchWithStepUp`), activity log,
compliance (DPA + audit-report panels), integrations (OAuth2/API-key + sync logs), settings/admins
(invite/deactivate/reset/force-MFA, all step-up), settings/branding (logo + WCAG-AA contrast), settings/sso
(SAML presets + SCIM token issuance), enterprise/rosters (Clever/ClassLink import). **No school-admin UI here
either** — schools are district sub-entities. Lift these pages largely as-is.

Backend extras worth noting: `admin-svc` **SOC-2 evidence-bundle generator** (`soc2-evidence.ts`: daily
tar.gz with access-review CSV + audit merkle root + config history + backup proof; cron, leader-elected).

---

## 4. `aivo-agentic-ai-learning-app` — strong district-portal + licensing model (MEDIUM)

**Stack:** FastAPI + SQLAlchemy backend; Vite/React portals.

- **`district-portal`** — ~90% real: typed `services/api.ts` (userAPI/schoolAPI/iepAPI/trainingAPI/reportsAPI/supportAPI/settingsAPI/integrationsAPI → `/api/v1/admin/*`) with loading/error/retry/empty states. The strongest admin surface in this repo; effectively a school/user/IEP management UI.
- **`admin-portal`** — ~26% real: a **mock shell with a real licensing island** (Districts/Vault/Analytics via `adminLicenseApi`, HITL ops, feature flags). Landing dashboard is a discarded-mock "Modernize" template. RBAC is theater (`AuthContext.login` hardcoded `admin@demo.com`; localStorage `useRBAC`).
- **Backend** (88% of 114 admin endpoints real): 11 routers — users, schools, **licenses (vault→pool→license→assignment + usage log)**, reports, feature-flags, training/PD, support+KB, settings, integrations, **iep (goals/data-points)**, **hitl**, ai-providers. Stubs: impersonation (placeholder token), report generation, license transfer.
- **Data model** (carry-forward references): `DistrictAccount`/`SchoolAccount` tables, 2-generation **licensing vault** (vault → pool → license_v2 → assignment + `license_usage_logs`), IEP/IEPGoal/IEPDataPoint, training/certifications, integrations + sync logs.

**Lift:** the licensing/seat data model, the district-portal's typed API client pattern, the IEP goal/data-point model, the HITL moderation queue. **Do not lift** the auth/RBAC façade.

---

## 5. `aivo-agentic-ai-platform` — rich compliance *models*, immature everything else (LOW-MEDIUM, schema only)

**Stack:** FastAPI/SQLAlchemy + React. **Only 3 roles** (`DISTRICT_ADMIN/TEACHER/PARENT`; "platform" ≈ `is_superuser`). **No `school_admin`/`platform_admin`.** Broken Alembic chain (duplicate revision IDs, missing `down_revision`). **No billing/licensing/seat tables at all** (Stripe used only for a COPPA $0.50 verify-and-refund).

Frontend is **orphaned scaffolding**: `webapp-admin` is a single `ContentReview.tsx` with **no app shell**; `webapp-iep` has only 4 (teacher) routes with admin components defined-but-never-routed and a `Bearer null` auth bug; `services/web` is a headless MUI component library (transition/college-prep/independent-living/vocational — real `/api/v1/*` but no router/RBAC).

**Worth mining (as *schema references*, not code):** the **COPPA `ParentalConsent` model** (consent methods school-mediated/credit-card/government-id/video-call, annual expiry, revocation, district/school scoping) — the richest in the set; the **IEP-OCR upload pipeline** (PDF→S3→OCR→NLP extraction); **content-safety** moderation models; **analytics with k-anonymity** (min cohort size 5); WORM FERPA audit + anomaly stats. The transition/post-secondary planning components are a content area no other repo's admin has.

---

## 6. `aivo-pro` — demo theater (DO NOT carry forward)

**Stack:** Vite/React `super-admin` + `district-portal`; 20 FastAPI services, SQLAlchemy, **no migrations** (tables via `create_all`).

- `super-admin`: **0/13 pages real** — 100% hardcoded mock, no login, no auth guard, no RBAC; "RBAC" page is a data-entry UI, not enforcement; vanity metrics hardcoded ($2.4M MRR, 847 districts).
- `district-portal`: **mock-first** — 6/23 pages attempt real fetches but all fall back to inline demo data; the contract is *doubly* broken (frontend calls endpoints no service implements; default API URL points at the wrong service/port). `districtId` hardcoded `'SD-12345'`.
- Backend has a real-ish `business-model-svc` (seats/subscriptions/Stripe) and `api-gateway` auth — but **orphaned** (no frontend calls them) and the `district_licenses` table has **no schema defined anywhere**. Flat `parent/teacher/admin` role enum; hierarchy modeled with string IDs, no FKs, no tenant table.
- **No school-admin app.** Treat the ~40 `*_COMPLETE.md`/`INVESTOR_DEMO_GUIDE.md` docs as marketing — only `UNIMPLEMENTED_FEATURES.md` is candid.

---

## 7. `aivo-virtual-brain` — anti-pattern reference (DO NOT carry forward)

**Stack:** Kong gateway + 38 FastAPI microservices; **no shared auth library** (the intended `libs/sdk-py/auth.py` is 0 bytes).

- **Every service rolls its own** JWT decode + role checker (~21 copies); role taxonomy redefined in ≥11 places with conflicts (`tenant_admin` vs `district_admin`, `student` vs `learner`, `parent` vs `guardian`); gateway uses singular `role`, services use plural `roles[]`.
- **Gateway enforcement is effectively absent** — the 3 custom RBAC/consent Lua plugins are *not registered* in `kong.yml` and use a hardcoded `"your-secret-key"`; Kong only rate-limits + proxies.
- `admin-svc` uses `staff/tenant_admin/system_admin` (not the K-12 model), is **mock-by-default**, and its `CREATE TABLE` DDL uses MySQL inline-`INDEX` syntax that **fails on Postgres** (errors swallowed → tables never created).
- The *one* good idea: `search-svc/app/rbac.py` produces real row-level `tenant_id + school_id + student_id` filters — a conceptual reference for scoping, but service-local, not reusable.
