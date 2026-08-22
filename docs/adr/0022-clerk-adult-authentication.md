# ADR 0022 — Clerk as the adult authentication authority

Status: accepted · Owner: identity platform · Related: ADR 0002 (invitations/provisioning), ADR 0005 (mobile session durability), design contract `docs/design/clerk-auth-ux.md`

## Context — existing architecture

Adult and learner authentication is owned end-to-end by `services/identity-svc` (Fastify 5):

- **Credentials**: argon2id password hashes in `users.password_hash`; email/TOTP/WebAuthn MFA; Google ID-token login; SAML + OIDC enterprise SSO; SCIM 2.0 provisioning.
- **Tokens**: RS256 access tokens minted by `signJWT` (`packages/security`), issuer `aivo:identity-svc`, default 15 min, claims `sub` (AIVO UUID), `tenantId`, `role`, `availableRoles`, `permissions`, `schoolId`, `availableSchoolIds`, `learnerId`, plus impersonation claims (`act`, `imp`, `imp_exp`, `imp_writes_ok`, `imp_reason`, `imp_sid`). 117 files across `services/*` verify with the shared public key via `verifyJWT`.
- **Sessions**: `sessions` table (sha256-hashed refresh token, 30 d family / 12 h staff) + `refreshToken` cookie; the web app seals a 7-day `aivo_session` HS256 cookie that carries the identity-svc access token.
- **Learners**: PIN login (`learner_pin_credentials`, argon2id, lockout policy in `@aivo/security/learner-pin-policy`) minting 2-hour learner-scoped tokens. Learners have no email and no external identity.
- **Authorization**: roles (pg enum + `user_roles`), tenant memberships, school assignments, invitations (`district_admin_invites` et al., sha256 token hashes, 72 h TTL), step-up (single-use `consumed_step_up_jtis`), impersonation with hard TTL and fleet-wide write guard.

## Decision — target architecture

Clerk becomes the **authentication** authority for **customer-facing adults
only** — parents, caregivers, and customer-organization staff on the
customer plane (amended 2026-08-22, fifth red-team round: "adults" always
meant the customer surface; this spells it out). **Platform operators are
explicitly out of Clerk's scope**: the internal control plane
(`admin.aivolearning.com`) authenticates with AIVO Auth (password +
AIVO-owned MFA — TOTP, email OTP, WebAuthn passkeys, recovery codes) or an
approved enterprise SSO connection, and its sessions live exclusively in
the host-only `aivo_platform_session` cookie — never a Clerk session,
never the customer `aivo_session`. AIVO keeps every **authorization** and
identity-domain responsibility:

```
Browser/Mobile ── Clerk (email OTP · SMS OTP · Google/Apple/Microsoft ·
      │           migrated password · MFA)            [authentication]
      │  Clerk session token (Authorization: Bearer)
      ▼
identity-svc  POST /api/auth/clerk/exchange           [identity exchange]
      │  1. verifyToken (networkless, issuer + azp + skew + expiry)
      │  2. resolve identity_links (provider='clerk', issuer, subject)
      │  3. account-resolution hierarchy (below) when no link exists
      │  4. load roles/tenant/school/permissions from AIVO DB only
      │  5. mint EXISTING RS256 contract — sub = AIVO UUID, iss unchanged
      ▼
AIVO access token (15 min, the same adult maximum as legacy)
      ▼
Downstream services — verifyJWT unchanged; no service learns about Clerk.
```

### Authority boundaries

| Concern | Authority |
|---|---|
| **Customer-facing** adult credential verification, MFA at login, social providers, OTP delivery | **Clerk** |
| Customer-facing adult contact-method verification state | **Clerk** (AIVO stores a projection in `user_contact_methods`) |
| **Platform-operator (control-plane) authentication** — password + AIVO MFA (TOTP / email OTP / WebAuthn / recovery codes) or an approved enterprise SSO connection; sessions only in the host-only `aivo_platform_session` cookie | **AIVO** (never Clerk — fifth red-team round) |
| Canonical user identity (UUID), roles, permissions, tenant/school/learner context, invitations, consent, entitlements, impersonation, step-up for privileged operations, learner PIN, SSO/SCIM (existing tenants) | **AIVO** |

Non-negotiables enforced in code:

