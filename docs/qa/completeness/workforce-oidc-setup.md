# Staging-Only Workforce OIDC Setup Instructions (Platform Admin)

This guide defines the exact staging-only workforce OIDC application and environment configuration required to verify staff sign-in in `apps/platform-admin` with `PLATFORM_STAFF_SSO_REQUIRED=true`.

> [!NOTE]
> **Workforce SSO is not used for staff today.** On 2026-12-12 the owner chose Cloudflare Access (in front of production `admin.aivolearning.com`) plus the app's own password + MFA sign-in instead of Okta. `PLATFORM_STAFF_SSO_REQUIRED` is `"false"` on platform-admin and identity-svc, and the staging platform-admin overlay carries no `PLATFORM_SSO_*` settings. The SSO code is kept dormant. Use this guide only to re-enable workforce SSO. See `docs/security/platform-admin-access-policy.md`.

> [!IMPORTANT]
> **Staging / non-production only.** Never reuse production corporate credentials or point this application at production (`admin.aivolearning.com`). Keep all client secrets in the staging secret store (or local `.env.completeness.local`, never committed to git).

## 1. Register a Staging-Only OIDC Application in Your Test IdP

Create a dedicated OIDC web application in a non-production identity provider tenant (e.g. Okta preview/dev, Microsoft Entra ID test tenant, Auth0 dev tenant, or a staging Keycloak realm) with:

- **Application type:** Web Application (Authorization Code flow)
- **PKCE:** Required (`S256`)
- **Redirect URI (Callback):**
  - Shared staging: `https://<STAGING_ADMIN_HOST>/api/auth/sso/callback` (for example, `https://admin.staging.aivolearning.com/api/auth/sso/callback`)
  - Optional local completeness testing (only if your IdP allows loopback callbacks): `http://localhost:3200/api/auth/sso/callback`
- **Allowed scopes:** `openid`, `email`, `profile`
- **ID Token signing algorithm:** `RS256`, `PS256`, or `ES256`, served from an **HTTPS** JWKS endpoint (`PLATFORM_SSO_JWKS_URL`)
- **Client authentication:**
  - Confidential client (recommended): generate a client secret and store it only in the staging secret store as `PLATFORM_SSO_CLIENT_SECRET`. `apps/platform-admin` and `services/identity-svc` default to `client_secret_basic`; set `PLATFORM_SSO_CLIENT_AUTH=client_secret_post` if your IdP requires body credentials.
  - Public PKCE client: omit `PLATFORM_SSO_CLIENT_SECRET`.

### Required ID Token Claims (enforced in `services/identity-svc/src/lib/workforce-sso.ts` and `workforce-claims.ts`)

The IdP **must** return an ID token containing all of the following claims:

| Claim | Requirement |
| --- | --- |
| `iss` | Exact match to `PLATFORM_SSO_ISSUER` (must start with `https://`) |
| `sub` | Non-empty string (1–255 chars), unique per staff member, matching `workforce_identities.subject` |
| `aud` | Equal to `PLATFORM_SSO_CLIENT_ID` (or array containing it with `azp` equal to `PLATFORM_SSO_CLIENT_ID`) |
| `exp` / `iat` | Standard numeric JWT timestamps (`exp > now`) |
| `auth_time` | Integer epoch seconds, fresh within **300 seconds** (`/api/auth/sso/start` sends `max_age=0`) |
| `nonce` | Echoed verbatim from the authorize request (≥ 16 chars) |
| `acr` | Exact string match to `WORKFORCE_PHISHING_RESISTANT_ACR` (requested via `acr_values`) |
| `email` | Lowercased email matching `users.email` in AIVO |
| `email_verified` | Boolean `true` |

Configure an IdP authentication policy for this application requiring a phishing-resistant factor (WebAuthn/FIDO2/passkey in staging) that emits the configured `acr` claim value.

## 2. Environment Settings Required on Both Services

The issuer, client ID, JWKS URL, and ACR value **must match verbatim** between `apps/platform-admin` and `services/identity-svc`.

### A. `apps/platform-admin` (`apps/platform-admin/src/lib/auth/sso-config.ts`)

| Variable | Required | Notes |
| --- | --- | --- |
| `PLATFORM_STAFF_SSO_REQUIRED` | Yes | Set to `true` (rejects password login with HTTP `403`; readiness then requires the `PLATFORM_SSO_*` settings). Independent of `AIVO_AUTH_ENTRY_V2` |
| `PLATFORM_SSO_ISSUER` | Yes | Exact HTTPS issuer URL of the test IdP |
| `PLATFORM_SSO_CLIENT_ID` | Yes | OIDC application client ID |
| `PLATFORM_SSO_AUTHORIZE_URL` | Yes | HTTPS OIDC authorization endpoint |
| `PLATFORM_SSO_TOKEN_URL` | Yes | HTTPS OIDC token endpoint |
| `PLATFORM_SSO_JWKS_URL` | Yes | HTTPS JWKS URI |
| `WORKFORCE_PHISHING_RESISTANT_ACR` | Yes | Exact `acr` claim string emitted on phishing-resistant sign-in |
| `PLATFORM_SSO_CLIENT_SECRET` | Confidential clients | Store in staging secret store only (never ConfigMap/git) |
| `PLATFORM_SSO_CLIENT_AUTH` | Optional | Set to `client_secret_post` only if IdP rejects `client_secret_basic` |
| `JWT_PRIVATE_KEY` | Yes | RS256 PEM private key (signs `aivo_platform_sso_tx` cookie) |
| `JWT_PUBLIC_KEY` | Yes | RS256 PEM public key (verifies `aivo_platform_sso_tx` cookie) |
| `INTERNAL_SERVICE_KEY` | Yes | Shared internal key accepted by `identity-svc` `/api/auth/admin-sso-exchange` |
| `IDENTITY_SVC_URL` | Yes | Internal URL of `identity-svc` |
| `ALLOWED_HOSTS` | Yes | Must include the staging `platform-admin` hostname so callback origin validation passes |

