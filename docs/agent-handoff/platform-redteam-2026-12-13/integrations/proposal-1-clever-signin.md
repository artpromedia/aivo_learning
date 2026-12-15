# Gate B Proposal 1 — Verified Clever OAuth Sign-In (and Optional Google Student Sign-In)

**Status:** Proposed (awaiting owner Gate B approval; no product code written).
**Addresses:** IN-1 (replaces closed instant-login route `40b6dbaa3`).

## Goal
Provide server-side verified OAuth 2.0 / OIDC sign-in via Clever for **students and teachers**, binding the verified Clever user ID to an existing Aivo account — never creating an account at sign-in. Include optional Google OAuth student sign-in when a district enables Google sign-in.

## Tables & Additive Migration
- Additive migration `05xx_provider_identity_links.sql`:
  - `user_external_identities` table:
    - `id` UUID PK
    - `tenant_id` UUID NOT NULL REFERENCES `tenants(id)`
    - `user_id` UUID NOT NULL REFERENCES `users(id)`
    - `provider` TEXT NOT NULL CHECK (`provider IN ('clever', 'google', 'classlink')`)
    - `external_user_id` TEXT NOT NULL (raw provider subject ID — e.g. Clever `id`, never `clever:student:<id>`)
    - `external_district_id` TEXT NULL
    - `verified_at` TIMESTAMPTZ NOT NULL DEFAULT now()
    - `revoked_at` TIMESTAMPTZ NULL
    - `created_at` / `updated_at` TIMESTAMPTZ NOT NULL DEFAULT now()
  - Unique partial index: `(tenant_id, provider, external_user_id) WHERE revoked_at IS NULL`
  - Index: `(user_id, provider)`
- Roster sync (N3 / Proposal 4) populates `user_external_identities` with raw provider IDs alongside `integration_roster_mappings` so sign-in resolves in O(1) without string prefix hacks.

## Routes & Roles
- `GET /api/auth/sso/clever/start?tenantId=<uuid>` — **Public** (unauthenticated browser redirect). Generates PKCE `code_verifier` + signed single-use `state` nonce stored in `integration_oauth_transactions` (10-min TTL) and redirects to `https://clever.com/oauth/authorize`.
- `GET /api/auth/sso/clever/callback` — **Public** (provider callback). Exchanges `code` server-side at `https://clever.com/oauth/tokens` (HTTP Basic `CLEVER_CLIENT_ID:CLEVER_CLIENT_SECRET`), fetches verified identity from `GET https://api.clever.com/v3.0/me` (checking `data.id`, `data.type`, and `data.district`), looks up `user_external_identities` scoped to the district's `tenant_id`.
  - If no bound Aivo account exists: **refuse with 403 `account_not_rostered`** — never auto-create an account.
  - If user is suspended or lacks district consent basis (for learners): **refuse with 403**.
  - On match: issue standard Aivo session cookie / JWT for `LEARNER` or `TEACHER`.
- `GET /api/auth/sso/google/student/start?tenantId=<uuid>` & `/callback` — **Public**, gated on tenant setting `googleStudentSsoEnabled === true`. Verifies Google ID token signature/iss/aud/hd server-side and binds to existing `user_external_identities` (`provider = 'google'`) or verified district email; refuses with 403 `account_not_rostered` if no rostered learner exists.
- `POST /api/sso/instant/:provider/login` — **Remains permanently closed (403 `provider_assertion_required`)**.

## Scopes
- Clever SSO: `read:user_id` (minimum Clever Instant Login identity scope; district roster sync uses the separate district-app token).
- Google Student SSO (optional): `openid email profile`.

## Audit Events
- `auth.sso.clever.started` (tenantId, stateHash)
- `auth.sso.clever.succeeded` (tenantId, userId, role, externalUserId)
- `auth.sso.clever.refused` (tenantId, reason: `invalid_state` | `token_exchange_failed` | `district_mismatch` | `account_not_rostered` | `consent_missing` | `user_suspended`)
- `auth.sso.google_student.succeeded` / `auth.sso.google_student.refused`

## Tests (Real Postgres, Provider Faked Only at Network Boundary)
1. Verified Clever teacher & learner OAuth callback issues session for bound rostered account.
2. Unrostered Clever user receives 403 `account_not_rostered` and zero rows are inserted into `users`/`learners`/`sessions`.
3. Replayed or tampered `state` nonce fails closed with 400/403.
4. Cross-tenant Clever district ID mismatch fails closed with 403.
5. Google student sign-in refused when district flag is off; succeeds for rostered student when flag is on; refuses unrostered email.

## What Stays Out
- No auto-provisioning / JIT account creation at sign-in.
- No Clever badges / QR code sign-in in this proposal.
- No BFF allowlist edits (lead-owned).
