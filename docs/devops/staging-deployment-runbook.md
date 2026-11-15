# Staging Deployment Runbook

> Operator procedure for deploying a commit to **`aivo-staging`** and producing
> the `staging-certified-<sha>` markers that production promotion depends on.
> Workflows: `build-artifacts.yml` (target) → `deploy-staging.yml` →
> `reusable-deploy.yml` → `migrations.yml` (target) → smoke + host-routing gate →
> `certify`. Namespace `aivo-staging`; registry `ghcr.io/artpromedia`.

## Preconditions

- Commit `<sha>` is merged to `main` and `CI / verify` is green.
- `build-artifacts.yml` has completed for `<sha>`: all required images exist as
  `ghcr.io/artpromedia/aivo-*:sha-<sha>` with `@sha256` digests, and the run
  published `release-manifest.json` (schemaVersion 1). Trivy CRITICAL + cosign
  passed (build fails closed otherwise).
- Secrets present: `STAGING_KUBE_CONFIG`, `STAGING_DATABASE_URL`, staging
  `ANTHROPIC_API_KEY` (see `environment-secret-matrix.md`).
- Namespace exists: `kubectl get ns aivo-staging`.

## Procedure

1. **Confirm the build + manifest for the commit.**
   ```bash
   gh run list --workflow build-artifacts.yml --branch main --limit 5
   gh run download <build-run-id> -n release-manifest -D ./_rel
   node -e 'const m=require("./_rel/release-manifest.json");console.log(m.commit,Object.keys(m.images).length+" images")'
   ```
   Expect `commit == <sha>` and 33 images (mobile is not in `images`).

2. **Trigger staging deploy** (auto-runs after the build via `workflow_run`; to run
   manually):
   ```bash
   gh workflow run deploy-staging.yml -f git_sha=<sha>
   gh run watch $(gh run list --workflow deploy-staging.yml --limit 1 --json databaseId -q '.[0].databaseId')
   ```
   `deploy-staging.yml` jobs: `resolve` (read manifest, resolve immutable digests)
   → `deploy` (calls `reusable-deploy.yml`) → `certify`.

3. **Web apps deploy (kustomize).** `reusable-deploy.yml` pins each web digest into
   `infra/k8s/web/overlays/staging` (`kustomize edit set image aivo/web-learner=<repo>@<digest>`)
   and applies server-side. It rejects any ref not pinned by `@sha256:`. The health
   gate is `kubectl rollout status` on the `/api/health` readiness probe; a timeout
   fails the job.

4. **Services deploy (helm, target).** For each of the 30 services the matrix runs
   the equivalent of:
   ```bash
   helm upgrade --install identity-svc infra/helm/aivo-service \
     -n aivo-staging --atomic --timeout 5m \
     --set serviceName=identity-svc \
     --set image.repository=ghcr.io/artpromedia/aivo-identity-svc \
     --set image.digest=<sha256-from-manifest>
   ```
   `--atomic` auto-rolls-back the release if it does not become healthy. The chart
   probes `/health` (liveness/readiness/startup).

5. **Staging migrations** (`migrations.yml`, before/with rollout): advisory lock →
   backup verify → `status`/`validate`/`dry-run` → forward-only `migrate` → drift
   check → audit. Order: **identity-svc first**, then dependents. Never `db:push`.
   Migration `0412_tutor_addon_grace_provision` prints how many tutor add-ons
   (and tenants) in lapsed or end-less grace it gave seven days from the
   migrate time; see the production runbook, step 5, for the read-only count
   and who to tell. Staging has run the grace-ending code and the daily expiry
   job before 0412 reached it, so add-ons whose grace lapsed there are already
   `expired` (0412 never revives them) and staging's count is not a forecast
   of production's: use the read-only count against production for that.

6. **Smoke + host-routing gate.** Must pass before `certify` runs (see below).

7. **Certification.** On green, the `certify` job stamps
   `staging-certified-<sha>` on the exact deployed digests
   (`docker buildx imagetools create` — digest-preserving). This marker is what
   `deploy-production.yml` verifies. `certify` also needs **`verify-candidate-ci`**
   (P01): the exact SHA's CI — including the P07 real-Postgres family/IEP
   certification attestation — must be green (`verify-candidate-evidence.mjs`,
   phase `staging-certification`, artifact
   `candidate-evidence-staging-certification`). It runs in parallel with the
   deploy and re-observes pending CI for up to 60 minutes; CI never waits on
   staging, so this cannot deadlock. Staging still deploys when CI is red (to
   diagnose), but no marker is minted. After a CI re-run turns green, re-run
   this workflow's failed jobs to mint it.

## Staging isolation

- Separate namespace `aivo-staging` and separate kubeconfig `STAGING_KUBE_CONFIG`.
- Separate DB (`STAGING_DATABASE_URL`), low-quota `ANTHROPIC_API_KEY`, sandbox
  third-party tokens. It never shares production secrets (see secret matrix Rule 3).
- Lower replica counts via the staging overlay/values.

## Verification

```bash
export KUBECONFIG=~/.kube/aivo-staging
kubectl -n aivo-staging get deploy
kubectl -n aivo-staging rollout status deploy/web-learner --timeout=300s
kubectl -n aivo-staging rollout status deploy/web-help-center --timeout=300s
# services with no ready pods (should be empty):
kubectl -n aivo-staging get pods -l app.kubernetes.io/part-of=aivo --field-selector=status.phase!=Running
# service health:
kubectl -n aivo-staging exec deploy/identity-svc -- wget -qO- localhost:3000/health
# host-routing gate: every hostRouting host has a ready backend AND no
# hostRoutingGaps host is live (architecture §6).
docker buildx imagetools inspect ghcr.io/artpromedia/aivo-web-learner:staging-certified-<sha>
```

## Abort criteria

- Any `rollout status` times out, or `helm --atomic` reports failure.
- Migration `validate`/`dry-run` fails, drift detected, or backup verify fails.
- Smoke or host-routing gate fails (a `hostRoutingGaps` host is serving, or a
  `hostRouting` host has no ready endpoints).
- If any deploy/migration/smoke job fails, `certify` does **not** run — no marker
  is produced, so production promotion is impossible. Fix forward and redeploy.
- If `verify-candidate-ci` HOLDs (CI red, cancelled, skipped-required, missing
  the P07 attestation, or still pending after 60 minutes), no marker is minted.

## Evidence capture

- `gh run view <deploy-run-id> --log` and the run Summary (rendered images,
  deployed digests).
- The exact `release-manifest.json` used.
- The `staging-certified-<sha>` marker digests.
- Migration audit output from `migrations.yml`.
