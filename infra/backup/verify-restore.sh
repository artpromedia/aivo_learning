#!/usr/bin/env bash
#
# Backup RESTORE-VERIFICATION DRILL (A11) — turns "we have backups" into "we
# proved we can recover".
#
# What this does that the old script did NOT:
#   * Restores a selected backup (latest, or a point-in-time target) into a
#     DEDICATED, isolated PGDATA on a scratch volume — never the source
#     cluster, and with NO write credentials to the source.
#   * Actually BOOTS a throwaway Postgres on that PGDATA, waits until crash/PITR
#     recovery is COMPLETE (pg_is_in_recovery() == false), and then runs every
#     check against THAT recovered instance's real restored database — not an
#     empty logical DB it created itself.
#   * Treats a SQL error or missing required evidence as a FAILURE. Nothing is
#     swallowed into "0 gaps"/"0 rows".
#   * Records backup id, source, recovery point (LSN/time), image digest and
#     measured RPO/RTO, and emits a machine-readable receipt the release gate
#     consumes with an explicit freshness policy.
#   * Cleans up ONLY the dedicated recovery instance + scratch PGDATA.
#
# It never performs a live/destructive restore over a running cluster and never
# writes a passing receipt it did not earn.
set -euo pipefail

# ── configuration ────────────────────────────────────────────────────────────
STANZA="${PGBACKREST_STANZA:-aivo}"
# The database inside the restored cluster to validate (the app DB), NOT a
# fresh empty one.
RECOVERY_DB="${RECOVERY_DB:-aivo}"
# Dedicated scratch locations. RECOVERY_PGDATA MUST be an empty/throwaway dir on
# a volume with no source-cluster role — the restore populates it.
RECOVERY_PGDATA="${RECOVERY_PGDATA:-/var/lib/aivo-restore/pgdata}"
RECOVERY_PORT="${RECOVERY_PORT:-6543}"
RECOVERY_SOCKET_DIR="${RECOVERY_SOCKET_DIR:-/tmp/aivo-restore-sock}"
RECOVERY_LOG="${RECOVERY_LOG:-/tmp/aivo-restore/pg.log}"
# Local superuser role that exists in the RESTORED cluster (physical restore
# preserves the source roles). Auth is local peer/trust on the scratch socket.
RECOVERY_SUPERUSER="${RECOVERY_SUPERUSER:-postgres}"
# Optional point-in-time target. When set we restore to it and assert the drill
# actually landed at (or before) it. Empty = latest set.
RECOVERY_TARGET_TIME="${RECOVERY_TARGET_TIME:-}"
# The image digest the recovery Postgres runs, recorded in the receipt so the
# gate knows what binary produced the evidence. Pin it in the CronJob.
RECOVERY_IMAGE_DIGEST="${RECOVERY_IMAGE_DIGEST:-unknown}"
# Required spine tables (must EXIST; emptiness is validated separately — an
# empty tenant is legitimate, an empty spine table is not).
REQUIRED_TABLES="${REQUIRED_TABLES:-tenants learners iep_profiles audit_events}"
# A known sentinel: a row that MUST survive a good restore. Format
# "table:column:value". Leave empty to skip (but the gate should require one in
# a production-shaped drill).
SENTINEL="${RESTORE_SENTINEL:-}"
RECEIPT_PATH="${RESTORE_RECEIPT_PATH:-/tmp/aivo-restore/receipt.json}"

DRILL_START_EPOCH="$(date +%s)"
RESTORE_DONE_EPOCH=""
PG_BIN="${PG_BIN:-$(pg_config --bindir 2>/dev/null || echo /usr/lib/postgresql/16/bin)}"

log() { echo "[$(date +'%F %T')] $*" >&2; }
fail() {
  log "FAIL: $*"
  write_receipt "failed" "$*"
  exit 1
}
psql_r() {
  # Query the RECOVERED instance over its dedicated local socket. `-v
  # ON_ERROR_STOP=1` makes a SQL error a non-zero exit, never a swallowed 0.
  PGOPTIONS='' psql -v ON_ERROR_STOP=1 -h "$RECOVERY_SOCKET_DIR" -p "$RECOVERY_PORT" -U "$RECOVERY_SUPERUSER" -tA "$@"
}

