# infra/terraform — secrets & data-plane IaC

Terraform for everything the 46 unresolved production credential rows in
[`docs/devops/environment-credential-matrix.json`](../../docs/devops/environment-credential-matrix.json)
depend on: PostgreSQL, Redis, NATS/JetStream, S3-compatible object storage +
SSE-KMS, Vault (deployment + auth + KV v2 + transit), External Secrets
Operator, and the `k8s-secret-store` ClusterSecretStore.

Cloudflare Access/DNS stays in [`infra/cloudflare`](../cloudflare/) — this
tree never touches the zone.

## Explicit platform decisions

| Concern | Decision | Why |
|---|---|---|
| PostgreSQL | **In-cluster HA via CloudNativePG** (`modules/postgres-cnpg`): operator in `cnpg-system` (envs/shared), one `Cluster` CR per env — `aivo-prod-pg` (3 instances, one per k3s node) and `aivo-staging-pg` (1 instance) | Hetzner has no managed Postgres; the legacy `db1` host (10.0.0.1) is a single primary with no replica (docs/devops/server-inventory.md). CNPG gives HA + per-env database isolation (DB-001). `db1` remains the migration source only. |
| Redis | One instance **per environment** (`modules/redis`, Bitnami chart, auth required) | CACHE-001: staging must never share prod Redis (no DB-index sharing). |
| NATS | One JetStream cluster **per environment** (`modules/nats`, official chart, authorization required) | CACHE-002: per-env broker; durable JetStream file store; the credentialed `NATS_URL` replaces the plaintext URL previously hard-coded in helm values. |
| Object storage | **Self-hosted MinIO** on the k3s cluster (`modules/minio-server` + per-env `modules/object-storage`), NOT Hetzner Object Storage | The matrix needs Object-Lock/WORM COMPLIANCE (STORE-005), per-data-class SSE-KMS keys held in *our* Vault (STORE-010, DGOV-001), and IaC-manageable per-consumer IAM keys — the managed offering cannot provide all three. |
| KMS | **MinIO KES backed by Vault** (KV mount `kes/`, AppRole auth). Five key names per env: `aivo-<env>-speech-transcript`, `aivo-<env>-dsar-export`, `aivo-<env>-report`, `aivo-<env>-agent-evidence`, `aivo-<env>-curriculum-document`. These names ARE the `*_KMS_KEY_ID` env values. Vault **transit** is also mounted with one `aivo-<env>-envelope` key for future app-level envelope encryption — object SSE is KES, consistently. | Single key-custody root (Vault), SSE-KMS enforced as each bucket's default encryption. |
| Vault | Deployment = existing `infra/helm/vault/values.yaml` (HA raft, TLS); configuration = `modules/vault-core` (kv-v2 `secret/`, `kes/`, `transit/`, kubernetes auth for ESO, AppRole for KES, per-service policies from `infra/vault/*.hcl`) | One source of truth for the chart values; policies stay reviewable .hcl files. |
| ESO | `modules/external-secrets`: operator + Stakater reloader + the `k8s-secret-store` ClusterSecretStore applied from `infra/k8s/base/external-secrets/cluster-secret-store.yaml` | Same files `scripts/deploy/install-secrets-infra.sh` uses — either path converges to the same state. |
| State | Terraform Cloud (`app.terraform.io`, org `artpromedia`), workspaces `aivo-secrets-shared` / `aivo-secrets-staging` / `aivo-secrets-production`. CI authenticates via `TF_TOKEN_app_terraform_io` (= `TF_API_TOKEN` secret), same as infra/cloudflare. PR plans run `init -backend=false` and cannot touch state. | Matches the repo's existing remote-state pattern (CI-005). |

## Layout

```
infra/terraform/
  modules/
    postgres-cnpg/     CNPG Cluster + ScheduledBackup + app credentials
    redis/             Bitnami Redis, auth required
    nats/              NATS + JetStream, authorization required
    minio-server/      MinIO distributed + KES (SSE-KMS bridge to Vault)   [shared]
    object-storage/    per-env buckets, lifecycle, WORM, KES keys, IAM -> Vault KV
    vault-core/        Vault mounts, auth backends, policies               [shared]
    external-secrets/  ESO + reloader + ClusterSecretStore                 [shared]
  envs/
    shared/            cluster-scoped control plane (apply FIRST)
    staging/           aivo-staging namespace data plane
    production/        aivo-prod namespace data plane
```

Every resource carries `aivo.dev/environment` labels/tags and per-env names
(`aivo-staging-*` / `aivo-prod-*`).

## Secrets in state — read this

