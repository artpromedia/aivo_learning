#!/usr/bin/env bash
#
# Backup RESTORE-VERIFICATION DRILL — turns "we have backups" into "we proved
# we can recover", and proves it SAFELY.
#
# Safety contract (C08 — the previous version installed its EXIT cleanup
# BEFORE preflight, so a refused run still ran `pg_ctl stop` + `rm -rf` on
# whatever RECOVERY_PGDATA / RECOVERY_SOCKET_DIR pointed at):
#   * NO cleanup handler exists until this invocation has created its OWN
#     unique drill directory under a validated, dedicated scratch root. A
#     refused preflight exits WITHOUT calling pg_ctl or rm on anything.
#   * The scratch root (RESTORE_SCRATCH_ROOT) is canonicalised and validated:
#     absolute, no `.`/`..`, no symlink in ANY path component, never `/` or a
#     system directory, never equal to / inside / containing a source path
#     (PGDATA, the pgBackRest pg-path, the backup + WAL-archive inputs, the
#     receipt store, RESTORE_SOURCE_PATHS), never an existing cluster and never
#     nested inside one (PG_VERSION / postmaster.pid in the root or any
#     ancestor). It must be owned by the invoking uid; when absent it is
#     created 0700 by this script under an already-validated parent.
#   * RECOVERY_PGDATA / RECOVERY_SOCKET_DIR / RECOVERY_LOG are DERIVED from the
#     drill directory. Supplying them is refused — they can no longer point
#     this drill at a live cluster.
#   * Cleanup acts only on the drill directory that carries THIS invocation's
#     ownership token (re-read at cleanup time) and stops only the postmaster
#     PID this invocation launched (re-verified against postmaster.pid inside
#     that directory). Nothing else is ever stopped or removed.
#   * The drill holds NO source-cluster connection credentials: DATABASE_URL,
#     PGPASSWORD, PGHOST, PGSERVICE, PGPASSFILE and STAGING_DB_* are refused.
#     Repository access is read-only by CronJob contract.
#
# Evidence contract:
#   * Restores a SELECTED backup set (the latest, or the newest set that ends
#     before RECOVERY_TARGET_TIME) into the drill PGDATA, BOOTS a throwaway
#     Postgres on it, waits until recovery is COMPLETE (pg_is_in_recovery()
#     is false) and runs every check against THAT recovered database. A SQL
#     error or missing required evidence is a FAILURE (ON_ERROR_STOP, no
#     `|| echo 0`); nothing is swallowed into "0 gaps".
#   * Records the actual backup identity (label / type / lsn / timestamps and
#     the restored backup_label file), the recovered LSN, the last replayed
#     transaction time, the timeline, measured restore / boot / verify / RTO
#     seconds, the recovery lag (RPO actual), the PITR target and whether it
#     was reached, every required table count and every REQUIRED sentinel
#     (present after the target) and, when configured, sentinels that must
#     be ABSENT (written after the target).
#   * Writes a sha256-hashed (and, with RESTORE_RECEIPT_HMAC_KEY, HMAC-SHA256
#     signed) receipt OUTSIDE the scratch root (RESTORE_RECEIPT_DIR — a
#     persistent volume in the CronJob) and publishes it to a ConfigMap that
#     the production promotion gate reads back
#     (scripts/ci/verify-restore-receipt.mjs). A failed or refused drill
#     writes a FAILED receipt; a passing receipt is never written that was not
#     earned.
#
# Restore sources:
#   RESTORE_SOURCE=pgbackrest          (default; the production CronJob)
#   RESTORE_SOURCE=basebackup-archive  a `pg_basebackup -Fp` directory plus a
#                                      WAL archive directory (on-box drills,
#                                      and the repository's real-Postgres test:
#                                      scripts/ci/__tests__/verify-restore-real-postgres.test.mjs)
#
# Exit codes: 0 passed; 1 refused/failed (receipt outcome=failed);
#             3 the drill passed but the receipt could not be persisted or
#               published (no evidence == no pass).
set -euo pipefail

SCRIPT_PATH="${BASH_SOURCE[0]}"
# Legacy inputs captured BEFORE the state block below clears them: they are
# refused in preflight (a configurable PGDATA could name a live cluster).
LEGACY_RECOVERY_PGDATA="${RECOVERY_PGDATA:-}"
LEGACY_RECOVERY_SOCKET_DIR="${RECOVERY_SOCKET_DIR:-}"
LEGACY_RECOVERY_LOG="${RECOVERY_LOG:-}"

# ── configuration ────────────────────────────────────────────────────────────
STANZA="${PGBACKREST_STANZA:-aivo}"
# The database inside the restored cluster to validate (the app DB), NOT a
# fresh empty one.
RECOVERY_DB="${RECOVERY_DB:-aivo}"
RECOVERY_PORT="${RECOVERY_PORT:-6543}"
# Local superuser role that exists in the RESTORED cluster (physical restore
# preserves the source roles). Auth is local peer/trust on the scratch socket.
RECOVERY_SUPERUSER="${RECOVERY_SUPERUSER:-postgres}"
# Optional point-in-time target. When set we restore the newest backup set
# that precedes it, recover to it, and assert the drill actually landed at (or
# before) it. Empty = latest set, recovered through the end of archived WAL.
RECOVERY_TARGET_TIME="${RECOVERY_TARGET_TIME:-}"
# The image the recovery Postgres runs — rendered from the release manifest by
# scripts/deploy/render-backup-dr-cronjob.mjs. A placeholder / zero / malformed
# digest is refused: the receipt must name the exact binary that produced it.
RECOVERY_IMAGE_DIGEST="${RECOVERY_IMAGE_DIGEST:-}"
RECOVERY_IMAGE_REPOSITORY="${RECOVERY_IMAGE_REPOSITORY:-}"
AIVO_RELEASE_COMMIT="${AIVO_RELEASE_COMMIT:-}"
# Dedicated scratch root. Everything this drill creates lives under ONE unique
# drill directory beneath it; nothing outside is ever touched.
RESTORE_SCRATCH_ROOT="${RESTORE_SCRATCH_ROOT:-/var/lib/aivo-restore/scratch}"
# Extra paths this drill must never touch (colon-separated), e.g. the source
# cluster's data directory when the drill runs on a database host.
RESTORE_SOURCE_PATHS="${RESTORE_SOURCE_PATHS:-}"
# Receipt store — OUTSIDE the scratch root, persistent (PVC in the CronJob).
RESTORE_RECEIPT_DIR="${RESTORE_RECEIPT_DIR:-/var/lib/aivo-restore-receipts}"
# Optional HMAC-SHA256 signing key (value or file). The promotion gate
# verifies the signature with the same key.
RESTORE_RECEIPT_HMAC_KEY="${RESTORE_RECEIPT_HMAC_KEY:-}"
RESTORE_RECEIPT_HMAC_KEY_FILE="${RESTORE_RECEIPT_HMAC_KEY_FILE:-}"
RESTORE_RECEIPT_HMAC_KEY_ID="${RESTORE_RECEIPT_HMAC_KEY_ID:-backup-dr-receipt-signing}"
# Optional ConfigMap publication (Kubernetes API via the pod's ServiceAccount).
RESTORE_RECEIPT_CONFIGMAP="${RESTORE_RECEIPT_CONFIGMAP:-}"
RESTORE_RECEIPT_CONFIGMAP_NAMESPACE="${RESTORE_RECEIPT_CONFIGMAP_NAMESPACE:-}"
RESTORE_RECEIPT_SA_DIR="${RESTORE_RECEIPT_SA_DIR:-/var/run/secrets/kubernetes.io/serviceaccount}"
# Restore source.
RESTORE_SOURCE="${RESTORE_SOURCE:-pgbackrest}"
RESTORE_BASEBACKUP_DIR="${RESTORE_BASEBACKUP_DIR:-}"
RESTORE_WAL_ARCHIVE_DIR="${RESTORE_WAL_ARCHIVE_DIR:-}"
# Required spine tables (must EXIST and be non-empty — an empty tenant is
# legitimate, an empty spine table is not).
REQUIRED_TABLES="${REQUIRED_TABLES:-tenants learners iep_profiles audit_events}"
# REQUIRED sentinel rows that MUST survive the restore: "table:column:value"
# entries separated by ';'. A drill without a sentinel proves nothing about
# WHICH data came back, so at least one is mandatory.
RESTORE_SENTINEL="${RESTORE_SENTINEL:-}"
# Sentinel rows that must be ABSENT after a point-in-time restore (rows written
# after the target). Same format. Optional; only meaningful with a target.
RESTORE_SENTINEL_ABSENT="${RESTORE_SENTINEL_ABSENT:-}"
RECOVERY_START_TIMEOUT="${RECOVERY_START_TIMEOUT:-300}"
PG_BIN="${PG_BIN:-$(pg_config --bindir 2>/dev/null || echo /usr/lib/postgresql/16/bin)}"

