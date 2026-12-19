# Platform Admin: Access Policy and Origin Protection

Security spec for `admin.aivolearning.com` (Platform Admin,
`apps/platform-admin`, production only). Cloudflare is the DNS/CDN proxy for
the host and Cloudflare Access gates it at the edge. The Access application
is managed in the Cloudflare Zero Trust dashboard, not in Terraform.
`infra/cloudflare/` carries only the cache-bypass ruleset (operator steps in
`infra/cloudflare/README.md`).

## 0. Decision: Cloudflare Access instead of Okta for staff

On 2026-12-12 the owner chose Cloudflare Access instead of Okta workforce SSO
for platform staff. The Access application was created in the dashboard by the
owner. Okta workforce SSO is not used for staff: `PLATFORM_STAFF_SSO_REQUIRED`
is off, and the SSO code stays in place, dormant, so it can be re-enabled
(section 3).

Request chain:

```
Internet
  -> Cloudflare DNS/CDN proxy (cache bypass for the host)
  -> Cloudflare Access (team "aivolearning", One-time PIN, email allowlist, dashboard-managed)
  -> ingress (Cloudflare edge IPs only; Authenticated Origin Pulls once enabled, see section 5)
  -> app verifies Cf-Access-Jwt-Assertion (CF_ACCESS_ENFORCE=true in production, CF_ACCESS_AUD from Vault)
  -> app host allowlist
  -> Platform Admin sign-in: email + password + MFA through identity-svc admin-login
  -> isolated audience-pinned platform session
  -> RBAC
  -> step-up for high-risk actions
```

Inside the app middleware (`src/middleware.ts`) the host, route and
same-origin checks run before the assertion check. Host, route and assertion
failures all return the same non-disclosing 404.

## 1. Cloudflare Access application (dashboard-managed)

The owner created this application in the Zero Trust dashboard. These are the
settings it was created with; the dashboard is the source of truth.

| Setting | Value | Why |
|---|---|---|
| Zero Trust team | `aivolearning` (`aivolearning.cloudflareaccess.com`) | JWKS and issuer the app checks the assertion against |
| Type | self-hosted | origin is the K8s ingress |
| Domain | `admin.aivolearning.com` | the control plane host |
| Login method | One-time PIN | a code is emailed to the address the user types |
| Policy | Allow, listing staff email addresses | only listed addresses can pass the gate |
| Session duration | 30 min | short-lived edge session for admin risk |
| Cookie | HttpOnly, binding cookie, SameSite Lax | edge session hardening; Strict is not used because the browser drops a Strict cookie on the return from `aivolearning.cloudflareaccess.com`, and Access then loops the sign-in (`ERR_TOO_MANY_REDIRECTS`). Set to Lax in the dashboard on 2026-12-17. |

Staff email addresses live in the dashboard Allow policy only. They are never
written into this repository. Access is default-deny: an address that is not
on the policy cannot obtain a PIN that passes.

Revocation: remove the address from the Allow policy, and revoke the user's
active Access sessions in the dashboard. The app's own session is separate;
deactivating the staff user in identity-svc ends app access as well.

### What One-time PIN does and does not give

- **One-time PIN is not a second factor.** It proves control of a mailbox at
  the moment of sign-in, nothing more. The app's MFA is the second factor
  (section 2).
- **Access is limited to the emails in the dashboard policy.** If a listed
  address is a shared mailbox (for example a team alias), anyone who can read
  that mailbox can pass the gate. List personal addresses only.
- Mailbox compromise alone gets an attacker past Access but not past the app:
  the app still requires the staff password and a second factor.

## 2. App sign-in behind Access: password + MFA

