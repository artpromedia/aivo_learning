# Runbook — Clerk dashboard configuration (per environment)

**Domain:** ADR 0022 adult authentication.
**Audience:** SRE / identity platform engineers with Clerk org access.
**Consumed by:** `services/identity-svc` (exchange + webhooks),
`apps/web` (Clerk UI), `apps/mobile` (Clerk Expo SDK).
**Env wiring:** `infra/helm/aivo-service/values-{staging,production}.yaml`,
Vault `secret/aivo-{staging,prod}/identity`, credential matrix rows
`ID-017`…`ID-025`.

Everything in this document is dashboard state at `https://dashboard.clerk.com`.
Dashboard state is **not** in git — after any change here, update the matching
env value/Vault field in the same change window and note the change in the ops
log. A drifted dashboard is a production incident waiting to fire
(`ClerkExchangeErrorRateHigh`, `ClerkWebhookSignatureFailures`).

---

## 1. The data boundary — what must NEVER be stored in Clerk

Clerk holds **adult identifiers and credentials only**: adult email addresses,
adult phone numbers, adult first/last name, avatar, password digests (migrated),
MFA enrollments, and `external_id` = the adult's AIVO UUID.

**NEVER store in any Clerk field — not user metadata (public, private, or
unsafe), not organization data, not custom attributes, not support tickets:**

- Learner/child names, usernames, avatars, or any child identifier
- IEP contents, disability or diagnosis information, accommodations
- Assessment data, scores, mastery/progress data
- Child records of any kind (COPPA/FERPA scope lives in AIVO only)
- Roles, tenant ids, school ids, permissions (authorization is AIVO-only;
  a role name in Clerk metadata would tempt someone to trust it — the
  exchange never reads Clerk metadata for authorization, by contract)
- Learner PINs, AIVO session/refresh tokens, invitation tokens
- Billing/subscription state

The only cross-reference allowed is `external_id` (the AIVO UUID, set by the
migration CLI / bootstrap) — an opaque identifier that leaks nothing.

Verification: quarterly, export 5 random users from each instance
(Dashboard → **Users** → user → inspect metadata) and confirm all three
metadata objects are empty or contain only `{}`-level operational flags
approved in this document.

---

## 2. Instance strategy — one instance per environment