No **variable** or **tfvars** file ever contains a real secret value
(`terraform.tfvars.example` files are placeholders only; the Vault token is
the `VAULT_TOKEN` env var, cluster access is the kubeconfig file). Terraform
does, however, **generate** infrastructure-internal credentials
(`random_password` for Postgres/Redis/NATS/MinIO root, MinIO service-account
keys) and writes the app-facing ones to Vault KV — so the Terraform Cloud
state contains those generated values. That is the standard trade-off for
end-to-end automation; mitigations: TFC state is encrypted at rest +
access-controlled, and every generated credential can be rotated by tainting
its `random_password`/service-account resource and re-applying. Third-party
credentials (Stripe, Postmark, OAuth, APNs…) NEVER pass through Terraform —
they are seeded by the operator via `scripts/ops/vault-seed-paths.sh`.

## Vault KV documents written by Terraform

| Path (kv-v2 `secret/`) | Fields | Writer |
|---|---|---|
| `aivo-<env>/platform` | `DATABASE_URL`, `REDIS_URL`, `NATS_URL` | envs/&lt;env&gt; |
| `aivo-<env>/storage/avatar` | `AVATAR_S3_ACCESS_KEY_ID`, `AVATAR_S3_SECRET_ACCESS_KEY` | object-storage |
| `aivo-<env>/storage/dgov` | `DGOV_EXPORT_S3_ACCESS_KEY_ID`, `DGOV_EXPORT_S3_SECRET_ACCESS_KEY` | object-storage |
| `aivo-<env>/storage/app-shared` | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (ai-svc transcripts + admin-svc evidence + reports + family-svc/identity-svc curriculum documents, AWS SDK default chain) | object-storage |
| `aivo-<env>/storage/backup` | `ACCESS_KEY_ID`, `ACCESS_SECRET_KEY` (CNPG barman) | object-storage |

All other `aivo-<env>/*` documents (identity, internal-auth, ai, billing,
comms, integration, security, observability, platform-admin) are scaffolded
and seeded by `scripts/ops/vault-seed-paths.sh` — see
[`infra/vault/README.md`](../vault/README.md) for the full layout.

## Bootstrap sequence (first bring-up, in order)

Everything runs from the bastion (aivo-app1) or CI with the environment's
kubeconfig. `terraform` ≥ 1.7.

```bash
# 0. Auth for every step below (no values in files):
export KUBECONFIG=~/.kube/config          # cluster credential
export TF_TOKEN_app_terraform_io=<token>  # remote state (CI: TF_API_TOKEN secret)

# 1. shared control plane — deploy-only targets first
cd infra/terraform/envs/shared
terraform init
terraform plan  -target=helm_release.vault -target=helm_release.cloudnative_pg -target=module.external_secrets
terraform apply -target=helm_release.vault -target=helm_release.cloudnative_pg -target=module.external_secrets

# 2. Vault init/unseal — MANUAL, key custody is an operator decision
kubectl -n vault exec vault-0 -- vault operator init   # store shares offline!
kubectl -n vault exec vault-0 -- vault operator unseal # x3, per pod

# 3. shared, full apply (Vault auth/mounts/policies via vault-core, then MinIO+KES)
export VAULT_ADDR=https://127.0.0.1:8200               # kubectl -n vault port-forward svc/vault 8200:8200
export VAULT_TOKEN=<root-or-admin-token>
terraform plan && terraform apply
# copy sensitive outputs into the env workspaces (Cross-root wiring below):
terraform output minio_root_user ; terraform output minio_root_password

# 4. staging data plane
cd ../staging
terraform init && terraform plan && terraform apply

# 5. production data plane (via infra-deploy.yml behind the production gate,
#    or manually:)
cd ../production
terraform init && terraform plan && terraform apply

# 6. seed the operator-supplied secrets (third-party keys, generated app
#    secrets) — writes Vault paths, never echoes a value:
bash scripts/ops/vault-seed-paths.sh staging
bash scripts/ops/vault-seed-paths.sh production

# 7. verify ESO end to end (ClusterSecretStore Ready + probe sync):
bash scripts/deploy/install-secrets-infra.sh staging    # idempotent re-check
bash scripts/deploy/install-secrets-infra.sh production

# 8. live-validate every credential row and flip matrix statuses honestly:
node scripts/ops/validate-credential.mjs --env production --all
```

Order matters: **Vault init/unseal → auth/mounts (vault-core) → ESO store →
MinIO/KES → env data planes → seeding → validation.** Steps 1–5 are
re-runnable (idempotent); step 2 is once per cluster.

### Cross-root wiring

`envs/shared` outputs `minio_root_user` / `minio_root_password` (sensitive).
Set them as **sensitive workspace variables** `minio_user` / `minio_password`
on the `aivo-secrets-staging` and `aivo-secrets-production` workspaces (or
`TF_VAR_minio_user`/`TF_VAR_minio_password` env vars for local applies).
They never go in a tfvars file.

