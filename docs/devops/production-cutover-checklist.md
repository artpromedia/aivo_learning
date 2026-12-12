# Production cutover checklist

The first production deploy is genuinely riskier than a normal rollout, for one
reason: **staging being green does not validate production.** Staging runs
`NODE_ENV=staging`, which keeps every production fail-fast guard dormant.
Production turns them all on at once. If a required secret is missing, the pod
does not misbehave — it refuses to start.

Work top to bottom. Every step is idempotent. Do not skip step 5.

---

## 0. Prerequisite: staging must be green

`Deploy — Staging` must have succeeded for the commit you intend to promote —
`deploy`, `certify`, `deploy-backend`, and `smoke-backend` all passing. Production
refuses any digest that staging has not stamped `staging-certified-<sha>`.

---

## 1. Create the `production` GitHub Environment  *(you — GitHub UI)*

It does not exist yet, so `deploy-production.yml` cannot authenticate.

- Settings → Environments → **New environment** → `production`
- Add **Required reviewers** (at least one human). This is the last human gate
  before a deploy touches learner data.
- Add the environment secret **`PRODUCTION_KUBE_CONFIG`** = base64 of the prod
  kubeconfig:
  ```bash
  base64 -w0 ~/.kube/prod-config
  ```

Verify: `gh secret list --env production` lists `PRODUCTION_KUBE_CONFIG`.

---

## 2. Provision the NATS broker  *(you — one command per namespace)*

Five services (`comms`, `family`, `learning`, `recommendation`, `tutor`) call
`assertRealtimeBusReady()` at boot. Under `NODE_ENV=production` the realtime bus
**refuses** to fall back to a pod-local emitter and throws, because a silent
fallback loses every cross-service event while health probes stay green.

**Without this, those five pods crash-loop.**

```bash
kubectl apply -k infra/k8s/base/nats -n aivo-prod
kubectl -n aivo-prod rollout status deploy/nats
```

Also apply it to staging so staging actually exercises the real path:

```bash
kubectl apply -k infra/k8s/base/nats -n aivo-staging
kubectl -n aivo-staging rollout status deploy/nats
```

`NATS_URL` is injected by the chart (`infra/helm/aivo-service/values-<env>.yaml`),
not by a Secret — an in-cluster URL is not a secret.

> If the cluster cannot pull `nats:2.10-alpine` from Docker Hub, mirror it to
> `ghcr.io/artpromedia/nats` and update the image in `infra/k8s/base/nats/nats.yaml`.

---

## 3. Provision the boot-blocking secrets  *(you — one command)*

```bash
bash scripts/ops/provision-prod-secrets.sh production
```

It generates and merges the self-generatable secrets into `aivo-common-env`
(JWT RS256 keypair, `AUTH_SECRET`, `COOKIE_SECRET`, `INTERNAL_SERVICE_TOKEN`/`_KEY`,
`INTERNAL_AI_TOKEN`, `LTI_SESSION_SECRET`, `MFA_ENCRYPTION_KEY`,
`SURFACE_COOKIE_SECRET`, `SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY`).

It is **rotation-safe**: a key is written only if it is absent or still a known
dev placeholder. An existing real value is never overwritten — rotating
`JWT_PRIVATE_KEY` or `COOKIE_SECRET` would invalidate every live session. It
prints secret *names* and a status token only; no value is ever echoed. It does
not restart anything.

It then lists what it **cannot** mint. You must supply these into
`aivo-common-env` yourself:

| Secret | Consequence if missing |
|---|---|
| One of `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` / `OPENAI_API_KEY` | ai-svc will not boot |
| `POSTMARK_API_TOKEN` | comms-svc will not boot |
| `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGINS` | identity-svc will not boot |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, price IDs | checkout fails at first use |
| `REDIS_URL` | durability degrades to in-memory |
| `EVIDENCE_S3_BUCKET` | SOC2 evidence cron fails at first run |
| `TWILIO_*` | only if `SMS_PROVIDER=twilio` |

