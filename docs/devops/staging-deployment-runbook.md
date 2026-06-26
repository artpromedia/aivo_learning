# Staging Deployment Runbook

> **Status (2026-06-26):** Implemented (`deploy-staging.yml` +
> `reusable-deploy.yml` + `infra/k8s/web/overlays/staging`) and statically
> validated. Live execution pending `STAGING_KUBE_CONFIG` + the `aivo-staging`
> namespace.

## What it does

`Deploy — Staging` is the real release gate before production:

1. **Resolve** the immutable digest of `ghcr.io/.../aivo-web-learner:sha-<commit>`
   and `...-help-center:sha-<commit>` (whichever the build published).
2. **Deploy** via `reusable-deploy.yml`: pins the digest into
   `infra/k8s/web/overlays/staging` (`namespace: aivo-staging`), `kubectl apply
   --server-side`, then `kubectl rollout status` — the readiness probe on
   `/api/health` is the health gate. A timeout fails the job.
3. **Certify**: only after the rollout is healthy, stamp a
   `staging-certified-<commit>` marker tag on the exact digest. This is the token
   production checks.

## Triggers

- **Automatic:** `workflow_run` after `Web image (GHCR)` / `Help Center image
  (GHCR)` complete **successfully** on `main` (it fails closed on a failed build).
- **Manual:** `workflow_dispatch` with an optional `git_sha`.

## Staging is isolated by construction

- Separate **namespace** (`aivo-staging`) and separate kubeconfig secret.
- Separate config (`NODE_ENV=staging`, `LOG_LEVEL=debug`) via the overlay's
  `web-env` ConfigMap.
- Lower replica counts (1 each).
- It does **not** share the production kubeconfig, namespace, or `web-env`.

> When backend services join CD, give staging its own DB / Redis / event-bus /
> object-storage prefix and non-production third-party keys per the audit's
> isolation checklist. The frontends here hold no production data path.

## Verifying a staging run

- Rollout status green for both deployments.
- `docker buildx imagetools inspect ghcr.io/.../aivo-web-learner:staging-certified-<commit>`
  resolves to the same digest as `:sha-<commit>`.
- (Once hosts exist) synthetic check of the staging host serves the correct app.
