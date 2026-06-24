#!/bin/bash
# SessionStart hook — provision the backend test stack for Claude Code on the web.
#
# family-svc and integration-svc tests need a REAL Postgres (they skip when DATABASE_URL is
# unset). This installs workspace deps and brings up a local Postgres 16, then exports
# DATABASE_URL for the session so `pnpm --filter @aivo/family-svc test` (etc.) actually run.
#
# Idempotent + non-fatal: safe to re-run; never blocks the session if Postgres is unavailable.
set -uo pipefail

# Web sessions only (local dev manages its own stack — see scripts/dev-stack.sh).
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

PROJ="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
PGBIN=/usr/lib/postgresql/16/bin
PGDATA=/tmp/aivo-pg
SOCK=/tmp/aivo-pg-sock
PORT=55432
DBURL="postgres://postgres@127.0.0.1:${PORT}/aivo_test"

# Make DATABASE_URL available to every tool call this session.
if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo "export DATABASE_URL=${DBURL}" >> "$CLAUDE_ENV_FILE"
fi

# 1. Install JS workspace deps (cached after first run).
if command -v pnpm >/dev/null 2>&1; then
  ( cd "$PROJ" && pnpm install --prefer-offline ) || echo "[session-start] pnpm install had warnings (continuing)"
fi

# 2. Postgres 16 (must run as the unprivileged 'postgres' user, never root).
if [ ! -x "$PGBIN/pg_ctl" ] || ! id postgres >/dev/null 2>&1; then
  echo "[session-start] Postgres 16 not available — backend (Postgres) tests will skip."
  exit 0
fi

mkdir -p "$PGDATA" "$SOCK"
chown postgres:postgres "$PGDATA" "$SOCK" 2>/dev/null || true

if [ ! -f "$PGDATA/PG_VERSION" ]; then
  runuser -u postgres -- "$PGBIN/initdb" -D "$PGDATA" -U postgres --auth=trust >/dev/null 2>&1 \
    || echo "[session-start] initdb failed (continuing)"
fi

if ! runuser -u postgres -- "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
  runuser -u postgres -- "$PGBIN/pg_ctl" -D "$PGDATA" \
    -o "-p ${PORT} -k ${SOCK} -c listen_addresses=127.0.0.1" \
    -l "$PGDATA/server.log" -w start >/dev/null 2>&1 \
    || echo "[session-start] Postgres may already be running (continuing)"
fi

# 3. Create the test DB + provision schema ONLY on first creation. drizzle-kit push pulls a
#    clean schema from an EMPTY db (the introspection ZodError only triggers once tables exist),
#    so provisioning a fresh db this way is reliable; re-runs skip (db already exists).
if runuser -u postgres -- "$PGBIN/createdb" -h 127.0.0.1 -p "${PORT}" -U postgres aivo_test >/dev/null 2>&1; then
  echo "[session-start] created aivo_test — provisioning schema…"
  ( cd "$PROJ" && pnpm --filter @aivo/db build >/dev/null 2>&1 \
    && DATABASE_URL="$DBURL" sh -c 'yes | pnpm --filter @aivo/db db:push' >/dev/null 2>&1 ) \
    || echo "[session-start] schema provisioning had warnings (run 'pnpm --filter @aivo/db db:push' manually if tests miss tables)"
fi

echo "[session-start] backend test stack ready — DATABASE_URL=${DBURL}"
exit 0
