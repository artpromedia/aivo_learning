# Platform Admin Separation — Internal Control Plane

Status: **Implemented (this change set)** · Owner: Platform Eng + Security

This document is the master record for splitting **Platform Admin** out of the
shared customer-facing admin application into an **isolated, internal-only
control plane** at `https://admin.aivolearning.com`.

Companion docs:
- Host-to-route matrix → [`admin-host-routing.md`](./admin-host-routing.md)
- Route + dependency inventory → [`platform-admin-route-inventory.json`](./platform-admin-route-inventory.json)
- Cloudflare Access (dashboard-managed) + origin protection → [`../security/platform-admin-access-policy.md`](../security/platform-admin-access-policy.md)
- Deployment runbook → [`../runbooks/platform-admin-deployment.md`](../runbooks/platform-admin-deployment.md)
- Rollback runbook → [`../runbooks/platform-admin-rollback.md`](../runbooks/platform-admin-rollback.md)
- Production certification → [`platform-admin-certification.md`](./platform-admin-certification.md)

---

## 1. Current (pre-split) architecture audit

| Aspect | Before |
|---|---|
| Frontend | A single Next.js app `apps/web` served every surface (marketing, learner, parent, teacher, therapist, caregiver, **admin**) as per-host deployments. |
| Admin surface | All admin lived under `apps/web/src/app/admin/**`. Platform consoles were the top-level `/admin/*` routes gated `roles: ["platform_admin"]`; org consoles were `/admin/district/**` and `/admin/school/**`. |
| Navigation | One shared `NAV.admin` array (`nav-config.tsx`) shipped **all** items — including every platform item — to **every** admin browser, then filtered by role client-side. Platform nav data reached district/school browsers. |
| Shell / auth | Shared `RoleAppShell`; one `requireRole(["platform_admin","district_admin","school_admin","sped_lead"])`; one cookie `aivo_session` (same name across hosts). |
| Ingress | `admin.aivolearning.com` **and** `district.aivolearning.com` both routed to the **same `web-admin` Service** (`web-ingress.yaml`). |
| Build/deploy | One image (`aivo-web-learner`) built from `apps/web`; the `web-*` service split was partially scaffolded in kustomize but not realised in code. |

**Conclusion:** platform and customer administration shared a frontend app, route
tree, navigation bundle, login surface, deployment, and cookie. This change set
makes them physically separate.

## 2. Target topology

```
admin.aivolearning.com      ── Cloudflare Access ──>  Ingress (CF-IP allowlisted)
                                                       └─> Service web-platform-admin
                                                            └─> Deployment web-platform-admin
                                                                 (apps/platform-admin, image aivo-web-platform-admin)

district.aivolearning.com   ── public Ingress ──────>  Service web-admin
                                                        └─> Deployment web-admin
                                                             (apps/web, image aivo-web-*)
```

Two build outputs · two images · two Services · two Deployments · separate
ConfigMaps/Secrets/ServiceAccounts · separate NetworkPolicies · separate release
pipelines (`platform-admin-image.yml` vs `web-image.yml`).

## 3. What moved vs. what stayed

- **Moved to `apps/platform-admin`** (`/platform/**`): tenants/districts,
  impersonation, global billing, feature flags, security ops, global audit, AI
  governance, system health, background jobs, compliance, platform support,
  global content. Full mapping in the route inventory JSON.
- **Removed from `apps/web`** (physically deleted): the 12 platform route dirs +
  `/api/admin/blog` + 12 platform-only components + all `platform_admin` nav
  entries. Verified by `scripts/check-admin-separation.mjs`.
- **Stayed in `apps/web`** (district.aivolearning.com): `/admin` district/school
  overview, `/admin/district/**`, `/admin/school/**`, `/admin/settings`,
  `/login`, `/login/mfa`.

## 4. Permission matrix (§11)

Single source of truth: `@aivo/security` (`permissions.ts`, `platform.ts`) — used
by both the frontend and `admin-svc`.

| Role | Plane | Key grants |
|---|---|---|
| `PLATFORM_ADMIN` | platform | `*` (all) |
| `FINANCE` | platform | `platform:read`, `billing:read`, `billing:manage`, `compliance:read`, `reports:read` |
| `SUPPORT` / `CUSTOMER_CARE` | platform | `platform:read`, `support:read`, `user:read` |
| `DEVOPS` | platform | `platform:read`, `security:read/write`, `audit:read`, `feature_flags:read/write`, `jobs:manage`, `tenant:read`, `compliance:read` |
| `ENGINEERING` | platform | `platform:read`, `security:read`, `audit:read`, `ai:read`, `feature_flags:read`, `jobs:manage` |
| `SALES` / `MARKETING` | platform | `platform:read` (+ `tenant:read` / `reports:read`) |
| `DISTRICT_ADMIN` | enterprise | `district:read`, `school:*`, `staff:read`, `user:*`, `role:grant`, `reports:read` |
| `SCHOOL_ADMIN` | enterprise | `school:read/write`, `learner:read/create`, `staff:read`, `reports:read` |
| `SPED_LEAD` | enterprise | `school:read`, `learner:read`, `reports:read` |

