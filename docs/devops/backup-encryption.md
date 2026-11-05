# Backup encryption and key management

SEC-3 (red team 4 November 2026). What encrypts each database backup, who
holds the keys, how they rotate, and how a restore is proven. Every
"Operator step" below is written down only; the change that added this page
performed none of them.

## What is encrypted, and with what

| Backup | Written by | Encryption | Key |
| --- | --- | --- | --- |
| CloudNativePG base backups + WAL archive (`aivo-<env>-pg-backups/<cluster>`) | barman (CNPG `barmanObjectStore`, `infra/terraform/modules/postgres-cnpg/main.tf`) | Server-side, requested per object: `wal.encryption` and `data.encryption` = `AES256` (SSE-S3) | The object store's KMS key. Today: MinIO's single static key `aivo-sse-1` (`MINIO_KMS_SECRET_KEY`). Planned: a dedicated KES key per bucket. |
| pgBackRest repository (`infra/backup/pgbackrest.sh`, restore drill `infra/backup/restore-verify-cronjob.yaml`) | pgBackRest | Client-side, `repo1-cipher-type=aes-256-cbc` | Passphrase `PGBACKREST_REPO1_CIPHER_PASS` in the `backup-dr-secrets` Secret, generated once by `infra/backup/set-hetzner-s3-secret.sh` |

Before SEC-3 the barman object store compressed but did not request
encryption, so base backups and WAL landed in the bucket as plain gzip unless
the bucket itself enforced SSE. `var.backup.encryption` now defaults to
`AES256`, both environments set it explicitly, and its validation accepts only
`AES256` or `aws:kms` — there is no unencrypted value.
`scripts/ci/__tests__/cnpg-backup-encryption.test.mjs` pins all three.

## Who holds the keys

- **MinIO KMS key (`aivo-sse-1`)**: Platform/DBA owns it; it is stored as
  `MINIO_KMS_SECRET_KEY` in the MinIO deployment's Secret (namespace `aivo`)
  and must also be escrowed in Vault (`secret/aivo-<env>/storage`,
  break-glass policy). Without it, no SSE object in any bucket can be read —
  backups included.
- **pgBackRest passphrase**: Platform/DBA owns it; it lives in
  `backup-dr-secrets` and must be copied to Vault the moment
  `set-hetzner-s3-secret.sh` prints "A NEW encryption passphrase was
  generated". Losing it makes every pgBackRest backup unrecoverable.
- Neither key is ever in Git, CI variables or this repository.

## Rotation

- **pgBackRest passphrase**: pgBackRest cannot re-encrypt an existing repo.
  Rotate by creating a new repository (new `repo1-path`) with a new
  passphrase, taking a full backup there, keeping the old passphrase until
  the old repo ages out of retention (30 days in production), then deleting
  the old repo and passphrase. Yearly, or at once on suspected exposure.
- **MinIO static key**: MinIO cannot rotate the single static key in place.
  The rotation path IS the move to KES (below); until then, on suspected
  exposure, treat every SSE object as exposed and follow the KES migration
  with a fresh full backup.
- **KES keys (after the move)**: `mc admin kms key create` a new version,
  point the bucket default at it, and let retention age the old key's
  objects out; never delete a key while objects encrypted under it remain.

## Restore test

- **pgBackRest**: the `backup-restore-verify` CronJob
  (`infra/backup/restore-verify-cronjob.yaml`, `verify-restore.sh`) restores
  the latest backup with the passphrase from `backup-dr-secrets` and records
  a receipt; the production deploy's restore-drill gate requires a recent
  passing receipt.
- **CloudNativePG (operator step, once after this change is applied, then
  quarterly)**: create a throwaway `Cluster` in a scratch namespace with
  `bootstrap.recovery.source` pointing at the same `barmanObjectStore`
  (same bucket path, credentials Secret and `encryption`), wait for it to
  become ready, run `SELECT count(*)` on a known table, record the result
  in the ops drill log, and delete the scratch cluster. A restore that
  cannot read the objects means the KMS key or its configuration is wrong —
  stop and fix it before the next backup window.

## Operator steps for this change

1. **Before `terraform apply`**: confirm MinIO has a KMS configured
   (`mc admin kms key status aivo` succeeds). With SSE requested and no KMS,
   MinIO rejects every barman upload and backups stop — check the next
   `ScheduledBackup` and the WAL archive status
   (`kubectl cnpg status <cluster>`) right after applying.
2. Escrow `MINIO_KMS_SECRET_KEY` and `PGBACKREST_REPO1_CIPHER_PASS` in Vault
   if they are not there yet.
3. Run the CloudNativePG restore test above.

## Move off the single static object-storage key (operator step)

Every SSE bucket — avatars, compliance evidence, transcripts, DSAR exports,
reports and pg-backups — is encrypted today with the ONE static MinIO key
`aivo-sse-1` (see the comments in `infra/helm/aivo-service/values-production.yaml`).
One key compromise exposes every data class, and the key cannot be rotated.
The target design already exists in `infra/terraform/modules/minio-server`
(KES with Vault as the key store) and `infra/terraform/modules/object-storage`
(a KES key per data class set as each bucket's default SSE-KMS key). The move:

1. Apply `modules/minio-server` (KES + Vault) for the environment and verify
   `mc admin kms key status` against KES.
2. Apply `modules/object-storage` so each bucket gets its own default key;
   add a `pg-backup` key for `aivo-<env>-pg-backups` (the module has none
   yet) and switch the CNPG module to `encryption = "aws:kms"`.
3. Re-encrypt existing objects by copying them in place under the new key
   (`mc cp --recursive` within the bucket, or a fresh full backup for
   pg-backups), verify reads, then retire `aivo-sse-1`.
4. Update the `*_KMS_KEY_ID` helm values (today all `aivo-sse-1`) to the
   per-bucket key names, and record the cutover in the credential matrix
   (STORE-008, STORE-010).