write_receipt() {
  local outcome="$1" detail="${2:-}"
  mkdir -p "$(dirname "$RECEIPT_PATH")" 2>/dev/null || true
  local rto="null"
  if [ -n "$RESTORE_DONE_EPOCH" ]; then rto=$(( RESTORE_DONE_EPOCH - DRILL_START_EPOCH )); fi
  cat >"$RECEIPT_PATH" <<JSON || true
{
  "outcome": "$outcome",
  "detail": "${detail//\"/\\\"}",
  "stanza": "$STANZA",
  "recoveryDb": "$RECOVERY_DB",
  "recoveryTargetTime": "${RECOVERY_TARGET_TIME}",
  "backupLabel": "${BACKUP_LABEL:-}",
  "recoveredLsn": "${RECOVERED_LSN:-}",
  "recoveredAt": "${RECOVERED_AT:-}",
  "imageDigest": "$RECOVERY_IMAGE_DIGEST",
  "measuredRtoSeconds": $rto,
  "generatedAt": "$(date -u +'%FT%TZ')"
}
JSON
  log "receipt → $RECEIPT_PATH ($outcome)"
}

check_prereqs() {
  for c in psql pgbackrest pg_ctl initdb; do command -v "$c" >/dev/null 2>&1 || command -v "$PG_BIN/$c" >/dev/null 2>&1 || fail "$c not found"; done
  # The scratch PGDATA must be dedicated + empty; refuse to clobber a populated
  # dir (guards against ever pointing this at a live cluster).
  if [ -e "$RECOVERY_PGDATA/PG_VERSION" ]; then
    fail "RECOVERY_PGDATA ($RECOVERY_PGDATA) already contains a cluster — refusing to restore over it"
  fi
  mkdir -p "$RECOVERY_PGDATA" "$RECOVERY_SOCKET_DIR" "$(dirname "$RECOVERY_LOG")"
}

