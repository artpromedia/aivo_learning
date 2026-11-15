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
#     ancestor). Every source path is compared BOTH as spelled AND
#     canonicalised (realpath -m), so a repository / archive reached through
#     a symlink or spelled `/./` protects its real directory too. It must be
#     owned by the invoking uid; when absent it is created 0700 by this
#     script under an already-validated parent.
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
#   * The receipt store (RESTORE_RECEIPT_DIR) is validated FIRST, before any
#     refusal can write a failed receipt into it: clean absolute, no symlink
#     component, never a system dir, never a Postgres data location, never a
#     cluster directory or inside one. An invalid receipt dir is refused to
#     stderr only — nothing is written anywhere.
#   * The recovery instance never trusts the SOURCE cluster's configuration
#     for anything that names a path or a peer: a drill-owned pg_hba.conf /
#     pg_ident.conf, data_directory, config_file, socket dir, port, no
#     external_pid_file, no listen address, archive_mode off, no
#     primary_conninfo and no SSL are forced on the postmaster command line
#     (which overrides every restored *.conf); pgBackRest tablespaces are
#     mapped INTO the drill directory (--tablespace-map-all) with delta,
#     link-all, every link-map, every per-tablespace tablespace-map and
#     every recovery-option explicitly disabled on the command line
#     (--no-delta --no-link-all --reset-link-map --reset-tablespace-map
#     --reset-recovery-option override a host pgbackrest.conf /
#     PGBACKREST_* env — a per-tablespace map would otherwise beat
#     --tablespace-map-all and make pgBackRest write that tablespace's data
#     outside the drill directory), and a base backup carrying tablespace
#     links is refused. Restored recovery hooks
#     (archive_cleanup_command, recovery_end_command) are forced empty so a
#     standby-style source config can never run commands against the archive.
#   * The restored PGDATA is never allowed to point OUTSIDE the drill
#     directory: a base backup carrying ANY symlink (e.g. the pg_wal link that
#     `pg_basebackup --waldir` produces — the backup's own WAL directory, an
#     input) is refused before a byte is copied, and after either restore
#     source every symlink left in the drill PGDATA must resolve inside the
#     drill directory (pgBackRest's mapped tablespace links do), else the
#     drill fails before booting anything.
#   * A POSIX/CIFS pgBackRest repository (PGBACKREST_REPO<N>_PATH, repo<N>-path,
#     or pgBackRest's default /var/lib/pgbackrest) is a protected source path
#     like PGDATA: the scratch root may never equal, contain or live inside it.
#     repo<N>-path / repo<N>-type / pg1-path are read from EVERY file
#     pgBackRest itself reads, in its resolution order: PGBACKREST_CONFIG,
#     else PGBACKREST_CONFIG_PATH/pgbackrest.conf, else
#     /etc/pgbackrest/pgbackrest.conf, else the legacy /etc/pgbackrest.conf
#     (Debian/Ubuntu default), plus every *.conf in
#     PGBACKREST_CONFIG_INCLUDE_PATH (default <config-path>/conf.d).
#
# Evidence contract:
#   * Restores a SELECTED backup set (the latest, or the newest set that ends
#     before RECOVERY_TARGET_TIME) into the drill PGDATA, BOOTS a throwaway
#     Postgres on it, waits until recovery is COMPLETE (pg_is_in_recovery()
#     is false) and runs every check against THAT recovered database. A SQL
#     error or missing required evidence is a FAILURE (ON_ERROR_STOP, no
#     `|| echo 0`); nothing is swallowed into "0 gaps".
#   * Records the actual backup identity (label / type / lsn / timestamps and
#     the restored backup_label file), the newest archived WAL segment known
#     when the drill started, the recovered LSN and its WAL segment, the last
#     replayed transaction time, the timeline, measured restore / boot /
#     verify / RTO seconds, the recovery lag (RPO actual), the PITR target and
#     whether it was reached, every required table count and every REQUIRED
#     sentinel (present after the target) and, when configured, sentinels
#     that must be ABSENT (written after the target).
#   * RPO is BOUNDED, not just measured: every drill must replay through the
#     backup's stop LSN (consistency point), and a "latest" drill must replay
#     through the newest archived WAL segment (a WAL-archive gap makes
#     Postgres promote silently at the first missing segment — that silent
#     truncation is a FAILURE here) and, with RESTORE_MAX_RECOVERY_LAG_SECONDS,
#     the last replayed commit must not be older than the bound — for EVERY
#     drill. A point-in-time drill is additionally refused in preflight when
#     RECOVERY_TARGET_TIME itself is older than the bound: an arbitrarily old
#     target would otherwise yield a fresh passing receipt over stale data.
#   * Audit history is verified by CONTENT, not only by linkage. When the
#     restored `audit_events` carries the hash chain (`prev_hash` + `hash`,
#     the platform services' schema — the one RECOVERY_DB=aivo holds), every
#     hashed row's hash is RECOMPUTED from the row's own content with the
#     platform's canonical event hash and every link is checked, by
#     verify-audit-chain.mjs (baked into the image next to this script; it
#     needs the image's node runtime). Lawful `seq` gaps (rolled-back inserts)
#     pass, and so does a row whose writer spelled a uuid in upper case (the
#     table holds PostgreSQL's lower-case form of it; counted in the receipt);
#     altered content, an altered or removed hash, a relinked or removed
#     row fail. A table carrying only ONE of the two hash columns, a hash
#     chain of any other shape (e.g. the web BFF's per-tenant chain), a chain
#     in which no row carries a hash, a missing verifier / node runtime and a
#     truncated row stream all FAIL — none of them falls back to a weaker
#     check. Only a table with NEITHER hash column takes the legacy
#     sequence-contiguity check, and the receipt says so
#     (checks.auditChain.mode = "legacy-seq", contentVerified false).
#     Diagnostics name counts, seq numbers, row ids and the failed check only.
#   * The web BFF database (P8, owner-accepted default of 2026-11-15): with
#     RECOVERY_WEB_DB (e.g. aivo_web) AND RECOVERY_WEB_AUDIT_VERIFY_FROM (an
#     RFC3339 UTC instant after the X20 fix, 053f522e6, reached production)
#     the drill also verifies that database's per-tenant audit chain by
#     content (verify-audit-chain.mjs --profile aivo_web), for every row
#     from each tenant's first seq written at or after the start point
#     (created_at is not monotonic in seq, so a row is never picked by its
#     own timestamp); earlier rows are not verified. Without
#     the start point the web chain is NOT verified and the receipt says so
#     (checks.webAuditChain.mode = "not-enabled"); without RECOVERY_WEB_DB
#     nothing changes (checks.webAuditChain = null).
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
# The audit-chain verifier ships NEXT TO this script (same image layer, same
# digest). It is deliberately not configurable: an environment variable that
# could point the drill at another program would be a way to pass a tampered
# audit history.
AUDIT_CHAIN_VERIFIER="$(dirname -- "$SCRIPT_PATH")/verify-audit-chain.mjs"
# Rows fetched per round trip while the audit history is streamed to the
# verifier (psql cursor): bounds the drill's memory whatever the table size.
AUDIT_CHAIN_FETCH_COUNT=2000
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
# P8: the second database of the restored cluster whose audit chain is
# verified (the web BFF's), and the start point of that verification. Both
# empty = today's behaviour. The start point is an operator fact (when the
# X20 fix reached production), so it is never defaulted.
RECOVERY_WEB_DB="${RECOVERY_WEB_DB:-}"
RECOVERY_WEB_AUDIT_VERIFY_FROM="${RECOVERY_WEB_AUDIT_VERIFY_FROM:-}"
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
# Required spine tables (must EXIST and, by default, be non-empty — an empty
# tenant is legitimate, an empty spine table is not).
REQUIRED_TABLES="${REQUIRED_TABLES:-tenants learners iep_profiles audit_events}"
# Trusted BACKUP-TIME row-count baseline: "table:count" entries separated by
# ';'. It arrives through the SAME trusted channel as RESTORE_SENTINEL (the
# drill's reviewed policy / the backup job's own capture) — never derived
# from the restored data being judged. A required table that restores EMPTY
# passes ONLY when this baseline records 0 for it (the table was legitimately
# empty at backup time, e.g. a young deployment with no IEP profiles yet);
# without a baseline entry an empty spine table remains a FAILURE. A ZERO
# baseline must be written "table:0:<not-after>" (RFC3339 UTC, e.g.
# iep_profiles:0:2026-11-21T00:00:00Z): the not-after bounds the evidence
# window of the backup-time count, and an empty restore is accepted only
# while the DRILLED BACKUP's own timestamp falls inside it. A stale zero
# baseline therefore fails closed once backups outlive its evidence — it can
# never keep excusing an incorrectly empty restore after the source gains
# rows; the operator refreshes it from fresh backup-time evidence or removes
# it. A non-zero baseline differing from the restored count is RECORDED in
# the receipt as drift (WAL replay to a later target legitimately moves
# counts) — sentinel, integrity, signature and freshness checks are
# unchanged and still decide that the right data came back.
RESTORE_TABLE_BASELINE="${RESTORE_TABLE_BASELINE:-}"
# REQUIRED sentinel rows that MUST survive the restore: "table:column:value"
# entries separated by ';'. A drill without a sentinel proves nothing about
# WHICH data came back, so at least one is mandatory.
RESTORE_SENTINEL="${RESTORE_SENTINEL:-}"
# Sentinel rows that must be ABSENT after a point-in-time restore (rows written
# after the target). Same format. Optional; only meaningful with a target.
RESTORE_SENTINEL_ABSENT="${RESTORE_SENTINEL_ABSENT:-}"
# pg_ctl -w budget: until the instance accepts connections (hot standby
# reaches consistency).
RECOVERY_START_TIMEOUT="${RECOVERY_START_TIMEOUT:-300}"
# Replay-wait budget: until recovery is COMPLETE (promoted). Decoupled from
# the start wait so a production-sized WAL replay is not capped by it.
RECOVERY_REPLAY_TIMEOUT="${RECOVERY_REPLAY_TIMEOUT:-2700}"
# RPO (time) bound: the last replayed committed transaction must not be older
# than this many seconds at recovery time (every drill), and a PITR target
# may not be older than this either (refused in preflight). Empty = no time
# bound (the WAL-segment bound always applies). The CronJob sets 26h for the
# daily cadence.
RESTORE_MAX_RECOVERY_LAG_SECONDS="${RESTORE_MAX_RECOVERY_LAG_SECONDS:-}"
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
BACKUP_WAL_ARCHIVE_MIN="" BACKUP_WAL_ARCHIVE_MAX=""
RECOVERED_WAL_SEGMENT="" ARCHIVE_END_REACHED="null" LSN_STOP_REACHED="null"
BL_LABEL="" BL_START_WAL="" BL_START_TIME="" BL_CHECKPOINT=""
RECOVERED_LSN="" RECOVERED_REPLAY_TS="" RECOVERED_TIMELINE="" RECOVERED_AT="" RECOVERY_LAG_SECONDS="" TARGET_REACHED="null" SECONDS_BEFORE_TARGET="null" RECOVERY_STOP_LINE=""
TABLE_CHECKS_JSON="[]" SENTINEL_CHECKS_JSON="[]" SENTINEL_ABSENT_JSON="[]" MIGRATION_JOURNAL="false" ORPHANS="" GAPS=""
# How the audit history was judged (null until step 5 runs): mode, whether row
# content was recomputed, counts, the first failed check. Never row content.
AUDIT_CHAIN_JSON="null" AUDIT_VERIFIER_SHA256=""
# How the web BFF database's audit chain was judged (P8): null when
# RECOVERY_WEB_DB is unset.
WEB_AUDIT_CHAIN_JSON="null"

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
    --arg walArchiveMin "$BACKUP_WAL_ARCHIVE_MIN" --arg walArchiveMax "$BACKUP_WAL_ARCHIVE_MAX" \
    --arg recoveredWalSegment "$RECOVERED_WAL_SEGMENT" --argjson archiveEndReached "$ARCHIVE_END_REACHED" --argjson lsnStopReached "$LSN_STOP_REACHED" \
    --arg maxLag "$RESTORE_MAX_RECOVERY_LAG_SECONDS" \
    --arg blLabel "$BL_LABEL" --arg blStartWal "$BL_START_WAL" --arg blStartTime "$BL_START_TIME" --arg blCheckpoint "$BL_CHECKPOINT" \
    --arg recoveredLsn "$RECOVERED_LSN" --arg replayTs "$RECOVERED_REPLAY_TS" --arg timeline "$RECOVERED_TIMELINE" --arg recoveredAt "$RECOVERED_AT" \
    --argjson targetReached "$TARGET_REACHED" --argjson secondsBeforeTarget "$SECONDS_BEFORE_TARGET" --arg stopLine "$RECOVERY_STOP_LINE" \
    --arg lag "${RECOVERY_LAG_SECONDS:-}" \
    --arg drillStartedAt "$DRILL_STARTED_AT" --argjson restoreMs "$restore_s" --argjson bootMs "$boot_s" \
    --argjson verifyMs "$verify_s" --argjson rtoMs "$rto" --argjson totalMs "$(( now - DRILL_START_MS ))" \
    --argjson migrationJournal "$MIGRATION_JOURNAL" --argjson requiredTables "$TABLE_CHECKS_JSON" \
    --argjson sentinels "$SENTINEL_CHECKS_JSON" --argjson sentinelsAbsent "$SENTINEL_ABSENT_JSON" \
    --arg orphans "${ORPHANS:-}" --arg gaps "${GAPS:-}" \
    --argjson auditChain "${AUDIT_CHAIN_JSON:-null}" --arg auditVerifierSha256 "${AUDIT_VERIFIER_SHA256:-}" \
    --argjson webAuditChain "${WEB_AUDIT_CHAIN_JSON:-null}" \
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
        walArchiveMin: (if $walArchiveMin == "" then null else $walArchiveMin end),
        walArchiveMax: (if $walArchiveMax == "" then null else $walArchiveMax end),
        backupLabelFile: { label: $blLabel, startWal: $blStartWal, startTime: $blStartTime, checkpoint: $blCheckpoint }
      },
      recovered: {
        lsn: $recoveredLsn, lastReplayTimestamp: $replayTs, timelineId: $timeline,
        lastReplayedWalSegment: (if $recoveredWalSegment == "" then null else $recoveredWalSegment end),
        backupStopLsnReached: $lsnStopReached, archiveEndReached: $archiveEndReached,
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
        recoveryLagSeconds: (if $lag == "" then null else ($lag | tonumber) end),
        maxRecoveryLagSeconds: (if $maxLag == "" then null else ($maxLag | tonumber) end)
      },
      checks: {
        migrationJournal: $migrationJournal, requiredTables: $requiredTables,
        sentinels: $sentinels, sentinelsAbsent: $sentinelsAbsent,
        orphanLearners: (if $orphans == "" then null else ($orphans | tonumber) end),
        auditChainGaps: (if $gaps == "" then null else ($gaps | tonumber) end),
        auditChain: $auditChain,
        webAuditChain: $webAuditChain
      },
      image: { digest: $imageDigest, repository: (if $imageRepository == "" then null else $imageRepository end) },
      scriptSha256: $scriptSha256,
      auditChainVerifierSha256: (if $auditVerifierSha256 == "" then null else $auditVerifierSha256 end),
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