`PLATFORM_ADMIN_ROLES` (allowed into the control plane) and
`ENTERPRISE_ADMIN_ROLES` (allowed into the customer app) are disjoint and
enforced at both the door (claims validation) and per-resource (RBAC).

## 5. Security chain (defense-in-depth)

```
Cloudflare Access (edge identity: One-time PIN to a listed staff email,
                   default-deny, logging, instant revoke; dashboard-managed)
  → app verifies Cf-Access-Jwt-Assertion (production) + host allowlist
  → app authentication (password via identity-svc, isolated audience-pinned session)
    → MFA at sign-in (forced for platform roles; staff should enroll TOTP or a passkey) / step-up (high-risk operations)
      → application RBAC (@aivo/security permissions)
        → resource-level policy (tenant-target validation)
          → backend authorization (admin-svc /api/platform-admin, independent)
            → audit event (full §12 schema)
```

No single layer is trusted alone. Cloudflare Access is **not** the only authz
layer; the app re-verifies identity, role, audience, MFA, and permissions, and
the backend re-checks permissions on every call. One-time PIN is not a second
factor: the app's MFA is. Okta workforce SSO is not used for staff
(`PLATFORM_STAFF_SSO_REQUIRED` off, code kept dormant); see the access policy §0.

## 6. Cookie & session isolation (§10)

| Property | Platform (`admin.`) | Enterprise (`district.`) |
|---|---|---|
| Cookie name | `aivo_platform_session` | `aivo_session` |
| Domain | host-only (no `Domain` attr) | host-only |
| SameSite | `strict` | `lax` |
| Audience | `aivo:platform-admin` (validated every read) | (app default) |
| Lifetime | 30 min | 7 days |
| Logout | `/api/auth/logout` (host-scoped) | app logout |

A district-admin cookie cannot become a platform session: it is host-only (never
sent to `admin.`), differently named, and would fail audience + role validation
(`validatePlatformClaims`). Proven by `claims.test.ts`.

## 7. Shared-package / dependency boundary (§7)

- `apps/platform-admin` reuses only stable workspace packages
  (`@aivo/security`); it is otherwise self-contained (own shell, nav, API
  client, session). It imports **no** `apps/web` internals.
- `apps/web` imports **no** platform code.
- Enforced by `scripts/check-admin-separation.mjs` (P0 on violation), wired into
  CI (`admin:separation`) and the release gate, plus an ESLint
  `no-restricted-imports` rule in `apps/platform-admin/.eslintrc.json`.
- Recommended future partition (documented, optional): `@aivo/admin-api/{platform,district,school}`.

## 8. Backend API boundary (§13)

- The platform plane reaches backends **only** via its own BFF
  (`/api/bff/[svc]/[...path]`), which: derives the actor from the validated
  host-only session (never a client header), allows only the platform service
  registry (`admin`, `audit`, `billing`, `identity`), re-validates the platform
  audience per call, forwards `x-step-up-token` for high-risk ops, and sets
  `cache-control: no-store`.
- `admin-svc` now separates the two planes with **dedicated, non-ambiguous
  namespace middleware** (`services/admin-svc/src/lib/namespace-guards.ts`),
  applied via encapsulated Fastify scopes in `index.ts`:
  - **Platform scope** — `requirePlatformActor` rejects every customer role
    (district/school/SPED/consumer) for the whole platform-global route group
    (platform, brain-admin, leads, coupons, moderation, compliance, evidence,
    governance, feature-flags, security, jobs, search, api-keys, support,
    platform-overview). This closes the previous ambiguous `requireAdmin` that
    accepted `DISTRICT_ADMIN`.
  - **Enterprise scope** — `requireEnterpriseActor` admits org-admin roles (and
    `PLATFORM_ADMIN` as superuser) for the tenant dashboards (district/school
    overview, classrooms, learner-import, notifications).
  - **Shared/dual-use** endpoints (audit, reports, settings, SCIM,
    content-cms/platform, baseline, IEP, pronunciation) keep their granular
    per-route `requirePermission` rather than a role-family wall, preserving
    legitimate cross-use without ambiguous platform/customer sharing on the
    platform-global routes. Every platform route still calls `requirePermission`
    underneath, independently of any frontend-provided role.
  Wire paths remain `/api/admin-svc/*` for client compatibility; the namespace
  boundary is authorization-defined (the guards), proven by
  `services/admin-svc/tests/namespace-guards.test.ts`. A future cosmetic
  `/api/platform-admin/**` path-prefix rename would require coordinated client
  updates and is optional given the strong authorization boundary.

**Console data wiring (real endpoints + adapters).** Each platform console calls
a backend endpoint that *exists today*, through the platform BFF, with a
defensive adapter in `apps/platform-admin/src/lib/platform-api/index.ts` that
maps admin-svc's real response (it commonly wraps arrays — `{accounts:[…]}`,
`{flags:{enterprise,sprintPipeline}}` — or returns a different field set) into the
console row shape. Fixtures render **only** when `NEXT_PUBLIC_PLATFORM_FIXTURES=true`
(dev). Mapping:

