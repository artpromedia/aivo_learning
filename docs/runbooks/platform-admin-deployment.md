# Runbook — Deploy Platform Admin (`web-platform-admin`)

Independent deployment of the internal control plane. Does **not** touch
`web-admin` (district.aivolearning.com).

## Prerequisites (one-time)

Sign-in is Okta workforce SSO, the only sign-in gate. Cloudflare Access is not
used (removed on 2026-12-12 by owner decision); Cloudflare only proxies the host
and applies the cache-bypass rule.

1. **Cloudflare cache rule** applied via the wrapper (operator-run, needs
   Cloudflare credentials):
   ```sh
   export CLOUDFLARE_API_TOKEN=... TF_VAR_cloudflare_account_id=... \
          TF_VAR_cloudflare_zone_id=...
   infra/cloudflare/apply.sh plan    # review: nothing existing should be recreated
   infra/cloudflare/apply.sh apply   # prints the AOP reminder
   ```
   The first apply after the Access removal destroys any retired
   `cloudflare_zero_trust_access_*` resources still in state; that is expected.
   Then enable **Authenticated Origin Pulls** for `admin.aivolearning.com`
   (Cloudflare → SSL/TLS → Origin Server) as the wrapper instructs.
2. **Okta workforce SSO settings** in `web-platform-admin-config`:
   `PLATFORM_SSO_ISSUER`, `PLATFORM_SSO_CLIENT_ID`, `PLATFORM_SSO_AUTHORIZE_URL`,
   `PLATFORM_SSO_TOKEN_URL`, `PLATFORM_SSO_JWKS_URL` and
   `WORKFORCE_PHISHING_RESISTANT_ACR`. The production overlay does not carry
   them yet. While any is missing, `/api/ready` stays not-ready (the base sets
   `AIVO_AUTH_ENTRY_V2=true`) and the pod never receives traffic.
3. **Secrets** in `web-platform-admin-secrets` (namespace `aivo-prod`):
   - `JWT_PUBLIC_KEY` = identity-svc token public key (RBAC + step-up verify)
   - `PLATFORM_SESSION_KEY` = session payload key
   - `SENTRY_DSN` = separate Sentry project for the control plane
   ```sh
   kubectl -n aivo-prod create secret generic web-platform-admin-secrets \
     --from-literal=PLATFORM_SESSION_KEY="$(openssl rand -base64 32)" \
     --from-file=JWT_PUBLIC_KEY=public.pem \
     --from-literal=SENTRY_DSN="$DSN" \
     --dry-run=client -o yaml | kubectl apply -f -
   ```
4. **ingress-nginx namespace label** present for the NetworkPolicy:
   `kubectl label ns ingress-nginx kubernetes.io/metadata.name=ingress-nginx --overwrite`
5. **Authenticated Origin Pulls** enabled for `admin.aivolearning.com` (Cloudflare → SSL/TLS → Origin Server → Authenticated Origin Pulls; or via API). Verify the origin cert/secret matches `cloudflare-origin-tls`.

## Build & publish image

CI: pushing to `main` (or a `v*` tag) touching `apps/platform-admin/**` or
`packages/**` runs `.github/workflows/platform-admin-image.yml` →
`ghcr.io/artpromedia/aivo-web-platform-admin:<tag>`.

Manual:
```sh
docker build -f apps/platform-admin/Dockerfile -t ghcr.io/artpromedia/aivo-web-platform-admin:$(git rev-parse --short HEAD) .
docker push ghcr.io/artpromedia/aivo-web-platform-admin:<tag>
```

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

# Through the edge (browser): https://admin.aivolearning.com → /login → Okta SSO → /platform

# Automated host-routing + origin-bypass checks (§4/§6/§19) — one script:
PLATFORM_HOST=admin.aivolearning.com \
DISTRICT_HOST=district.aivolearning.com \
ORIGIN_IP=<origin-ip> \
scripts/verify-platform-origin-protection.sh
# Asserts: different deployment markers, /platform→404 on district, /district→404
# on platform, forged-Host refused, direct-origin refused.
```

## Post-deploy checklist

- [ ] `/platform` reachable only after Okta workforce SSO sign-in (phishing-resistant ACR)
- [ ] district/school/consumer roles rejected at login (role gate)
- [ ] MFA enforced; high-risk ops prompt step-up
- [ ] Okta sign-in events visible for platform staff sign-ins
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
| Health | `/api/health`, `/health` |
| ServiceAccount | `web-platform-admin` (token not auto-mounted) |
| ConfigMap/Secret | `web-platform-admin-config` / `web-platform-admin-secrets` |
| Ingress | `aivo-platform-admin-ingress` (CF-IP allowlisted) |
| NetworkPolicy | `web-platform-admin` |
