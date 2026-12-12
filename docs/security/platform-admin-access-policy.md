# Platform Admin: Access Policy and Origin Protection

Security spec for `admin.aivolearning.com`. Sign-in is Okta workforce SSO in
the Platform Admin app (`apps/platform-admin/src/app/api/auth/sso/{start,callback}`).
Cloudflare is the DNS/CDN proxy for the host and carries the cache-bypass rule
(`infra/cloudflare/`, operator steps in `infra/cloudflare/README.md`).

## 0. Decision: Okta only, no Cloudflare Access

Cloudflare Access was removed from Platform Admin on 2026-12-12 by owner
decision to use Okta only. Okta workforce SSO is the only sign-in gate. There
is no Access application, Access group, Access policy or Access service token,
and the app no longer verifies a `Cf-Access-Jwt-Assertion`.

Trade-off: the admin login page is now reachable from the internet. There is no
edge identity check in front of it. Protection rests on Okta (phishing-resistant
ACR) plus the app's own controls listed below.

Request chain:

```
Internet
  -> Cloudflare DNS/CDN proxy (cache bypass for the host)
  -> ingress (Cloudflare edge IPs only; Authenticated Origin Pulls once enabled, see section 4)
  -> app host allowlist
  -> Okta workforce SSO (OIDC + PKCE, phishing-resistant ACR)
  -> isolated audience-pinned platform session
  -> RBAC
  -> step-up for high-risk actions
```

## 1. Okta workforce SSO

| Setting | Source | Why |
|---|---|---|
| Protocol | OIDC authorization code with PKCE | no client secret in the browser; code interception does not yield a session |
| Issuer, client ID, authorize/token/JWKS URLs | `PLATFORM_SSO_ISSUER`, `PLATFORM_SSO_CLIENT_ID`, `PLATFORM_SSO_AUTHORIZE_URL`, `PLATFORM_SSO_TOKEN_URL`, `PLATFORM_SSO_JWKS_URL` | ID token signature, issuer and audience are verified against the configured Okta tenant |
| Required ACR | `WORKFORCE_PHISHING_RESISTANT_ACR` (`phr`) | only phishing-resistant authentication is accepted |
| Enforcement | `staffSsoRequired()` is true when `AIVO_AUTH_ENTRY_V2=true` (set in the base ConfigMap) | staff sign-in must go through SSO |
| Readiness | `/api/ready` returns not-ready while any setting in `src/lib/auth/sso-config.ts` is missing | a pod without working SSO never joins the Service |

The production overlay does not yet carry the production Okta settings. They
must be added before production sign-in works; until then `/api/ready` stays
not-ready in production.

Revocation: remove the user from the Okta app assignment, so new sign-ins fail
at Okta. Each request on an existing workforce session is re-checked against
identity-svc (`currentWorkforceSession` calls `/api/staff/v1/me`), so
deactivating the staff principal or assignment there ends access on the next
request.

## 2. The chain does not stop at sign-in

Okta is the only sign-in gate, not the only authorization layer. After sign-in
the app performs: isolated audience-pinned session, MFA/step-up, RBAC, resource
policy, same-origin checks on state-changing requests, backend authorization,
and audit (see separation doc §5). A valid Okta sign-in with no platform role
still cannot use the control plane. Audit records name the actor from the
verified platform session.

Middleware drops every client-sent header that starts with `x-aivo-cf-`
(`stripEdgeIdentityHeaders` in `src/lib/security/request-gate.ts`). No code
sets or reads these headers; the strip keeps a spoofed value from ever reaching
a route or backend.

## 3. Cloudflare's role

Cloudflare proxies DNS and traffic for the host. It does not authenticate
users. It does:

- serve the host through the Cloudflare proxy, so ingress can restrict
  sources to Cloudflare edge IPs;
- present the Authenticated Origin Pulls client certificate to the origin once AOP is enabled (operator step, section 4);
- apply the cache-bypass ruleset (`cloudflare_ruleset.platform_admin_cache_bypass`).

## 4. Origin-bypass protection (§6)

An attacker must not reach the origin without going through Cloudflare.
Layers:

1. **Cloudflare-IP ingress allowlist.** `platform-admin-ingress.yaml` sets
   `whitelist-source-range` to Cloudflare's published edge ranges. The origin LB
   drops traffic that did not arrive from Cloudflare.
2. **Authenticated Origin Pulls (AOP).** Enable host AOP so the origin accepts
   TLS only from Cloudflare (client-cert mTLS). Operator step in the runbook.
   This is cryptographic, not IP-based, and survives IP-range drift.
3. **Kubernetes NetworkPolicy.** `platform-admin-networkpolicy.yaml`:
   default-deny; only the `ingress-nginx` namespace may reach the pods on :3000;
   egress scoped to DNS, the platform backends and 443 (Okta endpoints).
   No other pod can reach the control plane.
4. **No public NodePort/LoadBalancer.** The Service is `ClusterIP` only.
5. **App host allowlist.** `host.ts` refuses any `Host` not on the allowlist
   (forged `Host: admin.aivolearning.com` against another origin fails).

Reaching the origin directly would still land on the Okta sign-in, but these
layers keep the origin from being used to evade Cloudflare's proxy and cache
rules.

## 5. How direct-origin access is tested and prevented

| Attack | Control | Test |
|---|---|---|
| Hit origin LB directly (no Cloudflare) | CF-IP allowlist + AOP | from a non-CF IP, request returns connection refused / 403 at ingress (`scripts/verify-platform-origin-protection.sh`) |
| Reach pod from another in-cluster pod | NetworkPolicy default-deny | `kubectl exec` from a non-ingress pod: connection times out |
| Forge `Host` header | `host.ts` allowlist | `host.test.ts` (unit); `curl -H 'Host: evil'` returns 404 |
| Spoof an `x-aivo-cf-*` identity header | middleware strip | header never reaches a route (`redteam-2026-11-04.test.ts`) |
| Use the console without a platform session | layout auth gate, signed audience-pinned session | `/platform` without a valid session redirects to `/login` |
| NodePort scan | ClusterIP-only Service | no NodePort exists |

## 6. Caching (§15)

- Authenticated control-plane HTML/API: **never cached.** Enforced at three
  layers: app (`cache-control: no-store` on BFF), ingress
  (`configuration-snippet` no-store), Cloudflare (`set_cache_settings cache=false`
  ruleset for the host).
- Only immutable static assets (`/_next/static/**`, content-hashed) may be cached.

## 7. SEO / discoverability (§16)

`noindex, nofollow, noarchive` via middleware `X-Robots-Tag`, `next.config`
headers, `app/robots.ts` (disallow all) and the ingress header. Non-indexing is
hygiene, **not** a security control.
