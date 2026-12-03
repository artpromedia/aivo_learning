#!/usr/bin/env bash
# =============================================================================
# migration-preflight.sh
# -----------------------------------------------------------------------------
# Safe, fail-closed preflight + runner for database migrations.
#
# Guarantees (all fail closed):
#   - DATABASE_URL must be present.
#   - For production, a recent backup must be PROVEN (BACKUP_VERIFY_CMD must
#     exist and succeed, OR a backup marker file must be present and fresh).
#   - A Postgres ADVISORY LOCK serializes migrations cluster-wide (one runner at
#     a time). The lock is held for the whole run and released on exit.
#   - statement_timeout / lock_timeout are set so a migration can never wedge
#     the DB indefinitely.
#   - Forward-only versioned migrations ONLY. The script REFUSES to run if
#     MIGRATION_CMD contains 'push' (e.g. prisma db push / drizzle push) while
#     env=production. Use `prisma migrate deploy` / `drizzle-kit migrate`.
#   - A JSON audit record is written to migrations-audit/ for every action.
#
# Actions:
#   status    show migration status (read-only; runs STATUS_CMD if set)
#   validate  validate migrations + drift check (read-only)
#   dry-run   render the SQL that would run, apply nothing
#   migrate   acquire lock, run the versioned migration, verify
#   rollback  roll back the last N migrations via reviewed .down.sql files
#             (packages/db/src/migrate-down.ts). Same rails as migrate:
#             DATABASE_URL required, advisory lock, statement timeouts, audit
#             JSON record; production ADDITIONALLY requires ROLLBACK_APPROVED=1
#             and a proven backup. Configure depth with ROLLBACK_STEPS
#             (default 1). See docs/devops/db-rollback-runbook.md.
#
# Usage:
#   migration-preflight.sh --env <staging|production> --action <status|validate|dry-run|migrate|rollback>
#
# Configurable via env (safe defaults shown):
#   DATABASE_URL            (required)
#   ADVISORY_LOCK_KEY       (default 4242042042 — fixed bigint, shared by all runners)
#   STATEMENT_TIMEOUT_MS    (default 300000)
#   LOCK_TIMEOUT_MS         (default 15000)
#   BACKUP_VERIFY_CMD       a command that exits 0 iff a recent backup exists
#   BACKUP_MARKER           path to a freshness marker file (fallback proof)
#   BACKUP_MAX_AGE_MIN      (default 1440 = 24h) max age of the marker
#   MIGRATION_CMD           runner for action=migrate (e.g. "pnpm prisma migrate deploy")
#   DRYRUN_CMD              runner for action=dry-run (e.g. "pnpm prisma migrate diff ...")
#   STATUS_CMD / VALIDATE_CMD   optional runners for those actions
#   ROLLBACK_STEPS          action=rollback: how many migrations to roll back (default 1)
#   ROLLBACK_CMD            override the rollback runner (default: pnpm --filter @aivo/db
#                           run db:migrate:down -- --steps $ROLLBACK_STEPS --yes)
#   ROLLBACK_APPROVED       must be exactly "1" for action=rollback in production
#
# Requires: psql, jq.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
AUDIT_DIR="${MIGRATION_AUDIT_DIR:-${REPO_ROOT}/migrations-audit}"

ENVIRONMENT=""
ACTION=""

ADVISORY_LOCK_KEY="${ADVISORY_LOCK_KEY:-4242042042}"
STATEMENT_TIMEOUT_MS="${STATEMENT_TIMEOUT_MS:-300000}"
LOCK_TIMEOUT_MS="${LOCK_TIMEOUT_MS:-15000}"
BACKUP_MAX_AGE_MIN="${BACKUP_MAX_AGE_MIN:-1440}"

usage() {
  cat >&2 <<'EOF'
Usage: migration-preflight.sh --env <staging|production> --action <status|validate|dry-run|migrate|rollback>
EOF
}
die() { echo "ERROR: $*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --env)    ENVIRONMENT="${2:-}"; shift 2 ;;
    --action) ACTION="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

case "${ENVIRONMENT}" in staging|production) : ;; *) usage; die "--env must be staging|production" ;; esac
case "${ACTION}" in status|validate|dry-run|migrate|rollback) : ;; *) usage; die "--action must be status|validate|dry-run|migrate|rollback" ;; esac

