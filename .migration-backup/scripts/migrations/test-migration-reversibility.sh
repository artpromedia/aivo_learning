#!/usr/bin/env bash
# =============================================================================
# test-migration-reversibility.sh
# -----------------------------------------------------------------------------
# Upgrade → rollback → upgrade-again harness for the Drizzle migration chain.
#
# Runs packages/db/scripts/verify-reversibility.mjs against a THROWAWAY
# database (created fresh on every run, dropped afterwards unless KEEP_DB=1):
#
#   1. migrate a fresh DB to HEAD
#   2. seed one row into every generically-seedable table
#   3. capture state A (row counts + schema snapshot)
#   4. roll back K steps via packages/db/src/migrate-down.ts (the real runner)
#   5. diff the rolled-back schema against a SECOND fresh DB migrated to HEAD-K
#   6. re-apply forward to HEAD
#   7. verify state B == state A (schema + preserved row counts)
#   8. smoke INSERT/SELECT after every stage
#
# Usage:
#   scripts/migrations/test-migration-reversibility.sh [K]
#     K            rollback depth (default 5)
#   Environment:
#     PGHOST/PGPORT/PGUSER/PGPASSWORD  or VERIFY_DATABASE_URL — connection.
#         Default: postgres://postgres:postgres@127.0.0.1:5432
#     VERIFY_DB    throwaway db name (default aivo_mig_verify). A second db
#                  "<name>_ref" is also created/dropped.
#     FULL=1       roll back the FULL applied depth instead of K.
#     KEEP_DB      =1 keeps the throwaway databases for inspection.
#
# Exit code 0 iff every stage passed. Never point this at a real environment:
# the driver refuses database names that don't look throwaway.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
DB_PKG="${REPO_ROOT}/packages/db"

K="${1:-${K:-5}}"
VERIFY_DB="${VERIFY_DB:-aivo_mig_verify}"
BASE_URL="${VERIFY_DATABASE_URL:-postgres://${PGUSER:-postgres}:${PGPASSWORD:-postgres}@${PGHOST:-127.0.0.1}:${PGPORT:-5432}}"
DATABASE_URL="${BASE_URL%/}/${VERIFY_DB}"
export DATABASE_URL

command -v node >/dev/null 2>&1 || { echo "ERROR: node is required" >&2; exit 1; }
[ -d "${DB_PKG}/node_modules" ] || { echo "ERROR: packages/db/node_modules missing — run pnpm install first" >&2; exit 1; }

echo "=== migration reversibility harness ==="
echo "    throwaway db : ${VERIFY_DB} (+ ${VERIFY_DB}_ref)"
echo "    rollback K   : ${K}${FULL:+ (FULL=$FULL)}"
echo "    database url : ${DATABASE_URL}"

cleanup() {
  if [ "${KEEP_DB:-0}" != "1" ]; then
    if command -v psql >/dev/null 2>&1; then
      psql "${BASE_URL%/}/postgres" -v ON_ERROR_STOP=0 -q \
        -c "DROP DATABASE IF EXISTS \"${VERIFY_DB}\" WITH (FORCE);" \
        -c "DROP DATABASE IF EXISTS \"${VERIFY_DB}_ref\" WITH (FORCE);" >/dev/null 2>&1 || true
      echo "    (throwaway databases dropped; set KEEP_DB=1 to keep them)"
    fi
  else
    echo "    (KEEP_DB=1 — throwaway databases kept)"
  fi
}
trap cleanup EXIT

cd "${DB_PKG}"
node scripts/verify-reversibility.mjs --k "${K}"
