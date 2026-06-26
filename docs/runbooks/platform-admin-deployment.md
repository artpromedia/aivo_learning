# Runbook — Deploy Platform Admin (`web-platform-admin`)

Independent deployment of the internal control plane. Does **not** touch
`web-admin` (district.aivolearning.com).

## Prerequisites (one-time)

1. **Cloudflare Access** applied (`infra/cloudflare/`, see its README). Capture
   the Access application **AUD** from `terraform output platform_admin_access_aud`.
2. **Secrets** in `web-platform-admin-secrets` (namespace `aivo-prod`):
   - `CF_ACCESS_AUD` = the Access AUD output
   - `JWT_PUBLIC_KEY` = identity-svc token public key (RBAC + step-up verify)
   - `PLATFORM_SESSION_KEY` = session payload key
   - `SENTRY_DSN` = separate Sentry project for the control plane
   ```sh
   kubectl -n aivo-prod create secret generic web-platform-admin-secrets \
     --from-literal=CF_ACCESS_AUD="$AUD" \
     --from-literal=PLATFORM_SESSION_KEY="$(openssl rand -base64 32)" \
     --from-file=JWT_PUBLIC_KEY=public.pem \
     --from-literal=SENTRY_DSN="$DSN" \
     --dry-run=client -o yaml | kubectl apply -f -
   ```
3. **ingress-nginx namespace label** present for the NetworkPolicy:
   `kubectl label ns ingress-nginx kubernetes.io/metadata.name=ingress-nginx --overwrite`
4. **Authenticated Origin Pulls** enabled for `admin.aivolearning.com` (Cloudflare → SSL/TLS → Origin Server → Authenticated Origin Pulls; or via API). Verify the origin cert/secret matches `cloudflare-origin-tls`.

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

# Through the edge (authenticated browser): https://admin.aivolearning.com → Access → /platform
# Host-routing isolation:
curl -sS -o /dev/null -w '%{http_code}\n' https://admin.aivolearning.com/district   # 404
curl -sS -o /dev/null -w '%{http_code}\n' https://district.aivolearning.com/platform # 404
curl -sS https://admin.aivolearning.com/api/health   # marker: platform-admin
curl -sS https://district.aivolearning.com/api/health # different marker

# Origin-bypass (run from a NON-Cloudflare host against the origin IP):
curl -sS -H 'Host: admin.aivolearning.com' https://<origin-ip>/platform  # expect refused/403
```

## Post-deploy checklist

- [ ] `/platform` reachable only through Cloudflare Access for group members
- [ ] district/school/consumer roles rejected at login (role gate)
- [ ] MFA enforced; high-risk ops prompt step-up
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
| Health | `/api/health`, `/health` |
| ServiceAccount | `web-platform-admin` (token not auto-mounted) |
| ConfigMap/Secret | `web-platform-admin-config` / `web-platform-admin-secrets` |
| Ingress | `aivo-platform-admin-ingress` (CF-IP allowlisted) |
| NetworkPolicy | `web-platform-admin` |
