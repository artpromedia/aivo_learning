# Production Deployment Runbook

> Operator procedure for promoting a **staging-certified** commit to
> **`aivo-prod`**. Production runs the **identical digests** staging certified —
> there is **no rebuild**. Workflows: `deploy-production.yml` → `verify-promotion`
> → `production` Environment approval → backup/migration readiness → `migrations.yml`
> (target) → `deploy` (`reusable-deploy.yml` + helm) → production smoke + host-routing
> → `release-metadata`. Namespace `aivo-prod`; registry `ghcr.io/artpromedia`.

## Preconditions

- The staging runbook completed for `<sha>`: `staging-certified-<sha>` markers
  exist and resolve to the same digests as `sha-<sha>` for every built image.
- Production Environment configured: required reviewer(s), deployment branch rule
  `main`. Environment secrets present: `PRODUCTION_KUBE_CONFIG`,
  `PRODUCTION_DATABASE_URL`, production `ANTHROPIC_API_KEY` (see secret matrix).
- A verified, recent production database backup is available (see step 3).
- Namespace exists: `kubectl get ns aivo-prod`. On-call is aware; change window open.

## Procedure

1. **Confirm staging certification.**
   ```bash
   docker buildx imagetools inspect ghcr.io/artpromedia/aivo-web-learner:sha-<sha> --format '{{json .Manifest.Digest}}'
   docker buildx imagetools inspect ghcr.io/artpromedia/aivo-web-learner:staging-certified-<sha> --format '{{json .Manifest.Digest}}'
   ```
   The two digests MUST match. `verify-promotion` enforces this for every image
   and **fails closed** on any missing marker or digest mismatch.

2. **Trigger production deploy.**
   ```bash
   gh workflow run deploy-production.yml -f git_sha=<sha>
   ```
   Jobs: `verify-promotion` → `deploy` (Environment-gated) → `release-metadata`.

3. **Backup verification (before any migration or deploy).**
   ```bash
   # confirm a fresh, restorable backup exists
   kubectl -n aivo-prod get cronjob,job | grep -i backup
   infra/backup/verify-restore.sh   # restore into a scratch/non-prod namespace and assert success
   ```
   Do not proceed if the backup is stale or restore-verify fails.

4. **Approve the `production` Environment gate.** GitHub pauses the `deploy` job
   for the required reviewer. Review the run Summary (commit, digests) and approve.
   No cluster change happens before this approval.

5. **Production migration readiness + run** (`migrations.yml`): advisory lock →
   `status` → `validate` → `dry-run` → backup-verify confirmed → forward-only
   `migrate`. **`db:push --force` is forbidden in production.** Use
   expand-and-contract for breaking changes so the currently-running pods stay
   compatible. **Order:** `identity-svc` first, then services that depend on it,
   then web. Migrations complete (or are confirmed no-op) before pods roll.

6. **Deploy the SAME digests.**
   - Web apps: `reusable-deploy.yml` pins the certified digests into
     `infra/k8s/web/overlays/production`, applies server-side, and gates on
     `rollout status` (fail closed). `web-platform-admin` deploys via the
     `infra/k8s/overlays/hetzner` overlay.
   - Services: `helm upgrade --install <svc> infra/helm/aivo-service -n aivo-prod
     --atomic --timeout 5m --set image.digest=<certified-digest>` per component.
   - No image is built here.

7. **Production smoke — NON-DESTRUCTIVE ONLY.** Read-only assertions, no writes,
   no test tenants, no destructive fixtures:
   - `GET /api/health` 200 on `web-learner`, `web-help-center`, `web-platform-admin`.
   - `GET /health` 200 on every service Deployment (read-only probe).
   - Host-routing gate: each `hostRouting` host (`app`/`help`/`admin`.aivolearning.com)
     resolves to a ready backend; **no `hostRoutingGaps` host is live** (architecture §6).
   - `admin.aivolearning.com` enforces Cloudflare Access (expect 403 without an
     authorized session) and is not cached.
   - Identity read path (e.g. token introspection / public JWKS) returns 200.
   - No POST/PUT/DELETE against real data in smoke.

8. **Release evidence.** `release-metadata` records a GitHub Deployment for
   environment `production` and writes the release Summary (commit + per-image
   digests).

## Verification

```bash
export KUBECONFIG=~/.kube/aivo-prod
kubectl -n aivo-prod get deploy -o wide
kubectl -n aivo-prod rollout status deploy/web-learner --timeout=300s
kubectl -n aivo-prod rollout status deploy/web-help-center --timeout=300s
helm -n aivo-prod history identity-svc | tail -3
gh api repos/:owner/:repo/deployments --jq '.[0] | {sha,environment,created_at}'
```

## Abort criteria

- `verify-promotion` fails (missing marker / digest mismatch) — STOP, fix staging.
- Backup verify fails or backup is stale — STOP.
- Migration `validate`/`dry-run` fails or drift detected — STOP, do not deploy.
- Any `rollout status` times out or `helm --atomic` fails (the affected service
  auto-rolls-back; assess whether to roll back the whole release).
- Production smoke or host-routing gate fails → go to `rollback-runbook.md`.

## Evidence capture

- `verify-promotion` digests; approval reviewer + timestamp.
- Migration audit log; backup-restore-verify result.
- `gh run view <prod-run-id> --log`; the GitHub Deployment record.
- Deployed digests per component (release Summary).
