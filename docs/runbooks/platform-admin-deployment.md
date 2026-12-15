# Runbook — Deploy Platform Admin (`web-platform-admin`)

Independent deployment of the internal control plane. Does **not** touch
`web-admin` (district.aivolearning.com).

## Prerequisites (one-time)

Request chain: Cloudflare proxy (cache bypass) → Cloudflare Access (Zero Trust
team `aivolearning`, One-time PIN, Allow policy listing staff emails) → ingress
(Cloudflare IPs only) → app verifies `Cf-Access-Jwt-Assertion` → host allowlist
→ sign-in with email, password and MFA through identity-svc → audience-pinned
session → RBAC → step-up. Okta workforce SSO is optional, not required
(`PLATFORM_STAFF_SSO_REQUIRED` off; the `PLATFORM_SSO_*` settings stay for
the workforce console). Policy and rationale:
`docs/security/platform-admin-access-policy.md`.

1. **Cloudflare Access application (done by the owner in the dashboard).**
   Self-hosted application for `admin.aivolearning.com` in team
   `aivolearning`, login method One-time PIN, an Allow policy listing staff
   email addresses, 30 min session, HttpOnly, binding cookie, SameSite Strict.
   It is managed in the dashboard only; Terraform does not manage it. Keep the
   Allow policy to personal addresses: a shared mailbox there lets anyone who
   reads it pass the gate. Staff email addresses are never written into this
   repository.
2. **Deliver `CF_ACCESS_AUD`.** Copy the AUD tag from Zero Trust > Access
   controls > Applications > `admin.aivolearning.com` > Overview >
   Application Audience (AUD) Tag. Then:
   - Write it to Vault BEFORE the production ExternalSecret that lists it is
     applied. The ExternalSecret is all-or-nothing, so a missing property fails
     the whole sync and blocks every other key in `web-platform-admin-secrets`:
     ```sh
     vault kv patch secret/aivo-prod/platform-admin CF_ACCESS_AUD=-   # paste the value on stdin
     ```
   - Store the same value as the production GitHub Environment secret
     `CF_ACCESS_AUD` (`gh secret set CF_ACCESS_AUD --env production` reads it
     from stdin). Secret Preflight checks its presence and shape.

   The production overlay sets `CF_ACCESS_TEAM_DOMAIN:
   "aivolearning.cloudflareaccess.com"` and `CF_ACCESS_ENFORCE: "true"`.
   `/api/ready` returns 503 while enforcement is on and `CF_ACCESS_AUD` or
   `CF_ACCESS_TEAM_DOMAIN` is missing, so a rollout without it stalls with the previous pods still
   serving. Staging has no Access application and keeps enforcement off.
3. **Service token for the deploy smoke.** `deploy-production.yml` probes
   `https://admin.aivolearning.com` twice: the `smoke-backend` host-routing
   check (`scripts/smoke/smoke-host-routing.sh`, through
   `reusable-smoke.yml`) and `scripts/smoke/platform-login-gate.mjs`. Without
   credentials the runner is redirected to the Access login and never reaches
   the app, so both present a Cloudflare service token. One-time dashboard
   steps:
   1. Zero Trust > Access controls > Service credentials > Service tokens >
      Create service token. Name it for its purpose (for example
      `platform-login-gate`) and choose a duration. Copy the Client ID and
      Client Secret when shown; the secret is shown once.
   2. Access controls > Applications > `admin.aivolearning.com` > Policies >
      Add a policy. Action: Service Auth. Include: Service Token, the token
      from step 1. Save. Leave the staff Allow policy unchanged.
   3. Store the values as production GitHub Environment secrets
      `PLATFORM_GATE_CF_ACCESS_CLIENT_ID` and
      `PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET`.

   If either secret is missing, the host-routing check in `smoke-backend` and
   the `platform-login-gate` job each fail with an error naming it. If the
   token is set but Access still redirects (wrong, expired, revoked or not in
   a Service Auth policy), both fail with "stopped at the Cloudflare Access
   login". If the admin host answers 401 or 403 with the token presented and
   no redirect, the host-routing check fails with that status and "refused in
   front of the app"; check first that the secrets hold the bare Client ID
   and Client Secret. `platform-login-gate` checks the token before the fixture waiver
   (`PLATFORM_LOGIN_GATE_WAIVER`), so the waiver covers missing operator
   fixtures only, never the token. The token passes the edge only; the gate still signs in with its
   synthetic operator fixtures (password + TOTP). When the token expires,
   create a new one, update the policy and both secrets.