| Environment | Instance | Keys | Issuer (`CLERK_ISSUER`) | Who may hold keys |
|---|---|---|---|---|
| development | Shared **dev** instance (Clerk "development" type) | `pk_test_…` / `sk_test_…` | `https://<slug>.clerk.accounts.dev` | any engineer |
| staging | **Dedicated staging instance** (Clerk "production" type on the staging domain — a custom domain is impossible on a dev instance) | its own `pk_live_…` / `sk_live_…` (production-TYPE keys of the STAGING instance; the seeding guard tells the two apart by the Frontend API host in the key, and refuses the production instance's keys in staging) | `https://clerk.staging.aivolearning.com` | SRE + identity team |
| production | **Production instance** | `pk_live_…` / `sk_live_…` | `https://clerk.aivolearning.com` | SRE via Vault only |

Rules:

- Never point two environments at one instance. Staging tokens must be
  cryptographically incapable of passing production verification (different
  instance keypair + different `iss` — both checked by
  `verifyClerkSessionToken`).
- `sk_live_` exists **only** in Vault `secret/aivo-prod/identity` and in the
  Clerk dashboard. It never appears in CI variables, laptops, or tickets.
  `assertClerkBootConfig` rejects `sk_test_` in production at boot.
- Template values in this repo (`.env*.example`, helm values) are placeholders;
  no real key is ever committed.

## 3. Instance creation

Per environment:

1. Dashboard → **Create application** → name `AIVO Learning (production)` /
   `(staging)` / `(dev)`. Application/instance names carry the environment in
   parentheses so screenshots are unambiguous.
2. For staging/production: **Configure → Domains** → add the custom domain
   (`clerk.staging.aivolearning.com` / `clerk.aivolearning.com`) and create the
   CNAME records it prints in Cloudflare (zone `aivolearning.com`,
   `infra/cloudflare`). Wait until the domain card shows **Verified** —
   the issuer is not stable until then.
3. Record the instance's Frontend API URL; it must equal the `CLERK_ISSUER`
   committed in the helm values file for that environment. If it does not,
   fix the values file — never "make it work" with a dashboard-side alias.
4. Copy keys: **Configure → API keys** →
   - Publishable key → GitHub Environment **variable**
     `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (web) and EAS env var
     `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` (mobile).
   - Secret key → Vault only (see §6 commands).

## 4. Authentication factors (first factors)

Dashboard → **User & Authentication → Email, Phone, Username**:

| Setting | Value | Why |
|---|---|---|
| Email address | **Required**, verify with **Email verification code** | B1/B2 screens of the UX contract (6-digit code, 10-min validity) |
| Phone number | **Optional**, verify with **SMS verification code** | C1/C2 screens; kept optional so email-only parents are never blocked |
| Username | **Off** | Not part of the contract; usernames invite child-name entry |
| Password | **Enabled but not required** | Migrated adults keep password sign-in (P screen); new adults are OTP/social-first. Clerk's "progressive sign-up" must not force a password |
| Sign-in: identifier-first | **On** | The unified start screen (A) takes an identifier with no role picker |

Password policy (Configure → **Attack protection / Password**): leave Clerk's
compromised-password protection (HaveIBeenPwned check) **On**, minimum length
8 (matches migrated legacy policy; migrated argon2id digests are imported
as-is and unaffected by policy for existing passwords).

SMS code delivery stays **dark until** `CLERK_SMS_ENABLED=true` server-side
AND the country allowlist below is configured — see
`docs/auth/clerk-sms-operations.md` before enabling phone at all in
production.

## 5. Social providers (Google / Apple / Microsoft)

Dashboard → **User & Authentication → Social connections**. Enable exactly
Google, Apple, Microsoft. For **staging and production use custom
credentials** (Clerk's shared dev credentials are acceptable only on the dev
instance).

For each provider console, register these redirect/callback URIs (Clerk shows
the exact authorized redirect URI on each provider's connection card — it is
always on the **Clerk Frontend API domain**, not on app.aivolearning.com):

| Environment | OAuth redirect URI (web) |
|---|---|
| development | `https://<slug>.clerk.accounts.dev/v1/oauth_callback` |
| staging | `https://clerk.staging.aivolearning.com/v1/oauth_callback` |
| production | `https://clerk.aivolearning.com/v1/oauth_callback` |

Provider-console specifics:

- **Google** (console.cloud.google.com → Credentials → OAuth client, type
  "Web application"): authorized redirect URI above; authorized JS origins
  `https://app.aivolearning.com` (+ staging host on the staging client).
  One OAuth client **per environment** — mirrors matrix row ID-009's
  isolation decision.
- **Apple** (developer.apple.com → Identifiers → Services ID): create a
  Services ID per environment; Return URL = the redirect URI above; the
  associated App ID is `com.aivolearning.aivo` (the iOS bundle id — see
  `packages/mobile-store-contract`). Sign in with Apple requires the domain
  verification file Clerk provides — serve it before flipping social on.
- **Microsoft** (Entra admin center → App registrations): single-tenant?
  **No — multitenant + personal Microsoft accounts**, redirect URI (type Web)
  above.

**Native mobile (Expo):** mobile social sign-in rides the Clerk Expo SDK's
OAuth flow, which opens the system browser against the same Clerk redirect
URIs above and returns to the app via:

- Custom scheme deep link: `aivo://` (already registered — see
  `docs/mobile-deep-linking.md`; auth screens live under `aivo://signin`).
- iOS Associated Domains / Android App Links on `app.aivolearning.com`
  (universal-link return path). The AASA / assetlinks files are served by the
  web app (`aivo-app-links-env` ConfigMap); no new provider-console entry is
  needed for native because the OAuth leg terminates at Clerk's domain.

Verification (per provider, staging first): complete a full sign-in in a
fresh browser profile; then in the provider hand-off state matrix (screen D)
force the cancel path (close the popup) and confirm the `canceled` state
copy renders — never a spinner hang.

## 6. JWT public key retrieval (`CLERK_JWT_KEY`)

The exchange verifies session tokens **networklessly** with the instance
public key. After the instance exists:

1. Dashboard → **Configure → API keys** → **Show JWT public key** → select
   **PEM** (not JWKS JSON).
2. Copy the whole PEM block (`-----BEGIN PUBLIC KEY-----` …
   `-----END PUBLIC KEY-----`).
3. Write it to Vault (never to a file on disk):

```bash
# staging (paste PEM at the prompt; vault reads the field from stdin)
vault kv patch secret/aivo-staging/identity CLERK_JWT_KEY=-
# production
vault kv patch secret/aivo-prod/identity CLERK_JWT_KEY=-
```

4. ESO refreshes `identity-svc-secrets` / the chart secret within its
   refresh interval (staging 1h, production 5m); the Stakater reloader
   restarts identity-svc.
5. Verify from inside the cluster:

```bash
kubectl -n aivo-prod exec deploy/identity-svc -- \
  node -e 'console.log(process.env.CLERK_JWT_KEY?.startsWith("-----BEGIN PUBLIC KEY-----") ? "PEM ok" : "MISSING/NOT PEM")'
```

The key only changes if the instance is recreated. If it ever does, update
Vault **before** any traffic uses the new instance — a mismatched key turns
every exchange into `token_invalid` (paging alert).

## 7. Session lifetime

Dashboard → **Configure → Sessions**:

| Setting | Recommended value | Rationale |
|---|---|---|
| Session token lifetime | **60 minutes** | `verifyClerkSessionToken` refuses tokens with < 60 s remaining, and the minted AIVO token TTL is `min(15 min, remaining − 30 s)` (`aivoTokenTtlSeconds`). With the Clerk default (short-lived tokens auto-refreshed by the SDK) this still works, but a 60-minute token means a briefly-offline tab or a mobile app resuming from background can still complete an exchange without a Clerk round-trip first — fewer `token_expiring` 401→refresh→retry loops. |
| Inactivity timeout | **7 days** | Matches the legacy web `aivo_session` habit loop (parents return within a week); after 7 idle days the adult re-authenticates. |
| Maximum lifetime | 30 days | Backstop; any longer adds risk with no UX gain. Admin/district surfaces are not on Clerk sessions (they remain legacy/SSO until their cutover steps), so no stricter split is needed yet. |
| Multi-session handling | Single session per browser | The web app owns exactly one `aivo_session` cookie; multi-session would silently break the "whichever flow completes last wins" dual-mode rule. |

Do not set these below the 60-second floor of the exchange contract — a
session-token lifetime under ~2 minutes makes the `token_expiring` refusal
path dominate.

## 8. Webhooks

Dashboard → **Configure → Webhooks → Add endpoint**, one endpoint per
environment:

| Environment | Endpoint URL |
|---|---|
| staging | `https://api.staging.aivolearning.com/api/auth/clerk/webhooks` |
| production | `https://api.aivolearning.com/api/auth/clerk/webhooks` |

Subscribed events — exactly these six (the handler treats everything else as
`skipped`):

- `user.created`
- `user.updated`
- `user.deleted`
- `session.removed`
- `session.revoked`
- `session.ended`

Signing secret handling:

1. After creating the endpoint, reveal its **Signing secret** (`whsec_…`).
2. Vault only:

```bash
vault kv patch secret/aivo-staging/identity CLERK_WEBHOOK_SIGNING_SECRET=-   # staging
vault kv patch secret/aivo-prod/identity    CLERK_WEBHOOK_SIGNING_SECRET=-  # production
```

3. If the secret is ever rotated in the dashboard, update Vault in the same
   window. A stale secret rejects **every** delivery
   (`ClerkWebhookSignatureFailures` pages) and silently stalls profile sync.

Verification: dashboard → the endpoint → **Testing** → send `user.updated`;
then confirm a `processed` row:

```sql
SELECT event_type, status, attempt_count
FROM clerk_webhook_events ORDER BY received_at DESC LIMIT 5;
```

Idempotency/replay is handled by the `clerk_webhook_events` unique event-id
ledger; Clerk retries failed deliveries with backoff, so after fixing a
processing bug no manual replay is normally needed (dashboard → endpoint →
**Attempts** → replay covers the exceptions).

## 9. Authorized parties

`CLERK_AUTHORIZED_PARTIES` (helm env, matrix ID-021) must list exactly the
browser origins allowed to hold a Clerk session (`azp` claim check in
`verifyClerkSessionToken`):

- staging (target): `https://app.staging.aivolearning.com`
- production (target): `https://app.aivolearning.com`

Canonical-host contract (design 02, 2026-08): the app host is the canonical
origin for adult Clerk sessions. The apex/www entries are what let stray
apex auth pages half-work — the web middleware now 308s all apex/www auth
and role paths to the app host, so those origins never mount the Clerk UI
again. Removal is TWO-PHASE: apex/www remain listed for one release after
the 308 canonicalization ships (existing apex-origin sessions keep
exchanging while they rotate onto the app host), then the prepared one-line
change in `infra/helm/aivo-service/values-production.yaml` tightens the list
to the target above. Add an origin **only** when a new first-party surface
actually mounts the Clerk UI; every extra entry widens token-replay
exposure. Native mobile tokens carry no `azp` (verification allows absence);
origins here are a web-surface control.

## 10. MFA

Dashboard → **User & Authentication → Multi-factor**:

| Factor | Setting |
|---|---|
| Authenticator application (TOTP) | **On** — primary recommendation in the security center (screen I) |
| SMS code | **On** (second factor only) — but see the SMS gating in §4/§12; with `CLERK_SMS_ENABLED=false` the UI never offers enrolling it |
| Backup codes | **On** — generated at first MFA enrollment; the UX contract's recovery menu (R) expects them |
| Require MFA | **Off** (user-optional) | Login MFA policy for privileged AIVO roles is enforced by AIVO, not Clerk: Clerk login MFA is deliberately NOT accepted as step-up freshness (ADR 0022 "retained capabilities"), and admin/district roles are not on Clerk yet. Do not flip org-wide "require MFA" without an ADR update. |

## 11. Bot protection / CAPTCHA

The auth UI is a **custom flow** (Clerk Elements-style custom screens per the
design contract), not Clerk's hosted components — so:

- Dashboard → **User & Authentication → Attack protection**: enable
  **Bot sign-up protection (Smart CAPTCHA)**.
- Custom flows must mount the CAPTCHA widget element (`clerk-captcha` element
  in the sign-up DOM). Confirm with frontend that the bootstrap screen
  renders it; a missing mount makes Clerk fall back to a visible interstitial
  — ugly but safe. Never disable CAPTCHA to fix that; fix the mount.
- Leave **Email link sign-in** disabled (OTP-code UX only), which removes the
  main phishing-forwarding vector and keeps the enumeration-safe copy exact.

## 12. SMS country allowlist

Dashboard → **User & Authentication → Phone** (SMS settings): restrict
deliverable countries to the launch allowlist. Initial allowlist: **US +
Canada** only; expansion is an ops decision recorded in
`docs/auth/clerk-sms-operations.md` §2 (that runbook owns the process,
including the unsupported-region UX copy `auth.phone.unsupported`).

This dashboard control is the primary SMS-pumping defense — the server-side
`CLERK_SMS_ENABLED` flag only controls whether AIVO surfaces offer phone
flows; the allowlist controls what Clerk will actually send.

## 13. Restrictions

Dashboard → **User & Authentication → Restrictions**:

- **Block email subaddresses**: On (`user+tag@…` — prevents cheap
  multi-account abuse of family-plan trials).
- **Block disposable email domains**: **Optional — recommended On** for
  production. If enabled, watch support volume for two weeks: legitimate
  privacy-forwarding domains (e.g. Apple private relay) must NOT be blocked —
  Clerk's disposable list excludes them, but verify with a
  `@privaterelay.appleid.com` sign-up before and after enabling.
- Allowlist/blocklist: leave empty. Tenant-level access control is AIVO's
  job (invitations, SSO policy), never Clerk's.

## 14. Post-configuration verification checklist (run per environment)

1. `curl -s https://<CLERK_ISSUER>/.well-known/jwks.json | head -c 200` —
   returns keys; issuer live.
2. Web sign-in with a test adult → exchange 200 → decode the AIVO JWT and
   confirm `sub` is an AIVO UUID, `iss` is `aivo:identity-svc` (unchanged
   contract).
3. Webhook test event → `processed` row (§8).
4. Metrics visible: `clerk_exchange_requests_total` increments in Prometheus.
5. Boot log line `clerk adult auth: enabled (AUTH_PROVIDER=dual)` (or
   `disabled (AUTH_PROVIDER=legacy)` while dark) — never a config warning in
   staging/production.
6. Learner PIN flow smoke (`/learner` → PIN) — must be byte-identical,
   zero Clerk network calls (verify via browser dev tools network tab).