DRILL_START_EPOCH="$(date +%s)"
now_ms() { echo $(( $(date +%s%N) / 1000000 )); }
DRILL_START_MS="$(now_ms)"
DRILL_STARTED_AT="$(date -u +'%FT%TZ')"
DRILL_ID="$(date -u +%Y%m%dT%H%M%SZ)-$$-$(head -c 4 /dev/urandom | od -An -tx1 | tr -d ' \n')"
SCRATCH_ROOT=""
TARGET_EPOCH=""
DRILL_DIR=""
DRILL_TOKEN=""
RECOVERY_PGDATA=""
RECOVERY_SOCKET_DIR=""
RECOVERY_LOG=""
STARTED_PID=""
RESTORE_DONE_EPOCH=""
BOOT_DONE_EPOCH=""
VERIFY_DONE_EPOCH=""
RECEIPT_PATH=""
BACKUP_LABEL="" BACKUP_TYPE="" BACKUP_TS_START="" BACKUP_TS_STOP="" BACKUP_LSN_START="" BACKUP_LSN_STOP="" BACKUP_MANIFEST_SHA256=""
BL_LABEL="" BL_START_WAL="" BL_START_TIME="" BL_CHECKPOINT=""
RECOVERED_LSN="" RECOVERED_REPLAY_TS="" RECOVERED_TIMELINE="" RECOVERED_AT="" RECOVERY_LAG_SECONDS="" TARGET_REACHED="null" SECONDS_BEFORE_TARGET="null" RECOVERY_STOP_LINE=""
TABLE_CHECKS_JSON="[]" SENTINEL_CHECKS_JSON="[]" SENTINEL_ABSENT_JSON="[]" MIGRATION_JOURNAL="false" ORPHANS="" GAPS=""

log() { echo "[$(date +'%F %T')] $*" >&2; }

# ── receipt ──────────────────────────────────────────────────────────────────
script_sha256() { sha256sum "$SCRIPT_PATH" 2>/dev/null | cut -d' ' -f1; }

receipt_json() { # outcome detail
  local outcome="$1" detail="$2" now rto="null" restore_s="null" boot_s="null" verify_s="null" target_type="latest"
  now="$(now_ms)"
  # Millisecond measurements, reported as seconds (jq divides) so a fast drill
  # never rounds a real measurement down to 0.
  [ -n "$RESTORE_DONE_EPOCH" ] && restore_s=$(( RESTORE_DONE_EPOCH - DRILL_START_MS ))
  [ -n "$BOOT_DONE_EPOCH" ] && boot_s=$(( BOOT_DONE_EPOCH - RESTORE_DONE_EPOCH ))
  [ -n "$VERIFY_DONE_EPOCH" ] && verify_s=$(( VERIFY_DONE_EPOCH - BOOT_DONE_EPOCH ))
  # RTO = time from drill start until the recovered instance answered with
  # recovery complete (restore + boot). Verification time is reported apart.
  [ -n "$BOOT_DONE_EPOCH" ] && rto=$(( BOOT_DONE_EPOCH - DRILL_START_MS ))
  [ -n "$RECOVERY_TARGET_TIME" ] && target_type="time"
  local creds_present="false"
  jq -n \
    --arg drillId "$DRILL_ID" --arg outcome "$outcome" --arg detail "$detail" \
    --arg stanza "$STANZA" --arg recoveryDb "$RECOVERY_DB" --arg restoreSource "$RESTORE_SOURCE" \
    --arg targetType "$target_type" --arg targetTime "$RECOVERY_TARGET_TIME" \
    --arg backupLabel "$BACKUP_LABEL" --arg backupType "$BACKUP_TYPE" \
    --arg backupTsStart "$BACKUP_TS_START" --arg backupTsStop "$BACKUP_TS_STOP" \
    --arg backupLsnStart "$BACKUP_LSN_START" --arg backupLsnStop "$BACKUP_LSN_STOP" \
    --arg backupManifestSha256 "$BACKUP_MANIFEST_SHA256" \
    --arg blLabel "$BL_LABEL" --arg blStartWal "$BL_START_WAL" --arg blStartTime "$BL_START_TIME" --arg blCheckpoint "$BL_CHECKPOINT" \
    --arg recoveredLsn "$RECOVERED_LSN" --arg replayTs "$RECOVERED_REPLAY_TS" --arg timeline "$RECOVERED_TIMELINE" --arg recoveredAt "$RECOVERED_AT" \
    --argjson targetReached "$TARGET_REACHED" --argjson secondsBeforeTarget "$SECONDS_BEFORE_TARGET" --arg stopLine "$RECOVERY_STOP_LINE" \
    --arg lag "${RECOVERY_LAG_SECONDS:-}" \
    --arg drillStartedAt "$DRILL_STARTED_AT" --argjson restoreMs "$restore_s" --argjson bootMs "$boot_s" \
    --argjson verifyMs "$verify_s" --argjson rtoMs "$rto" --argjson totalMs "$(( now - DRILL_START_MS ))" \
    --argjson migrationJournal "$MIGRATION_JOURNAL" --argjson requiredTables "$TABLE_CHECKS_JSON" \
    --argjson sentinels "$SENTINEL_CHECKS_JSON" --argjson sentinelsAbsent "$SENTINEL_ABSENT_JSON" \
    --arg orphans "${ORPHANS:-}" --arg gaps "${GAPS:-}" \
    --arg imageDigest "$RECOVERY_IMAGE_DIGEST" --arg imageRepository "$RECOVERY_IMAGE_REPOSITORY" \
    --arg scriptSha256 "$(script_sha256)" --arg releaseCommit "$AIVO_RELEASE_COMMIT" \
    --argjson credsPresent "$creds_present" --arg host "$(hostname 2>/dev/null || echo unknown)" \
    --arg scratchRoot "${SCRATCH_ROOT:-}" --arg drillDir "${DRILL_DIR:-}" \
    --arg generatedAt "$(date -u +'%FT%TZ')" \
    '{
      schemaVersion: 1,
      kind: "aivo-restore-drill-receipt",
      drillId: $drillId,
      outcome: $outcome,
      detail: $detail,
      stanza: $stanza,
      recoveryDb: $recoveryDb,
      restoreSource: $restoreSource,
      requestedTarget: { type: $targetType, time: (if $targetTime == "" then null else $targetTime end) },
      backup: {
        label: $backupLabel, type: $backupType,
        timestampStart: $backupTsStart, timestampStop: $backupTsStop,
        lsnStart: $backupLsnStart, lsnStop: $backupLsnStop,
        manifestSha256: (if $backupManifestSha256 == "" then null else $backupManifestSha256 end),
        backupLabelFile: { label: $blLabel, startWal: $blStartWal, startTime: $blStartTime, checkpoint: $blCheckpoint }
      },
      recovered: {
        lsn: $recoveredLsn, lastReplayTimestamp: $replayTs, timelineId: $timeline,
        promotedAt: $recoveredAt, inRecovery: (if $recoveredLsn == "" then null else false end),
        targetReached: $targetReached, secondsBeforeTarget: $secondsBeforeTarget,
        recoveryStopLine: (if $stopLine == "" then null else $stopLine end)
      },
      measured: {
        drillStartedAt: $drillStartedAt,
        restoreSeconds: (if $restoreMs == null then null else ($restoreMs / 1000) end),
        bootSeconds: (if $bootMs == null then null else ($bootMs / 1000) end),
        verifySeconds: (if $verifyMs == null then null else ($verifyMs / 1000) end),
        rtoSeconds: (if $rtoMs == null then null else ($rtoMs / 1000) end),
        totalSeconds: ($totalMs / 1000),
        recoveryLagSeconds: (if $lag == "" then null else ($lag | tonumber) end)
      },
      checks: {
        migrationJournal: $migrationJournal, requiredTables: $requiredTables,
        sentinels: $sentinels, sentinelsAbsent: $sentinelsAbsent,
        orphanLearners: (if $orphans == "" then null else ($orphans | tonumber) end),
        auditChainGaps: (if $gaps == "" then null else ($gaps | tonumber) end)
      },
      image: { digest: $imageDigest, repository: (if $imageRepository == "" then null else $imageRepository end) },
      scriptSha256: $scriptSha256,
      releaseCommit: (if $releaseCommit == "" then null else $releaseCommit end),
      credentials: { sourceConnectionCredentialsPresent: $credsPresent, repositoryAccess: "read-only" },
      host: $host,
      scratchRoot: (if $scratchRoot == "" then null else $scratchRoot end),
      drillDir: (if $drillDir == "" then null else $drillDir end),
      generatedAt: $generatedAt
    }'
}

