#!/usr/bin/env bash
#
# pgBackRest wrapper — full/diff/incr backups + WAL archiving of the AIVO Postgres 16 primary to an
# S3 repo with KMS-encrypted, compressed, retained backups. Invoked by cron (full weekly, diff daily,
# incr hourly) and once for `stanza-create`. Restore is via `restore` (point-in-time supported).
#
set -euo pipefail

STANZA="${PGBACKREST_STANZA:-aivo}"
REPO_S3_BUCKET="${BACKUP_BUCKET:-aivo-backup-postgres}"
REPO_S3_REGION="${AWS_REGION:-hel1}"
# Backups are encrypted with pgBackRest's client-side cipher (repo1-cipher-type/-pass, set in the
# backup-dr-secrets secret) — provider-agnostic, so it works on Hetzner Object Storage. Hetzner has
# no AWS KMS, so KMS_KEY_ID is optional/legacy here (kept only for AWS-S3 backward compatibility).
KMS_KEY_ID="${KMS_KEY_ID:-}"
RETENTION_FULL="${RETENTION_FULL:-4}"   # keep 4 full backups (~1 month at weekly)

log() { echo "[$(date +'%F %T')] $*" >&2; }

# pgBackRest reads /etc/pgbackrest/pgbackrest.conf for repo1-* + global settings; the env above is
# surfaced there via envsubst in the image entrypoint. This wrapper just drives the verbs.
case "${1:-}" in
  stanza-create) log "Creating stanza $STANZA"; pgbackrest --stanza="$STANZA" stanza-create ;;
  full)  log "Full backup → s3://$REPO_S3_BUCKET";  pgbackrest --stanza="$STANZA" --type=full --repo1-retention-full="$RETENTION_FULL" backup ;;
  diff)  log "Differential backup";                 pgbackrest --stanza="$STANZA" --type=diff backup ;;
  incr)  log "Incremental backup";                  pgbackrest --stanza="$STANZA" --type=incr backup ;;
  check) log "Verifying repo + archive";            pgbackrest --stanza="$STANZA" check ;;
  info)  pgbackrest --stanza="$STANZA" info ;;
  *) echo "usage: $0 {stanza-create|full|diff|incr|check|info}" >&2; exit 2 ;;
esac
log "pgbackrest $1 complete."
