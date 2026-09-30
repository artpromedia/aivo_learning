# Production Deployment Runbook

> Operator procedure for promoting a **staging-certified** commit to
> **`aivo-prod`**. Production runs the **identical digests** staging certified —
> there is **no rebuild**. Workflows: `deploy-production.yml` → `verify-promotion`
> → **`verify-candidate-evidence` (P01 pre-mutation verdict)** → `promotion-ready`
> → `production` Environment approval → backup/migration readiness → `migrations.yml`
> (target) → `deploy` (`reusable-deploy.yml` + helm) → production smoke + host-routing
> → **`verify-post-rollout-evidence` (P01 post-rollout verdict)** → `release-metadata`.
> Namespace `aivo-prod`; registry `ghcr.io/artpromedia`. The verdicts, their reason
> codes, scope rules and the exact verification commands are in
> [`candidate-evidence-verdict.md`](./candidate-evidence-verdict.md).

## Preconditions

- The staging runbook completed for `<sha>`: `staging-certified-<sha>` markers
  exist and resolve to the same digests as `sha-<sha>` for every built image.
  (The marker now also requires green CI — incl. the P07 real-Postgres
  family/IEP certification — for `<sha>`: Deploy — Staging `verify-candidate-ci`.)
- Every run the candidate-evidence policy requires is **completed and green for
  `<sha>`** and at most 168 h old: CI, Security, gitleaks, sbom-sign, API/UI E2E,
  real-infra E2E, Build & Publish, Deploy — Staging; for full scope also the full
  Mobile E2E lane, Mobile Release (production track) and model-runtime-qualification.
  Mobile Release submits to the stores only when `<sha>`'s native runtime
  fingerprints changed; otherwise it records carry-forward evidence for the
  current store binaries (auto-dispatched after the exact-release Mobile E2E
  lane; see "Store release: native-fingerprint carry-forward" in
  `candidate-evidence-verdict.md`).
  Branch protection is policy, not this commit's result — check the runs.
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
   Jobs: `verify-promotion` → `verify-candidate-evidence` → `promotion-ready` →
   `publish-scorecard-secret` (Environment-gated; re-checks the verdict after
   approval) → `deploy` → `deploy-backend` → `verify-post-rollout-evidence` →
   `release-metadata`.
   Read the `verify-candidate-evidence` summary (artifact
   `candidate-evidence-pre-mutation`) **before approving**: a HOLD names every
   missing/red/stale/mismatched piece of evidence and nothing has been mutated.

3. **Backup verification (before any migration or deploy).**
   ```bash
   # confirm a fresh, restorable backup exists
   kubectl -n aivo-prod get cronjob,job | grep -i backup
   infra/backup/verify-restore.sh   # restore into a scratch/non-prod namespace and assert success
   ```
   Do not proceed if the backup is stale or restore-verify fails.

4. **Approve the `production` Environment gate.** GitHub pauses
   `publish-scorecard-secret` — the first production mutation job — for the
   required reviewer. Review the run Summary (commit, digests) and approve.
   No cluster change happens before this approval. **After** the approval and
   before any `kubectl`, that job re-checks this run's pre-mutation verdict
   (same run, same SHA, `PHASE_PASS`, generated at most `maxVerdictAgeHours` —
   4 h — earlier; policy `phases.pre-mutation`). If the approval came later than
   that, nothing is mutated: use **Re-run all jobs** (a "re-run failed jobs"
   keeps the old verdict and fails again) so the evidence is re-evaluated.
   The frontend `deploy`, `deploy-backend` and `smoke-backend` then ask for
   their own approvals in turn (`deploy` now waits for that re-check); approve
   them promptly — their reusable workflows do not yet re-check the verdict
   inside the job (follow-up).

5. **Production migration readiness + run** (`migrations.yml`): advisory lock →
   `status` → `validate` → `dry-run` → backup-verify confirmed → forward-only
   `migrate`. **`db:push --force` is forbidden in production.** Use
   expand-and-contract for breaking changes so the currently-running pods stay
   compatible. **Order:** `identity-svc` first, then services that depend on it,
   then web. Migrations complete (or are confirmed no-op) before pods roll.
   **P01 gate:** `migrate` (and `backfill-journal*`) in production runs only
   after `verify-migration-evidence` passed the `production-migration` verdict
   for the EXACT commit being applied (the dispatched ref's `github.sha`: its
   CI incl. migration cycle + P07 DB certification, Security, supply chain,
   build and staging deployment). Read-only `status`/`validate`/`dry-run` run
   ungated (`inspect-production`). Keep artifact
   `candidate-evidence-production-migration` — it records which commit's
   migrations production received.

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

8. **Post-rollout verdict.** `verify-post-rollout-evidence` re-checks all
   evidence, this run's rollout/smoke/identity jobs, the deploy report (a HELD
   component is not installed) and — model scope — a production model-readiness
   audit dispatched after the rollout. Only `ROLLOUT_VERIFIED` (full scope) or
   `ROLLOUT_VERIFIED_PARTIAL` (justified emergency-partial) lets the run
   continue — a verified rollout, never a production GO.

9. **Release evidence.** `release-metadata` records a GitHub Deployment for
   environment `production` (payload: decision, scope, verdict sha256, and
   `productionGo` naming the P11 certificate as the GO authority) and writes
   the rollout Summary (commit + per-image digests). The production GO
   decision is the outcome of `production-certificate.yml` (triggered by this
   run's completion; artifact `production-certificate-<sha>`,
   `docs/release/production-certificate-runbook.md`) — the only artifact that
   can claim one. Verify it independently
   (run-identity provenance — reads the verdict the run published, via the API):
   `GITHUB_TOKEN=$(gh auth token) node scripts/ci/verify-candidate-evidence.mjs verify --run <prod-run-id> --expect-sha <sha> --expect-phase post-rollout --expect-decision ROLLOUT_VERIFIED,ROLLOUT_VERIFIED_PARTIAL`
   (or `--verdict post-rollout-verdict.json --require-signature` with
   `CANDIDATE_EVIDENCE_HMAC_KEY` — which proves only that a holder of the key
   sealed it, not which run produced it). A downloaded verdict without either is
   only self-consistent, never proof — `verify` refuses it as a decision. It
   also refuses a verdict evaluated under a policy other than the committed one
   (after a policy change, pass the policy of the verdict's
   `evaluator.workflowSha` with `--policy`).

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
- `verify-candidate-evidence` HOLDs — STOP; the reason codes name the evidence to
  produce (never re-dispatch hoping for a different answer on unchanged evidence).
- `verify-post-rollout-evidence` HOLDs — the installation happened but the rollout
  is NOT verified and is not recorded; produce the missing evidence and re-run the job
  **within 72 h of the rollout and before any other production mutation**
  (promotion, production rollback or migration — `production-quiescence`), or
  roll back (`rollback-runbook.md`) / promote again.
- Backup verify fails or backup is stale — STOP.
- Migration `validate`/`dry-run` fails or drift detected — STOP, do not deploy.
- Any `rollout status` times out or `helm --atomic` fails (the affected service
  auto-rolls-back; assess whether to roll back the whole release).
- Production smoke or host-routing gate fails → go to `rollback-runbook.md`.

## Evidence capture

- `verify-promotion` digests; approval reviewer + timestamp.
- `candidate-evidence-pre-mutation` and `candidate-evidence-post-rollout` artifacts
  (sealed verdicts + observed snapshots).
- Migration audit log; backup-restore-verify result.
- `gh run view <prod-run-id> --log`; the GitHub Deployment record.
- Deployed digests per component (release Summary).