hmac_key() {
  if [ -n "$RESTORE_RECEIPT_HMAC_KEY" ]; then printf '%s' "$RESTORE_RECEIPT_HMAC_KEY"; return 0; fi
  if [ -n "$RESTORE_RECEIPT_HMAC_KEY_FILE" ] && [ -r "$RESTORE_RECEIPT_HMAC_KEY_FILE" ]; then tr -d '\n' <"$RESTORE_RECEIPT_HMAC_KEY_FILE"; return 0; fi
  return 1
}

# write_receipt OUTCOME DETAIL — persist receipt + sha256 (+ hmac) OUTSIDE the
# scratch root. Returns non-zero when the receipt could not be persisted.
write_receipt() {
  local outcome="$1" detail="${2:-}" body key
  case "$RESTORE_RECEIPT_DIR" in /*) ;; *) log "receipt dir must be absolute: $RESTORE_RECEIPT_DIR"; return 1 ;; esac
  if [ -n "$SCRATCH_ROOT" ] && path_within "$RESTORE_RECEIPT_DIR" "$SCRATCH_ROOT"; then
    log "receipt dir $RESTORE_RECEIPT_DIR is inside the scratch root — receipts must persist outside ephemeral scratch"; return 1
  fi
  mkdir -p "$RESTORE_RECEIPT_DIR" 2>/dev/null || { log "cannot create receipt dir $RESTORE_RECEIPT_DIR"; return 1; }
  RECEIPT_PATH="$RESTORE_RECEIPT_DIR/restore-receipt-${DRILL_ID}.json"
  body="$(receipt_json "$outcome" "$detail")" || { log "receipt JSON build failed"; return 1; }
  printf '%s\n' "$body" >"$RECEIPT_PATH" || { log "cannot write $RECEIPT_PATH"; return 1; }
  sha256sum "$RECEIPT_PATH" | cut -d' ' -f1 >"${RECEIPT_PATH%.json}.sha256"
  if key="$(hmac_key)"; then
    openssl dgst -sha256 -hmac "$key" "$RECEIPT_PATH" | awk '{print $NF}' >"${RECEIPT_PATH%.json}.hmac"
    printf '%s\n' "$RESTORE_RECEIPT_HMAC_KEY_ID" >"${RECEIPT_PATH%.json}.hmac-key-id"
  fi
  cp -f "$RECEIPT_PATH" "$RESTORE_RECEIPT_DIR/latest.json"
  cp -f "${RECEIPT_PATH%.json}.sha256" "$RESTORE_RECEIPT_DIR/latest.sha256"
  if [ -f "${RECEIPT_PATH%.json}.hmac" ]; then
    cp -f "${RECEIPT_PATH%.json}.hmac" "$RESTORE_RECEIPT_DIR/latest.hmac"
    cp -f "${RECEIPT_PATH%.json}.hmac-key-id" "$RESTORE_RECEIPT_DIR/latest.hmac-key-id"
  else
    local stale
    for stale in "$RESTORE_RECEIPT_DIR/latest.hmac" "$RESTORE_RECEIPT_DIR/latest.hmac-key-id"; do
      [ -e "$stale" ] && rm -f -- "$stale"
    done
  fi
  log "receipt → $RECEIPT_PATH ($outcome; sha256 $(cat "${RECEIPT_PATH%.json}.sha256")${key:+; hmac-signed})"
  return 0
}

# publish_receipt — server-side-apply the receipt (+ sidecars) into a ConfigMap
# through the Kubernetes API with the pod's ServiceAccount token. Skipped when
# RESTORE_RECEIPT_CONFIGMAP is empty. Non-zero on any failure.
publish_receipt() {
  [ -n "$RESTORE_RECEIPT_CONFIGMAP" ] || return 0
  local host="${KUBERNETES_SERVICE_HOST:-}" port="${KUBERNETES_SERVICE_PORT:-443}" ns token body hmac="" keyid="" url
  [ -n "$host" ] || { log "publish: KUBERNETES_SERVICE_HOST unset — not running in a pod"; return 1; }
  [ -r "$RESTORE_RECEIPT_SA_DIR/token" ] || { log "publish: no ServiceAccount token at $RESTORE_RECEIPT_SA_DIR"; return 1; }
  ns="$RESTORE_RECEIPT_CONFIGMAP_NAMESPACE"
  [ -n "$ns" ] || ns="$(cat "$RESTORE_RECEIPT_SA_DIR/namespace" 2>/dev/null || true)"
  [ -n "$ns" ] || { log "publish: cannot determine namespace"; return 1; }
  token="$(cat "$RESTORE_RECEIPT_SA_DIR/token")"
  [ -f "${RECEIPT_PATH%.json}.hmac" ] && hmac="$(cat "${RECEIPT_PATH%.json}.hmac")" && keyid="$(cat "${RECEIPT_PATH%.json}.hmac-key-id")"
  body="$(jq -n --arg name "$RESTORE_RECEIPT_CONFIGMAP" --arg ns "$ns" \
    --rawfile receipt "$RECEIPT_PATH" --arg sha "$(cat "${RECEIPT_PATH%.json}.sha256")" \
    --arg hmac "$hmac" --arg keyid "$keyid" --arg drillId "$DRILL_ID" \
    '{apiVersion:"v1", kind:"ConfigMap",
      metadata:{name:$name, namespace:$ns,
        labels:{"app.kubernetes.io/part-of":"aivo-platform","aivo.dev/component":"backup-dr"},
        annotations:{"aivo.dev/restore-drill-id":$drillId}},
      data:({"receipt.json":$receipt, "receipt.sha256":$sha}
            + (if $hmac == "" then {} else {"receipt.hmac":$hmac, "receipt.hmac-key-id":$keyid} end))}')"
  url="https://${host}:${port}/api/v1/namespaces/${ns}/configmaps/${RESTORE_RECEIPT_CONFIGMAP}?fieldManager=aivo-restore-drill&force=true"
  local curl_args=(-sS --fail-with-body -X PATCH -H "Authorization: Bearer ${token}" -H 'Content-Type: application/apply-patch+yaml' --data-binary "$body")
  [ -r "$RESTORE_RECEIPT_SA_DIR/ca.crt" ] && curl_args+=(--cacert "$RESTORE_RECEIPT_SA_DIR/ca.crt")
  if ! curl "${curl_args[@]}" "$url" >/dev/null; then
    log "publish: server-side apply of configmap/${RESTORE_RECEIPT_CONFIGMAP} in ${ns} FAILED"; return 1
  fi
  log "receipt published → configmap/${RESTORE_RECEIPT_CONFIGMAP} (namespace ${ns})"
}

# fail MSG — record a FAILED receipt and exit 1. Before the drill directory
# exists there is no cleanup handler, so a refusal never touches any path.
fail() {
  log "FAIL: $*"
  write_receipt "failed" "$*" || log "WARN: failed receipt could not be persisted"
  [ -n "$RECEIPT_PATH" ] && { publish_receipt || log "WARN: failed receipt could not be published"; }
  exit 1
}

# ── path validation helpers ──────────────────────────────────────────────────
path_within() { # child parent → 0 when child == parent or child is below parent
  local c="${1%/}" p="${2%/}"
  [ -z "$c" ] && c="/"; [ -z "$p" ] && p="/"
  [ "$c" = "$p" ] && return 0
  [ "$p" = "/" ] && return 0
  case "$c" in "$p"/*) return 0 ;; esac
  return 1
}

path_has_symlink_component() { # abs-path → 0 when any prefix is a symlink
  local p="$1" acc="" comp
  local -a parts
  IFS='/' read -r -a parts <<<"${p#/}"
  for comp in "${parts[@]}"; do
    [ -n "$comp" ] || continue
    acc="$acc/$comp"
    [ -L "$acc" ] && return 0
  done
  return 1
}

path_is_clean_absolute() { # abs, no '.'/'..' components, no empty components, no trailing slash
  local p="$1" comp
  local -a parts
  case "$p" in /*) ;; *) return 1 ;; esac
  [ "$p" = "/" ] && return 0
  case "$p" in */) return 1 ;; esac
  IFS='/' read -r -a parts <<<"${p#/}"
  for comp in "${parts[@]}"; do
    case "$comp" in ""|.|..) return 1 ;; esac
  done
  return 0
}