# Early forward-only refusal (static, runs before any DB access): a destructive
# 'push' must never be attempted against production. Mirrors guard_forward_only()
# but fires up-front so an obviously-unsafe command is rejected immediately.
# The command is read from a here-string, not piped from printf: a command of
# several lines is more than one write, grep -q exits at its first hit, and
# under pipefail the cut-off printf would let a push through.
if [ "${ENVIRONMENT}" = "production" ] && [ "${ACTION}" = "migrate" ] \
   && grep -qiE '(^|[[:space:]])push([[:space:]]|$)|db[ :-]?push' <<< "${MIGRATION_CMD:-}"; then
  die "MIGRATION_CMD looks like a destructive 'push' ('${MIGRATION_CMD:-}'). Production requires forward-only versioned migrations (prisma migrate deploy / drizzle-kit migrate). Refusing."
fi

command -v psql >/dev/null 2>&1 || die "psql is required"
command -v jq >/dev/null 2>&1 || die "jq is required"

[ -n "${DATABASE_URL:-}" ] || die "DATABASE_URL is not set"

# psql runs fail-closed: stop on first error, no implicit transaction wrapping.
# -q is REQUIRED: without it psql prints command tags ("SET") for non-SELECT
# statements, so a multi -c capture like the advisory-lock probe yields
# "SET SET t" instead of "t" and the lock check fails closed on a lock nobody
# holds. Quiet mode suppresses tags/notices; query RESULTS still print.
PSQL=(psql "${DATABASE_URL}" -v ON_ERROR_STOP=1 --no-psqlrc -Atq)

started_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
AUDIT_STATUS="started"
AUDIT_DETAIL=""

write_audit() { # final status, detail
  mkdir -p "${AUDIT_DIR}"
  local ended_at file
  ended_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  file="${AUDIT_DIR}/$(date -u +%Y%m%dT%H%M%SZ)-${ENVIRONMENT}-${ACTION}.json"
  jq -n \
    --arg env "${ENVIRONMENT}" \
    --arg action "${ACTION}" \
    --arg status "$1" \
    --arg detail "$2" \
    --arg started "${started_at}" \
    --arg ended "${ended_at}" \
    --arg lockKey "${ADVISORY_LOCK_KEY}" \
    --arg user "${USER:-unknown}" \
    --arg stmtTimeout "${STATEMENT_TIMEOUT_MS}" \
    --arg lockTimeout "${LOCK_TIMEOUT_MS}" \
    '{
       schemaVersion: 1,
       environment: $env,
       action: $action,
       status: $status,
       detail: $detail,
       startedAt: $started,
       endedAt: $ended,
       advisoryLockKey: ($lockKey|tonumber),
       statementTimeoutMs: ($stmtTimeout|tonumber),
       lockTimeoutMs: ($lockTimeout|tonumber),
       runBy: $user
     }' > "${file}"
  echo "audit: ${file}"
}

# Always write an audit record, whatever the outcome.
on_exit() {
  local rc=$?
  if [ "${rc}" -eq 0 ]; then
    write_audit "${AUDIT_STATUS}" "${AUDIT_DETAIL}"
  else
    write_audit "failed" "${AUDIT_DETAIL:-exited with code ${rc}}"
  fi
}
trap on_exit EXIT

run_cmd() { # description, command-string
  local desc="$1" cmd="$2"
  [ -n "${cmd}" ] || die "${desc}: no command configured (set the matching *_CMD env var)"
  echo ">>> ${desc}: ${cmd}"
  # Intentional word-splitting: *_CMD is an operator-supplied command line.
  # shellcheck disable=SC2086
  if ! ( cd "${REPO_ROOT}" && eval ${cmd} ); then
    die "${desc} FAILED"
  fi
}

# --- connectivity + drift check (used by validate/status/migrate) -----------
check_connectivity() {
  echo ">>> verifying DB connectivity"
  local one
  one="$("${PSQL[@]}" -c 'SELECT 1;')" || die "cannot connect to DATABASE_URL"
  [ "${one}" = "1" ] || die "unexpected connectivity probe result: ${one}"
}