1. AIVO UUID stays the canonical identifier; `sub` of every AIVO token is the AIVO UUID, never a Clerk user id; Clerk ids never appear as database foreign keys (they live only in `identity_links.external_id` and the migration ledger).
2. Role/tenant/school/learner/permission values are **never** read from request bodies, query params, or Clerk (public/unsafe) metadata — always derived server-side from the AIVO database.
3. Public self-registration can create **PARENT only**; every other role requires an AIVO invitation, provisioning, SSO, SCIM, or staff administration.
4. Learners stay outside Clerk entirely: no Clerk learner users, no Clerk Organizations as learner tenants, no child names / IEP / disability / assessment data in any Clerk field. The learner PIN path is byte-for-byte untouched.
5. No Clerk session token, OAuth token, password, or OTP is ever persisted in AIVO.

### Token flow and lifetimes

- The client (web BFF or mobile) presents a **Clerk session token** to the exchange. The exchange verifies it networklessly with the instance public key (`CLERK_JWT_KEY`), checking signature, `iss` (`CLERK_ISSUER`), `exp`/`nbf` with bounded clock skew, `azp` against `CLERK_AUTHORIZED_PARTIES`, and `aud` when `CLERK_AUDIENCE` is set.
- The minted AIVO token TTL = 15 min, the existing adult maximum, unchanged from the legacy
  password path. It is deliberately NOT capped by the presented Clerk token's remaining life:
  a Clerk session token is a **60-second bearer proof** (measured — `exp - iat == 60`) of a
  session that lasts days, so capping by it made every AIVO token 60 s. The exchange refuses
  only a proof that would die mid-request (`token_expiring`, under 5 s remaining). The Clerk
  session's own lifetime is enforced by re-verification, not by this claim: web `getSession`
  requires a LIVE Clerk session on every read, mobile refreshes by re-exchanging, and
  revocation propagates through the webhook + reconciliation path.
- **No adult AIVO refresh token is issued in Clerk mode.** Refresh = repeat the exchange with a current Clerk token (single-flight on mobile). The 7-day `aivo_session` cookie is demoted to a short-lived server-side context cache: when it carries `provider: "clerk"`, every server read re-requires a live Clerk session before trusting it.
- Learner tokens, legacy sessions, SSO-minted tokens are unchanged.

### Identity resolution rules (exact trust hierarchy)

On exchange with no existing link, resolution proceeds strictly in this order, inside a transaction, relying on unique constraints for race safety:

