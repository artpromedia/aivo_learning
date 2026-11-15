# AIVO Learning: Threat Model

Repository: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` (monorepo; infrastructure is in-repo under `infra/`).

This file was first drafted on 2026-11-08 from the code and the docs listed below (PR #428, written with Devin for a security scan), and corrected against the tree on 2026-11-14. Sections marked _(draft)_ are assumptions inferred from the code that the owners have not confirmed. Edit them as decisions are made: automated security scans rank their findings against this file, so a wrong assumption here hides or inflates real issues. Counts and paths in this file were checked with the commands under [Keeping this file true](#keeping-this-file-true).

Sources: `README.md` (Security, privacy, and tenancy), `docs/security/platform-admin-access-policy.md`, `docs/security/learner-relationship-authorization.md`, `docs/enterprise/tenancy-and-rbac.md`, `docs/auth/*` (Clerk exchange), `docs/backend-redteam-2026-10-29/`.

## System overview

A neurodiverse-first adaptive learning platform for **minors**. Families, schools and districts are tenants. Learners hold assessment evidence, a versioned "learning brain", IEP records and lesson history. Adults (parents, caregivers, teachers, therapists, district admins) reach learners through per-relationship grants. AIVO staff run a separate control plane.

Data: PostgreSQL 16 with RLS (`withTenantContext`), Redis 7, NATS JetStream, S3-compatible object storage (MinIO). Deployed on k3s (Hetzner) through Helm/Kustomize with GHCR digest-pinned images. Secrets come from Vault and External Secrets.

## Components

The repository has 5 apps under `apps/` and 32 services under `services/`. Every service is named in exactly one row below.

| Component                  | Code it covers                                                                                                                                                                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Web & BFF**              | `apps/web` (Next.js), including `/api/**` route handlers, the generic proxy `apps/web/src/app/api/bff/[svc]/[...path]/route.ts`, `apps/web/src/lib/services/bff-allowlist.ts`, `apps/web/src/server/core/fixture-gate.ts`, `apps/web/src/lib/auth/*`, `apps/help-center`, `apps/shop`                   |
| **Mobile**                 | `apps/mobile` (Expo / React Native). Calls the same web `/api/**` handlers, including the generic proxy, with a Bearer token instead of the session cookie                                                                                                                                              |
| **Platform Admin**         | `apps/platform-admin` (`src/lib/cf-access.ts`, `src/lib/host.ts`, step-up/WebAuthn), `infra/cloudflare/`                                                                                                                                                                                                |
| **Identity & Auth**        | `services/identity-svc` (password and learner PIN sign-in, Clerk exchange and webhooks, OIDC provider/RP, org SSO, SCIM, impersonation, admin grants, district provisioning), `services/tenant-svc`, `packages/security`, `packages/sso`                                                                |
| **Learner Data Services**  | `family-svc`, `brain-svc`, `assessment-svc`, `learning-svc`, `mastery-svc`, `iep-svc`, `homework-svc`, `engagement-svc`, `reports-svc`, `data-governance-svc`, `audit-svc`, `research-svc`, `curriculum-svc`, `admin-svc`, plus `packages/db` (RLS, audit chain, the canonical learner-access resolver) |
| **AI & Tutoring**          | `ai-svc`, `tutor-svc`, `problem-session-svc`, `subject-brain-svc`, `model-serving-svc`, `responsible-ai-svc`, `speech-eval-svc`, `math-recognizer-svc`, `science-solver-svc`, `recommendation-svc`, `packages/tutor-*`, `ml/`, `infra/runpod`, `infra/lora`                                             |
| **Billing & Integrations** | `billing-svc`, `comms-svc`, `integration-svc` (LMS/roster), `i18n-svc`, `status-page-svc`, `alerts-proxy-svc`                                                                                                                                                                                           |
| **Infrastructure & CI**    | `infra/**` (k8s, helm, terraform, vault, hetzner, cloudflare, runtime-proxy; External Secrets under `infra/helm/external-secrets`, `infra/k8s/base/external-secrets`, `infra/k8s/external-secrets` and `infra/terraform/modules/external-secrets`), `.github/workflows`, `docker/`, `scripts/`          |

## Trust boundaries and entry points

1. **Internet → Web & BFF**: public marketing/waitlist/status routes; authenticated `/api/**`. Adult sessions come from Clerk and are exchanged for Aivo access tokens (`services/identity-svc/src/routes/clerk-exchange.ts`); identity-svc also serves its own sign-in and org SSO routes. Learners use a separate PIN/credential flow (`packages/security/src/learner-pin-policy.ts`).
2. **BFF → services**: browsers and the mobile app reach services only through the web app's `/api/**` handlers. The generic proxy forwards only allowlisted (service, method, path) tuples (`bff-allowlist.ts`), takes the caller's identity from the verified session cookie or a Bearer it verifies itself, and sends the session's identity-svc access token upstream; when that token is missing or expired it mints a stand-in (`mintServiceToken`). It also adds `x-aivo-user` / `x-aivo-active-role` as hints and forwards the other request headers as received, apart from hop-by-hop headers and `authorization`. A service must therefore authorize on the verified token, never on a forwarded header. Child-data consent gates and learner-safety gates also sit at this seam.
3. **Service → service**: an `x-service-token` / `x-internal-key` shared secret (`packages/security/src/internal-service-token.ts`). Dev fallback values are accepted only outside production. `services/identity-svc/src/routes/internal-*.ts` are internal-only. The shared secret authenticates the transport; it is not authority over a learner (tutor-svc additionally requires a named service and a tenant scope covering the learner).
4. **Internet → Platform Admin**: Cloudflare Access (MFA, default deny) → `Cf-Access-Jwt-Assertion` verification → host allowlist → isolated audience-pinned session → RBAC → step-up for impersonation, tenant suspension and billing mutation. A NetworkPolicy admits only the `ingress-nginx` namespace (`infra/k8s/overlays/hetzner/platform-admin-networkpolicy.yaml`).
5. **Third parties → webhooks**: Clerk webhooks, payment and store notifications (Stripe, App Store, Google Play), email-provider webhooks, LMS/OIDC SSO peers.
6. **E2E fixture routes** (`apps/web/src/app/api/e2e-fixtures/*`): must be unreachable in production (`fixture-gate.ts`, no-demo-data release gates).
7. **AI boundary**: learner free text and uploads reach LLMs and model serving (prompt injection, answer-withholding bypass, unsafe output to children).

## Assets _(draft)_

- Learner PII and sensitive records: IEP, assessment evidence, learning brain, therapy notes, uploads (minors; FERPA/COPPA).
- Identity material: Clerk sessions, Aivo access tokens, service JWT signing keys, internal service token, OIDC client secrets, MFA secrets.
- Control-plane capabilities: impersonation, tenant suspension, staff provisioning, billing mutation.
- Tenant isolation itself: RLS context and per-learner grants.
- Audit hash chain integrity.
- Infrastructure secrets: Vault, External Secrets, GHCR/CI tokens.
- Billing data and entitlements.

## Attacker profiles _(draft: all treated as relevant)_

1. Unauthenticated internet attacker.
2. Authenticated adult reaching another family, learner or tenant (IDOR, cross-tenant).
3. Learner (child) escalating to adult or staff capabilities, or bypassing answer withholding and safety gates.
4. Over-scoped or malicious care-team member, teacher or district admin exceeding their relationship grant.
5. Compromised internal service, or an insider with cluster access.
6. Malicious webhook sender, SSO peer or supply-chain input (CI, dependencies).

## Existing controls

RBAC with 19 roles (`packages/security/src/roles.ts`, `permissions.ts`): 9 internal platform roles (`PLATFORM_ADMIN_ROLES` in `platform.ts`) and 10 customer roles, 5 of which are organization admin roles (`ENTERPRISE_ADMIN_ROLES`). Per-relationship learner permissions (`learner-permissions.ts`). Postgres RLS. Fail-closed grant resolution. `http-hardening.ts`, `cors-origins.ts`, `outbound-url.ts` (SSRF), `ip-allowlist.ts`, `receipt-signing.ts`, `audit-chain.ts`. Cloudflare Access with Authenticated Origin Pulls in front of Platform Admin. ClamAV for uploads (`infra/k8s/base/clamav.yaml`). gitleaks, zizmor and security workflows in CI.

### Admin scope: a role claim is not authority over another tenant or a child

The routes in this section admit two admin roles, and they are not equivalent. `PLATFORM_ADMIN` is AIVO staff and acts across tenants. `DISTRICT_ADMIN` is a **customer-organization** role: its authority ends at the tenant in its own token. Three rules follow, and attacker profile 4 is about breaking them.

1. **A district admin is scoped to its own tenant.** The target's tenant is read from the database, never from the request, and a token with no tenant matches nobody (`null === null` is not scope).
2. **An admin reading child-level data is a drilldown.** It needs an explicit `x-support-reason`, a district admin stays inside its tenant, and the read writes a durable hash-chained audit row. The shared rule is `resolveLearnerAccess` in `packages/db/src/learner-access.ts` (`admin_requires_reason`; the calling service writes the audit row), and a district's authority ends for a learner it has released (`districtLearnerFilter`). Not every service applies this rule yet: `docs/assessment/four-area-discovery/maps/P05.md` lists the exceptions found when that map was written.
3. **Delegated access is per learner.** A caregiver grant, a co-parent seat or a teacher link is authority over that learner's granted surfaces. It is never authority over the parent's own account data or over the parent's other children.

The routes below were brought under these rules by the integration of PRs #429, #430 and #431 (November 2026). Before it, each admitted a district admin, or any admin, on a bare role claim. The one exception is `POST /api/comms/push`, which already had the tenant fence and now takes its decision from the same helper.

| Service     | Routes                                                                                                                                                                                                           | Rule now enforced                                                                                                                                                                                                                                                                                                                                                                                  | Decided in                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| billing-svc | Every tenant-addressed route in `routes/plans.ts` (subscription, checkout and portal sessions, cancel, resume, plan change, Free activation, usage, invoices, entitlements); Apple and Google verify and restore | `DISTRICT_ADMIN` only when the token tenant equals the addressed tenant. `PLATFORM_ADMIN` stays global. Care-team roles in the tenant are still not billing managers.                                                                                                                                                                                                                              | `services/billing-svc/src/lib/tenant-scope.ts` (`adminScopeAllows`)                           |
| comms-svc   | `GET` and `PUT /api/comms/preferences/:userId`, `GET /api/comms/notifications/:userId`, `POST /api/comms/push`                                                                                                   | On the `:userId` routes: the user themself, `PLATFORM_ADMIN`, or a `DISTRICT_ADMIN` of the target user's tenant; an unknown user gets the same 403 as a user in another tenant. An admin's change to another user's preferences is audited with the admin named. `POST /api/comms/push` is admin-only with no self exemption: `PLATFORM_ADMIN`, or a `DISTRICT_ADMIN` of the target user's tenant. | `services/comms-svc/src/lib/user-scope.ts` (`resolveUserScope`)                               |
| tutor-svc   | `GET /api/tutors/homework/parent/:parentId`                                                                                                                                                                      | The parent's own read is unchanged. Any admin needs `x-support-reason`. A `DISTRICT_ADMIN` must hold a tenant, the parent must be a user of it, and only that district's unreleased learners are read. One `TUTOR_SUPPORT_ACCESS_READ` row is written per child served, before any homework is read; if the row cannot be written the request fails with 503 and serves nothing.                   | `services/tutor-svc/src/routes/homework.ts`, `services/tutor-svc/src/lib/audit.ts` (`strict`) |

Limits of these controls, stated so that nobody reads more into the table than the code enforces:

- billing-svc and comms-svc do not model a support reason. On their routes `PLATFORM_ADMIN` acts across tenants with or without `x-support-reason`, and a platform or district admin's **read** of another user's notification preferences or inbox writes no audit row.
- A same-tenant `DISTRICT_ADMIN` can still read and change any user's notification preferences in its tenant and read that user's in-app inbox. Whether that is wanted is a product decision (see Open questions).
- `POST /api/comms/push` answers an unknown or malformed user id with the same 403 as a user in another tenant, like the `:userId` routes, so the route does not tell a district admin whether an id outside its tenant exists. (It used to answer 404 before the tenant check.)
- On the preference-change and push routes comms-svc files an admin's audit row under the **affected user's** tenant, read from `users` before anything is written or sent, with the affected user as `userId` and the admin as `details.actorId` / `details.actorRole`. This is the rule of the support-access audits in tutor-svc, assessment-svc, engagement-svc and learning-svc, which file their rows under the learner's tenant from the database. A user's change to their own preferences stays under their token's tenant.
- In tutor-svc the single-learner homework reads (`verifyLearnerOwnership`) require the reason and the tenant fence and write the same audit row, but they do not yet exclude a learner the district has released, and they continue when the audit append fails. Only the parent-keyed route above fails closed on both.
- On the parent-keyed route the audit row is per child served. An admitted admin read that serves no child (the parent has no children, or none the district admin may see) writes no row, and `PLATFORM_ADMIN` gets an empty list, not a refusal, for a parent id that does not exist.
- The lookups that decide a district admin's scope (`users` in comms-svc and tutor-svc, `learners` in tutor-svc) run on the service's own connection and are not threaded through `withTenantContext`. Both tables are under row-level security, so on the `app_runtime` role these lookups return no row and the district admin is refused. The fence fails closed there, but the own-tenant path would need the tenant context before either service moves to that role.
- The tests that pin these rules are `services/billing-svc/tests/district-admin-tenant-scope.test.ts` and `plans-rbac.test.ts`, `services/comms-svc/tests/user-scope.test.ts` and `notification-user-scope.test.ts`, and `services/tutor-svc/tests/homework-parent-route-admin-fence*.test.ts`. The Postgres-backed ones skip when `DATABASE_URL` is unset.

## Out of scope / accepted risk

None stated by the owners yet _(draft: everything is in scope)_.

## Open questions

- Which assets matter most?
- Which attackers matter?
- What is out of scope (e.g. `e2e/`, `load-tests/`, `ml/`, mobile client hardening)?
- Is the BFF's `x-aivo-user` header ever trusted by a service without a verified token? The proxy forwards client-supplied headers other than `authorization`, so any service that reads an identity or service header directly needs checking.
- Should platform support need an audited `x-support-reason` to read or change another user's notification preferences, inbox or a tenant's billing, as it does for child-level reads?
- Should a district admin be able to read a parent's in-app inbox and change a parent's notification preferences at all?
- Should comms-svc file an admin's action under the affected user's tenant, and name the acting admin on a direct push, so that a tenant's own audit trail shows it?
- Should every admin drilldown fail closed when its audit row cannot be written, and exclude learners the district has released, as the parent homework route now does?
- Does any flow need a district admin to act on a tenant other than the one in its token (a district-sponsored family tenant, a multi-tenant district)? Such a caller is now refused on the billing and comms routes above.

## Keeping this file true

Re-run these from the repository root when the numbers or paths above are edited:

```sh
ls -d services/*/ | wc -l                                 # services (32)
ls apps                                                   # apps (5)
awk '/export enum Role/,/^}/' packages/security/src/roles.ts | grep -cE '^\s+[A-Z_]+ ='   # roles (19)
find infra -maxdepth 4 -iname '*external-secrets*'        # External Secrets locations (4)
```
