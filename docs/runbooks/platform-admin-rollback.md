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

## Emergency lockout (suspected compromise / bad sign-in policy)

Okta workforce SSO is the only sign-in gate; there is no Cloudflare Access
policy to flip (removed on 2026-12-12 by owner decision). Disable the control
plane without touching the customer app:

1. Scale the Deployment to zero: `kubectl -n aivo-prod scale deploy/web-platform-admin --replicas=0`.
   Effective immediately.
2. In Okta, deactivate the Platform Admin app or remove the affected users from
   its assignment, so no new sign-in succeeds.
3. Deactivate the affected staff principal or assignment in identity-svc;
   each request on an existing session is re-checked there, so access ends on
   the next request.
4. Rotate `COOKIE_SECRET` (seals the platform session cookie) and
   `PLATFORM_SESSION_KEY` if compromise is suspected.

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
| Sign-in policy too permissive | scale 0 + fix the Okta app assignment |
| Suspected credential/session compromise | Okta deactivate + scale 0 + rotate keys |
| Host topology broken | routing rollback (temporary) + fix forward |

## Guarantees verified by tests/gates

- Independent rollback: separate Deployment/image/pipeline.
- No secret bleed: `web-platform-admin-secrets` ≠ enterprise secrets.
- Separation intact post-rollback: `pnpm admin:separation` still passes (platform
  code is not in `apps/web` regardless of which image is deployed).