is_reserved_dir() { # refuse '/' and top-level system dirs as a scratch root
  case "$1" in
    /|/bin|/boot|/dev|/etc|/home|/lib|/lib32|/lib64|/media|/mnt|/opt|/proc|/root|/run|/sbin|/srv|/sys|/tmp|/usr|/var|/var/lib|/var/tmp|/var/run|/var/log|/var/lib/postgresql|/var/lib/pgsql|/usr/local|/usr/lib|/usr/share) return 0 ;;
  esac
  return 1
}

looks_like_cluster_dir() { # directory containing cluster markers
  local d="$1" m
  for m in PG_VERSION postmaster.pid postgresql.conf pg_wal global base; do
    [ -e "$d/$m" ] && return 0
  done
  return 1
}

# ── preflight (NO cleanup handler is installed while this runs) ──────────────
refuse_source_credentials() {
  local v
  for v in DATABASE_URL PGPASSWORD PGHOST PGHOSTADDR PGSERVICE PGPASSFILE STAGING_DB_URL STAGING_DB_PASSWORD STAGING_DB_USER STAGING_DB_HOST; do
    if [ -n "${!v:-}" ]; then
      fail "$v is set — the restore drill must hold NO source-cluster connection credentials (only read-only repository access)"
    fi
  done
  for v in RECOVERY_PGDATA RECOVERY_SOCKET_DIR RECOVERY_LOG; do
    local legacy="LEGACY_$v"
    if [ -n "${!legacy:-}" ]; then
      fail "$v is no longer an input: the recovery PGDATA/socket/log are derived from this invocation's drill directory under RESTORE_SCRATCH_ROOT (refusing a configurable path that could name a live cluster)"
    fi
  done
}

check_tools() {
  local c
  for c in jq sha256sum openssl; do command -v "$c" >/dev/null 2>&1 || fail "$c not found"; done
  for c in pg_ctl psql pg_controldata; do [ -x "$PG_BIN/$c" ] || fail "$PG_BIN/$c not found"; done
  case "$RESTORE_SOURCE" in
    pgbackrest) command -v pgbackrest >/dev/null 2>&1 || fail "pgbackrest not found" ;;
    basebackup-archive)
      [ -n "$RESTORE_BASEBACKUP_DIR" ] || fail "RESTORE_BASEBACKUP_DIR is required for RESTORE_SOURCE=basebackup-archive"
      [ -n "$RESTORE_WAL_ARCHIVE_DIR" ] || fail "RESTORE_WAL_ARCHIVE_DIR is required for RESTORE_SOURCE=basebackup-archive"
      [ -f "$RESTORE_BASEBACKUP_DIR/PG_VERSION" ] || fail "RESTORE_BASEBACKUP_DIR ($RESTORE_BASEBACKUP_DIR) is not a base backup (no PG_VERSION)"
      [ -d "$RESTORE_WAL_ARCHIVE_DIR" ] || fail "RESTORE_WAL_ARCHIVE_DIR ($RESTORE_WAL_ARCHIVE_DIR) is not a directory"
      ;;
    *) fail "unknown RESTORE_SOURCE '$RESTORE_SOURCE' (pgbackrest | basebackup-archive)" ;;
  esac
  [ -n "$RESTORE_RECEIPT_CONFIGMAP" ] && { command -v curl >/dev/null 2>&1 || fail "curl not found (needed to publish the receipt ConfigMap)"; }
  return 0
}