platform-admin reads a **separate** secret, `web-platform-admin-secrets`
(`PLATFORM_SESSION_KEY`, `COOKIE_SECRET`, `JWT_PUBLIC_KEY`, `JWT_PRIVATE_KEY`,
`INTERNAL_SERVICE_KEY`). Its Okta workforce SSO settings
(`PLATFORM_SSO_ISSUER`, `PLATFORM_SSO_CLIENT_ID`, `PLATFORM_SSO_AUTHORIZE_URL`,
`PLATFORM_SSO_TOKEN_URL`, `PLATFORM_SSO_JWKS_URL`,
`WORKFORCE_PHISHING_RESISTANT_ACR`) are non-secret ConfigMap values in the
production overlay and must be added before cutover; until then platform-admin
`/api/ready` stays not-ready. `PLATFORM_SSO_CLIENT_SECRET`, if the Okta client
uses one, is a Secret key in `web-platform-admin-secrets`, never a ConfigMap
value.

---

## 4. Provision the web database  *(you — one command)*

The web BFF owns its own schema and migration journal. Pointing it at the platform
services' database makes the two migrators collide (`relation "learners" already
exists`) and `/api/health` 503s forever.

```bash
bash scripts/ops/provision-web-db.sh production
```

The production deploy also runs this automatically if `aivo-web-env` is absent.

---

## 5. Run the fail-closed preflight — **do not skip**  *(you)*

```bash
bash scripts/ops/provision-prod-secrets.sh production --check
```

It must print `PREFLIGHT: PASS`. It fails closed if any boot-blocking secret is
missing or still a placeholder, or if the NATS broker is absent. This is the check
that turns "the deploy crash-looped and I had to read pod logs" into "the deploy
never started."

---

## 6. Deploy

Run **Deploy — Production** (`workflow_dispatch`) with the `git_sha` you certified
in staging. It will:

1. `verify-promotion` — refuse any digest without a matching `staging-certified-<sha>`.
2. Wait for your environment reviewer approval.
3. Deploy web-learner, help-center, **and platform-admin** (each rollout fail-closed).
4. Deploy the ~30 backend services by digest via helm.
5. Smoke: in-cluster health for every component, then host routing (**blocking in
   production**).

---

### Missing backup restore receipt

If `verify-restore-drill` cannot find `aivo-system/backup-restore-receipt`,
use [Backup Restore Drill — Production](../../.github/workflows/backup-restore-drill.yml)
from `main`. It uses the existing `PRODUCTION_KUBE_CONFIG` secret and the
`production` Environment approval, so operators do not need local cluster
credentials:

```bash
gh workflow run backup-restore-drill.yml --ref main -f mode=check
# After checking prerequisites and confirming no other drill is running:
gh workflow run backup-restore-drill.yml --ref main -f mode=run
```

`check` reports resource names/status without printing secret values or receipt
contents. A missing receipt is reported, not certified. Missing prerequisites
or denied access fail explicitly. This workflow does not bootstrap a missing
CronJob: deploy `backup-dr` from a verified release manifest using the existing
[renderer](../../scripts/deploy/render-backup-dr-cronjob.mjs) and
[support objects](../../infra/backup/restore-verify-support.yaml), and provision
the backup credentials, receipt signing key and restore sentinel described in
the [CronJob template](../../infra/backup/restore-verify-cronjob.yaml). Do not apply
that unrendered template or manufacture a receipt ConfigMap.

For a missing installation, use the
[Backup Restore Bootstrap workflow](../../.github/workflows/backup-restore-bootstrap.yml)
instead of waiving the application deployment's restore gate. It installs only
the restore infrastructure, not the application. Before dispatch, the backup
operator must provision `secret/backup-dr-secrets` in `aivo-system` and these
GitHub **production Environment secrets**:

- `BACKUP_DR_RECEIPT_HMAC_KEY`: an operator-generated 32-byte lowercase hex key.
  Store it securely; bootstrap copies it into the missing cluster signing Secret.
  If the cluster signing Secret already exists, the values must match exactly.
- `BACKUP_DR_RESTORE_SENTINEL`: one or more `table:column:value` entries separated
  by semicolons, identifying real, stable rows known to exist in the production
  backup. Use operator-selected non-sensitive identifiers, never invented test
  rows. Bootstrap validates syntax, not row existence; only the drill proves that.

Do not place these values in workflow dispatch inputs, source control, or logs.
Select the original release SHA and its successful **Build & Publish Artifacts**
run on `main` (not the PR check run):

```bash
gh workflow run backup-restore-bootstrap.yml --ref main \
  -f mode=plan -f release_sha=<certified-sha> -f build_run_id=<successful-build-run-id>