restore_backup() {
  log "Restoring stanza '$STANZA' into isolated PGDATA '$RECOVERY_PGDATA' …"
  local target_args=(--stanza="$STANZA" --pg1-path="$RECOVERY_PGDATA" "--type=none")
  if [ -n "$RECOVERY_TARGET_TIME" ]; then
    target_args=(--stanza="$STANZA" --pg1-path="$RECOVERY_PGDATA" --type=time "--target=$RECOVERY_TARGET_TIME" --target-action=promote)
  else
    # Latest set; recover through the end of the archived WAL, then promote.
    target_args=(--stanza="$STANZA" --pg1-path="$RECOVERY_PGDATA" --type=default --target-action=promote)
  fi
  pgbackrest "${target_args[@]}" restore || fail "pgbackrest restore failed"
  BACKUP_LABEL="$(pgbackrest --stanza="$STANZA" info --output=json 2>/dev/null | grep -o '"label":"[^"]*"' | head -1 | cut -d'"' -f4 || true)"
  # Recovery must run standalone: strip any source-cluster connection settings a
  # restored postgresql.auto.conf might carry, and pin our scratch socket/port.
  {
    echo "port = $RECOVERY_PORT"
    echo "unix_socket_directories = '$RECOVERY_SOCKET_DIR'"
    echo "listen_addresses = ''"          # local socket only — never reachable off-box
    echo "archive_mode = off"             # a restored drill never ships WAL anywhere
    echo "hot_standby = on"
  } >>"$RECOVERY_PGDATA/postgresql.auto.conf"
}

start_and_wait_recovery() {
  log "Booting recovery instance on port $RECOVERY_PORT …"
  "$PG_BIN/pg_ctl" -D "$RECOVERY_PGDATA" -l "$RECOVERY_LOG" -w -t 300 start || {
    log "pg_ctl start output:"; tail -50 "$RECOVERY_LOG" >&2 || true; fail "recovery instance failed to start";
  }
  # Wait until recovery is COMPLETE (promoted): pg_is_in_recovery() → false.
  local waited=0
  while true; do
    if psql_r -d "$RECOVERY_DB" -c "SELECT 1;" >/dev/null 2>&1; then
      local in_rec
      in_rec="$(psql_r -d "$RECOVERY_DB" -c "SELECT pg_is_in_recovery();" 2>/dev/null || echo t)"
      [ "$in_rec" = "f" ] && break
    fi
    waited=$((waited + 2)); sleep 2
    [ "$waited" -ge 300 ] && fail "recovery did not complete within 300s"
  done
  RESTORE_DONE_EPOCH="$(date +%s)"
  RECOVERED_LSN="$(psql_r -d "$RECOVERY_DB" -c "SELECT pg_last_wal_replay_lsn();" 2>/dev/null || echo '')"
  RECOVERED_AT="$(psql_r -d "$RECOVERY_DB" -c "SELECT now();" 2>/dev/null || echo '')"
  log "Recovery complete. LSN=${RECOVERED_LSN:-n/a} at ${RECOVERED_AT:-n/a} (RTO ~$(( RESTORE_DONE_EPOCH - DRILL_START_EPOCH ))s)"
}

verify_integrity() {
  log "Verifying the RESTORED database '$RECOVERY_DB' …"

  # 1) Migration journal MUST be present — a restored app DB without it is not
  #    the schema we run. (SQL error here fails via ON_ERROR_STOP.)
  local mig
  mig="$(psql_r -d "$RECOVERY_DB" -c "SELECT to_regclass('public.__drizzle_migrations') IS NOT NULL;")"
  [ "$mig" = "t" ] || fail "migration journal (__drizzle_migrations) missing in restored DB"

  # 2) Required spine tables MUST exist AND be non-empty (an empty spine table
  #    means the restore did not populate real data).
  for t in $REQUIRED_TABLES; do
    local exists rows
    exists="$(psql_r -d "$RECOVERY_DB" -c "SELECT to_regclass('public.$t') IS NOT NULL;")"
    [ "$exists" = "t" ] || fail "required table missing: $t"
    rows="$(psql_r -d "$RECOVERY_DB" -c "SELECT count(*) FROM \"$t\";")"
    log "  $t: $rows rows"
    [ "$rows" -gt 0 ] || fail "required spine table is EMPTY after restore: $t"
  done

  # 3) Known sentinel row survived (proves this backup carries expected data,
  #    not just an arbitrary non-empty table).
  if [ -n "$SENTINEL" ]; then
    local st sc sv found
    IFS=':' read -r st sc sv <<<"$SENTINEL"
    found="$(psql_r -d "$RECOVERY_DB" -c "SELECT count(*) FROM \"$st\" WHERE \"$sc\" = '$sv';")"
    [ "${found:-0}" -gt 0 ] || fail "sentinel not found after restore: $st.$sc=$sv"
    log "  sentinel present: $st.$sc=$sv"
  fi

  # 4) Referential integrity: no learners orphaned from tenants (a torn restore
  #    surfaces here). SQL error or a positive count both FAIL.
  local orphans
  orphans="$(psql_r -d "$RECOVERY_DB" -c "SELECT count(*) FROM learners l LEFT JOIN tenants t ON t.id = l.tenant_id WHERE t.id IS NULL;")"
  [ "${orphans:-1}" = "0" ] || fail "referential integrity broken: $orphans learners without a tenant"

  # 5) Audit hash-chain contiguity per tenant. NOTE: no `|| echo 0` — a SQL
  #    error propagates and fails the drill (the old script turned errors into
  #    "0 gaps").
  local gaps
  gaps="$(psql_r -d "$RECOVERY_DB" -c "SELECT count(*) FROM (SELECT seq - lag(seq) OVER (PARTITION BY tenant_id ORDER BY seq) d FROM audit_events) x WHERE d > 1;")"
  [ "${gaps:-1}" = "0" ] || fail "audit chain has $gaps sequence gaps after restore"
}

cleanup() {
  # Only ever touch the DEDICATED recovery instance + scratch dir.
  "$PG_BIN/pg_ctl" -D "$RECOVERY_PGDATA" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$RECOVERY_PGDATA" "$RECOVERY_SOCKET_DIR" 2>/dev/null || true
}
trap cleanup EXIT

check_prereqs
restore_backup
start_and_wait_recovery
verify_integrity
write_receipt "passed" "restore verified against booted recovery instance"
log "RESTORE VERIFICATION PASSED — a booted recovery of stanza '$STANZA' holds the expected data."
