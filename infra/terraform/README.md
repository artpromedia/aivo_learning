# infra/terraform — secrets & data-plane IaC

Terraform for everything the 46 unresolved production credential rows in
[`docs/devops/environment-credential-matrix.json`](../../docs/devops/environment-credential-matrix.json)
depend on: PostgreSQL, Redis, NATS/JetStream, S3-compatible object storage +
SSE-KMS, Vault (deployment + auth + KV v2 + transit), External Secrets
Operator, and the `k8s-secret-store` ClusterSecretStore.

Cloudflare edge settings (the platform-admin cache-bypass ruleset) stay in
[`infra/cloudflare`](../cloudflare/); the Cloudflare Access application is
managed in the Zero Trust dashboard. This tree never touches the zone.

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
bucket is `aivo-<env>-curriculum-documents`: versioned, default SSE-KMS,
noncurrent versions expire after 90 days. The SYLLABUS clients fall back to
the AWS SDK default chain (the pods' `AWS_ACCESS_KEY_ID`) when
`SYLLABUS_S3_ACCESS_KEY_ID` is unset, and the bucket name reaches the pods
as plain `SYLLABUS_S3_*` env values in
`infra/helm/aivo-service/values-{staging,production}.yaml`. No Vault field
and no ExternalSecret remoteRef is added, so nothing can stall a secret sync.

Access differs between the two MinIO deployments. In `modules/object-storage`
(the terraform-managed MinIO) the bucket joins the **app-shared** service
account's policy. On the live MinIO in namespace `aivo` there is no shared
`app-shared` policy to edit: each bucket has its own policy, attached to the
application user with `mc admin policy attach`. The steps below are for the
live MinIO and were corrected after an operator created
`aivo-staging-curriculum-documents` with them on 2026-11-15.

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

1. **Open an `mc` shell against the live MinIO**, using the MinIO server
   image the cluster already runs (the operator ran `mc` from it on
   2026-11-15; the `minio/mc:RELEASE.2024-11-17T19-35-25Z` image that
   `modules/object-storage` pins for its hardening Job could not be pulled
   and must be re-pinned before that Job is used). Log in with the
   namespace-`aivo` MinIO root credentials — the same ones its existing
   `aivo-<env>-*` buckets were made with; type them at the prompt, never on
   the command line:
   ```bash
   kubectl -n aivo run mc-curriculum --rm -it --restart=Never \
     --image=quay.io/minio/minio:RELEASE.2025-01-20T14-49-07Z --command -- /bin/sh
   # inside the pod:
   read -r MINIO_USER; read -rs MINIO_PASS
   mc alias set aivo http://minio.aivo.svc.cluster.local:9000 "$MINIO_USER" "$MINIO_PASS"
   ENV=staging            # production: ENV=prod
   B=aivo-$ENV-curriculum-documents
   ```
2. **Confirm you are on the right MinIO and this bucket does not exist:**
   `mc ls aivo/ | grep "aivo-$ENV-"` lists the environment's existing
   buckets and no `aivo-$ENV-curriculum-documents`. Do not expect every
   bucket the values files name: on 2026-11-15 staging had no
   `aivo-staging-reports` bucket although `values-staging.yaml` sets
   `REPORTS_ARTIFACT_S3_BUCKET` to it.
3. **Create it versioned, encrypted by default, with the lifecycle rule:**
   ```bash
   mc mb --with-versioning "aivo/$B"
   mc encrypt set sse-kms aivo-sse-1 "aivo/$B"
   mc ilm rule add --noncurrent-expire-days 90 "aivo/$B"
   ```
4. **Give the application user a policy for this bucket.** On the live
   MinIO each bucket has its own policy, attached to the application user;
   nothing is shared, so do not edit another bucket's policy. Take the
   access key id from the running pods, not from Vault: the chart lists the
   `<release>-external` Secret FIRST in `envFrom` and `aivo-common-env`
   after it, so a live `aivo-common-env` that also carries
   `AWS_ACCESS_KEY_ID` wins. From a second terminal (the key id is not the
   secret; never print `AWS_SECRET_ACCESS_KEY`):
   ```bash
   NS=aivo-staging        # production: NS=aivo-prod
   kubectl -n "$NS" exec deploy/family-svc   -- printenv AWS_ACCESS_KEY_ID
   kubectl -n "$NS" exec deploy/identity-svc -- printenv AWS_ACCESS_KEY_ID
   ```
   The two must be the same key id (stop and investigate if they differ or
   either is empty). In the `mc` pod, find the user that key belongs to and
   the names the existing per-bucket policies use, then follow that naming
   for the new one:
   ```bash
   read -r APP_AK
   mc admin user info aivo "$APP_AK"             # the key is the user itself, or:
   mc admin user svcacct info aivo "$APP_AK"     # a service account: note ParentUser
   mc admin policy entities aivo --user <AppUser>   # the per-bucket policies attached today
   cat > /tmp/curriculum-documents.json <<JSON
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow",
         "Action": ["s3:ListBucket", "s3:GetBucketLocation"],
         "Resource": ["arn:aws:s3:::$B"] },
       { "Effect": "Allow",
         "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
         "Resource": ["arn:aws:s3:::$B/*"] }
     ]
   }
   JSON
   mc admin policy create aivo <PolicyName> /tmp/curriculum-documents.json
   mc admin policy attach aivo <PolicyName> --user <AppUser>
   ```
5. **Verify as root:** `mc stat "aivo/$B"` and `mc encrypt info "aivo/$B"`
   (expect `sse-kms aivo-sse-1`), `mc version info "aivo/$B"` (expect
   versioning enabled), `mc admin policy info aivo <PolicyName>` (both
   statements name this bucket) and `mc admin policy entities aivo --user <AppUser>`
   (the new policy is attached).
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

## Scratch pad artifact bucket (INK-03)

learning-svc (`src/lib/scratch-pad-storage.ts`) stores turned-in scratch pad
work (vector JSON, SVG previews, exports) in the bucket named by
`SCRATCH_PAD_S3_BUCKET`. tutor-svc homework ink and K photo capture
(`src/lib/k-artifact-storage.ts`) use the same variables and the same bucket.
Unset, both write to `SCRATCH_PAD_LOCAL_DIR || .data/scratch-pad` under
`WORKDIR /app`, which the chart's `readOnlyRootFilesystem: true` refuses
(EROFS), so every durable submit fails in production. The values now name
`aivo-<env>-scratch-pad` in
`infra/helm/aivo-service/values-{staging,production}-{learning,tutor}-svc.yaml`.
The objects are children's handwriting and photos: the bucket is private,
versioned and encrypted by default, and never public.

Credentials follow the curriculum bucket exactly: both clients pass explicit
keys only when `SCRATCH_PAD_S3_ACCESS_KEY_ID` is set, and otherwise use the
AWS SDK default chain (the pods' `AWS_ACCESS_KEY_ID` from
`aivo-<env>/storage/app-shared`). No Vault field and no ExternalSecret
remoteRef is added. Do not add `SCRATCH_PAD_S3_ACCESS_KEY_ID` to the
fleet-wide `externalSecrets.data` list: a field that is not yet seeded stalls
every service's sync.

**What the owner must create, per environment (staging first):**

1. The bucket `aivo-<env>-scratch-pad` (`ENV=staging` gives
   `aivo-staging-scratch-pad`; `ENV=prod` gives `aivo-prod-scratch-pad`) on
   the MinIO the pods use (`minio.aivo.svc.cluster.local`), with versioning
   on and default encryption `sse-kms aivo-sse-1`.
2. Lifecycle: noncurrent versions expire after 7 days (the terraform module
   also aborts incomplete multipart uploads after 1 day). Current objects are not expired by the
   bucket. Deletion at the tenant's retention setting and on erase requests
   is learning-svc's job (INK-12, owned by the learning-svc lane), which
   deletes under `scratch-pad/<tenant>/<learner>/`.
3. A per-bucket policy for the application user, the same shape as the
   curriculum policy (ListBucket and GetBucketLocation on the bucket;
   GetObject, PutObject and DeleteObject on `bucket/*`), attached to the same
   user the family-svc pods use. Check that `learning-svc` and `tutor-svc`
   pods print the same `AWS_ACCESS_KEY_ID` as `family-svc` before attaching.

Commands: follow steps 1 to 7 of "Curriculum document bucket (STORE-012)"
above, with these changes:

- `B=aivo-$ENV-scratch-pad`;
- step 3 lifecycle: `mc ilm rule add --noncurrent-expire-days 7 "aivo/$B"`.
  Never add an `--expire-days` rule: it would delete current work before the
  tenant's retention window. The multipart-abort rule comes from terraform
  only; on the live MinIO the noncurrent rule is enough;
- step 4: read the key id from `deploy/learning-svc` and `deploy/tutor-svc`;
- step 7: run the probe from `deploy/learning-svc` with the `SCRATCH_PAD_S3_*`
  variables and a key under `scratch-pad/_operator-probe/`.

**Rollout order.** The values can deploy before the bucket exists: nothing
touches S3 at boot today, and a submit then fails with `NoSuchBucket`
instead of `EROFS`. Once learning-svc gains its boot-time storage check
(learning-svc lane), create the bucket first.

When `envs/<env>` is applied against the terraform-managed MinIO instead, the
bucket comes from `module.object_storage` (`scratch-pad` in `local.buckets`,
KES key `aivo-<env>-scratch-pad-work`, lifecycle `scratch_pad`, and the
app-shared consumer policy). `node scripts/ci/check-storage-fallback-config.mjs`
fails if either environment loses `SCRATCH_PAD_S3_BUCKET` for learning-svc or
tutor-svc.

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