# Review the plan, then explicitly install:
gh workflow run backup-restore-bootstrap.yml --ref main \
  -f mode=apply -f release_sha=<same-sha> -f build_run_id=<same-build-run-id>
```

Both modes require production Environment approval and share the production
deployment lock. `plan` makes no cluster changes. `apply` verifies build/artifact
provenance and the release manifest, checks all inputs before mutation, preserves
matching existing key/sentinel values, and creates the missing CronJob using the
manifest's exact backup-image digest. It refuses an existing CronJob, an existing
receipt, an unfinished drill, or mismatched secrets/configuration. Partial installs
retain their resources; retry with the same inputs only while the CronJob is absent.
Once it exists, use the drill workflow rather than bootstrap again.

Bootstrap success means resource installation/readback, **not** PVC readiness,
backup readability, successful recovery, or a production release. The installed
CronJob retains its daily 04:00 UTC schedule; it may start automatically then.
After bootstrap, run the drill workflow's `check`, then `run` when no drill is
active. Do not retry application production until the signed receipt verifies.

`run` starts the installed CronJob as a uniquely named Job, without changing its
restore parameters. It refuses unfinished restore jobs and unpinned/unbounded
templates. Schedule manual runs away from the daily 04:00 UTC drill: the workflow
lock serializes promotions and manual runs, not the Kubernetes scheduler.
The restore uses isolated scratch storage, not the source database. Failed jobs
remain available for trusted operator inspection; raw pod logs and receipts
are not uploaded to GitHub artifacts. A cancelled workflow does not delete its
Job; the installed Job deadline still applies.

The GitHub secret `BACKUP_DR_RECEIPT_HMAC_KEY` must match the installed
`backup-dr-receipt-signing` key. Success requires a newly generated, signed,
fresh receipt with the production database/table contract and recovery-lag
bounds. Only then retry the original production candidate; prefer **Re-run all
jobs** on the production workflow to refresh its four-hour pre-mutation verdict.
This does not rebuild the application or rerun every upstream pipeline. The
deployment still independently verifies the receipt and every other promotion gate.

## 7. Abort criteria

Stop and roll back if any of these appear:

- Any pod in `CrashLoopBackOff` — almost certainly a missing secret from step 3.
  Check which: `kubectl -n aivo-prod logs deploy/<svc> --previous | head -30`.
- `ImagePullBackOff` on platform-admin → the `ghcr-canary` pull secret is missing
  in `aivo-prod`.
- Rollout timeout → the deploy prints pod events, container logs, and the
  `/api/health` body automatically. Read those before retrying.

Rollback: `.github/workflows/rollback.yml`, or
`bash scripts/rollback/rollback-from-manifest.sh`.

---

## Known accepted risks (decide deliberately, before real learner data)

These are **not** bugs and nothing above fixes them. They are the audit's standing
infrastructure findings:

- **No database HA.** A single Postgres primary, no replica. Recovery from a host
  loss is restore-from-backup (pgBackRest is configured, with a daily
  restore-verify job).
- **No control-plane HA.** A single k3s control-plane node.
- **Staging shares the production cluster and database host.** A staging incident
  can affect production, and the staging gate that certifies production runs
  against prod-shared backing services.

Each is a business-risk decision, not a blocker a script can clear.
