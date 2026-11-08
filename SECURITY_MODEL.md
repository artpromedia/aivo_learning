# AIVO Learning: Threat Model

Repository: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` (monorepo; infrastructure is in-repo under `infra/`). Built from the code and the docs below for the Devin security scan of 2026-11-08. Assumptions marked _(draft)_ were inferred from the code and have not yet been confirmed by the owners. Edit them as decisions are made, because security scans rerank findings against this file.

Sources: `README.md` (Security, privacy, and tenancy), `docs/security/platform-admin-access-policy.md`, `docs/security/learner-relationship-authorization.md`, `docs/enterprise/tenancy-and-rbac.md`, `docs/auth/*` (Clerk exchange), `docs/backend-redteam-2026-10-29/`.

## System overview

A neurodiverse-first adaptive learning platform for **minors**. Families, schools and districts are tenants. Learners hold assessment evidence, a versioned "learning brain", IEP records and lesson history. Adults (parents, caregivers, teachers, therapists, district admins) reach learners through per-relationship grants. AIVO staff run a separate control plane.

Data: PostgreSQL 16 with RLS (`withTenantContext`), Redis 7, NATS JetStream, S3-compatible object storage (MinIO). Deployed on k3s (Hetzner) through Helm/Kustomize with GHCR digest-pinned images. Secrets come from Vault and External Secrets.

## Components

| Component                  | Code it covers                                                                                                                                                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Web & BFF**              | `apps/web` (Next.js), including `/api/**` route handlers, the generic proxy `apps/web/src/app/api/bff/[svc]/[...path]/route.ts`, `bff-allowlist`, `fixture-gate`, `apps/web/src/lib/auth/*`, `apps/help-center`, `apps/shop`                                                                                 |
| **Mobile**                 | `apps/mobile` (Expo / React Native). Calls the same `/api/**` handlers                                                                                                                                                                                                                                       |
| **Platform Admin**         | `apps/platform-admin` (`cf-access.ts`, `host.ts`, step-up/WebAuthn), `infra/cloudflare/`                                                                                                                                                                                                                     |
| **Identity & Auth**        | `services/identity-svc` (Clerk exchange and webhooks, OIDC provider/RP, org SSO, impersonation, admin grants, district provisioning), `services/tenant-svc`, `packages/security`, `packages/sso`                                                                                                             |
| **Learner Data Services**  | `family-svc`, `brain-svc`, `assessment-svc`, `learning-svc`, `mastery-svc`, `iep-svc`, `homework-svc`, `engagement-svc`, `reports-svc`, `data-governance-svc`, `audit-svc`, `research-svc`, `curriculum-svc`, `admin-svc` and other `services/*` not listed elsewhere, plus `packages/db` (RLS, audit chain) |
| **AI & Tutoring**          | `ai-svc`, `tutor-svc`, `subject-brain-svc`, `model-serving-svc`, `responsible-ai-svc`, `speech-eval-svc`, `math-recognizer-svc`, `science-solver-svc`, `recommendation-svc`, `packages/tutor-*`, `ml/`, `infra/runpod`, `infra/lora`                                                                         |
| **Billing & Integrations** | `billing-svc`, `comms-svc`, `integration-svc` (LMS/roster), `i18n-svc`, `status-page-svc`, `alerts-proxy-svc`                                                                                                                                                                                                |
| **Infrastructure & CI**    | `infra/**` (k8s, helm, terraform, vault, external-secrets, runtime-proxy), `.github/workflows`, `docker/`, `scripts/`                                                                                                                                                                                        |

## Trust boundaries and entry points

1. **Internet → Web & BFF**: public marketing/waitlist/status routes; authenticated `/api/**`. Sessions come from Clerk and are exchanged for Aivo access tokens (`clerk-exchange.ts`). Learners use a separate PIN/credential flow (`learner-pin-policy.ts`).
2. **BFF → services**: the browser never calls services directly. The BFF mints a service JWT (`mintServiceToken`) and forwards `x-aivo-user` / `x-aivo-active-role`. Services must not trust those headers without the signed token. The route allowlist (`bff-allowlist`) and child-data and learner-safety gates sit at this seam.
3. **Service → service**: `x-service-token` / `x-internal-key` shared secret (`packages/security/src/internal-service-token.ts`). Dev fallbacks are refused in production. `services/identity-svc/src/routes/internal-*.ts` are internal-only.
4. **Internet → Platform Admin**: Cloudflare Access (MFA, default deny) → `Cf-Access-Jwt-Assertion` verification → host allowlist → isolated audience-pinned session → RBAC → step-up for impersonation, tenant suspension and billing mutation. NetworkPolicy allows ingress-nginx only.
5. **Third parties → webhooks**: Clerk webhooks, billing provider, LMS/OIDC SSO peers.
6. **E2E fixture routes** (`apps/web/src/app/api/e2e-fixtures/*`): must be unreachable in production (`fixture-gate`, no-demo-data release gates).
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

RBAC with 18 roles (`packages/security/src/roles.ts`, `permissions.ts`). Per-relationship learner permissions (`learner-permissions.ts`). Postgres RLS. Fail-closed grant resolution. `http-hardening.ts`, `cors-origins.ts`, `outbound-url.ts` (SSRF), `ip-allowlist.ts`, `receipt-signing.ts`, `audit-chain.ts`. Cloudflare Access with Authenticated Origin Pulls in front of Platform Admin. ClamAV for uploads (`infra/k8s/base/clamav.yaml`). gitleaks, zizmor and security workflows in CI.

## Out of scope / accepted risk

None stated by the user yet _(draft: everything is in scope)_.

## Open questions

- Which assets matter most?
- Which attackers matter?
- What is out of scope (e.g. `e2e/`, `load-tests/`, `ml/`, mobile client hardening)?
- Is the BFF's `x-aivo-user` header ever trusted by a service without a verified service JWT?
