# Executive Summary

## The verdict in one paragraph

The current repo (`AIVO-LEARNING-ENTERPRISE-READY`) has the **strongest admin *backend* and the
strongest *security model*** of any AIVO repository — a 16-role permission matrix, RS256 JWTs,
step-up auth, audited impersonation, hash-chained + WORM audit logging, real SIS (Clever/ClassLink/
OneRoster) and LTI 1.3 services, and DSAR/DPA/retention tooling. But its admin **frontend has
regressed**: it ships a beautifully designed *unified `/admin` shell* in which the **platform-admin
console is largely wired**, while the **district-admin and school-admin experiences are mock landing
pages** (hardcoded KPIs + i18n fixtures) that **do not call the real, tenant-scoped backend endpoints
that already exist**. Meanwhile two *sibling* repos prove the target is achievable today: `AIVO-LMS`
has a cleanly-architected standalone `web-admin` (shared `@aivo/admin-api/-auth/-ui` packages, real
platform/district/**school** sections), and `aivo-platform/web-platform-admin` is a ~95%-wired
platform console with capabilities the current repo lacks entirely (CPQ→contract→license-vault→FinOps,
a tenant-policy governance UI, audited impersonation console, SOC-2 evidence, legal holds, research
export). **The work is therefore mostly frontend wiring and console depth on top of an
already-capable backend — not a backend rebuild.**

## The single most important decision

**Adopt the `AIVO-LMS/web-admin` architecture as the target** and converge the current repo onto it:

- A **standalone admin app** (or a cleanly-separated route tree) built from shared packages:
  - `@aivo/admin-api` — typed BFF clients → `admin-svc` / `identity-svc`
  - `@aivo/admin-auth` — page-level RBAC gates (`requirePlatformPage`, `requirePageRole`, MFA/step-up)
  - `@aivo/admin-ui` — shared primitives (`AdminPageFrame`, `AdminCard`, `AdminMetricCard`)
- **Separate `platform/` · `district/` · `school/` route trees** (not one role-switched `page.tsx`
  rendering three mock overview components).
- Then **port proven depth**: district console from `aivo-ai-learning` (`app/dashboard/district/*`,
  23 real pages) + `aivo-platform/web-district`; platform breadth from `aivo-platform/web-platform-admin`;
  and **build the school console** (greenfield everywhere) on the already-real `school-overview` +
  `require-school-admin` scoped endpoints.

## What's actually true today (current repo)

| Layer | State |
| --- | --- |
| **Permission model** | ✅ Mature: 16 roles incl. `SCHOOL_ADMIN`/`SPED_LEAD`, full role→permission matrix, `users.school_id` scoping, capability policy in `@aivo/enterprise-core`. |
| **Platform-admin backend** | ✅ Real: `identity-svc` (admin/district/SCIM/SSO/OIDC/impersonation/step-up), `admin-svc` (security/audit/api-keys/moderation/leads/SCIM-tokens), `audit-svc` (WORM), `data-governance-svc` (DSAR/DPA/retention), `integration-svc` (SIS + LTI 1.3). |
| **Platform-admin frontend** | 🟡 Mostly wired (`PlatformOverview` + 10 sub-consoles call real APIs), but several **KPI cards are hardcoded** and the `/api/admin/overview/*` source fabricates a few fields (flags, role-cards, `MRR=learners×40`). |
| **District-admin frontend** | 🟠 **Mock landing page** (`DistrictOverview`: hardcoded KPIs + i18n) — only the schools table is real; the rich legacy district console did not get ported. |
| **School-admin frontend** | 🔴 **Mock/thin** (`SchoolOverview`: hardcoded KPIs + i18n; only SIS-connect + roster-import call APIs). The whole school-admin workflow set is unbuilt despite real scoped endpoints existing. |
| **`tenant-svc`** | 🔴 **Weak**: no per-route role authorization, in-memory stores for districts/schools/classes, roster importer doesn't write the DB. |
| **`content-cms` (admin-svc)** | 🔴 **Unauthenticated** at the service layer (real DB writes, no role check). |
| **District/school overview wiring** | 🔴 Real `district-overview.ts` / `school-overview.ts` endpoints exist but **no frontend consumes them** (BACKEND-ONLY). |

## Headline risks to fix early (security-first)

1. **`content-cms.ts` has no auth** — any caller can create/publish content packs (real DB writes). `admin-svc` has no global auth hook to catch it.
2. **`tenant-svc` has no role authorization** — any authenticated principal (e.g. a `TEACHER`) can `POST /api/rosters/import` or create districts/schools/classes. The `tenant-policy.ts` gates exist but are dead code.
3. **Step-up auth and delegated-admin RBAC v2 are flag-gated OFF by default** (`ADMIN_ENTERPRISE_STEP_UP_AUTH`, `ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2`) — every `requireStepUp(...)` preHandler is a no-op until enabled. Verify production sets these or destructive-op MFA gates are inert.
4. **IDOR at the service boundary** for `admin-svc` `classrooms` / `learner-import` / `notifications` / `reports` — role-checked but not tenant/school-scoped (ownership deferred to the BFF). `district-overview` / `school-overview` / `scim-tokens` do pin to the caller's tenant; these don't.
5. **In-memory state that isn't HA-safe**: impersonation session store, step-up single-use `jti` cache, integration connector catalogue, and the data-governance **consent + deletion-request** stores (COPPA consent ledger resets on restart).

## What to carry forward (and from where)

- **Architecture & school console skeleton** → `AIVO-LMS/web-admin` (shared `@aivo/admin-*`, separate platform/district/school trees).
- **District console depth** (23 real pages: schools, learners, staff, families, classrooms, IEP, interventions, analytics, usage, activity, compliance, integrations, SSO/SCIM, branding, rostering) → `aivo-ai-learning/app/dashboard/district/*` and `aivo-platform/web-district`.
- **Platform console breadth** (tenants, CPQ→contracts→**license vault**→FinOps, **policy/governance UI**, **audited impersonation console**, SOC-2 evidence, legal holds, **research-export wizard** with k-anonymity/IRB/FERPA gating, AI-orchestration ops) → `aivo-platform/web-platform-admin`.
- **Billing/licensing/seat data model** (contracts → line items → allocations → seat entitlements → license assignments → bundles → bulk invites → price books, multi-gateway) → `aivo-platform/billing-svc` (Prisma) and the licensing-vault model in `aivo-agentic-ai-learning-app`.
- **ABAC governance engine** (global + per-tenant policy over safety/AI/retention/features) → `aivo-platform/libs/ts-policy-engine`.
- **COPPA consent + IEP-OCR + content-safety + k-anonymity data models** (schema references only) → `aivo-agentic-ai-platform`.

## What *not* to carry forward

- `aivo-pro` admin apps (super-admin 0/13 real; district-portal mock-fallback; no auth/RBAC; flat 3-role model) — **clickable theater**, not a source.
- `aivo-virtual-brain` admin/RBAC (every service rolls its own auth; gateway plugins not even enabled; hardcoded `"your-secret-key"`; broken admin-svc DDL) — **anti-pattern reference only**.
- `aivo-agentic-ai-platform` *frontend* (orphaned, unrouted components; 3-role model; `Bearer null`) and `aivo-agentic-ai-learning-app` *RBAC* (mock `AuthContext.login`, localStorage role theater) — mine the **data models**, not the wiring.

## Bottom line

The current repo is **one focused effort away** from a complete, secure admin system: keep the
backend and security model, **fix the five headline risks**, **converge the frontend onto the
AIVO-LMS architecture**, **wire district/school overviews to the endpoints that already exist**,
**build the school-admin console**, and **port the billing/governance/impersonation depth** that
`aivo-platform` already proved out. The phased plan in
[`07-IMPLEMENTATION-ROADMAP.md`](./07-IMPLEMENTATION-ROADMAP.md) sequences this in four phases,
security-first.