| Console | Endpoint | Real shape → adapter |
|---|---|---|
| Overview KPIs / system health | `/platform/system-health`, `/services` | aggregate / `PLATFORM_SERVICES[]` |
| Tenants | `/tenants` | identity proxy `{tenants:[…]}` |
| Impersonation | identity `/impersonation/history` | `{sessions:[…]}` |
| Global billing | `/billing/accounts` | `{accounts:[…]}` |
| Feature flags | `/feature-flags` | `{flags:{enterprise,sprintPipeline}}` flattened |
| Global audit | `/audit-log` | `{entries:[…]}` |
| Security ops | `/security/incidents` | `{incidents:[…]}` |
| Background jobs | `/jobs` | `{jobs:[…]}` |
| Compliance | `/compliance/controls` | `{controls:[…]}` live probes |
| AI governance | `/platform/ai-costs` + `/moderation` | `{tenants:[…]}` + `{items:[…]}` |
| Platform support | `/support/tickets` | `{tickets:[…]}` |
| Global content | `/admin/content-cms/packs` | `{packs:[…]}` |

High-risk **tenant suspension** is a real wired endpoint —
`POST /api/admin-svc/tenants/:id/suspend` (platform namespace + `tenant:write` +
verified `x-step-up-token` for scope `tenant:suspend` + before/after audit; writes
`tenants.status/suspendedAt/suspensionReason`). The interactive step-up modal that
drives it from the UI is the next increment; the API surface, guard, and audit are
real today.

## 9. Migration phases (§18) — status

1. **Inventory** — ✅ `platform-admin-route-inventory.json`.
2. **Extraction** — ✅ `apps/platform-admin` created; platform routes/nav/components moved; removed from `apps/web`.
3. **Security boundary** — ✅ host validation, route isolation, CF Access verify, cookie/audience isolation, RBAC, step-up, audit, origin-bypass controls.
4. **Independent deployment** — ✅ image, Deployment/Service/SA/ConfigMap/Secret/NetworkPolicy/HPA, dedicated ingress, CI pipeline.
5. **Remove shared exposure** — ✅ `/platform` + legacy `/admin/platform` 404 on the customer host; platform nav/API/components gone; boundary gate.
6. **Production certification** — see `platform-admin-certification.md`.

## 10. Definition of Done — traceability

| DoD item | Where |
|---|---|
| `admin.` serves a dedicated app | `apps/platform-admin`, `platform-admin-ingress.yaml` |
| `district.` serves the customer app | `apps/web`, `web-ingress.yaml` |
| Hosts no longer share a service | ingress split (this change) |
| Platform routes physically absent from enterprise app | deletions + `check-admin-separation.mjs` |
| Platform nav absent | `nav-config.tsx` (entries removed) |
| Platform API client not bundled | platform consoles/components removed; 30 dead platform fns pruned from `lib/api`; boundary gate |
| District/school cannot authenticate into platform | `validatePlatformClaims` role gate + `claims.test.ts` |
| CF Access + app RBAC | dashboard-managed Access application, `cf-access.ts`, `requirePlatform` |
| Direct-origin bypass blocked | host allowlist + NetworkPolicy + CF-IP ingress allowlist + AOP |
| Cookies/sessions isolated | §6 above |
| High-risk step-up + enhanced audit | `step-up.ts`, `audit.ts`, `HIGH_RISK_OPERATIONS` |
| Consumer frontends have no platform routes | only `apps/web` had them; removed + middleware 404 |
| Excluded from indexing | middleware `X-Robots-Tag`, `next.config` headers, `robots.ts`, ingress header |
| Independent deploy + rollback | separate image/pipeline/Deployment; rollback runbook |
| Backend enforces every permission | BFF + `requirePermission` in admin-svc (`@aivo/security`) |

## 11. Status of the documented follow-ups

All four originally-deferred items are now implemented:

- **`apps/web/src/lib/api/index.ts` dead platform functions — PRUNED.** 30
  platform-only functions removed (verified zero references in the surviving
  enterprise app + internal leaves). `apps/web` tsc + lint + anti-mock guard
  clean. (Optional future: extract `@aivo/admin-api/{platform,district,school}`.)
- **`admin-svc` namespace split — DONE** via dedicated middleware (platform vs
  enterprise role-family guards over encapsulated route scopes;
  `namespace-guards.test.ts`). Wire paths stay `/api/admin-svc/*` for
  compatibility; a cosmetic `/api/platform-admin/**` path-prefix rename remains
  optional (would need coordinated client updates).
- **Deep console fidelity — DONE.** AI governance (model policies + safety
  incidents), platform support (tickets/escalation), and global content
  (library/review) are now real BFF-wired consoles, matching the other consoles.
- **Cloudflare operator steps — SCRIPTED.** `infra/cloudflare/apply.sh`
  (init→fmt→validate→plan/apply for the cache-bypass ruleset, prints the AOP
  reminder; the Access application is dashboard-managed) and
  `scripts/verify-platform-origin-protection.sh` (executable §6 origin-bypass +
  host-routing assertions). The actual `apply` against the live zone and enabling
  Authenticated Origin Pulls remain operator-run with Cloudflare credentials —
  see the certification report's operator-gated list.
