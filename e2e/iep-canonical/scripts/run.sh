#!/usr/bin/env bash
#
# e2e:iep-canonical — real-infrastructure canonical IEP legal-record lifecycle
# suite entrypoint.
#
# This lane starts its own PostgreSQL 16 cluster under a temporary directory.
# All clients use its loopback TCP port. E2E_IEP_PG_BIN can select an installed
# server distribution and E2E_IEP_PSQL can select a separate psql executable.
#
#   1. locates PostgreSQL 16, or attempts package installation as root;
#      missing prerequisites fail in CI unless its explicit skip option is set.
#   2. initdb + pg_ctl start a throwaway cluster in a mktemp directory.
#   3. creates the suite's database and runs the REAL Drizzle migrations
#      (`pnpm --filter @aivo/db run db:migrate`) against it — the same
#      migrations every service in this repo runs.
#   4. builds iep-svc (`tsc`) so it can be spawned as `node dist/index.js` —
#      a REAL OS process, not an in-process mount.
#   5. runs the Playwright spec (e2e/tests/iep-canonical.e2e.spec.ts) against
#      that live stack.
#   6. always stops the scratch cluster and deletes its data directory on
#      exit, success or failure.
#
# Run:  pnpm e2e:iep-canonical   (from the repo root)
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../../.." && pwd)"
E2E_DIR="$REPO_ROOT/e2e"

log() { echo "[iep-canonical] $*"; }
skip() {
  echo "=================================================================="
  echo "[iep-canonical] SKIPPING e2e:iep-canonical"
  echo "[iep-canonical] reason: $*"
  echo "=================================================================="
  # In CI a missing prerequisite FAILS the gate: a release-blocking suite
  # must never become a green no-op because apt or the runner image changed
  # (set IEP_CANONICAL_ALLOW_SKIP=1 to restore the soft skip deliberately).
  if [ "${CI:-}" = "true" ] && [ "${IEP_CANONICAL_ALLOW_SKIP:-0}" != "1" ]; then
    echo "[iep-canonical] CI=true — failing instead of skipping."
    exit 1
  fi
  exit 0
}

# ---------------------------------------------------------------------------
# 1. Locate (or install) postgresql-16 server binaries.
# ---------------------------------------------------------------------------
is_pg16_server() {
  local d=$1 version
  [ -x "$d/postgres" ] && [ -x "$d/initdb" ] && [ -x "$d/pg_ctl" ] || return 1
  version=$("$d/postgres" --version) || return 1
  grep -Eq ' 16([.]|$)' <<< "$version"
}