# ── receipt store validation — runs FIRST, before anything can be written ────
# Every refusal below writes a FAILED receipt into RESTORE_RECEIPT_DIR, so the
# receipt dir must itself be a safe target BEFORE the first `fail` can run. An
# invalid receipt dir is refused on stderr only: nothing is written anywhere.
refuse_no_receipt() { log "REFUSED (nothing written): $*"; exit 1; }

validate_receipt_dir() {
  local d="$RESTORE_RECEIPT_DIR" anc canon p
  path_is_clean_absolute "$d" || refuse_no_receipt "RESTORE_RECEIPT_DIR '$d' must be an absolute, normalised path (no '.', '..', empty components or trailing slash)"
  is_reserved_dir "$d" && refuse_no_receipt "RESTORE_RECEIPT_DIR '$d' is / or a system directory — a dedicated receipt store is required"
  path_has_symlink_component "$d" && refuse_no_receipt "RESTORE_RECEIPT_DIR '$d' has a symlink in its path — refusing (canonical path would differ)"
  if [ -e "$d" ]; then
    [ -d "$d" ] || refuse_no_receipt "RESTORE_RECEIPT_DIR '$d' exists but is not a directory"
    canon="$(realpath -e -- "$d" 2>/dev/null || true)"
    [ "$canon" = "$d" ] || refuse_no_receipt "RESTORE_RECEIPT_DIR '$d' does not canonicalise to itself (got '${canon:-?}')"
  fi
  # Never inside a Postgres data location — compared as spelled AND
  # canonicalised (a symlinked PGDATA protects the real directory too).
  local pc q
  for p in /var/lib/postgresql /var/lib/pgsql "${PGDATA:-}" "${PGBACKREST_PG1_PATH:-}"; do
    [ -n "$p" ] || continue
    pc="$(realpath -m -- "$p" 2>/dev/null || true)"
    for q in "$p" "$pc"; do
      [ -n "$q" ] || continue
      if path_within "$d" "$q"; then
        refuse_no_receipt "RESTORE_RECEIPT_DIR '$d' is inside the Postgres data location '$p' — receipts are never written into a cluster"
      fi
    done
  done
  # Never a cluster directory and never nested inside one.
  anc="$d"
  while :; do
    if [ -d "$anc" ] && looks_like_cluster_dir "$anc"; then
      refuse_no_receipt "RESTORE_RECEIPT_DIR '$d' is (or is inside) a Postgres cluster directory ($anc: PG_VERSION/postmaster.pid/…) — refusing to write anything there"
    fi
    [ "$anc" = "/" ] && break
    anc="$(dirname -- "$anc")"
  done
  return 0
}