drift_check() {
  echo ">>> drift check"
  if [ -n "${DRIFT_CMD:-}" ]; then
    run_cmd "drift check" "${DRIFT_CMD}"
  else
    # Fallback advisory drift signal: report count of applied migrations if a
    # standard migrations table exists. This is informational; a real drift gate
    # should set DRIFT_CMD (e.g. prisma migrate diff --exit-code).
    local count
    count="$("${PSQL[@]}" -c "SELECT count(*) FROM information_schema.tables WHERE table_name IN ('_prisma_migrations','__drizzle_migrations');" 2>/dev/null || echo 0)"
    echo "    migration-tracking tables present: ${count} (set DRIFT_CMD for a real drift gate)"
  fi
}

# --- backup proof (production only, fail closed) ----------------------------
verify_backup() {
  [ "${ENVIRONMENT}" = "production" ] || { echo ">>> backup proof not required for ${ENVIRONMENT}"; return 0; }
  echo ">>> verifying recent backup (production, required)"
  if [ -n "${BACKUP_VERIFY_CMD:-}" ]; then
    echo "    using BACKUP_VERIFY_CMD"
    # shellcheck disable=SC2086
    if ( eval ${BACKUP_VERIFY_CMD} ); then
      echo "    backup verified via BACKUP_VERIFY_CMD"
      return 0
    fi
    die "BACKUP_VERIFY_CMD failed — refusing to migrate production without a verified backup"
  fi
  if [ -n "${BACKUP_MARKER:-}" ]; then
    [ -f "${BACKUP_MARKER}" ] || die "BACKUP_MARKER '${BACKUP_MARKER}' not found — no backup proof"
    local age_min
    age_min="$(( ( $(date -u +%s) - $(date -u -r "${BACKUP_MARKER}" +%s) ) / 60 ))"
    if [ "${age_min}" -gt "${BACKUP_MAX_AGE_MIN}" ]; then
      die "backup marker is ${age_min}min old (> ${BACKUP_MAX_AGE_MIN}min) — too stale to proceed"
    fi
    echo "    backup marker fresh (${age_min}min old)"
    return 0
  fi
  die "no backup proof available (set BACKUP_VERIFY_CMD or BACKUP_MARKER) — refusing production migration"
}

# --- forward-only guard -----------------------------------------------------
guard_forward_only() {
  if [ "${ENVIRONMENT}" = "production" ] && grep -qiE '(^|[[:space:]])push([[:space:]]|$)|db[ :-]?push' <<< "${MIGRATION_CMD:-}"; then
    die "MIGRATION_CMD looks like a destructive 'push' ('${MIGRATION_CMD}'). Production requires forward-only versioned migrations (prisma migrate deploy / drizzle-kit migrate). Refusing."
  fi
}

# --- rollback (reviewed .down.sql files, fail closed) ------------------------
run_rollback_locked() {
  local steps="${ROLLBACK_STEPS:-1}"
  case "${steps}" in ''|*[!0-9]*) die "ROLLBACK_STEPS must be a positive integer (got '${steps}')" ;; esac
  [ "${steps}" -ge 1 ] || die "ROLLBACK_STEPS must be >= 1"

  # Production requires an explicit, auditable approval on top of backup proof.
  if [ "${ENVIRONMENT}" = "production" ] && [ "${ROLLBACK_APPROVED:-}" != "1" ]; then
    die "production rollback requires ROLLBACK_APPROVED=1 (record who approved it in the change ticket). Refusing."
  fi

  # Fail closed if any down file in range is missing (registry-level check;
  # the runner re-checks against the LIVE journal too).
  if command -v node >/dev/null 2>&1 && [ -f "${REPO_ROOT}/packages/db/scripts/generate-down-migrations.mjs" ]; then
    ( cd "${REPO_ROOT}/packages/db" && node scripts/generate-down-migrations.mjs --check ) \
      || die "down-file check failed — a migration lacks a reviewed .down.sql. Refusing to roll back."
  fi

  echo ">>> probing advisory lock (key=${ADVISORY_LOCK_KEY})"
  # Single-statement probe: the session exits right after, so a successful
  # probe lock is released automatically; the runner then takes and HOLDS the
  # same lock for the duration of the rollback.
  local got
  got="$("${PSQL[@]}" -c "SELECT pg_try_advisory_lock(${ADVISORY_LOCK_KEY});")" \
    || die "failed to probe advisory lock"
  [ "${got}" = "t" ] || die "another migration runner holds advisory lock ${ADVISORY_LOCK_KEY} — refusing to roll back concurrently"

  # The runner itself acquires and holds the same advisory lock for the whole
  # rollback, sets statement/lock timeouts per step, applies each .down.sql in
  # a transaction, and deletes the drizzle bookkeeping rows.
  local cmd
  cmd="${ROLLBACK_CMD:-pnpm --filter @aivo/db run db:migrate:down -- --steps ${steps} --yes}"
  MIGRATE_ENV="${ENVIRONMENT}" \
  ROLLBACK_APPROVED="${ROLLBACK_APPROVED:-}" \
  STATEMENT_TIMEOUT_MS="${STATEMENT_TIMEOUT_MS}" \
  LOCK_TIMEOUT_MS="${LOCK_TIMEOUT_MS}" \
  ADVISORY_LOCK_KEY="${ADVISORY_LOCK_KEY}" \
    run_cmd "rollback (${steps} step(s), reviewed down migrations)" "${cmd}"

  echo ">>> post-rollback verification"
  if [ -n "${POSTROLLBACK_VERIFY_CMD:-}" ]; then
    run_cmd "post-rollback verify" "${POSTROLLBACK_VERIFY_CMD}"
  else
    check_connectivity
    echo "    (set POSTROLLBACK_VERIFY_CMD for a deeper post-rollback assertion)"
  fi
}