### CI

* PR plan: `.github/workflows/infra-plan.yml` discovers these roots, runs
  `fmt -check`, `init -backend=false`, `validate` (cluster-bound roots are
  validate-only on PRs — a real plan needs live cluster/Vault credentials
  that PRs must not hold).
* Apply: `.github/workflows/infra-deploy.yml` (workflow_dispatch, Environment
  approval gate) with the environment's `KUBECONFIG_B64`, `VAULT_ADDR`,
  `VAULT_TOKEN` and `TF_API_TOKEN` secrets.

## Curriculum document bucket (STORE-012)

family-svc (`lib/curriculum-storage.ts`, `lib/syllabus-storage.ts`) and
identity-svc (`lib/curriculum-sync-storage.ts`,
`routes/district-curriculum-library.ts`) store teacher curriculum uploads,
legacy syllabus uploads and curriculum-sync artifacts in the bucket named by
`SYLLABUS_S3_BUCKET`. Unset, they write to `<cwd>/../../data/syllabi` —
`/data/syllabi` in the service image (`WORKDIR /app`), which the chart's
`readOnlyRootFilesystem: true` refuses, so every upload answered HTTP 500
(Mobile E2E run 43668927185, alias `curriculum.version_publishable`). The
bucket follows the reports-svc precedent exactly: a `modules/object-storage`
bucket (`aivo-<env>-curriculum-documents`, versioned, default SSE-KMS,
noncurrent versions expire after 90 days), access through the existing
**app-shared** service account (the SYLLABUS clients fall back to the AWS
SDK default chain, i.e. `AWS_ACCESS_KEY_ID` from `storage/app-shared`, when
`SYLLABUS_S3_ACCESS_KEY_ID` is unset), and plain `SYLLABUS_S3_*` env values in
`infra/helm/aivo-service/values-{staging,production}.yaml`. No Vault field
and no ExternalSecret remoteRef is added, so nothing can stall a secret sync.

**Rollout order is free.** family-svc's boot contract checks only the
bucket-name shape (`boot-env.ts`, kind `s3-bucket`, `required: false`) and
identity-svc's does not read the variable at all; nothing touches S3 at
boot. A release that carries the values before the bucket exists boots
normally and answers the upload with the same HTTP 500 as today (now
`NoSuchBucket` instead of `EROFS`), and reads of a missing object return 404
as before. Creating the bucket first simply makes the first deploy work.

The pods use the MinIO in namespace `aivo` (`minio.aivo.svc.cluster.local`,
one static KMS key `aivo-sse-1`), which these terraform roots do not manage
yet (`envs/*` target `minio.minio.svc.cluster.local`). Steps, per
environment — staging first, production only after staging is green:

1. **Open an `mc` shell against the live MinIO** (the image the hardening
   Job pins), and log in with the namespace-`aivo` MinIO root credentials —
   the same ones its existing `aivo-<env>-*` buckets were made with; type
   them at the prompt, never on the command line:
   ```bash
   kubectl -n aivo run mc-curriculum --rm -it --restart=Never \
     --image=minio/mc:RELEASE.2024-11-17T19-35-25Z --command -- /bin/sh
   # inside the pod:
   read -r MINIO_USER; read -rs MINIO_PASS
   mc alias set aivo http://minio.aivo.svc.cluster.local:9000 "$MINIO_USER" "$MINIO_PASS"
   ENV=staging            # production: ENV=prod
   B=aivo-$ENV-curriculum-documents
   ```
2. **Confirm the neighbours exist and this bucket does not:**
   `mc ls aivo/ | grep "aivo-$ENV-"` (expect `aivo-$ENV-reports` etc., no
   `aivo-$ENV-curriculum-documents`).
3. **Create it versioned, encrypted by default, with the lifecycle rule:**
   ```bash
   mc mb --with-versioning "aivo/$B"
   mc encrypt set sse-kms aivo-sse-1 "aivo/$B"
   mc ilm rule add --noncurrent-expire-days 90 "aivo/$B"
   ```