check_image_identity() {
  case "$RECOVERY_IMAGE_DIGEST" in
    sha256:[0-9a-f]*) ;;
    *) fail "RECOVERY_IMAGE_DIGEST '${RECOVERY_IMAGE_DIGEST:-<unset>}' is not a sha256 image digest — the drill must record the exact binary that produced its evidence (render the CronJob from the release manifest)" ;;
  esac
  local hex="${RECOVERY_IMAGE_DIGEST#sha256:}"
  [ "${#hex}" -eq 64 ] || fail "RECOVERY_IMAGE_DIGEST is not 64 hex chars"
  case "$hex" in *[!0-9a-f]*) fail "RECOVERY_IMAGE_DIGEST contains non-hex characters" ;; esac
  case "$hex" in *[!0]*) ;; *) fail "RECOVERY_IMAGE_DIGEST is the all-zero placeholder — not a release-manifest pin" ;; esac
}

check_sentinel_config() {
  [ -n "$RESTORE_SENTINEL" ] || fail "RESTORE_SENTINEL is required: at least one 'table:column:value' sentinel row must be asserted after restore"
  local entry st sc sv
  while IFS= read -r entry; do
    [ -n "$entry" ] || continue
    IFS=':' read -r st sc sv <<<"$entry"
    [[ "$st" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || fail "sentinel table '$st' is not a plain identifier"
    [[ "$sc" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || fail "sentinel column '$sc' is not a plain identifier"
    [ -n "$sv" ] || fail "sentinel '$entry' has no value"
  done <<<"$(printf '%s' "$RESTORE_SENTINEL;$RESTORE_SENTINEL_ABSENT" | tr ';' '\n')"
  local t
  for t in $REQUIRED_TABLES; do
    [[ "$t" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || fail "required table '$t' is not a plain identifier"
  done
}

validate_target_time() {
  [ -n "$RECOVERY_TARGET_TIME" ] || return 0
  TARGET_EPOCH="$(date -d "$RECOVERY_TARGET_TIME" +%s 2>/dev/null)" || fail "RECOVERY_TARGET_TIME '$RECOVERY_TARGET_TIME' is not a parseable timestamp"
  [ "$TARGET_EPOCH" -le "$DRILL_START_EPOCH" ] || fail "RECOVERY_TARGET_TIME '$RECOVERY_TARGET_TIME' is in the future"
}

source_paths() { # every path the scratch root must never equal/contain/live in
  local p
  local -a extra
  printf '%s\n' /var/lib/postgresql /var/lib/pgsql
  [ -n "${PGDATA:-}" ] && printf '%s\n' "$PGDATA"
  [ -n "${PGBACKREST_PG1_PATH:-}" ] && printf '%s\n' "$PGBACKREST_PG1_PATH"
  if [ -r /etc/pgbackrest/pgbackrest.conf ]; then
    sed -n 's/^[[:space:]]*pg1-path[[:space:]]*=[[:space:]]*//p' /etc/pgbackrest/pgbackrest.conf
  fi
  [ -n "$RESTORE_BASEBACKUP_DIR" ] && printf '%s\n' "$RESTORE_BASEBACKUP_DIR"
  [ -n "$RESTORE_WAL_ARCHIVE_DIR" ] && printf '%s\n' "$RESTORE_WAL_ARCHIVE_DIR"
  printf '%s\n' "$RESTORE_RECEIPT_DIR"
  IFS=':' read -r -a extra <<<"$RESTORE_SOURCE_PATHS"
  for p in "${extra[@]}"; do [ -n "$p" ] && printf '%s\n' "$p"; done
  return 0
}

validate_scratch_root() {
  local root="$RESTORE_SCRATCH_ROOT" parent anc p canon
  path_is_clean_absolute "$root" || fail "RESTORE_SCRATCH_ROOT '$root' must be an absolute, normalised path (no '.', '..', empty components or trailing slash)"
  is_reserved_dir "$root" && fail "RESTORE_SCRATCH_ROOT '$root' is / or a system directory — a dedicated scratch root is required"
  path_has_symlink_component "$root" && fail "RESTORE_SCRATCH_ROOT '$root' has a symlink in its path — refusing (canonical path would differ)"
  if [ -e "$root" ]; then
    canon="$(realpath -e -- "$root" 2>/dev/null || true)"
    [ "$canon" = "$root" ] || fail "RESTORE_SCRATCH_ROOT '$root' does not canonicalise to itself (got '${canon:-?}')"
  fi
  # Never a source path, never inside one, never containing one.
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    if path_within "$root" "$p" || path_within "$p" "$root"; then
      fail "RESTORE_SCRATCH_ROOT '$root' overlaps a protected source/input path '$p' — refusing"
    fi
  done < <(source_paths)
  # Never an existing cluster and never nested inside one: walk the root and
  # every ancestor for cluster markers.
  anc="$root"
  while :; do
    if [ -d "$anc" ] && looks_like_cluster_dir "$anc"; then
      if [ "$anc" = "$root" ]; then
        fail "RESTORE_SCRATCH_ROOT ($root) already contains a Postgres cluster (PG_VERSION/postmaster.pid/…) — refusing to touch it"
      fi
      fail "RESTORE_SCRATCH_ROOT ($root) is nested inside an existing Postgres cluster directory ($anc) — refusing"
    fi
    [ "$anc" = "/" ] && break
    anc="$(dirname -- "$anc")"
  done
  if [ -e "$root" ]; then
    [ -d "$root" ] || fail "RESTORE_SCRATCH_ROOT '$root' exists but is not a directory"
    local owner
    owner="$(stat -c %u -- "$root")"
    [ "$owner" = "$(id -u)" ] || fail "RESTORE_SCRATCH_ROOT '$root' is owned by uid $owner, not the invoking uid $(id -u) — a dedicated root owned by this drill is required"
    case "$(stat -c %a -- "$root")" in *[2367]) fail "RESTORE_SCRATCH_ROOT '$root' is world-writable — refusing a shared root" ;; esac
  else
    parent="$(dirname -- "$root")"
    [ -d "$parent" ] || fail "RESTORE_SCRATCH_ROOT parent '$parent' does not exist — the dedicated volume is not mounted"
    [ -w "$parent" ] || fail "RESTORE_SCRATCH_ROOT parent '$parent' is not writable by uid $(id -u)"
    mkdir -m 0700 -- "$root" || fail "could not create RESTORE_SCRATCH_ROOT '$root'"
    [ -L "$root" ] && fail "RESTORE_SCRATCH_ROOT '$root' became a symlink during creation — refusing"
    log "created dedicated scratch root $root (0700, uid $(id -u))"
  fi
  # The recovery instance listens on a Unix socket inside the drill dir; the
  # kernel limits socket paths to 107 bytes. Refuse a root that would overflow
  # it instead of failing later inside the booted instance.
  local sock_len=$(( ${#root} + 1 + 6 + ${#DRILL_ID} + 6 + 10 + ${#RECOVERY_PORT} ))
  [ "$sock_len" -le 107 ] || fail "RESTORE_SCRATCH_ROOT '$root' is too deep: the recovery socket path would be ${sock_len} bytes (Unix socket limit 107) — use a shorter dedicated root"
  SCRATCH_ROOT="$root"
}

# create_drill_dir — the ONLY place this drill may write. Unique per invocation,
# 0700, carries an ownership token that cleanup re-reads before acting.
create_drill_dir() {
  local d="$SCRATCH_ROOT/drill-$DRILL_ID"
  [ -e "$d" ] && fail "drill directory $d already exists — refusing to reuse a directory this invocation did not create"
  mkdir -m 0700 -- "$d" || fail "could not create drill directory $d"
  [ -L "$d" ] && fail "drill directory $d is a symlink — refusing"
  [ "$(stat -c %u -- "$d")" = "$(id -u)" ] || fail "drill directory $d is not owned by uid $(id -u)"
  DRILL_TOKEN="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  printf '%s\npid=%s\nstarted=%s\n' "$DRILL_TOKEN" "$$" "$DRILL_STARTED_AT" >"$d/.aivo-restore-drill-owner"
  DRILL_DIR="$d"
  RECOVERY_PGDATA="$d/pgdata"
  RECOVERY_SOCKET_DIR="$d/sock"
  RECOVERY_LOG="$d/pg.log"
  mkdir -m 0700 -- "$RECOVERY_PGDATA" "$RECOVERY_SOCKET_DIR"
  log "drill directory $DRILL_DIR (token $(printf '%s' "$DRILL_TOKEN" | cut -c1-8)…)"
}

# ── cleanup — installed ONLY after create_drill_dir succeeded ─────────────────
cleanup() {
  set +e
  [ -n "$DRILL_DIR" ] || return 0
  case "$DRILL_DIR" in "$SCRATCH_ROOT"/drill-*) ;; *) log "cleanup: $DRILL_DIR is not under the scratch root — leaving it"; return 0 ;; esac
  if [ -L "$DRILL_DIR" ] || [ ! -d "$DRILL_DIR" ]; then log "cleanup: $DRILL_DIR is not a directory this invocation owns — leaving it"; return 0; fi
  local tok
  tok="$(head -n1 -- "$DRILL_DIR/.aivo-restore-drill-owner" 2>/dev/null)"
  if [ -z "$tok" ] || [ "$tok" != "$DRILL_TOKEN" ]; then
    log "cleanup: ownership token mismatch on $DRILL_DIR — leaving it untouched"; return 0
  fi
  # Stop ONLY the postmaster this invocation launched.
  if [ -n "$STARTED_PID" ] && [ -f "$RECOVERY_PGDATA/postmaster.pid" ]; then
    local pid
    pid="$(head -n1 -- "$RECOVERY_PGDATA/postmaster.pid" 2>/dev/null)"
    if [ "$pid" = "$STARTED_PID" ] && kill -0 "$pid" 2>/dev/null; then
      log "cleanup: stopping recovery instance pid $pid"
      "$PG_BIN/pg_ctl" -D "$RECOVERY_PGDATA" -m immediate -w -t 60 stop >/dev/null 2>&1 \
        || { kill -KILL "$pid" 2>/dev/null; log "cleanup: pg_ctl stop failed; sent SIGKILL to $pid"; }
    fi
  fi
  rm -rf -- "$DRILL_DIR"
  log "cleanup: removed $DRILL_DIR"
}

# ── restore ──────────────────────────────────────────────────────────────────
psql_r() {
  # Query the RECOVERED instance over its dedicated local socket. ON_ERROR_STOP
  # makes a SQL error a non-zero exit, never a swallowed 0.
  # (PGSERVICE/PGHOST/… are refused in preflight, so libpq cannot be steered
  #  anywhere but this socket; an EMPTY PGSERVICE would itself break libpq.)
  # SQL arrives on stdin (here-string): psql interpolates :'var' only for
  # script input, never for -c, so every value is bound with -v, never inlined.
  PGOPTIONS='' "$PG_BIN/psql" -X -q -v ON_ERROR_STOP=1 -h "$RECOVERY_SOCKET_DIR" -p "$RECOVERY_PORT" -U "$RECOVERY_SUPERUSER" -tA "$@"
}

select_backup_set() {
  local info sel
  info="$(pgbackrest --stanza="$STANZA" info --output=json 2>/dev/null)" || fail "pgbackrest info failed for stanza '$STANZA'"
  if [ -n "$RECOVERY_TARGET_TIME" ]; then
    sel="$(printf '%s' "$info" | jq -c --argjson t "$TARGET_EPOCH" '[.[0].backup[]? | select(.timestamp.stop <= $t)] | last // empty')"
    [ -n "$sel" ] || fail "no backup set of stanza '$STANZA' ends before target $RECOVERY_TARGET_TIME"
  else
    sel="$(printf '%s' "$info" | jq -c '.[0].backup[]? // empty' | tail -n1)"
    [ -n "$sel" ] || fail "stanza '$STANZA' has no backup sets"
  fi
  BACKUP_LABEL="$(printf '%s' "$sel" | jq -r '.label // empty')"
  BACKUP_TYPE="$(printf '%s' "$sel" | jq -r '.type // empty')"
  BACKUP_TS_START="$(printf '%s' "$sel" | jq -r '(.timestamp.start // empty) | if type=="number" then todate else . end')"
  BACKUP_TS_STOP="$(printf '%s' "$sel" | jq -r '(.timestamp.stop // empty) | if type=="number" then todate else . end')"
  BACKUP_LSN_START="$(printf '%s' "$sel" | jq -r '.lsn.start // empty')"
  BACKUP_LSN_STOP="$(printf '%s' "$sel" | jq -r '.lsn.stop // empty')"
  [ -n "$BACKUP_LABEL" ] || fail "selected backup set has no label"
  log "selected backup set $BACKUP_LABEL ($BACKUP_TYPE, $BACKUP_TS_START → $BACKUP_TS_STOP, lsn $BACKUP_LSN_START → $BACKUP_LSN_STOP)"
}

read_backup_label_file() {
  local f="$RECOVERY_PGDATA/backup_label"
  [ -f "$f" ] || return 0
  BL_LABEL="$(sed -n 's/^LABEL: //p' "$f" | head -1)"
  BL_START_WAL="$(sed -n 's/^START WAL LOCATION: \([^ ]*\).*/\1/p' "$f" | head -1)"
  BL_START_TIME="$(sed -n 's/^START TIME: //p' "$f" | head -1)"
  BL_CHECKPOINT="$(sed -n 's/^CHECKPOINT LOCATION: //p' "$f" | head -1)"
  [ -f "$RECOVERY_PGDATA/backup_manifest" ] && BACKUP_MANIFEST_SHA256="$(sha256sum "$RECOVERY_PGDATA/backup_manifest" | cut -d' ' -f1)"
  return 0
}

write_recovery_conf() {
  # Recovery must run standalone: pin our scratch socket/port and strip any
  # source-cluster reachability. postgresql.auto.conf is read last, so these
  # override whatever the restored postgresql.conf carries.
  {
    echo "port = $RECOVERY_PORT"
    echo "unix_socket_directories = '$RECOVERY_SOCKET_DIR'"
    echo "listen_addresses = ''"          # local socket only — never reachable off-box
    echo "archive_mode = off"             # a restored drill never ships WAL anywhere
    echo "hot_standby = on"
    echo "primary_conninfo = ''"          # never stream from the source
    echo "log_min_messages = warning"
  } >>"$RECOVERY_PGDATA/postgresql.auto.conf"
}

restore_backup() {
  log "Restoring ($RESTORE_SOURCE) into isolated PGDATA '$RECOVERY_PGDATA' …"
  case "$RESTORE_SOURCE" in
    pgbackrest)
      select_backup_set
      local args=(--stanza="$STANZA" --pg1-path="$RECOVERY_PGDATA" --set="$BACKUP_LABEL" --target-action=promote)
      if [ -n "$RECOVERY_TARGET_TIME" ]; then
        args+=(--type=time "--target=$RECOVERY_TARGET_TIME")
      else
        args+=(--type=default)
      fi
      pgbackrest "${args[@]}" restore || fail "pgbackrest restore of set $BACKUP_LABEL failed"
      ;;
    basebackup-archive)
      cp -a -- "$RESTORE_BASEBACKUP_DIR/." "$RECOVERY_PGDATA/" || fail "copying base backup into the drill PGDATA failed"
      rm -f -- "$RECOVERY_PGDATA/postmaster.pid" "$RECOVERY_PGDATA/postmaster.opts"
      mkdir -p -m 0700 -- "$RECOVERY_PGDATA/pg_wal/archive_status"
      chmod 0700 -- "$RECOVERY_PGDATA"
      BACKUP_TYPE="base"
      {
        echo "restore_command = 'cp \"$RESTORE_WAL_ARCHIVE_DIR/%f\" \"%p\"'"
        echo "recovery_target_action = 'promote'"
        if [ -n "$RECOVERY_TARGET_TIME" ]; then
          echo "recovery_target_time = '$RECOVERY_TARGET_TIME'"
          echo "recovery_target_inclusive = on"
        fi
      } >>"$RECOVERY_PGDATA/postgresql.auto.conf"
      touch -- "$RECOVERY_PGDATA/recovery.signal"
      ;;
  esac
  read_backup_label_file
  if [ "$RESTORE_SOURCE" = "basebackup-archive" ]; then
    BACKUP_LABEL="${BL_LABEL:-basebackup}"
    BACKUP_TS_START="$BL_START_TIME"
    BACKUP_LSN_START="$BL_START_WAL"
  fi
  [ -n "$BACKUP_LABEL" ] || fail "restored PGDATA carries no backup identity (no backup label)"
  write_recovery_conf
  RESTORE_DONE_EPOCH="$(now_ms)"
  log "restore populated PGDATA in $(( (RESTORE_DONE_EPOCH - DRILL_START_MS) / 1000 ))s (backup_label: ${BL_LABEL:-n/a}, start WAL ${BL_START_WAL:-n/a})"
}

start_and_wait_recovery() {
  log "Booting recovery instance on port $RECOVERY_PORT …"
  rm -f -- "$RECOVERY_PGDATA/postmaster.pid"
  local rc=0
  "$PG_BIN/pg_ctl" -D "$RECOVERY_PGDATA" -l "$RECOVERY_LOG" -w -t "$RECOVERY_START_TIMEOUT" start >/dev/null 2>&1 || rc=$?
  # Whatever pg_ctl reported, a postmaster.pid inside OUR pgdata written by this
  # start attempt names the process cleanup may stop.
  [ -f "$RECOVERY_PGDATA/postmaster.pid" ] && STARTED_PID="$(head -n1 -- "$RECOVERY_PGDATA/postmaster.pid" 2>/dev/null || true)"
  if [ "$rc" -ne 0 ]; then
    log "pg_ctl start failed (rc=$rc); log tail:"; tail -n 30 -- "$RECOVERY_LOG" >&2 2>/dev/null || true
    local reason
    reason="$(grep -E 'FATAL|PANIC' -- "$RECOVERY_LOG" 2>/dev/null | tail -n1 | sed 's/^[^A-Z]*//' || true)"
    fail "recovery instance failed to start${reason:+: $reason}"
  fi
  # Wait until recovery is COMPLETE (promoted): pg_is_in_recovery() → false.
  local waited=0 in_rec
  while :; do
    if in_rec="$(psql_r -d "$RECOVERY_DB" <<<"SELECT pg_is_in_recovery();" 2>/dev/null)"; then
      [ "$in_rec" = "f" ] && break
    fi
    if [ -z "$STARTED_PID" ] || ! kill -0 "$STARTED_PID" 2>/dev/null; then
      tail -n 30 -- "$RECOVERY_LOG" >&2 2>/dev/null || true
      fail "recovery instance exited before recovery completed"
    fi
    waited=$((waited + 2)); sleep 2
    if [ "$waited" -ge "$RECOVERY_START_TIMEOUT" ]; then
      log "recovery log tail:"; tail -n 30 -- "$RECOVERY_LOG" >&2 2>/dev/null || true
      fail "recovery did not complete within ${RECOVERY_START_TIMEOUT}s (last state: in_recovery=${in_rec:-unreachable})"
    fi
  done
  BOOT_DONE_EPOCH="$(now_ms)"
  RECOVERED_LSN="$(psql_r -d "$RECOVERY_DB" <<<"SELECT coalesce(pg_last_wal_replay_lsn()::text, '');")" || fail "could not read pg_last_wal_replay_lsn()"
  [ -n "$RECOVERED_LSN" ] || fail "pg_last_wal_replay_lsn() is NULL — the instance did not go through recovery (this is not a restored cluster)"
  RECOVERED_REPLAY_TS="$(psql_r -d "$RECOVERY_DB" <<<"SELECT coalesce(to_char(pg_last_xact_replay_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"'), '');")" || fail "could not read pg_last_xact_replay_timestamp()"
  RECOVERED_TIMELINE="$(psql_r -d "$RECOVERY_DB" <<<"SELECT timeline_id FROM pg_control_checkpoint();")" || fail "could not read the control-file timeline"
  RECOVERED_AT="$(date -u +'%FT%TZ')"
  # Postgres's own account of where and why recovery stopped (PITR evidence:
  # "recovery stopping before/after commit of transaction … time …").
  RECOVERY_STOP_LINE="$(grep -E 'recovery stopping|redo done at|recovery ended|last completed transaction' -- "$RECOVERY_LOG" 2>/dev/null | sed -E 's/^[^A-Z]*(LOG|FATAL|WARNING):  //' | tr '\n' ' ' | sed 's/ *$//' || true)"
  [ -n "$RECOVERY_STOP_LINE" ] && log "recovery: $RECOVERY_STOP_LINE"
  if [ -n "$RECOVERED_REPLAY_TS" ]; then
    RECOVERY_LAG_SECONDS="$(psql_r -d "$RECOVERY_DB" <<<"SELECT floor(extract(epoch FROM (now() - pg_last_xact_replay_timestamp())))::bigint;")" || fail "could not measure recovery lag"
  else
    fail "pg_last_xact_replay_timestamp() is NULL — no committed transaction was replayed; the backup/WAL chain carries no recoverable transaction evidence"
  fi
  if [ -n "$RECOVERY_TARGET_TIME" ]; then
    # Landed at or before the requested target?
    local before
    before="$(psql_r -d "$RECOVERY_DB" -v t="$RECOVERY_TARGET_TIME" <<<"SELECT floor(extract(epoch FROM (:'t'::timestamptz - pg_last_xact_replay_timestamp())))::bigint;")" || fail "could not compare replay timestamp with the target"
    SECONDS_BEFORE_TARGET="$before"
    if [ "$before" -ge 0 ]; then TARGET_REACHED="true"; else TARGET_REACHED="false"; fi
    [ "$TARGET_REACHED" = "true" ] || fail "recovered past the requested target: last replayed transaction $RECOVERED_REPLAY_TS is after $RECOVERY_TARGET_TIME"
  fi
  log "Recovery complete. LSN=$RECOVERED_LSN lastReplay=${RECOVERED_REPLAY_TS} timeline=$RECOVERED_TIMELINE lag=${RECOVERY_LAG_SECONDS}s (RTO $(( (BOOT_DONE_EPOCH - DRILL_START_MS) / 1000 ))s)"
}

# ── verification against the RECOVERED database ─────────────────────────────
verify_integrity() {
  log "Verifying the RESTORED database '$RECOVERY_DB' …"

  # 1) Migration journal MUST be present — a restored app DB without it is not
  #    the schema we run. (SQL error here fails via ON_ERROR_STOP.)
  local mig
  mig="$(psql_r -d "$RECOVERY_DB" <<<"SELECT to_regclass('public.__drizzle_migrations') IS NOT NULL;")" || fail "migration journal query failed (SQL error)"
  [ "$mig" = "t" ] || fail "migration journal (__drizzle_migrations) missing in restored DB"
  MIGRATION_JOURNAL="true"

  # 2) Required spine tables MUST exist AND be non-empty.
  local t exists rows
  for t in $REQUIRED_TABLES; do
    exists="$(psql_r -d "$RECOVERY_DB" -v t="public.$t" <<<"SELECT to_regclass(:'t') IS NOT NULL;")" || fail "table existence query failed for $t (SQL error)"
    [ "$exists" = "t" ] || fail "required table missing: $t"
    rows="$(psql_r -d "$RECOVERY_DB" <<<"SELECT count(*) FROM \"$t\";")" || fail "row count failed for $t (SQL error)"
    TABLE_CHECKS_JSON="$(printf '%s' "$TABLE_CHECKS_JSON" | jq -c --arg t "$t" --argjson n "$rows" '. + [{table:$t, rows:$n}]')"
    log "  $t: $rows rows"
    [ "$rows" -gt 0 ] || fail "required spine table is EMPTY after restore: $t"
  done

  # 3) REQUIRED sentinels survived (proves this backup carries the expected
  #    data, not just arbitrary non-empty tables) — and, for PITR, rows
  #    written after the target are ABSENT.
  local entry st sc sv found
  while IFS= read -r entry; do
    [ -n "$entry" ] || continue
    IFS=':' read -r st sc sv <<<"$entry"
    found="$(psql_r -d "$RECOVERY_DB" -v v="$sv" <<<"SELECT count(*) FROM \"$st\" WHERE \"$sc\"::text = :'v';")" || fail "sentinel query failed for $st.$sc (SQL error)"
    SENTINEL_CHECKS_JSON="$(printf '%s' "$SENTINEL_CHECKS_JSON" | jq -c --arg t "$st" --arg c "$sc" --arg v "$sv" --argjson n "$found" '. + [{table:$t, column:$c, value:$v, rows:$n, found:($n > 0)}]')"
    [ "$found" -gt 0 ] || fail "REQUIRED sentinel not found after restore: $st.$sc=$sv"
    log "  sentinel present: $st.$sc=$sv ($found)"
  done <<<"$(printf '%s' "$RESTORE_SENTINEL" | tr ';' '\n')"
  while IFS= read -r entry; do
    [ -n "$entry" ] || continue
    IFS=':' read -r st sc sv <<<"$entry"
    found="$(psql_r -d "$RECOVERY_DB" -v v="$sv" <<<"SELECT count(*) FROM \"$st\" WHERE \"$sc\"::text = :'v';")" || fail "absent-sentinel query failed for $st.$sc (SQL error)"
    SENTINEL_ABSENT_JSON="$(printf '%s' "$SENTINEL_ABSENT_JSON" | jq -c --arg t "$st" --arg c "$sc" --arg v "$sv" --argjson n "$found" '. + [{table:$t, column:$c, value:$v, rows:$n, found:($n > 0)}]')"
    [ "$found" -eq 0 ] || fail "sentinel that must be ABSENT after the target is present: $st.$sc=$sv ($found rows) — recovery overshot the target"
    log "  sentinel absent (as required after target): $st.$sc=$sv"
  done <<<"$(printf '%s' "$RESTORE_SENTINEL_ABSENT" | tr ';' '\n')"

  # 4) Referential integrity: no learners orphaned from tenants.
  ORPHANS="$(psql_r -d "$RECOVERY_DB" <<<"SELECT count(*) FROM learners l LEFT JOIN tenants t ON t.id = l.tenant_id WHERE t.id IS NULL;")" || fail "referential-integrity query failed (SQL error)"
  [ "$ORPHANS" = "0" ] || fail "referential integrity broken: $ORPHANS learners without a tenant"

  # 5) Audit hash-chain contiguity per tenant. No `|| echo 0` — a SQL error
  #    propagates and fails the drill.
  GAPS="$(psql_r -d "$RECOVERY_DB" <<<"SELECT count(*) FROM (SELECT seq - lag(seq) OVER (PARTITION BY tenant_id ORDER BY seq) d FROM audit_events) x WHERE d > 1;")" || fail "audit-chain query failed (SQL error)"
  [ "$GAPS" = "0" ] || fail "audit chain has $GAPS sequence gaps after restore"
  VERIFY_DONE_EPOCH="$(now_ms)"
}

# ── main ─────────────────────────────────────────────────────────────────────
# Preflight first. NO trap is installed here: a refusal exits without touching
# any path or process.
refuse_source_credentials
check_tools
check_image_identity
check_sentinel_config
validate_target_time
validate_scratch_root
create_drill_dir
# Only now does a cleanup handler exist — and it can only ever act on
# $DRILL_DIR (token-verified) and the postmaster it launched.
trap cleanup EXIT

restore_backup
start_and_wait_recovery
verify_integrity
if ! write_receipt "passed" "restore verified against a booted recovery instance of backup $BACKUP_LABEL"; then
  log "RESTORE VERIFICATION PASSED but the receipt could not be persisted — no evidence, no pass"; exit 3
fi
if ! publish_receipt; then
  log "RESTORE VERIFICATION PASSED but the receipt could not be published — the promotion gate will not see it"; exit 3
fi
log "RESTORE VERIFICATION PASSED — a booted recovery of backup '$BACKUP_LABEL' (stanza '$STANZA') holds the expected data. RTO $(( (BOOT_DONE_EPOCH - DRILL_START_MS) / 1000 ))s, recovery lag ${RECOVERY_LAG_SECONDS}s."
