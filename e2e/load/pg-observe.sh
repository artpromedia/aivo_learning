#!/usr/bin/env bash
# =============================================================================
# pg-observe.sh — database-side sampler for the launch load run (B14).
# -----------------------------------------------------------------------------
# Samples, every INTERVAL seconds while the k6-launch.js run is in flight:
#   * pg_stat_activity count (total + by state)  — G-009: the peak must stay
#     under the pooler's server pool, nowhere near max_connections=200
#   * advisory-lock waiters on hashtext('audit_events') and their longest
#     wait — G-075 (measure only): every audit append serializes on this one
#     transaction-scoped lock (packages/db/src/audit-append.ts)
#
# Usage:
#   DATABASE_URL=postgres://... e2e/load/pg-observe.sh [out.csv] &
#   OBSERVE_PID=$!
#   k6 run e2e/load/k6-launch.js -e BASE_URL=...
#   kill "$OBSERVE_PID"
#
# Point DATABASE_URL at the DIRECT Postgres URL (DATABASE_URL_DIRECT), not the
# pooler: pg_stat_activity through PgBouncer shows the pooler's own backends.
# Requires: psql.
# =============================================================================
set -euo pipefail

OUT="${1:-pg-observe.csv}"
INTERVAL="${INTERVAL:-5}"

[ -n "${DATABASE_URL:-}" ] || { echo "ERROR: DATABASE_URL is required" >&2; exit 1; }
command -v psql >/dev/null 2>&1 || { echo "ERROR: psql is required" >&2; exit 1; }

# The advisory lock key is pg_advisory_xact_lock(hashtext('audit_events')):
# an int4 sign-extended to int8. pg_locks splits the 64-bit key into
# classid (high word) and objid (low word); reassembling with <<32 | objid
# reproduces the signed value, so the comparison works for negative hashes.
QUERY=$(cat <<'SQL'
SELECT
  to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS') AS ts,
  (SELECT count(*) FROM pg_stat_activity) AS connections_total,
  (SELECT count(*) FROM pg_stat_activity WHERE state = 'active') AS connections_active,
  (SELECT count(*) FROM pg_stat_activity WHERE state = 'idle in transaction') AS idle_in_tx,
  (SELECT count(*) FROM pg_locks
    WHERE locktype = 'advisory' AND NOT granted
      AND ((classid::bigint << 32) | objid::bigint) = hashtext('audit_events')::bigint)
    AS audit_lock_waiters,
  coalesce((SELECT round(extract(epoch FROM max(now() - a.query_start)) * 1000)
    FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
    WHERE l.locktype = 'advisory' AND NOT l.granted
      AND ((l.classid::bigint << 32) | l.objid::bigint) = hashtext('audit_events')::bigint), 0)
    AS audit_lock_max_wait_ms
SQL
)

echo "ts,connections_total,connections_active,idle_in_tx,audit_lock_waiters,audit_lock_max_wait_ms" > "$OUT"
echo "pg-observe: sampling every ${INTERVAL}s -> ${OUT} (ctrl-c / kill to stop)" >&2

while true; do
  psql "$DATABASE_URL" -X -A -t -F',' -c "$QUERY" >> "$OUT" || echo "pg-observe: sample failed" >&2
  sleep "$INTERVAL"
done