find_pg_bin() {
  for d in /usr/lib/postgresql/16/bin /usr/lib/postgresql/*/bin /usr/pgsql-16/bin; do
    if is_pg16_server "$d"; then echo "$d"; return 0; fi
  done
  return 1
}

if [ -n "${E2E_IEP_PG_BIN:-}" ]; then
  PG_BIN="$E2E_IEP_PG_BIN"
  is_pg16_server "$PG_BIN" || { log "E2E_IEP_PG_BIN must contain PostgreSQL 16 server tools"; exit 1; }
else
  PG_BIN="$(find_pg_bin || true)"
  if [ -z "$PG_BIN" ] && [ "$(id -u)" = "0" ] && command -v apt-get >/dev/null 2>&1; then
    log "PostgreSQL 16 server tools not found; attempting installation"
    if apt-get update -qq >/tmp/iep-canonical-apt.log 2>&1 && apt-get install -y -qq postgresql-16 >>/tmp/iep-canonical-apt.log 2>&1; then
      PG_BIN="$(find_pg_bin || true)"
    fi
  fi
fi
[ -n "$PG_BIN" ] || skip "PostgreSQL 16 server tools are unavailable. An existing installation can be selected with E2E_IEP_PG_BIN."
if [ -n "${E2E_IEP_PSQL:-}" ]; then
  PSQL="$E2E_IEP_PSQL"
  [ -x "$PSQL" ] || { log "E2E_IEP_PSQL must name an executable psql client"; exit 1; }
elif [ -x "$PG_BIN/psql" ]; then
  PSQL="$PG_BIN/psql"
else
  PSQL="$(command -v psql || true)"
fi
[ -n "$PSQL" ] || skip "A PostgreSQL psql client is required, either on PATH or via E2E_IEP_PSQL."
log "using PostgreSQL 16 server tools at $PG_BIN"

# ---------------------------------------------------------------------------
# 2. initdb + start a scratch cluster (never the sandbox's own system cluster).
# ---------------------------------------------------------------------------
RUN_AS_ROOT=0
if [ "$(id -u)" = "0" ]; then
  RUN_AS_ROOT=1
  if ! id -u postgres >/dev/null 2>&1; then
    skip "running as root but no 'postgres' OS user exists to initdb as (PostgreSQL refuses to run as root) — cannot start a scratch cluster."
  fi
  if ! sudo -n -u postgres true >/dev/null 2>&1; then
    skip "running as root but 'sudo -u postgres' is not permitted (no passwordless sudo configured for this user) — cannot start a scratch cluster."
  fi
  PG_RUN=(sudo -u postgres)
else
  PG_RUN=()
fi

pick_port() {
  node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close();});"
}

SCRATCH="$(mktemp -d /tmp/aivo-e2e-iep-pg.XXXXXX)"
if [ "$RUN_AS_ROOT" = "1" ]; then
  chown -R postgres:postgres "$SCRATCH"
fi
chmod 700 "$SCRATCH"
log "scratch data directory: $SCRATCH"

PGPORT="$(pick_port)"
log "picked free port $PGPORT for the scratch cluster"

SUITE_DB="aivo_e2e_iep_canonical"
PG_SUPERUSER="aivo"
PG_PASSWORD="aivo"

log "initdb..."
if ! "${PG_RUN[@]}" "$PG_BIN/initdb" -D "$SCRATCH/data" -U "$PG_SUPERUSER" -A trust --encoding=UTF8 >"$SCRATCH/initdb.log" 2>&1; then
  cat "$SCRATCH/initdb.log"
  skip "initdb failed — see log above ($SCRATCH/initdb.log)."
fi

log "starting postgres on 127.0.0.1:$PGPORT..."
if ! "${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$SCRATCH/data" -o "-p $PGPORT -h 127.0.0.1 -c unix_socket_directories=''" -l "$SCRATCH/server.log" -w start >"$SCRATCH/pg_ctl_start.log" 2>&1; then
  cat "$SCRATCH/server.log" 2>/dev/null
  cat "$SCRATCH/pg_ctl_start.log"
  skip "pg_ctl start failed — see logs above ($SCRATCH/server.log)."
fi

PG_STARTED=1
cleanup() {
  if [ "${PG_STARTED:-0}" = "1" ]; then
    log "stopping scratch postgres..."
    "${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$SCRATCH/data" -m fast stop >/dev/null 2>&1 || true
  fi
  rm -rf "$SCRATCH"
}
trap cleanup EXIT INT TERM

READY=0
for _ in $(seq 1 60); do
  if [ "$("${PG_RUN[@]}" "$PSQL" -X -At -h 127.0.0.1 -p "$PGPORT" -U "$PG_SUPERUSER" -d postgres -c "SELECT current_setting('server_version_num')::integer / 10000" 2>/dev/null)" = "16" ]; then
    READY=1
    break
  fi
  sleep 0.5
done
if [ "$READY" != "1" ]; then
  cat "$SCRATCH/server.log" 2>/dev/null
  skip "postgres did not become ready within 30s on 127.0.0.1:$PGPORT."
fi
log "postgres is ready"

"${PG_RUN[@]}" "$PSQL" -X -h 127.0.0.1 -p "$PGPORT" -U "$PG_SUPERUSER" -d postgres -v ON_ERROR_STOP=1 \
  -c "CREATE DATABASE ${SUITE_DB};" >"$SCRATCH/createdb.log" 2>&1
if [ $? -ne 0 ]; then
  cat "$SCRATCH/createdb.log"
  skip "CREATE DATABASE ${SUITE_DB} failed — see log above."
fi

export DATABASE_URL="postgresql://${PG_SUPERUSER}:${PG_PASSWORD}@127.0.0.1:${PGPORT}/${SUITE_DB}"
export E2E_IEP_PG_BIN="$PG_BIN"
export E2E_IEP_PG_HOST="127.0.0.1"
export E2E_IEP_PG_PORT="$PGPORT"
export E2E_IEP_PG_SUPERUSER="$PG_SUPERUSER"
export E2E_IEP_PG_PASSWORD="$PG_PASSWORD"
export E2E_IEP_PG_RUN_AS_ROOT="$RUN_AS_ROOT"

# ---------------------------------------------------------------------------
# 3. Real Drizzle migrations against the scratch database.
# ---------------------------------------------------------------------------
log "running packages/db migrations against the isolated suite database"
if ! (cd "$REPO_ROOT" && DATABASE_URL="$DATABASE_URL" pnpm --filter @aivo/db run db:migrate); then
  log "FATAL: db:migrate failed."
  exit 1
fi

# ---------------------------------------------------------------------------
# 4. Build iep-svc so it can be spawned as a real `node dist/index.js` process.
# ---------------------------------------------------------------------------
log "building services/iep-svc..."
if ! (cd "$REPO_ROOT" && pnpm --filter @aivo/iep-svc build); then
  log "FATAL: iep-svc build failed."
  exit 1
fi

# ---------------------------------------------------------------------------
# 5. Run the Playwright spec.
# ---------------------------------------------------------------------------
if [ ! -d "$E2E_DIR/node_modules/@playwright" ]; then
  log "installing e2e/ dependencies (@playwright/test)..."
  (cd "$E2E_DIR" && npm install --no-audit --no-fund)
fi

log "running the canonical IEP lifecycle spec..."
(cd "$E2E_DIR" && npx playwright test --config playwright.iep-canonical.config.ts --reporter=line)
STATUS=$?

if [ "$STATUS" = "0" ]; then
  log "e2e:iep-canonical PASSED"
else
  log "e2e:iep-canonical FAILED (exit $STATUS)"
fi
exit $STATUS
