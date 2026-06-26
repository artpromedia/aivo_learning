# Runbook — Roll Back Platform Admin (`web-platform-admin`)

The control plane rolls back **independently** of the customer app
(`web-admin`). Rolling back one never affects the other — separate Deployments,
images, and release histories (§14, §19).

## Fast rollback (bad release of the platform app)

```sh
# Option A — undo to the previous ReplicaSet:
kubectl -n aivo-prod rollout undo deploy/web-platform-admin
kubectl -n aivo-prod rollout status deploy/web-platform-admin

# Option B — pin a known-good image tag:
kubectl -n aivo-prod set image deploy/web-platform-admin \
  platform-admin=ghcr.io/artpromedia/aivo-web-platform-admin:<known-good-tag>
kubectl -n aivo-prod rollout status deploy/web-platform-admin
```

Verify: `GET /api/health` returns `marker: platform-admin`; `/platform` loads
for an authorized operator. **Confirm `web-admin` is untouched:**
`kubectl -n aivo-prod rollout history deploy/web-admin` shows no new revision.

## Emergency lockout (suspected compromise / bad edge policy)

Disable the control plane at the edge without touching the customer app:

1. **Cloudflare Access** → set the application policy to **deny everyone** (flip
   `cloudflare_zero_trust_access_policy.deny_everyone_else` to precedence 1, or
   disable the allow policy) and `terraform apply`. Effective immediately.
2. Or scale the Deployment to zero: `kubectl -n aivo-prod scale deploy/web-platform-admin --replicas=0`.
3. Revoke active Access sessions: Cloudflare Zero Trust → Access → revoke
   users/sessions; remove members from the `AIVO Platform Admins` group.
4. Rotate `PLATFORM_SESSION_KEY` and the CF service token if compromise suspected.

## Routing rollback (revert the host split — last resort)

Only if the new host topology itself is broken. This re-points `admin.` at the
old combined service **temporarily**; it does **not** re-expose platform code in
`web-admin` (that code is deleted), so platform features will be unavailable
until the platform app is restored. Prefer fixing forward.

```sh
# Re-add an admin.aivolearning.com rule to the shared ingress pointing at web-admin
# ONLY as a temporary outage mitigation, then remove it once web-platform-admin is healthy.
kubectl -n aivo-prod edit ingress aivo-web-ingress   # add host rule (see git history of web-ingress.yaml)
```

## Rollback decision matrix

| Symptom | Action |
|---|---|
| App crash / 5xx after deploy | `rollout undo` (fast) |
| Bad UI/logic, image-specific | pin known-good tag |
| Edge policy too permissive | Cloudflare deny + revoke |
| Suspected credential/session compromise | deny + scale 0 + rotate keys |
| Host topology broken | routing rollback (temporary) + fix forward |

## Guarantees verified by tests/gates

- Independent rollback: separate Deployment/image/pipeline.
- No secret bleed: `web-platform-admin-secrets` ≠ enterprise secrets.
- Separation intact post-rollback: `pnpm admin:separation` still passes (platform
  code is not in `apps/web` regardless of which image is deployed).