### B. `services/identity-svc` (`services/identity-svc/src/lib/workforce-sso.ts` & `workforce-action-oidc.ts`)

| Variable | Required | Notes |
| --- | --- | --- |
| `PLATFORM_STAFF_SSO_REQUIRED` | Yes | Set to `true` (refuses `admin-login`, admin MFA and admin WebAuthn login with `workforce_sso_required`); same value as `platform-admin` |
| `PLATFORM_SSO_ISSUER` | Yes | Must start with `https://` and match `platform-admin` |
| `PLATFORM_SSO_CLIENT_ID` | Yes | Must match `platform-admin` |
| `PLATFORM_SSO_JWKS_URL` | Yes | Must start with `https://` and match `platform-admin` |
| `WORKFORCE_PHISHING_RESISTANT_ACR` | Yes | Must match `platform-admin` |
| `PLATFORM_SSO_AUTHORIZE_URL` | For privileged action re-auth | Same value as `platform-admin` |
| `PLATFORM_SSO_TOKEN_URL` | For privileged action re-auth | Same value as `platform-admin` |
| `PLATFORM_SSO_CLIENT_SECRET` | Confidential clients (action re-auth) | Same staging secret as `platform-admin` |
| `WORKFORCE_SCIM_ENABLED` | Optional (`false` by default) | If `true`, also provision matching active rows in `workforce_directory_users` |

## 3. Provision Synthetic Test Accounts for All Eight Staff Roles

Create eight **fictional** test staff users in the staging IdP (never real employees or real customer data) corresponding to the eight roles in `packages/security/src/staff-policy-catalog.ts`, and match their emails and IdP `sub` values to the audit-tenant seed (`packages/db/src/seed-completeness-audit.ts`):

| Workforce Role (`workforce_assignments.role_id`) | Legacy `users.role` | Synthetic Audit Email |
| --- | --- | --- |
| `sys` | `PLATFORM_ADMIN` | `cmp-staff-sys@example.com` |
| `sales` | `SALES` | `cmp-staff-sales@example.com` |
| `marketing` | `MARKETING` | `cmp-staff-marketing@example.com` |
| `support` | `SUPPORT` | `cmp-staff-support@example.com` |
| `finance` | `FINANCE` | `cmp-staff-finance@example.com` |
| `audit` | `SECURITY` | `cmp-staff-audit@example.com` |
| `ops` | `DEVOPS` | `cmp-staff-ops@example.com` |
| `privacy` | `SECURITY` | `cmp-staff-privacy@example.com` |

For each test staff user, ensure the staging database has:
1. An active `users` row (with `deactivated_at IS NULL`) whose `email` matches the IdP email and whose `role` satisfies `isPlatformRole(u.role)`.
2. A `workforce_identities` row with `(staff_id, issuer = PLATFORM_SSO_ISSUER, subject = <IdP sub>, enabled = true, verified_at = now())`.
3. An active non-emergency `workforce_assignments` row (`kind = 'permanent'`, `revoked_at IS NULL`, `starts_at <= now()`, valid non-wildcard `scope_keys`, and role-appropriate `permissions`).
4. If `WORKFORCE_SCIM_ENABLED=true`, an active `workforce_directory_users` row matching `(issuer, external_id = <IdP sub>, lower(user_name) = lower(email), active = true)`.

## 4. Verification Checklist (Once Provisioned)

Once the staging IdP and secrets are in place and you confirm it is ready:

1. Verify `POST /api/auth/login` on `apps/platform-admin` rejects password sign-in with HTTP `403` when `PLATFORM_STAFF_SSO_REQUIRED=true`.
2. Open `apps/platform-admin` `/login`, confirm the **Sign in with Aivo SSO** control is offered (all `missingSsoSettings()` entries satisfied), and initiate `/api/auth/sso/start`.
3. Complete phishing-resistant authentication at the test IdP for each of the 8 synthetic staff accounts.
4. Confirm `/api/auth/sso/callback` exchanges the code, validates the ID token and `identity-svc` `/api/auth/admin-sso-exchange`, writes the host-only platform session, and lands on an authorized staff screen displaying real role-scoped data.
5. Re-grade all `platform-admin` ledger rows from `Unverified (workforce SSO not configured)` using the real SSO run results (without recording credentials, ID tokens, or cookies).