# ── preflight (NO cleanup handler is installed while this runs) ──────────────
refuse_source_credentials() {
  local v
  for v in DATABASE_URL PGPASSWORD PGHOST PGHOSTADDR PGSERVICE PGPASSFILE STAGING_DB_URL STAGING_DB_PASSWORD STAGING_DB_USER STAGING_DB_HOST; do
    if [ -n "${!v:-}" ]; then
      fail "$v is set — the restore drill must hold NO source-cluster connection credentials (only read-only repository access)"
    fi
  done
  for v in "${LEGACY_RECOVERY_PGDATA:+RECOVERY_PGDATA}" \
    "${LEGACY_RECOVERY_SOCKET_DIR:+RECOVERY_SOCKET_DIR}" "${LEGACY_RECOVERY_LOG:+RECOVERY_LOG}"; do
    if [ -n "$v" ]; then
      fail "$v is no longer an input: the recovery PGDATA/socket/log are derived from this invocation's drill directory under RESTORE_SCRATCH_ROOT (refusing a configurable path that could name a live cluster)"
    fi
  done
}

# P8: the web BFF database is named by an identifier, differs from
# RECOVERY_DB, and its start point is an RFC3339 UTC instant. A start point
# without a database is refused (it would silently verify nothing).
validate_web_audit_config() {
  if [ -z "$RECOVERY_WEB_DB" ]; then
    [ -z "$RECOVERY_WEB_AUDIT_VERIFY_FROM" ] || fail "RECOVERY_WEB_AUDIT_VERIFY_FROM is set but RECOVERY_WEB_DB is not — refusing a web audit start point that would verify nothing"
    return 0
  fi
  [[ "$RECOVERY_WEB_DB" =~ ^[a-z_][a-z0-9_]{0,62}$ ]] || fail "RECOVERY_WEB_DB must be a lower-case database identifier"
  [ "$RECOVERY_WEB_DB" != "$RECOVERY_DB" ] || fail "RECOVERY_WEB_DB names the same database as RECOVERY_DB — the web BFF chain lives in its own database"
  if [ -n "$RECOVERY_WEB_AUDIT_VERIFY_FROM" ]; then
    [[ "$RECOVERY_WEB_AUDIT_VERIFY_FROM" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$ ]] \
      || fail "RECOVERY_WEB_AUDIT_VERIFY_FROM must be an RFC3339 UTC instant (YYYY-MM-DDTHH:MM:SSZ) after the X20 fix reached production"
  fi
  return 0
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
    [[ "$st" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || fail "sentinel table is not a plain identifier (identity suppressed)"
    [[ "$sc" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || fail "sentinel column is not a plain identifier (identity suppressed)"
    [ -n "$sv" ] || fail "sentinel has no value (identity suppressed)"
  done <<<"$(printf '%s' "$RESTORE_SENTINEL;$RESTORE_SENTINEL_ABSENT" | tr ';' '\n')"
  local t
  for t in $REQUIRED_TABLES; do
    [[ "$t" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || fail "required table '$t' is not a plain identifier"
  done
  # Backup-time baseline entries must be plain identifier + whole number. A
  # ZERO baseline additionally requires a not-after timestamp bounding its
  # evidence window (table:0:YYYY-MM-DDThh:mm:ssZ) — without one, a stale "0"
  # would keep accepting an incorrectly empty restore forever.
  local b bt bc bna
  while IFS= read -r b; do
    [ -n "$b" ] || continue
    IFS=':' read -r bt bc bna <<<"$b"
    [[ "$bt" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || fail "baseline table '$bt' is not a plain identifier"
    [[ "$bc" =~ ^[0-9]+$ ]] || fail "baseline count for table '$bt' is not a whole number"
    if [ "$bc" -eq 0 ]; then
      [[ "$bna" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]] \
        || fail "zero baseline for table '$bt' carries no valid not-after timestamp (need table:0:YYYY-MM-DDThh:mm:ssZ bounding its backup-time evidence window)"
      date -u -d "$bna" +%s >/dev/null 2>&1 || fail "zero baseline not-after for table '$bt' is not a real timestamp"
    else
      [ -z "$bna" ] || fail "baseline for table '$bt' carries a not-after timestamp, which is only meaningful on a zero baseline"
    fi
  done <<<"$(printf '%s' "$RESTORE_TABLE_BASELINE" | tr ';' '\n')"
}

# The trusted backup-time count for table $1, or "" when the baseline has no
# entry for it (the strict non-empty rule then applies unchanged).
baseline_rows_for() {
  local b bt bc bna
  while IFS= read -r b; do
    [ -n "$b" ] || continue
    IFS=':' read -r bt bc bna <<<"$b"
    if [ "$bt" = "$1" ]; then printf '%s' "$bc"; return 0; fi
  done <<<"$(printf '%s' "$RESTORE_TABLE_BASELINE" | tr ';' '\n')"
  printf ''
}

# The not-after bound of table $1's zero-baseline evidence window, or "" when
# the baseline has no entry (or a non-zero one, which carries no window).
baseline_not_after_for() {
  local b bt bc bna
  while IFS= read -r b; do
    [ -n "$b" ] || continue
    IFS=':' read -r bt bc bna <<<"$b"
    if [ "$bt" = "$1" ]; then printf '%s' "$bna"; return 0; fi
  done <<<"$(printf '%s' "$RESTORE_TABLE_BASELINE" | tr ';' '\n')"
  printf ''
}

validate_lag_bound() {
  [ -n "$RESTORE_MAX_RECOVERY_LAG_SECONDS" ] || return 0
  [[ "$RESTORE_MAX_RECOVERY_LAG_SECONDS" =~ ^[0-9]+$ ]] || fail "RESTORE_MAX_RECOVERY_LAG_SECONDS '$RESTORE_MAX_RECOVERY_LAG_SECONDS' is not a whole number of seconds"
}

validate_target_time() {
  [ -n "$RECOVERY_TARGET_TIME" ] || return 0
  TARGET_EPOCH="$(date -d "$RECOVERY_TARGET_TIME" +%s 2>/dev/null)" || fail "RECOVERY_TARGET_TIME '$RECOVERY_TARGET_TIME' is not a parseable timestamp"
  [ "$TARGET_EPOCH" -le "$DRILL_START_EPOCH" ] || fail "RECOVERY_TARGET_TIME '$RECOVERY_TARGET_TIME' is in the future"
  # The RPO bound applies to the TARGET as well: a point-in-time drill at an
  # arbitrarily old target would otherwise produce a fresh passing receipt
  # that proves nothing about the backups/WAL since — and could replace a
  # failed daily drill's evidence. Refused before any restore.
  if [ -n "$RESTORE_MAX_RECOVERY_LAG_SECONDS" ]; then
    local target_age=$(( DRILL_START_EPOCH - TARGET_EPOCH ))
    [ "$target_age" -le "$RESTORE_MAX_RECOVERY_LAG_SECONDS" ] \
      || fail "RECOVERY_TARGET_TIME '$RECOVERY_TARGET_TIME' is ${target_age}s old, older than RESTORE_MAX_RECOVERY_LAG_SECONDS=${RESTORE_MAX_RECOVERY_LAG_SECONDS}: a point-in-time drill outside the RPO window is not recovery evidence for the current backups — RPO bound violated"
  fi
}

# pgbackrest_conf_files — every configuration file pgBackRest ITSELF reads, in
# its own resolution order (mirrors pgBackRest 2.x config loading; verified
# against pgBackRest 2.50's effective option line for each layout):
#   base file: PGBACKREST_CONFIG when set; else PGBACKREST_CONFIG_PATH/
#     pgbackrest.conf when config-path is set; else /etc/pgbackrest/
#     pgbackrest.conf; else the LEGACY /etc/pgbackrest.conf (the Debian/Ubuntu
#     package's default location), which pgBackRest reads only when neither
#     config nor config-path is set and the primary file is absent.
#   include dir: PGBACKREST_CONFIG_INCLUDE_PATH when set; else
#     PGBACKREST_CONFIG_PATH/conf.d when config-path is set; else
#     /etc/pgbackrest/conf.d — every *.conf inside it is merged on top.
# Reading only ONE file (the previous version) let a repo1-path / pg1-path
# that pgBackRest resolves from config-path, an include path or the legacy
# file escape the protected-path check, so a scratch root INSIDE the backup
# repository was accepted and the drill restored the cluster into it.
pgbackrest_conf_files() {
  local conf inc f
  if [ -n "${PGBACKREST_CONFIG:-}" ]; then conf="$PGBACKREST_CONFIG"
  elif [ -n "${PGBACKREST_CONFIG_PATH:-}" ]; then conf="$PGBACKREST_CONFIG_PATH/pgbackrest.conf"
  elif [ -e /etc/pgbackrest/pgbackrest.conf ]; then conf=/etc/pgbackrest/pgbackrest.conf
  else conf=/etc/pgbackrest.conf; fi
  inc="${PGBACKREST_CONFIG_INCLUDE_PATH:-${PGBACKREST_CONFIG_PATH:-/etc/pgbackrest}/conf.d}"
  printf '%s\n' "$conf"
  for f in "$inc"/*.conf "$inc"/.*.conf "$inc"/.conf; do [ -f "$f" ] && printf '%s\n' "$f"; done
  return 0
}

pgbackrest_conf_value() { # key (literal or sed BRE) → every value of it from every file pgBackRest reads (any section)
  local f
  while IFS= read -r f; do
    [ -r "$f" ] || continue
    sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" "$f" | sed 's/[[:space:]]*$//'
  done < <(pgbackrest_conf_files)
  return 0
}

pgbackrest_repo_numbers() { # every repository number N named by env (PGBACKREST_REPO<N>_*) or config (repo<N>-*); always 1
  local f
  {
    echo 1
    compgen -v PGBACKREST_REPO 2>/dev/null | sed -n 's/^PGBACKREST_REPO\([0-9]\{1,3\}\)_[A-Z0-9_]*$/\1/p'
    while IFS= read -r f; do
      [ -r "$f" ] || continue
      sed -n 's/^[[:space:]]*repo\([0-9]\{1,3\}\)-[a-z0-9-]*[[:space:]]*=.*/\1/p' "$f"
    done < <(pgbackrest_conf_files)
  } | sort -un
  return 0
}

pgbackrest_local_repo_paths() { # every POSIX/CIFS repository path pgBackRest could restore FROM (env + every config file)
  # A POSIX/CIFS pgBackRest repository lives on a local path — it is the
  # backup input itself and must never host the drill. pgBackRest's default
  # repo type IS posix and its default repo path is /var/lib/pgbackrest; env
  # beats config, and pgBackRest uses whichever repoN is configured (a host
  # `repo` option or a lone repo2 selects it), so EVERY repository counts.
  local n type_var path_var env_type conf_types local_repo conf_key
  for n in $(pgbackrest_repo_numbers); do
    type_var="PGBACKREST_REPO${n}_TYPE"; path_var="PGBACKREST_REPO${n}_PATH"
    env_type="${!type_var:-}"
    conf_key="repo${n}"
    if [ "$n" = 1 ]; then
      env_type="${env_type:-${PGBACKREST_REPO_TYPE:-}}"
      conf_key='repo1\?'
    fi
    local_repo=0
    if [ -n "$env_type" ]; then
      case "$env_type" in posix|cifs) local_repo=1 ;; esac
    else
      conf_types="$(pgbackrest_conf_value "${conf_key}-type")"
      if [ -z "$conf_types" ]; then local_repo=1
      elif printf '%s\n' "$conf_types" | grep -qx 'posix\|cifs'; then local_repo=1
      fi
    fi
    [ "$local_repo" = 1 ] || continue
    [ -n "${!path_var:-}" ] && printf '%s\n' "${!path_var}"
    if [ "$n" = 1 ] && [ -n "${PGBACKREST_REPO_PATH:-}" ]; then printf '%s\n' "$PGBACKREST_REPO_PATH"; fi
    pgbackrest_conf_value "${conf_key}-path"
    printf '%s\n' /var/lib/pgbackrest
  done
  return 0
}

source_paths() { # every path the scratch root must never equal/contain/live in
  local p
  local -a extra
  printf '%s\n' /var/lib/postgresql /var/lib/pgsql
  [ -n "${PGDATA:-}" ] && printf '%s\n' "$PGDATA"
  [ -n "${PGBACKREST_PG1_PATH:-}" ] && printf '%s\n' "$PGBACKREST_PG1_PATH"
  pgbackrest_conf_value pg1-path
  pgbackrest_local_repo_paths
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
  # Never a source path, never inside one, never containing one. Every source
  # path is compared BOTH as spelled AND canonicalised (realpath -m: symlinks
  # resolved, `.`/`..`/`//` collapsed): pgBackRest and Postgres accept a
  # symlinked or non-normalised repo1-path / WAL archive verbatim and work on
  # the REAL directory through the kernel, so the spelled string alone would
  # protect only the link's location, not the directory the drill reads from
  # (the ordinary mounted-backup-disk layout, /var/lib/pgbackrest ->
  # /mnt/backup/pgbackrest). The root itself is already canonical (above).
  local pc q canon_note
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    pc="$(realpath -m -- "$p" 2>/dev/null || true)"
    canon_note=""
    if [ -n "$pc" ] && [ "$pc" != "$p" ]; then canon_note=" (canonical '$pc')"; fi
    for q in "$p" "$pc"; do
      [ -n "$q" ] || continue
      if path_within "$root" "$q" || path_within "$q" "$root"; then
        fail "RESTORE_SCRATCH_ROOT '$root' overlaps a protected source/input path '$p'$canon_note — refusing"
      fi
    done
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
  # The newest archived WAL segment for the selected set's database id — the
  # point a "latest" recovery must replay through (RPO bound). Read from the
  # same `info` call, BEFORE the restore, so a segment archived during the
  # drill can only make the bound easier to satisfy, never harder.
  local dbid
  dbid="$(printf '%s' "$sel" | jq -r '.database.id // empty')"
  BACKUP_WAL_ARCHIVE_MAX="$(printf '%s' "$info" | jq -r --arg id "$dbid" '[.[0].archive[]? | select(($id == "") or ((.database.id | tostring) == $id))] | last | .max // empty')"
  BACKUP_WAL_ARCHIVE_MIN="$(printf '%s' "$info" | jq -r --arg id "$dbid" '[.[0].archive[]? | select(($id == "") or ((.database.id | tostring) == $id))] | last | .min // empty')"
  [[ "$BACKUP_WAL_ARCHIVE_MAX" =~ ^[0-9A-F]{24}$ ]] || fail "pgbackrest info reports no archived WAL for stanza '$STANZA' (database id ${dbid:-?}; archive max '${BACKUP_WAL_ARCHIVE_MAX:-<none>}') — a backup without a WAL archive cannot be recovered forward"
  log "selected backup set $BACKUP_LABEL ($BACKUP_TYPE, $BACKUP_TS_START → $BACKUP_TS_STOP, lsn $BACKUP_LSN_START → $BACKUP_LSN_STOP; archive $BACKUP_WAL_ARCHIVE_MIN → $BACKUP_WAL_ARCHIVE_MAX)"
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

shq() { printf "'%s'" "${1//\'/\'\\\'\'}"; }

# write_drill_auth — the restored pg_hba.conf / pg_ident.conf are the SOURCE
# cluster's (peer for a uid the image may not know, scram needing a password,
# …). The drill trusts only the local superuser over its private 0700 socket
# directory and rejects everything else. A split-config source layout
# (Debian: postgresql.conf lives in /etc) restores a PGDATA without
# postgresql.conf; the drill then writes one that satisfies hot standby's
# minimums straight from the control file.
write_drill_auth() {
  {
    echo "# drill-owned — generated by verify-restore.sh; the restored pg_hba.conf is never used"
    echo "local all $RECOVERY_SUPERUSER trust"
    echo "local all all reject"
    echo "host all all 0.0.0.0/0 reject"
    echo "host all all ::/0 reject"
  } >"$DRILL_DIR/pg_hba.conf"
  : >"$DRILL_DIR/pg_ident.conf"
  chmod 0600 -- "$DRILL_DIR/pg_hba.conf" "$DRILL_DIR/pg_ident.conf"
  if [ ! -f "$RECOVERY_PGDATA/postgresql.conf" ]; then
    local ctl
    ctl="$("$PG_BIN/pg_controldata" "$RECOVERY_PGDATA" 2>/dev/null || true)"
    {
      echo "# drill-owned — the restored PGDATA carried no postgresql.conf (split-config source layout)"
      printf '%s\n' "$ctl" | sed -n -E \
        -e 's/^max_connections setting: +([0-9]+)$/max_connections = \1/p' \
        -e 's/^max_worker_processes setting: +([0-9]+)$/max_worker_processes = \1/p' \
        -e 's/^max_wal_senders setting: +([0-9]+)$/max_wal_senders = \1/p' \
        -e 's/^max_prepared_xacts setting: +([0-9]+)$/max_prepared_transactions = \1/p' \
        -e 's/^max_locks_per_xact setting: +([0-9]+)$/max_locks_per_transaction = \1/p'
    } >"$RECOVERY_PGDATA/postgresql.conf"
    log "restored PGDATA had no postgresql.conf — wrote a drill-owned one from pg_controldata"
  fi
}

# postmaster_options — every path- or peer-naming setting, forced on the
# command line so NO restored *.conf (postgresql.conf, postgresql.auto.conf,
# an `include`, a Debian data_directory=) can redirect the instance.
postmaster_options() {
  local -a o=(
    "config_file=$RECOVERY_PGDATA/postgresql.conf"
    "data_directory=$RECOVERY_PGDATA"
    "hba_file=$DRILL_DIR/pg_hba.conf"
    "ident_file=$DRILL_DIR/pg_ident.conf"
    "external_pid_file="
    "port=$RECOVERY_PORT"
    "unix_socket_directories=$RECOVERY_SOCKET_DIR"
    "listen_addresses="
    "archive_mode=off"
    "primary_conninfo="
    # recovery hooks a restored standby-style postgresql.conf may carry: they
    # would run inside the drill with the repository credentials in env
    # (e.g. pg_archivecleanup against the archive) — forced empty.
    "archive_cleanup_command="
    "recovery_end_command="
    "logging_collector=off"
    "ssl=off"
  )
  local x out=""
  for x in "${o[@]}"; do out="$out -c $(shq "$x")"; done
  printf '%s' "${out# }"
}

write_recovery_conf() {
  # Recovery must run standalone: pin our scratch socket/port and strip any
  # source-cluster reachability. postgresql.auto.conf is read last, so these
  # override whatever the restored postgresql.conf carries (and the same
  # settings are forced again on the command line by postmaster_options).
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

# refuse_restored_symlinks_outside_drill — whatever the restore source left in
# the drill PGDATA, every symlink must resolve INSIDE the drill directory
# (pgBackRest's --tablespace-map-all links do; a link-map / link-all restore
# or a copied pg_wal link would not). Runs BEFORE anything is booted, so the
# recovery instance can never write through a link into an input or a live
# directory. Cleanup removes links, never their targets.
refuse_restored_symlinks_outside_drill() {
  local lnk target
  while IFS= read -r lnk; do
    [ -n "$lnk" ] || continue
    target="$(realpath -m -- "$lnk" 2>/dev/null || true)"
    if [ -z "$target" ] || ! path_within "$target" "$DRILL_DIR"; then
      fail "restored PGDATA carries a symlink ($lnk -> ${target:-?}) that resolves outside the drill directory $DRILL_DIR — the recovery instance would write outside the invocation-owned directory; refusing to boot it"
    fi
  done < <(find "$RECOVERY_PGDATA" -type l 2>/dev/null)
}

restore_backup() {
  log "Restoring ($RESTORE_SOURCE) into isolated PGDATA '$RECOVERY_PGDATA' …"
  case "$RESTORE_SOURCE" in
    pgbackrest)
      select_backup_set
      # Tablespaces are mapped INTO the drill directory: a restore to their
      # original absolute paths would write outside the invocation-owned dir.
      # The isolation must not depend on pgBackRest's own "destination not
      # empty" rule: a host pgbackrest.conf / PGBACKREST_* env carrying
      # delta=y, link-all=y, link-map=pg_wal=<outside dir> or
      # tablespace-map=<oid>=<outside dir> would otherwise reach the restore
      # (a link-map to an EMPTY outside directory receives pgBackRest's
      # pg_wal skeleton, and a per-tablespace tablespace-map OVERRIDES
      # tablespace-map-all for that tablespace, so pgBackRest would create
      # the outside directory and write the tablespace's restored relation
      # data into it — before the post-restore symlink check can refuse the
      # drill, and cleanup never removes what was written there). Explicit
      # command-line overrides win over the config file and env: no delta,
      # no links restored, every link-map cleared, every per-tablespace map
      # cleared (--reset-tablespace-map, so --tablespace-map-all is the only
      # tablespace destination) and every recovery-option cleared
      # (--reset-recovery-option, so a host recovery-option=restore_command=…
      # can never replace pgBackRest's own archive-get command inside the
      # drill) — the only links pgBackRest may create are the mapped
      # tablespace links inside the drill directory.
      local args=(--stanza="$STANZA" --pg1-path="$RECOVERY_PGDATA" --set="$BACKUP_LABEL" --tablespace-map-all="$DRILL_DIR/tblspc" --no-delta --no-link-all --reset-link-map --reset-tablespace-map --reset-recovery-option)
      if [ -n "$RECOVERY_TARGET_TIME" ]; then
        # --target-action is only valid WITH a recovery target (pgBackRest
        # option dependency: type in immediate|lsn|name|time|xid).
        args+=(--type=time "--target=$RECOVERY_TARGET_TIME" --target-action=promote)
      else
        # No target: Postgres replays to the end of archived WAL and promotes
        # by itself (recovery.signal without standby.signal).
        args+=(--type=default)
      fi
      pgbackrest "${args[@]}" restore || fail "pgbackrest restore of set $BACKUP_LABEL failed"
      ;;
    basebackup-archive)
      # cp -a preserves symlinks. A base backup carrying one (pg_basebackup
      # --waldir makes pg_wal a link to the backup's OWN WAL directory; a
      # tablespace link points at a live directory) would make the recovery
      # instance write OUTSIDE the drill directory — into an input. Refused
      # before a byte is copied.
      local lnk
      lnk="$(find -H "$RESTORE_BASEBACKUP_DIR" -type l -print -quit 2>/dev/null || true)"
      [ -z "$lnk" ] || fail "the base backup carries a symlink ($lnk) — a restored link would make the recovery instance write outside the drill directory (into the backup's own WAL directory for a pg_basebackup --waldir layout); refusing"
      cp -a -- "$RESTORE_BASEBACKUP_DIR/." "$RECOVERY_PGDATA/" || fail "copying base backup into the drill PGDATA failed"
      # A base backup taken FROM A STANDBY (pg_basebackup -R, or a copied
      # standby PGDATA) carries standby.signal, which takes precedence over
      # the recovery.signal written below: the drill would stay a standby
      # forever (waiting for WAL that never comes) and time out instead of
      # promoting. The drill recovers from the archive and promotes — never
      # streams — so the standby marker is dropped with the pid/opts files.
      rm -f -- "$RECOVERY_PGDATA/postmaster.pid" "$RECOVERY_PGDATA/postmaster.opts" "$RECOVERY_PGDATA/standby.signal"
      if [ -n "$(ls -A -- "$RECOVERY_PGDATA/pg_tblspc" 2>/dev/null)" ]; then
        fail "the base backup carries tablespace links (pg_tblspc is not empty) — the basebackup-archive source would recover into their ORIGINAL absolute paths outside the drill directory; refusing"
      fi
      # The newest archived segment on disk — the point a "latest" recovery
      # must replay through.
      BACKUP_WAL_ARCHIVE_MAX="$(find "$RESTORE_WAL_ARCHIVE_DIR" -maxdepth 1 -type f 2>/dev/null | sed 's#.*/##' | grep -E '^[0-9A-F]{24}$' | sort | tail -n1 || true)"
      BACKUP_WAL_ARCHIVE_MIN="$(find "$RESTORE_WAL_ARCHIVE_DIR" -maxdepth 1 -type f 2>/dev/null | sed 's#.*/##' | grep -E '^[0-9A-F]{24}$' | sort | head -n1 || true)"
      [ -n "$BACKUP_WAL_ARCHIVE_MAX" ] || fail "RESTORE_WAL_ARCHIVE_DIR ($RESTORE_WAL_ARCHIVE_DIR) holds no archived WAL segment — a backup without a WAL archive cannot be recovered forward"
      mkdir -p -- "$RECOVERY_PGDATA/pg_wal/archive_status"
      chmod 0700 -- "$RECOVERY_PGDATA/pg_wal/archive_status"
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
  refuse_restored_symlinks_outside_drill
  read_backup_label_file
  if [ "$RESTORE_SOURCE" = "basebackup-archive" ]; then
    BACKUP_LABEL="${BL_LABEL:-basebackup}"
    BACKUP_TS_START="$BL_START_TIME"
    BACKUP_LSN_START="$BL_START_WAL"
    # The backup's stop LSN (consistency point) from the backup_manifest.
    [ -f "$RECOVERY_PGDATA/backup_manifest" ] && BACKUP_LSN_STOP="$(jq -r '(.["WAL-Ranges"] // []) | last | .["End-LSN"] // empty' "$RECOVERY_PGDATA/backup_manifest" 2>/dev/null || true)"
  fi
  [ -n "$BACKUP_LABEL" ] || fail "restored PGDATA carries no backup identity (no backup label)"
  [ -n "$BACKUP_LSN_STOP" ] || fail "the selected backup carries no stop LSN — the consistency point a recovery must reach cannot be proven"
  write_recovery_conf
  write_drill_auth
  RESTORE_DONE_EPOCH="$(now_ms)"
  log "restore populated PGDATA in $(( (RESTORE_DONE_EPOCH - DRILL_START_MS) / 1000 ))s (backup_label: ${BL_LABEL:-n/a}, start WAL ${BL_START_WAL:-n/a})"
}

# Why the recovery instance stopped: the last FATAL/PANIC it logged, skipping
# the connection refusals that pg_ctl's and this drill's own probes cause while
# it starts or shuts down.
recovery_fatal_reason() {
  grep -E 'FATAL|PANIC' -- "$RECOVERY_LOG" 2>/dev/null \
    | grep -vE 'the database system is (starting up|shutting down|not yet accepting connections|in recovery mode)' \
    | tail -n1 | grep -oE '(FATAL|PANIC):.*' || true
}

start_and_wait_recovery() {
  log "Booting recovery instance on port $RECOVERY_PORT …"
  rm -f -- "$RECOVERY_PGDATA/postmaster.pid"
  local rc=0
  "$PG_BIN/pg_ctl" -D "$RECOVERY_PGDATA" -l "$RECOVERY_LOG" -w -t "$RECOVERY_START_TIMEOUT" -o "$(postmaster_options)" start >/dev/null 2>&1 || rc=$?
  # Whatever pg_ctl reported, a postmaster.pid inside OUR pgdata written by this
  # start attempt names the process cleanup may stop.
  [ -f "$RECOVERY_PGDATA/postmaster.pid" ] && STARTED_PID="$(head -n1 -- "$RECOVERY_PGDATA/postmaster.pid" 2>/dev/null || true)"
  if [ "$rc" -ne 0 ]; then
    log "pg_ctl start failed (rc=$rc); log tail:"; tail -n 30 -- "$RECOVERY_LOG" >&2 2>/dev/null || true
    local reason
    reason="$(recovery_fatal_reason)"
    fail "recovery instance failed to start${reason:+: $reason}"
  fi
  # Wait until recovery is COMPLETE (promoted): pg_is_in_recovery() → false.
  local waited=0 in_rec
  while :; do
    if in_rec="$(psql_r -d "$RECOVERY_DB" <<<"SELECT pg_is_in_recovery();" 2>/dev/null)"; then
      [ "$in_rec" = "f" ] && break
    fi
    if [ -z "$STARTED_PID" ] || ! kill -0 "$STARTED_PID" 2>/dev/null; then
      # With hot standby, pg_ctl -w returns once the instance is consistent and
      # accepts read-only connections; recovery can still end in a FATAL after
      # that (e.g. an unreachable PITR target). Name that reason here too.
      tail -n 30 -- "$RECOVERY_LOG" >&2 2>/dev/null || true
      local exit_reason
      exit_reason="$(recovery_fatal_reason)"
      fail "recovery instance exited before recovery completed${exit_reason:+: $exit_reason}"
    fi
    waited=$((waited + 2)); sleep 2
    if [ "$waited" -ge "$RECOVERY_REPLAY_TIMEOUT" ]; then
      log "recovery log tail:"; tail -n 30 -- "$RECOVERY_LOG" >&2 2>/dev/null || true
      fail "recovery did not complete within RECOVERY_REPLAY_TIMEOUT=${RECOVERY_REPLAY_TIMEOUT}s (last state: in_recovery=${in_rec:-unreachable})"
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
  # ── RPO bound (never just measured) ──────────────────────────────────────
  # 1) The backup's stop LSN (end of the base backup = consistency point)
  #    must have been replayed.
  RECOVERED_WAL_SEGMENT="$(psql_r -d "$RECOVERY_DB" -v l="$RECOVERED_LSN" <<<"SELECT pg_walfile_name(:'l'::pg_lsn);")" || fail "could not name the WAL segment of the recovered LSN"
  local reached
  reached="$(psql_r -d "$RECOVERY_DB" -v a="$RECOVERED_LSN" -v b="$BACKUP_LSN_STOP" <<<"SELECT (:'a'::pg_lsn >= :'b'::pg_lsn);")" || fail "could not compare the recovered LSN with the backup stop LSN"
  if [ "$reached" = "t" ]; then LSN_STOP_REACHED="true"; else LSN_STOP_REACHED="false"; fi
  [ "$LSN_STOP_REACHED" = "true" ] || fail "recovered LSN $RECOVERED_LSN is before the backup's stop LSN $BACKUP_LSN_STOP — the restored cluster never reached the backup's consistency point"
  if [ -z "$RECOVERY_TARGET_TIME" ]; then
    # 2) A "latest" drill must have replayed through the NEWEST archived
    #    segment known when the drill started. Postgres promotes silently at
    #    the first segment restore_command cannot fetch, so a WAL-archive gap
    #    would otherwise yield a passing receipt over truncated data.
    #    Timelines differ (the promoted instance is on the next one), so the
    #    timeline prefix is dropped and the 16-hex segment id is compared.
    if [ "${#RECOVERED_WAL_SEGMENT}" -ne 24 ] || [ "${#BACKUP_WAL_ARCHIVE_MAX}" -ne 24 ]; then
      fail "cannot compare WAL segments (recovered '$RECOVERED_WAL_SEGMENT' vs archive max '$BACKUP_WAL_ARCHIVE_MAX')"
    fi
    if [[ "${RECOVERED_WAL_SEGMENT:8}" < "${BACKUP_WAL_ARCHIVE_MAX:8}" ]]; then ARCHIVE_END_REACHED="false"; else ARCHIVE_END_REACHED="true"; fi
    [ "$ARCHIVE_END_REACHED" = "true" ] || fail "WAL-archive gap: recovery stopped in segment $RECOVERED_WAL_SEGMENT but the archive holds segments up to $BACKUP_WAL_ARCHIVE_MAX — the restored data is missing archived transactions (silent truncation refused)"
  fi
  # 3) Time bound (EVERY drill — a PITR target inside the window was already
  #    enforced in preflight, and its last replayed commit must be as fresh
  #    as a latest drill's would have to be): the last replayed committed
  #    transaction must be recent enough for the backup cadence.
  if [ -n "$RESTORE_MAX_RECOVERY_LAG_SECONDS" ]; then
    [ "$RECOVERY_LAG_SECONDS" -le "$RESTORE_MAX_RECOVERY_LAG_SECONDS" ] \
      || fail "recovery lag ${RECOVERY_LAG_SECONDS}s exceeds RESTORE_MAX_RECOVERY_LAG_SECONDS=${RESTORE_MAX_RECOVERY_LAG_SECONDS}: the last replayed committed transaction ($RECOVERED_REPLAY_TS) is too old for the backup cadence — RPO bound violated"
  fi
  log "Recovery complete. LSN=$RECOVERED_LSN (segment $RECOVERED_WAL_SEGMENT; archive max $BACKUP_WAL_ARCHIVE_MAX) lastReplay=${RECOVERED_REPLAY_TS} timeline=$RECOVERED_TIMELINE lag=${RECOVERY_LAG_SECONDS}s (RTO $(( (BOOT_DONE_EPOCH - DRILL_START_MS) / 1000 ))s)"
}

# ── verification against the RECOVERED database ─────────────────────────────
# verify_audit_hash_chain — recompute every hashed audit_events row from its
# content and check every link (verify-audit-chain.mjs: the platform's
# canonical event hash). Fails closed on everything it cannot positively
# verify: no node runtime, no verifier, a table shape it does not understand,
# a failed or truncated row export, an unreadable verifier summary.
# Everything written to the log and the receipt is a count, a seq number, a
# row id, a check name or a hashed key NAME — never row content.
verify_audit_hash_chain() {
  AUDIT_CHAIN_JSON='{"mode":"hash-chain","contentVerified":false}'
  command -v node >/dev/null 2>&1 \
    || fail "audit_events carries a hash chain but this image has no node runtime — row content cannot be recomputed, and a linkage-only pass is refused"
  { [ -f "$AUDIT_CHAIN_VERIFIER" ] && [ -r "$AUDIT_CHAIN_VERIFIER" ]; } \
    || fail "audit_events carries a hash chain but the audit-chain verifier is not installed next to the drill script — row content cannot be recomputed, and a linkage-only pass is refused"
  AUDIT_VERIFIER_SHA256="$(sha256sum "$AUDIT_CHAIN_VERIFIER" | cut -d' ' -f1)"

  # The verifier understands exactly one table shape. Anything else (the web
  # BFF's per-tenant chain, a drifted table) is refused, never mis-verified.
  local shape shape_reason
  shape="$(psql_r -d "$RECOVERY_DB" <<<"SELECT column_name::text || ':' || data_type::text FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'audit_events' ORDER BY ordinal_position;")" || fail "audit-chain shape query failed (SQL error)"
  if ! shape_reason="$(printf '%s\n' "$shape" | node "$AUDIT_CHAIN_VERIFIER" check-shape 2>&1 >/dev/null)"; then
    shape_reason="$(printf '%s' "$shape_reason" | head -n1 | cut -c1-600)"
    AUDIT_CHAIN_JSON='{"mode":"refused-unsupported-shape","contentVerified":false}'
    fail "audit_events carries prev_hash/hash but is not a table shape this drill can verify (${shape_reason#audit-chain: }) — refusing to verify, or to pass, an unknown hash chain"
  fi

  # The recovered instance has no writers, so the table's row count is fixed:
  # the verifier refuses a stream that delivers any other number of rows.
  local expected sql summary_file summary total
  local -a st
  expected="$(psql_r -d "$RECOVERY_DB" <<<"SELECT count(*) AS audit_chain_rows FROM audit_events;")" || fail "audit-chain row count failed (SQL error)"
  [[ "$expected" =~ ^[0-9]+$ ]] || fail "audit-chain row count returned an unexpected answer — failing closed"
  sql="$(node "$AUDIT_CHAIN_VERIFIER" export-sql)" || fail "audit-chain verifier could not state its export query — failing closed"
  summary_file="$DRILL_DIR/audit-chain-summary.json"
  set +e
  PGCLIENTENCODING=UTF8 psql_r -d "$RECOVERY_DB" -v FETCH_COUNT="$AUDIT_CHAIN_FETCH_COUNT" <<<"$sql" \
    | node "$AUDIT_CHAIN_VERIFIER" verify --expect-rows "$expected" >"$summary_file"
  st=("${PIPESTATUS[@]}")
  set -e

  summary="$(jq -c 'select(type == "object" and .kind == "aivo-audit-chain-verification")' "$summary_file" 2>/dev/null || true)"
  [ -n "$summary" ] || fail "audit-chain verifier produced no readable summary (row export exit ${st[0]}, verifier exit ${st[1]}) — failing closed"
  AUDIT_CHAIN_JSON="$(jq -c '{mode: "hash-chain", contentVerified: (.ok == true and (has("cannotVerify") | not)),
      rows: (.rows // null), hashedRows: (.hashedRows // null), preChainUnhashedRows: (.preChainUnhashedRows // null),
      seqGaps: (.seqGaps // null), upperCaseUuidRows: (.upperCaseUuidRows // null), firstSeq: (.firstSeq // null), lastSeq: (.lastSeq // null),
      failures: (.failures // null), firstFailure: (.firstFailure // null), truncated: (.truncated // false),
      keySets: (.keySets // null), cannotVerify: (.cannotVerify // null)}' <<<"$summary")" \
    || fail "audit-chain verifier summary could not be recorded — failing closed"
  total="$(jq -r '.failures.total // empty' <<<"$summary")"
  [[ "$total" =~ ^[0-9]+$ ]] && GAPS="$total"

  # The verifier's verdict first (2 = it refused to judge: a truncated or
  # malformed stream), then the export's own status.
  if [ "${st[1]}" -eq 2 ]; then
    fail "audit chain could not be verified after restore: $(jq -r '.cannotVerify // "verifier error"' <<<"$summary" | cut -c1-300) — failing closed"
  fi
  [ "${st[0]}" -eq 0 ] || fail "audit-chain row export failed (SQL error)"
  case "${st[1]}" in
    0)
      jq -e --argjson n "$expected" '.ok == true and .failures.total == 0 and .rows == $n and (has("cannotVerify") | not)' <<<"$summary" >/dev/null \
        || fail "audit-chain verifier exited 0 without an intact summary — failing closed"
      log "  audit_events: hash chain verified — $(jq -r '"\(.rows) rows, \(.hashedRows) hashed rows recomputed from content and linked, \(.preChainUnhashedRows) pre-chain rows without a hash, \(.seqGaps) lawful seq gap(s)\(if (.upperCaseUuidRows // 0) > 0 then ", \(.upperCaseUuidRows) row(s) whose writer spelled a uuid in upper case" else "" end)"' <<<"$summary")"
      ;;
    1)
      fail "audit chain FAILED verification after restore: $(jq -r '
        "\(.failures.total) failed check(s) on \(.failures.rows) row(s) — \(.failures["content-hash"]) content-hash mismatch(es), \(.failures["prev-hash-link"] + .failures["chain-head"]) broken hash-chain link(s), \(.failures["unhashed-after-chain-start"] + .failures["malformed-hash"]) missing or malformed hash(es), \(.failures["duplicate-seq"]) duplicate seq; first at seq \(.firstFailure.seq) (\(.firstFailure.check))\(if .truncated then "; counting stopped at the failure cap" else "" end)"' <<<"$summary")"
      ;;
    *)
      fail "audit-chain verifier exited ${st[1]} — failing closed"
      ;;
  esac
}

# verify_web_audit_chain — P8: the web BFF database's per-tenant audit chain,
# recomputed by content from the configured start point
# (verify-audit-chain.mjs --profile aivo_web). Same fail-closed rules as the
# platform chain; the receipt records counts, the start point and the first
# failed check only — never a tenant id or row content.
verify_web_audit_chain() {
  if [ -z "$RECOVERY_WEB_DB" ]; then
    WEB_AUDIT_CHAIN_JSON="null"
    return 0
  fi
  if [ -z "$RECOVERY_WEB_AUDIT_VERIFY_FROM" ]; then
    WEB_AUDIT_CHAIN_JSON="$(jq -cn --arg db "$RECOVERY_WEB_DB" '{db: $db, profile: "aivo_web", mode: "not-enabled", contentVerified: false}')"
    log "  $RECOVERY_WEB_DB audit_events: NOT verified — RECOVERY_WEB_AUDIT_VERIFY_FROM (a start point after the X20 fix) is not configured"
    return 0
  fi
  log "Verifying the web BFF audit chain in '$RECOVERY_WEB_DB' from $RECOVERY_WEB_AUDIT_VERIFY_FROM …"
  WEB_AUDIT_CHAIN_JSON="$(jq -cn --arg db "$RECOVERY_WEB_DB" --arg from "$RECOVERY_WEB_AUDIT_VERIFY_FROM" '{db: $db, profile: "aivo_web", mode: "hash-chain", contentVerified: false, verifyFrom: $from}')"
  command -v node >/dev/null 2>&1 \
    || fail "the web BFF audit chain is configured for verification but this image has no node runtime — failing closed"
  { [ -f "$AUDIT_CHAIN_VERIFIER" ] && [ -r "$AUDIT_CHAIN_VERIFIER" ]; } \
    || fail "the web BFF audit chain is configured for verification but the audit-chain verifier is not installed next to the drill script — failing closed"
  AUDIT_VERIFIER_SHA256="$(sha256sum "$AUDIT_CHAIN_VERIFIER" | cut -d' ' -f1)"
  local -a profile=(--profile aivo_web --verify-from "$RECOVERY_WEB_AUDIT_VERIFY_FROM")
  local shape shape_reason expected sql count_sql summary_file summary
  local -a st
  shape="$(psql_r -d "$RECOVERY_WEB_DB" <<<"SELECT column_name::text || ':' || data_type::text FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'audit_events' ORDER BY ordinal_position;")" \
    || fail "the web BFF database '$RECOVERY_WEB_DB' could not be queried in the restored cluster (absent from the backup, or SQL error)"
  if ! shape_reason="$(printf '%s\n' "$shape" | node "$AUDIT_CHAIN_VERIFIER" check-shape --profile aivo_web 2>&1 >/dev/null)"; then
    shape_reason="$(printf '%s' "$shape_reason" | head -n1 | cut -c1-600)"
    WEB_AUDIT_CHAIN_JSON="$(jq -cn --arg db "$RECOVERY_WEB_DB" '{db: $db, profile: "aivo_web", mode: "refused-unsupported-shape", contentVerified: false}')"
    fail "the web BFF audit_events in '$RECOVERY_WEB_DB' is not the shape this drill can verify (${shape_reason#audit-chain: }) — refusing to verify, or to pass, an unknown chain"
  fi
  count_sql="$(node "$AUDIT_CHAIN_VERIFIER" count-sql "${profile[@]}")" || fail "audit-chain verifier could not state its web count query — failing closed"
  expected="$(psql_r -d "$RECOVERY_WEB_DB" <<<"$count_sql")" || fail "web audit-chain row count failed (SQL error)"
  [[ "$expected" =~ ^[0-9]+$ ]] || fail "web audit-chain row count returned an unexpected answer — failing closed"
  sql="$(node "$AUDIT_CHAIN_VERIFIER" export-sql "${profile[@]}")" || fail "audit-chain verifier could not state its web export query — failing closed"
  summary_file="$DRILL_DIR/web-audit-chain-summary.json"
  set +e
  PGCLIENTENCODING=UTF8 psql_r -d "$RECOVERY_WEB_DB" -v FETCH_COUNT="$AUDIT_CHAIN_FETCH_COUNT" <<<"$sql" \
    | node "$AUDIT_CHAIN_VERIFIER" verify "${profile[@]}" --expect-rows "$expected" >"$summary_file"
  st=("${PIPESTATUS[@]}")
  set -e
  summary="$(jq -c 'select(type == "object" and .kind == "aivo-audit-chain-verification" and .profile == "aivo_web")' "$summary_file" 2>/dev/null || true)"
  [ -n "$summary" ] || fail "audit-chain verifier produced no readable web summary (row export exit ${st[0]}, verifier exit ${st[1]}) — failing closed"
  WEB_AUDIT_CHAIN_JSON="$(jq -c --arg db "$RECOVERY_WEB_DB" '{db: $db, profile: "aivo_web", mode: "hash-chain",
      contentVerified: (.ok == true and (has("cannotVerify") | not)), verifyFrom: (.verifyFrom // null),
      rows: (.rows // null), hashedRows: (.hashedRows // null), tenants: (.tenants // null),
      failures: (.failures // null), firstFailure: (.firstFailure // null), truncated: (.truncated // false),
      cannotVerify: (.cannotVerify // null)}' <<<"$summary")" \
    || fail "web audit-chain verifier summary could not be recorded — failing closed"
  if [ "${st[1]}" -eq 2 ]; then
    fail "web BFF audit chain could not be verified after restore: $(jq -r '.cannotVerify // "verifier error"' <<<"$summary" | cut -c1-300) — failing closed"
  fi
  [ "${st[0]}" -eq 0 ] || fail "web audit-chain row export failed (SQL error)"
  case "${st[1]}" in
    0)
      jq -e --argjson n "$expected" '.ok == true and .failures.total == 0 and .rows == $n and (has("cannotVerify") | not)' <<<"$summary" >/dev/null \
        || fail "audit-chain verifier exited 0 without an intact web summary — failing closed"
      log "  $RECOVERY_WEB_DB audit_events: verified — $(jq -r '"\(.rows) row(s) since \(.verifyFrom) in \(.tenants) tenant chain(s), each recomputed from content and linked"' <<<"$summary")"
      ;;
    1)
      fail "web BFF audit chain FAILED verification after restore: $(jq -r '
        "\(.failures.total) failed check(s) on \(.failures.rows) row(s) — \(.failures["content-hash"]) content-hash mismatch(es), \(.failures["prev-hash-link"]) broken link(s), \(.failures["duplicate-seq"]) forked seq(s), \(.failures["seq-gap"]) seq gap(s), \(.failures["malformed-hash"]) malformed hash(es); first at seq \(.firstFailure.seq) (\(.firstFailure.check))"' <<<"$summary")"
      ;;
    *)
      fail "audit-chain verifier exited ${st[1]} on the web chain — failing closed"
      ;;
  esac
}

verify_integrity() {
  log "Verifying the RESTORED database '$RECOVERY_DB' …"

  # 1) Migration journal MUST be present — a restored app DB without it is not
  #    the schema we run. (SQL error here fails via ON_ERROR_STOP.)
  local mig
  mig="$(psql_r -d "$RECOVERY_DB" <<<"SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL;")" || fail "migration journal query failed (SQL error)"
  [ "$mig" = "t" ] || fail "migration journal (drizzle.__drizzle_migrations) missing in restored DB"
  MIGRATION_JOURNAL="true"

  # 2) Required spine tables MUST exist AND be non-empty — unless the trusted
  #    backup-time baseline records that the table was legitimately empty at
  #    backup time (then a 0-row restore is the CORRECT outcome, and inserting
  #    dummy rows to satisfy the old rule would be fabricated evidence).
  local t exists rows baseline not_after backup_time backup_epoch na_epoch empty_ok
  for t in $REQUIRED_TABLES; do
    exists="$(psql_r -d "$RECOVERY_DB" -v t="public.$t" <<<"SELECT to_regclass(:'t') IS NOT NULL;")" || fail "table existence query failed for $t (SQL error)"
    [ "$exists" = "t" ] || fail "required table missing: $t"
    rows="$(psql_r -d "$RECOVERY_DB" <<<"SELECT count(*) FROM \"$t\";")" || fail "row count failed for $t (SQL error)"
    baseline="$(baseline_rows_for "$t")"
    if [ -n "$baseline" ]; then
      # A zero baseline accepts an empty restore ONLY while the DRILLED
      # BACKUP's own timestamp falls inside the baseline's evidence window —
      # a stale "0" must fail closed once backups outlive its evidence, never
      # keep excusing an incorrectly empty restore after the source gains rows.
      not_after="$(baseline_not_after_for "$t")"
      empty_ok="false"
      if [ "$rows" -eq 0 ] && [ "$baseline" -eq 0 ]; then
        backup_time="$BACKUP_TS_STOP"
        [ -n "$backup_time" ] || backup_time="$BL_START_TIME"
        if [ -n "$backup_time" ] \
          && backup_epoch="$(date -u -d "$backup_time" +%s 2>/dev/null)" \
          && na_epoch="$(date -u -d "$not_after" +%s 2>/dev/null)" \
          && [ "$backup_epoch" -le "$na_epoch" ]; then
          empty_ok="true"
        fi
      fi
      TABLE_CHECKS_JSON="$(printf '%s' "$TABLE_CHECKS_JSON" | jq -c --arg t "$t" --argjson n "$rows" --argjson b "$baseline" \
        --argjson accepted "$empty_ok" --arg bna "$not_after" \
        '. + [{table:$t, rows:$n, baselineRows:$b, baselineNotAfter:(if $bna == "" then null else $bna end), emptyAccepted:$accepted, baselineDrift:($n != $b)}]')"
      log "  $t: $rows rows (backup-time baseline $baseline)"
      if [ "$rows" -eq 0 ]; then
        [ "$baseline" -eq 0 ] || fail "required spine table is EMPTY after restore: $t (backup-time baseline records $baseline rows)"
        [ "$empty_ok" = "true" ] || fail "zero baseline for $t is STALE for this drill: the drilled backup (${backup_time:-unknown time}) is outside the baseline's evidence window (not-after $not_after) — refresh the baseline from fresh backup-time evidence or remove it"
        log "  $t: empty ACCEPTED — the trusted backup-time baseline records 0 rows (legitimately empty source table) within its evidence window (not-after $not_after)"
      elif [ "$rows" -ne "$baseline" ]; then
        log "  $t: restored count differs from backup-time baseline ($rows vs $baseline) — recorded as drift; WAL replay to a later target legitimately moves counts, and the sentinels below still decide identity"
      fi
    else
      TABLE_CHECKS_JSON="$(printf '%s' "$TABLE_CHECKS_JSON" | jq -c --arg t "$t" --argjson n "$rows" '. + [{table:$t, rows:$n}]')"
      log "  $t: $rows rows"
      [ "$rows" -gt 0 ] || fail "required spine table is EMPTY after restore: $t (no backup-time baseline permits empty for it)"
    fi
  done

  # 3) REQUIRED sentinels survived (proves this backup carries the expected
  #    data, not just arbitrary non-empty tables) — and, for PITR, rows
  #    written after the target are ABSENT.
  local entry st sc sv found
  while IFS= read -r entry; do
    [ -n "$entry" ] || continue
    IFS=':' read -r st sc sv <<<"$entry"
    found="$(psql_r -d "$RECOVERY_DB" -v v="$sv" 2>/dev/null <<<"SELECT count(*) FROM \"$st\" WHERE \"$sc\"::text = :'v';")" || fail "sentinel query failed (SQL error; identity suppressed)"
    SENTINEL_CHECKS_JSON="$(printf '%s' "$SENTINEL_CHECKS_JSON" | jq -c --arg t "$st" --arg c "$sc" --arg v "$sv" --argjson n "$found" '. + [{table:$t, column:$c, value:$v, rows:$n, found:($n > 0)}]')"
    [ "$found" -gt 0 ] || fail "REQUIRED sentinel not found after restore (identity suppressed)"
    log "  sentinel present ($found rows; identity suppressed)"
  done <<<"$(printf '%s' "$RESTORE_SENTINEL" | tr ';' '\n')"
  while IFS= read -r entry; do
    [ -n "$entry" ] || continue
    IFS=':' read -r st sc sv <<<"$entry"
    found="$(psql_r -d "$RECOVERY_DB" -v v="$sv" 2>/dev/null <<<"SELECT count(*) FROM \"$st\" WHERE \"$sc\"::text = :'v';")" || fail "absent-sentinel query failed (SQL error; identity suppressed)"
    SENTINEL_ABSENT_JSON="$(printf '%s' "$SENTINEL_ABSENT_JSON" | jq -c --arg t "$st" --arg c "$sc" --arg v "$sv" --argjson n "$found" '. + [{table:$t, column:$c, value:$v, rows:$n, found:($n > 0)}]')"
    [ "$found" -eq 0 ] || fail "sentinel that must be ABSENT after the target is present ($found rows; identity suppressed) — recovery overshot the target"
    log "  sentinel absent (as required after target; identity suppressed)"
  done <<<"$(printf '%s' "$RESTORE_SENTINEL_ABSENT" | tr ';' '\n')"

  # 4) Referential integrity: no learners orphaned from tenants.
  ORPHANS="$(psql_r -d "$RECOVERY_DB" <<<"SELECT count(*) FROM learners l LEFT JOIN tenants t ON t.id = l.tenant_id WHERE t.id IS NULL;")" || fail "referential-integrity query failed (SQL error)"
  [ "$ORPHANS" = "0" ] || fail "referential integrity broken: $ORPHANS learners without a tenant"

  # 5) Audit chain integrity. The platform services' audit_events (the schema
  #    of the database this drill restores) carries a table-wide bigserial
  #    `seq` AND an advisory-locked hash chain (`prev_hash`, `hash`). Which
  #    check runs is decided by the RESTORED schema, never by configuration:
  #      both columns  → every hashed row is recomputed from its content and
  #                      every link is checked (verify_audit_hash_chain);
  #                      rolled-back inserts leave lawful `seq` gaps
  #      neither       → the supported LEGACY schema: sequence contiguity
  #                      only, recorded as such (content is not verified)
  #      exactly one   → FAIL: a half hash-chain schema is never allowed to
  #                      take the weaker legacy check
  #    SQL errors and any unexpected answer fail closed.
  local hash_cols
  hash_cols="$(psql_r -d "$RECOVERY_DB" <<<"SELECT coalesce(string_agg(column_name::text, ',' ORDER BY column_name::text COLLATE \"C\"), 'none') FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'audit_events' AND column_name IN ('prev_hash', 'hash');")" || fail "audit-chain schema query failed (SQL error)"
  case "$hash_cols" in
    hash,prev_hash)
      verify_audit_hash_chain
      ;;
    none)
      GAPS="$(psql_r -d "$RECOVERY_DB" <<<"SELECT count(*) FROM (SELECT seq - lag(seq) OVER (ORDER BY seq) d FROM audit_events) x WHERE d > 1;")" || fail "audit-chain query failed (SQL error)"
      [[ "$GAPS" =~ ^[0-9]+$ ]] || { GAPS=""; fail "audit-chain query returned an unexpected answer — failing closed"; }
      AUDIT_CHAIN_JSON="$(jq -cn --argjson gaps "$GAPS" '{mode: "legacy-seq", contentVerified: false, sequenceGaps: $gaps}')"
      log "  audit_events: LEGACY schema (no prev_hash/hash columns) — sequence-contiguity check only; row content is NOT verified"
      [ "$GAPS" = "0" ] || fail "audit chain has $GAPS sequence gaps after restore"
      ;;
    hash|prev_hash)
      AUDIT_CHAIN_JSON='{"mode":"refused-half-schema","contentVerified":false}'
      fail "audit_events carries the '$hash_cols' column but not both prev_hash and hash — a half hash-chain schema cannot be verified, and the legacy sequence-only check is refused for it"
      ;;
    *)
      fail "audit-chain schema query returned an unexpected answer — refusing to guess the audit_events shape"
      ;;
  esac
  verify_web_audit_chain
  VERIFY_DONE_EPOCH="$(now_ms)"
}

# ── main ─────────────────────────────────────────────────────────────────────
# Preflight first. NO trap is installed here: a refusal exits without touching
# any path or process. The receipt store is validated before anything else
# because every later refusal writes a failed receipt into it.
validate_receipt_dir
refuse_source_credentials
check_tools
check_image_identity
check_sentinel_config
validate_web_audit_config
validate_lag_bound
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