1. `identity_links` row for (provider `clerk`, verified issuer, Clerk subject).
2. Pre-migration link recorded by the **migration ledger** (`clerk_migration_ledger.clerk_user_id`).
3. A valid, unexpired, unrevoked AIVO **invitation** whose target email is verified on the Clerk account (invitation acceptance path).
4. A **unique** verified-email match — **PARENT only** (amended 2026-08-22, third red-team round: the shipped implementation restricts identifier-based migration to `IDENTIFIER_MATCH_ROLES = {PARENT}`, stricter than this ADR's original PARENT/CAREGIVER/TEACHER/THERAPIST set, and the stricter policy is adopted as the decision — staff-adjacent customer roles reach Clerk through invitations (rule 3) or the migration ledger (rule 2), never through a bare identifier match; PLATFORM_* identities are refused with the typed `403 platform_surface_required` contract before this rule is ever consulted, and district / school / sponsor roles fall through to `409 identity_review`).
5. A **unique** verified-phone match — same PARENT-only role gate as rule 4, and only when AIVO previously stored that verified number (`user_contact_methods.verified_at`) or the ledger pre-linked it.
6. New public **PARENT bootstrap** (only when `CLERK_PARENT_SIGNUP_ENABLED=true`): creates the B2C family tenant + PARENT user via the same provisioning semantics as `/api/auth/register`, plus the Clerk link, in one transaction. Plan selection is untrusted input validated against `@aivo/billing-entitlements`. Clerk authentication is **not** parental consent; the existing consent workflow is unchanged.

Collisions (duplicate verified email/phone, non-migratable customer-role match, conflicting link) return a generic `409 identity_review` and write an audit event. A **unique** match on a PLATFORM_* identity is a wrong-surface case, not a review case (third red-team round): it returns the typed `403 {error: "platform_surface_required", next}` hand-off — no link, no ledger row, audited as `PLATFORM_SURFACE_REFUSED`. Unverified identifiers never resolve anything.

### Data model

- `identity_links` + `issuer` (default `''`), `status`, `migration_source`; unique key becomes `(provider, issuer, external_id)` (migration 0228). A bare Clerk subject is never assumed globally unique.
- `user_contact_methods` — normalized email/phone projection (verification state mirrored from Clerk; used for resolution/invitations/support, never credential checks). `users.email` remains the backward-compatible primary-email projection.
- `clerk_webhook_events` — durable webhook idempotency (unique event id, status, attempt count, payload hash, redacted failure reason).
- `clerk_migration_ledger` — resumable per-user migration checkpoints.
- `tenants.auth_provider` (`legacy` default | `dual` | `clerk`) — per-tenant routing policy; existing district tenants stay `legacy` until explicitly migrated.

### Lifecycle sync

Webhooks (`user.created`, `user.updated`, `user.deleted`, session revocation events) are signature-verified (official `verifyWebhook`), deduplicated by event id, ordered by event timestamp, and only synchronize adult profile projections (email/phone/name/avatar/verification). They never touch roles, tenants, permissions, learners, consent, or subscriptions. Clerk deletion marks the link `unlinked` and routes through AIVO governance — no educational/billing/audit record is deleted. AIVO deactivation revokes Clerk sessions and locks the Clerk account via the Backend API with durable retry; tenant suspension is enforced at the exchange regardless of Clerk account state.

### Migration strategy

Feature-flagged rollout via `AUTH_PROVIDER=legacy|dual|clerk` (service + web + mobile) and per-tenant `tenants.auth_provider`:

1. Ship dark (`legacy`), run migrations, validate health *(historical
   stage — the committed manifests have since pinned `dual` for staging AND
   production; see the cutover runbook's "Committed state" note. Production
   is stated as `legacy` nowhere except behind the reviewed flip-back in
   the rollback runbook §2)*.
2. `dual`: Clerk UI serves the public `/signin` for parents; legacy remains for district/admin surfaces and non-migrated tenants; the exchange enforces tenant policy.
3. Migrate existing adults with the resumable CLI (`pnpm auth:migrate:clerk`): CUSTOMER-side adults only — `PLATFORM_ADMIN_ROLES` identities are never migrated into customer Clerk (third red-team round: the control plane stays on AIVO authentication) — learners and `learner_pin_credentials` explicitly excluded, argon2id digests imported without plaintext, AIVO UUID stored as Clerk `external_id`, ledger checkpoints, dry-run by default.
4. Enterprise tenants migrate individually; SSO/SCIM stay on the existing implementation throughout.
5. Legacy credentials are retired only after the rollback window; nothing is deleted in this phase.

### Failure modes

| Failure | Behavior |
|---|---|
| Clerk outage | Exchange fails closed for Clerk-mode adults; legacy/dual tenants unaffected; learner PIN unaffected. Web shows the contract's exchange-failed state (Clerk session kept, retry exchange only). |
| Exchange outage | Clerk session survives; UI retries with backoff; no partial AIVO session is created. |
| Webhook backlog/dupes/out-of-order | Idempotency ledger + event-timestamp ordering; first login never blocks on a webhook. |
| Duplicate identifier / non-migratable customer-role match | 409 `identity_review` + audit; no auto-link. |
| Unique identifier match on a PLATFORM_* identity | Typed `403 platform_surface_required` + `next` (control-plane hand-off); no link, no ledger row; `PLATFORM_SURFACE_REFUSED` audit. |
| Concurrent first exchanges | Unique constraints + transaction; second writer re-reads the winner's link. |
| Misconfiguration in prod (`AUTH_PROVIDER≠legacy` with missing Clerk config) | Boot fails (crash-loop) — fail closed, never silent fallback. |

### Rollback

Set `AUTH_PROVIDER=legacy` (and tenant policies back to `legacy`). AIVO data, legacy password hashes, sessions, SSO, SCIM, and learner PIN are untouched by Clerk mode, so rollback is configuration-only. Clerk-mode `aivo_session` cookies are self-invalidating (their `provider` marker no longer validates). Identity links are retained (harmless when disabled) so re-cutover keeps continuity; no user is orphaned by a dormant link. Learner PIN behavior is never rolled backward or forward as part of adult-auth rollback.

### Explicitly retained AIVO capabilities

- RS256 token contract, issuer, claim names, and `verifyJWT` across all services.
- Invitations as the sole source of role/tenant/school/learner scope.
- Step-up challenges (single-use jti replay protection) for every privileged scope — Clerk login MFA is **not** accepted as step-up freshness until cryptographically verifiable factor/freshness evidence is mapped and reviewed.
- Impersonation claims, TTL clamp, and fleet-wide write restrictions.
- Admin session hygiene (idle timeout, device fingerprint, IP allowlists).
- SAML/OIDC SSO, SCIM, org-SSO enforcement states and break-glass.
- Learner PIN issuance, lockout, and 2-hour learner tokens.
- Password hashes retained (fallback + rollback window); TOTP/WebAuthn credentials retained (re-enrollment in Clerk rather than unsafe secret export).