4. **Grant the account the pods actually use read/write on it.** Take the
   access key id from the running pods, not from Vault: the chart lists the
   `<release>-external` Secret (which carries `storage/app-shared`) FIRST in
   `envFrom` and `aivo-common-env` after it, so a live `aivo-common-env`
   that also carries `AWS_ACCESS_KEY_ID` wins. From a second terminal (the
   key id is not the secret; never print `AWS_SECRET_ACCESS_KEY`):
   ```bash
   NS=aivo-staging        # production: NS=aivo-prod
   kubectl -n "$NS" exec deploy/family-svc   -- printenv AWS_ACCESS_KEY_ID
   kubectl -n "$NS" exec deploy/identity-svc -- printenv AWS_ACCESS_KEY_ID
   ```
   The two must be the same key id (stop and investigate if they differ or
   either is empty). Paste it at the prompt in the `mc` pod:
   ```bash
   read -r APP_AK
   mc admin user svcacct info aivo "$APP_AK"      # note ParentUser and policy
   mc admin user info aivo <ParentUser>           # note PolicyName
   mc admin policy info aivo <PolicyName> --policy-file /tmp/app-shared.json
   ```
   Add `arn:aws:s3:::aivo-<env>-curriculum-documents` to the `s3:ListBucket`
   / `s3:GetBucketLocation` statement and
   `arn:aws:s3:::aivo-<env>-curriculum-documents/*` to the object statement
   (`s3:GetObject`, `s3:PutObject`, `s3:DeleteObject`), then
   `mc admin policy create aivo <PolicyName> /tmp/app-shared.json` (replaces
   the policy in place). If `svcacct info` shows an embedded policy, apply the
   same file with `mc admin user svcacct edit aivo "$APP_AK" --policy /tmp/app-shared.json`.
5. **Verify as root:** `mc stat "aivo/$B"` and `mc encrypt info "aivo/$B"`
   (expect `sse-kms aivo-sse-1`), `mc version info "aivo/$B"` (expect
   versioning enabled), `mc admin policy info aivo <PolicyName> | grep curriculum-documents`.
   Leave the shell (the pod is removed).
6. **Deploy the release that carries the `SYLLABUS_S3_*` values** (the normal
   Deploy — Staging / Deploy — Production; nothing else changes).
7. **Verify from a running pod, with the pod's own credentials** (HEAD, put,
   delete of a probe under `curriculum/_operator-probe/`; prints only
   status words):
   ```bash
   NS=aivo-staging        # production: NS=aivo-prod
   kubectl -n "$NS" exec deploy/family-svc -- printenv SYLLABUS_S3_BUCKET
   kubectl -n "$NS" exec deploy/family-svc -- node --input-type=module -e '
     import { S3Client, HeadBucketCommand, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
     const c = new S3Client({ region: process.env.SYLLABUS_S3_REGION, endpoint: process.env.SYLLABUS_S3_ENDPOINT, forcePathStyle: true });
     const Bucket = process.env.SYLLABUS_S3_BUCKET, Key = `curriculum/_operator-probe/${Date.now()}.txt`;
     await c.send(new HeadBucketCommand({ Bucket })); console.log("head ok");
     const r = await c.send(new PutObjectCommand({ Bucket, Key, Body: "probe", ContentType: "text/plain" }));
     console.log("put ok, sse:", r.ServerSideEncryption);
     await c.send(new DeleteObjectCommand({ Bucket, Key })); console.log("delete ok");'
   ```
   Repeat the `printenv` for `deploy/identity-svc`. Expect `head ok`,
   `put ok, sse: aws:kms`, `delete ok`; `AccessDenied` means step 4 did not
   take, `NoSuchBucket` means step 3 ran against a different MinIO.
8. **Staging only:** the next Mobile E2E exact-release lane converges
   `curriculum.version_publishable`; a failure now prints the server's
   `message`/`code` (for example `NoSuchBucket` or `AccessDenied`) after the
   HTTP status.

When `envs/<env>` is applied against the terraform-managed MinIO instead,
the same bucket comes from `module.object_storage` (`terraform plan` shows
the bucket, its versioning, `sse_kms["curriculum-documents"]`, the
`curriculum_documents` lifecycle, the new KES key and a replaced
`bucket_hardening` Job, whose re-run re-applies the app-shared policy with
the new bucket). Verify with steps 5 and 7, against that MinIO and with the
KES key `aivo-<env>-curriculum-document` in place of `aivo-sse-1`.
`node scripts/ci/check-storage-fallback-config.mjs` fails if either values
file loses the `SYLLABUS_S3_BUCKET` entry while a helper still falls back
to a directory under the application.

## Bootstrap-only manual secrets (justified exceptions)

Only these are ever created outside Vault→ESO (see
docs/devops/kubernetes-secrets-provisioning.md):

1. `ghcr-pull-secret` / `ghcr-canary` — image pulls must work before any
   controller runs.
2. `cloudflare-origin-tls` — ingress TLS chicken-and-egg with cert custody at
   Cloudflare.
3. `vault-tls` + Vault unseal shares — Vault cannot hold its own bootstrap.
4. `pg-backup-s3`, `minio-root-credentials`, `kes-config` — created BY
   terraform (not by hand), listed here because they are k8s Secrets not
   sourced through ESO.

Everything else is Vault-sourced through the `k8s-secret-store`
ClusterSecretStore; static Secret manifests are forbidden in `infra/k8s`
(`ops-alerts-direct-paging` is now an ExternalSecret).
