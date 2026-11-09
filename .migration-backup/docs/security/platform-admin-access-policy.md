# Platform Admin — Cloudflare Access Policy & Origin Protection

Edge security spec for `admin.aivolearning.com`. IaC lives in
`infra/cloudflare/` (operator steps in `infra/cloudflare/README.md`).

> `admin.aivolearning.com` already exists in Cloudflare. We **attach** an Access
> application + policies to the existing hostname/zone — we do **not** recreate
> the DNS record or replace the zone.

## 1. Cloudflare Access application

| Setting | Value | Why |
|---|---|---|
| Type | self-hosted | origin is the K8s ingress |
| Domain | `admin.aivolearning.com` | the control plane host |
| Allowed IdPs | approved AIVO IdP only | §5 approved identity provider |
| Session duration | 30 min | short-lived, admin risk (§5) |
| App-launcher visible | false | not discoverable (§16) |
| Auto-redirect to identity | true | no anonymous landing |
| Cookie | httpOnly, SameSite=strict, binding cookie | edge session hardening |

## 2. Policies (default deny)

1. **Allow — AIVO Platform Admins (MFA required)**, precedence 1
   - include: membership in the `AIVO Platform Admins` Access group (IdP group
     claim; optional short break-glass email list)
   - require: `auth_method = mfa` (MFA at the Access layer)
   - optional require: device posture, geo allowlist (where security approves)
2. **Default deny**, precedence 100 — `include: everyone`, `decision: deny`.

Cloudflare Access is default-deny; the explicit deny is belt-and-suspenders.
Access logging is on by default; **revocation** is immediate via IdP group
removal or Access user revocation.

## 3. The chain does not stop at the edge

Cloudflare Access is **not** the only authorization layer. After the edge, the
app performs: authentication (isolated session), MFA/step-up, RBAC, resource
policy, backend authorization, and audit (see separation doc §5). A valid Access
session with the wrong app role still cannot use the control plane.

## 4. Origin-bypass protection (§6) — design

An attacker must not bypass Access by hitting the origin directly. Layers:

1. **Cloudflare-IP ingress allowlist** — `platform-admin-ingress.yaml` sets
   `whitelist-source-range` to Cloudflare's published edge ranges. The origin LB
   drops traffic that did not arrive from Cloudflare.
2. **Authenticated Origin Pulls (AOP)** — enable zone/host AOP so the origin
   accepts TLS **only** from Cloudflare (client-cert mTLS). Operator step in the
   runbook. This is cryptographic, not IP-based, and survives IP-range drift.
3. **Cloudflare Access service-token / JWT at the app** — `cf-access.ts` verifies
   the `Cf-Access-Jwt-Assertion` against the team JWKS + AUD. A request without a
   valid assertion (i.e. one that skipped Access) is refused with a 404.
4. **Kubernetes NetworkPolicy** — `platform-admin-networkpolicy.yaml`:
   default-deny; only the `ingress-nginx` namespace may reach the pods on :3000;
   egress scoped to DNS + the platform backends + 443 (JWKS). No other pod can
   reach the control plane.
5. **No public NodePort/LoadBalancer** — the Service is `ClusterIP` only.
6. **App host allowlist** — `host.ts` refuses any `Host` not on the allowlist
   (forged `Host: admin.aivolearning.com` against another origin fails).

## 5. How direct-origin access is tested & prevented

| Attack | Control | Test |
|---|---|---|
| Hit origin LB directly (no Cloudflare) | CF-IP allowlist + AOP | from a non-CF IP, request returns connection refused / 403 at ingress (manual/`curl` in runbook) |
| Reach pod from another in-cluster pod | NetworkPolicy default-deny | `kubectl exec` from a non-ingress pod → connection times out |
| Forge `Host` header | `host.ts` allowlist | `host.test.ts` (unit); `curl -H 'Host: evil'` → 404 |
| Skip Access but reach origin | `cf-access.ts` assertion verify | request without `Cf-Access-Jwt-Assertion` → 404 (when `CF_ACCESS_ENFORCE=true`) |
| NodePort scan | ClusterIP-only Service | no NodePort exists |

## 6. Caching (§15)

- Authenticated control-plane HTML/API: **never cached.** Enforced at three
  layers — app (`cache-control: no-store` on BFF), ingress
  (`configuration-snippet` no-store), Cloudflare (`set_cache_settings cache=false`
  ruleset for the host).
- Only immutable static assets (`/_next/static/**`, content-hashed) may be cached.

## 7. SEO / discoverability (§16)

`noindex, nofollow, noarchive` via middleware `X-Robots-Tag`, `next.config`
headers, `app/robots.ts` (disallow all), the ingress header, and the Access
app-launcher being hidden. Non-indexing is hygiene, **not** a security control.