4. **Cloudflare cache rule** applied via the wrapper (operator-run, needs
   Cloudflare credentials). Terraform manages only the cache-bypass ruleset:
   ```sh
   export CLOUDFLARE_API_TOKEN=... TF_VAR_cloudflare_account_id=... \
          TF_VAR_cloudflare_zone_id=...
   infra/cloudflare/apply.sh plan    # review: nothing existing should be recreated
   infra/cloudflare/apply.sh apply   # prints the AOP reminder
   ```
   `infra/cloudflare` has no remote backend, so a plan only shows Access
   resources as `destroy` if your local `terraform.tfstate` came from an apply
   of an earlier revision. Access resources an earlier CI apply created are in
   no state and must be found and deleted in the Zero Trust dashboard. Follow
   `infra/cloudflare/README.md` ("Stale Access resources from earlier
   revisions") before applying.
5. **Other secrets** in `web-platform-admin-secrets` (namespace `aivo-prod`)
   come from Vault `aivo-prod/platform-admin` through the ExternalSecret in
   `infra/k8s/external-secrets/production/externalsecrets.yaml`
   (`PLATFORM_SESSION_KEY`, `COOKIE_SECRET`, `JWT_PRIVATE_KEY`,
   `INTERNAL_SERVICE_KEY` and the rest listed there). Do not create the Secret
   by hand; the ExternalSecret owns it.
6. **Staff accounts.** Each staff member needs a platform-role account in
   identity-svc and should enroll TOTP or a passkey. Platform roles are
   MFA-forced; with no TOTP or passkey, identity-svc falls back to an emailed
   code, which goes to the same mailbox as the Access One-time PIN.
7. **ingress-nginx namespace label** present for the NetworkPolicy:
   `kubectl label ns ingress-nginx kubernetes.io/metadata.name=ingress-nginx --overwrite`
8. **Authenticated Origin Pulls** enabled for `admin.aivolearning.com` (Cloudflare → SSL/TLS → Origin Server → Authenticated Origin Pulls; or via API). Verify the origin cert/secret matches `cloudflare-origin-tls`.

## Build & publish image

CI: pushing to `main` (or a `v*` tag) touching `apps/platform-admin/**` or
`packages/**` runs `.github/workflows/platform-admin-image.yml` →
`ghcr.io/artpromedia/aivo-web-platform-admin:<tag>`.

Manual:
```sh
docker build -f apps/platform-admin/Dockerfile -t ghcr.io/artpromedia/aivo-web-platform-admin:$(git rev-parse --short HEAD) .
docker push ghcr.io/artpromedia/aivo-web-platform-admin:<tag>
```

## Deploy

Production deploys go through the production deploy workflow
(`.github/workflows/deploy-production.yml`), which applies
`infra/k8s/web/platform-admin/overlays/production` and then runs the
`platform-login-gate` smoke. The manual steps below are for recovery.

## Apply manifests (in order)

```sh
kubectl apply -f infra/k8s/overlays/hetzner/platform-admin.yaml
kubectl apply -f infra/k8s/overlays/hetzner/platform-admin-networkpolicy.yaml
kubectl apply -f infra/k8s/overlays/hetzner/platform-admin-ingress.yaml
# Re-apply the shared ingress WITHOUT admin.aivolearning.com:
kubectl apply -f infra/k8s/overlays/hetzner/web-ingress.yaml
kubectl -n aivo-prod set image deploy/web-platform-admin platform-admin=ghcr.io/artpromedia/aivo-web-platform-admin:<tag>
kubectl -n aivo-prod rollout status deploy/web-platform-admin
```

## Verify (smoke + isolation)

```sh
# In-cluster health + marker (proves the deployment identity):
kubectl -n aivo-prod exec deploy/web-platform-admin -- \
  node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>r.json()).then(console.log)"
# Expect: { app: 'platform-admin', marker: 'platform-admin' }

# Readiness (in-cluster; /api/ready is behind Access on the public host):
kubectl -n aivo-prod exec deploy/web-platform-admin -- \
  node -e "fetch('http://127.0.0.1:3000/api/ready').then(async r=>console.log(r.status, await r.text()))"
# Expect: 200 {"status":"ready",...}. A 503 lists missingSecrets by name
# (for example CF_ACCESS_AUD if step 2 was skipped).

# Automated host-routing + origin-bypass checks (§4/§6/§19), one script.
# CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET are the service token from
# step 3 (needed for the deployment-marker check; values are never printed):
PLATFORM_HOST=admin.aivolearning.com \
DISTRICT_HOST=district.aivolearning.com \
ORIGIN_IP=<origin-ip> \
CF_ACCESS_CLIENT_ID=... CF_ACCESS_CLIENT_SECRET=... \
scripts/verify-platform-origin-protection.sh
# Asserts: different deployment markers, /platform→404 on district, /district→404
# on platform, Access-blocked /platform, forged-Host refused, direct-origin refused.
```

Browser check in a private window:

1. Open `https://admin.aivolearning.com`. Expect the Cloudflare Access page
   for team `aivolearning` asking for an email address.
2. Enter an address that is not on the Allow policy. Expect no access.
3. Enter a listed staff address, then the One-time PIN from that mailbox.
   Expect the Platform Admin `/login` page.
4. Sign in with the staff password, then complete MFA (passkey, TOTP, or the
   emailed code if neither is enrolled).
   Expect `/platform`.

## Post-deploy checklist

- [ ] `/platform` reachable only through Cloudflare Access for emails on the Allow policy
- [ ] `/api/ready` returns 200 in-cluster (no `missingSecrets`)
- [ ] `platform-login-gate` job passed in the production deploy
- [ ] district/school/consumer roles rejected at login (role gate)
- [ ] MFA enforced at sign-in; high-risk ops prompt step-up
- [ ] Cloudflare Access logs show allow/deny events
- [ ] Application audit events emitting (stdout + audit-svc)
- [ ] `admin.aivolearning.com` and `district.aivolearning.com` return different `/api/health` markers
- [ ] No NodePort/LoadBalancer exposes the Service

## Configuration summary

| Item | Value |
|---|---|
| Namespace | `aivo-prod` |
| Deployment/Service | `web-platform-admin` |
| Image | `ghcr.io/artpromedia/aivo-web-platform-admin` |
| Port | 3000 |
| Health / readiness | `/api/health`, `/health` / `/api/ready` |
| Cloudflare Access | dashboard-managed application, team `aivolearning` (`aivolearning.cloudflareaccess.com`); `CF_ACCESS_ENFORCE: "true"` in production only |
| Staff sign-in | email + password + MFA via identity-svc `admin-login`; `PLATFORM_STAFF_SSO_REQUIRED: "false"` |
| ServiceAccount | `web-platform-admin` (token not auto-mounted) |
| ConfigMap/Secret | `web-platform-admin-config` / `web-platform-admin-secrets` |
| Ingress | `aivo-platform-admin-ingress` (CF-IP allowlisted) |
| NetworkPolicy | `web-platform-admin` |