With `PLATFORM_STAFF_SSO_REQUIRED` off (`"false"` in the platform-admin base
ConfigMap and in identity-svc's staging and production values), staff sign in
on the Platform Admin login page with email and password. The app calls
identity-svc `POST /api/auth/admin-login` server-side with the shared internal
service key (`x-internal-key`). identity-svc refuses that door with 401 when the
key is missing or wrong, so it cannot be reached through the public customer
hosts, whose ingress also routes `/api/auth/*` to identity-svc. That keeps
staff password checks and MFA emails behind the Access edge.

- identity-svc verifies the password, refuses any role that is not a platform
  role, refuses deactivated users, and then requires MFA. Platform roles are
  MFA-forced: `MFA_FORCED_ROLES` in `services/identity-svc/src/routes/auth.ts`
  is built from `PLATFORM_ADMIN_ROLES`, and `mfaRequiredFor` returns true for
  them whatever the user's own setting is.
- The second factor is chosen by `pickMfaMethod`
  (`services/identity-svc/src/services/mfa-initiate.ts`): a registered passkey
  (WebAuthn) first when `ADMIN_ENTERPRISE_STRONG_MFA` is on (its default in
  production), then TOTP if enrolled, otherwise an emailed code.
- **Staff should enroll TOTP or a passkey.** The code does not require it. An
  emailed code goes to the same
  mailbox as the Access One-time PIN, so for a user with no TOTP or passkey
  both checks rest on one mailbox. That user effectively has a single factor
  (the mailbox) plus the password.
- **Open decision, not an accepted risk.** Refusing the emailed code for
  platform roles is a code change the owner has not made: Platform Admin has
  no self-service TOTP or passkey enrollment for staff today, so refusing it
  would lock out every staff user who has not enrolled. Until the owner either
  adds an enrollment path and refuses the emailed code on the platform door, or
  records acceptance of this risk here, treat enrolling TOTP or a passkey for
  every staff account as a launch checklist item.
- The MFA completion doors are internal-key gated and bound to the platform
  surface; a platform challenge never completes on a customer door.
- `AIVO_AUTH_ENTRY_V2` stays `"true"` for customer account entry. It does not
  close the staff password door; only `PLATFORM_STAFF_SSO_REQUIRED="true"` does.

The resulting platform session is audience-pinned (`aivo:platform-admin`),
host-only and carries the MFA claim; it is re-validated on every read.

## 3. Okta workforce SSO (optional, not required)

The SSO routes (`apps/platform-admin/src/app/api/auth/sso/{start,callback}`)
and identity-svc's workforce exchange stay in the code. Production delivers
the `PLATFORM_SSO_*` settings and `WORKFORCE_PHISHING_RESISTANT_ACR` to both
platform-admin and identity-svc, because the workforce console
(`/api/staff/v1`), privileged-action re-auth, SCIM and suspensions use them.
With every setting present, the login page shows "Sign in with Okta" as a
second option. While `PLATFORM_STAFF_SSO_REQUIRED` is off, nothing requires
it: email, password and MFA remain the primary staff sign-in, and both paths
sit behind Cloudflare Access. The client secret comes from Vault
`aivo-prod/platform-admin` field `PLATFORM_SSO_CLIENT_SECRET`; the production
ExternalSecret fails its whole sync if that field is missing.

To make SSO mandatory, set `PLATFORM_STAFF_SSO_REQUIRED: "true"` on both
platform-admin and identity-svc together, keeping the `PLATFORM_SSO_*`
settings and `WORKFORCE_PHISHING_RESISTANT_ACR` identical on both
(`docs/qa/completeness/workforce-oidc-setup.md`). With the flag on,
identity-svc refuses `admin-login`, `admin/verify-mfa`, `admin/mfa/resend`
and admin WebAuthn login with `workforce_sso_required`, and platform-admin
readiness requires the `PLATFORM_SSO_*` settings.

## 4. The chain does not stop at the edge

Cloudflare Access is **not** the only authorization layer. After the edge the
app performs: Access assertion verification, authentication (isolated
session), MFA and step-up, RBAC, resource policy, same-origin checks on
state-changing requests, backend authorization, and audit (see separation doc
§5). A valid Access session with no platform account or the wrong role still
cannot use the control plane. Audit records name the actor from the verified
platform session.

Middleware drops every client-sent header that starts with `x-aivo-cf-`
(`stripEdgeIdentityHeaders` in `src/lib/security/request-gate.ts`) before it
sets `x-aivo-cf-access-email` from a verified assertion, so a spoofed value
never reaches a route or backend.

## 5. Origin-bypass protection (§6)

An attacker must not bypass Access by hitting the origin directly. Layers:

1. **Cloudflare-IP ingress allowlist.** `platform-admin-ingress.yaml` sets
   `whitelist-source-range` to Cloudflare's published edge ranges. The origin LB
   drops traffic that did not arrive from Cloudflare.
2. **Authenticated Origin Pulls (AOP).** Enable host AOP so the origin accepts
   TLS only from Cloudflare (client-cert mTLS). Operator step in the runbook.
   This is cryptographic, not IP-based, and survives IP-range drift.
3. **Access JWT at the app.** `src/lib/cf-access.ts` verifies
   `Cf-Access-Jwt-Assertion` against the team JWKS
   (`https://aivolearning.cloudflareaccess.com/cdn-cgi/access/certs`), the
   team issuer and `CF_ACCESS_AUD`. With `CF_ACCESS_ENFORCE=true` a request
   without a valid assertion (one that skipped Access) gets a 404. Health
   probes are exempt. `/api/ready` reports not-ready while enforcement is on
   and `CF_ACCESS_AUD` or `CF_ACCESS_TEAM_DOMAIN` is missing.
4. **Kubernetes NetworkPolicy.** `platform-admin-networkpolicy.yaml`:
   default-deny; only the `ingress-nginx` namespace may reach the pods on :3000;
   egress scoped to DNS, the platform backends and 443 (JWKS). No other pod can
   reach the control plane.
5. **No public NodePort/LoadBalancer.** The Service is `ClusterIP` only.
6. **App host allowlist.** `host.ts` refuses any `Host` not on the allowlist
   (forged `Host: admin.aivolearning.com` against another origin fails).

Enforcement per environment: production sets `CF_ACCESS_ENFORCE: "true"`.
Staging has no Access application and keeps it `"false"`; turning it on there
would 404 every request.

## 6. How direct-origin access is tested and prevented

| Attack | Control | Test |
|---|---|---|
| Hit origin LB directly (no Cloudflare) | CF-IP allowlist + AOP | from a non-CF IP, request returns connection refused / 403 at ingress (`scripts/verify-platform-origin-protection.sh` with `ORIGIN_IP`) |
| Reach the app without an Access session | Access at the edge | `/platform` without a session redirects to the `aivolearning.cloudflareaccess.com` login (`verify-platform-origin-protection.sh`) |
| Skip Access but reach origin | `cf-access.ts` assertion verify | request without `Cf-Access-Jwt-Assertion` returns 404 (production, `CF_ACCESS_ENFORCE=true`) |
| Reach pod from another in-cluster pod | NetworkPolicy default-deny | `kubectl exec` from a non-ingress pod: connection times out |
| Forge `Host` header | `host.ts` allowlist | `host.test.ts` (unit); `curl -H 'Host: evil'` returns 404 |
| Spoof an `x-aivo-cf-*` identity header | middleware strip | header never reaches a route (`redteam-2026-11-04.test.ts`) |
| Use the console without a platform session | layout auth gate, signed audience-pinned session | `/platform` without a valid session redirects to `/login` |
| NodePort scan | ClusterIP-only Service | no NodePort exists |

## 7. Automated access for the deploy smoke

`deploy-production.yml` probes `https://admin.aivolearning.com` in two jobs:
the `smoke-backend` host-routing check (`scripts/smoke/smoke-host-routing.sh`)
and `scripts/smoke/platform-login-gate.mjs`. An unauthenticated runner stops at
the Access login, so both present a Cloudflare service token from the GitHub
secrets `PLATFORM_GATE_CF_ACCESS_CLIENT_ID` and
`PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET`. Access accepts the token only if a
Service Auth policy on the admin application includes it. If either secret is
missing each fails and names it, and `platform-login-gate` checks the token
before its fixture waiver, so the waiver never excuses a missing token. If
Access still redirects, both fail with "stopped at the Cloudflare Access
login". Setup steps:
`docs/runbooks/platform-admin-deployment.md` and `infra/cloudflare/README.md`.

A service token passes the edge only. The smoke still signs in with dedicated
synthetic operator fixtures (password + TOTP), so the token grants no app
access by itself.

## 8. Caching (§15)

- Authenticated control-plane HTML/API: **never cached.** Enforced at three
  layers: app (`cache-control: no-store` on BFF), ingress
  (`configuration-snippet` no-store), Cloudflare (`set_cache_settings cache=false`
  ruleset for the host).
- Only immutable static assets (`/_next/static/**`, content-hashed) may be cached.

## 9. SEO / discoverability (§16)

`noindex, nofollow, noarchive` via middleware `X-Robots-Tag`, `next.config`
headers, `app/robots.ts` (disallow all) and the ingress header. Non-indexing is
hygiene, **not** a security control.
