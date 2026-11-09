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
| KMS | **MinIO KES backed by Vault** (KV mount `kes/`, AppRole auth). Four key names per env: `aivo-<env>-speech-transcript`, `aivo-<env>-dsar-export`, `aivo-<env>-report`, `aivo-<env>-agent-evidence`. These names ARE the `*_KMS_KEY_ID` env values. Vault **transit** is also mounted with one `aivo-<env>-envelope` key for future app-level envelope encryption — object SSE is KES, consistently. | Single key-custody root (Vault), SSE-KMS enforced as each bucket's default encryption. |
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
| `aivo-<env>/storage/app-shared` | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (ai-svc transcripts + admin-svc evidence + reports, AWS SDK default chain) | object-storage |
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