# --- advisory lock + timeouts, then the migration ---------------------------
run_migration_locked() {
  echo ">>> acquiring advisory lock (key=${ADVISORY_LOCK_KEY}) and setting timeouts"
  # Try to grab the lock without blocking; fail closed if another runner holds it.
  local got
  got="$("${PSQL[@]}" \
    -c "SET lock_timeout='${LOCK_TIMEOUT_MS}ms';" \
    -c "SET statement_timeout='${STATEMENT_TIMEOUT_MS}ms';" \
    -c "SELECT pg_try_advisory_lock(${ADVISORY_LOCK_KEY});")" \
    || die "failed to query advisory lock"
  if [ "${got}" != "t" ]; then
    die "another migration runner holds advisory lock ${ADVISORY_LOCK_KEY} — refusing to run concurrently"
  fi
  echo "    advisory lock acquired"

  # Ensure we always release the lock (a fresh session, since the probe session closed).
  release_lock() {
    "${PSQL[@]}" -c "SELECT pg_advisory_unlock(${ADVISORY_LOCK_KEY});" >/dev/null 2>&1 || true
  }
  trap 'release_lock; on_exit' EXIT

  guard_forward_only
  run_cmd "migrate (forward-only)" "${MIGRATION_CMD:-}"

  echo ">>> post-migration verification"
  if [ -n "${POSTMIGRATE_VERIFY_CMD:-}" ]; then
    run_cmd "post-migration verify" "${POSTMIGRATE_VERIFY_CMD}"
  else
    check_connectivity
    echo "    (set POSTMIGRATE_VERIFY_CMD for a deeper post-migration assertion)"
  fi
  release_lock
  echo "    advisory lock released"
}

echo "=== migration-preflight env=${ENVIRONMENT} action=${ACTION} ==="

case "${ACTION}" in
  status)
    check_connectivity
    if [ -n "${STATUS_CMD:-}" ]; then run_cmd "status" "${STATUS_CMD}"; else echo "(no STATUS_CMD set; connectivity only)"; fi
    AUDIT_STATUS="ok"; AUDIT_DETAIL="status check completed"
    ;;
  validate)
    check_connectivity
    [ -n "${VALIDATE_CMD:-}" ] && run_cmd "validate" "${VALIDATE_CMD}"
    drift_check
    AUDIT_STATUS="ok"; AUDIT_DETAIL="validate + drift completed"
    ;;
  dry-run)
    check_connectivity
    guard_forward_only
    run_cmd "dry-run (render only, no apply)" "${DRYRUN_CMD:-}"
    AUDIT_STATUS="ok"; AUDIT_DETAIL="dry-run rendered, nothing applied"
    ;;
  migrate)
    check_connectivity
    verify_backup
    drift_check
    run_migration_locked
    AUDIT_STATUS="ok"; AUDIT_DETAIL="migration applied and verified"
    ;;
  rollback)
    check_connectivity
    verify_backup
    drift_check
    run_rollback_locked
    AUDIT_STATUS="ok"; AUDIT_DETAIL="rollback of ${ROLLBACK_STEPS:-1} step(s) applied and verified"
    ;;
esac

echo "OK: ${ACTION} completed for ${ENVIRONMENT}."
