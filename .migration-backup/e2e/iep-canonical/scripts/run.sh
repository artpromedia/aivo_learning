#!/usr/bin/env bash
#
# e2e:iep-canonical — real-infrastructure canonical IEP legal-record lifecycle
# suite entrypoint.
#
# This sandbox has no Docker daemon, so unlike docker-compose.e2e.yml (which
# the rest of e2e/ leans on when it's available), this lane boots REAL
# PostgreSQL 16 the way a colleague previously did in this environment: from
# the OS package (postgresql-16), initdb'd into a SCRATCH data directory and
# started on a free, non-default port — never touching whatever system
# cluster the sandbox already runs on 5432. The script:
#
#   1. locates (or best-effort installs) the postgresql-16 server binaries;
#      cleanly SKIPS (exit 0, loud reason) if that's not possible here — the
#      suite must never hard-fail a CI job just because Postgres isn't
#      installable in a given sandbox.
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
find_pg_bin() {
  for d in /usr/lib/postgresql/16/bin /usr/lib/postgresql/*/bin /usr/pgsql-16/bin; do
    if [ -x "$d/initdb" ] && [ -x "$d/pg_ctl" ] && [ -x "$d/psql" ] && [ -x "$d/pg_isready" ]; then
      echo "$d"
      return 0
    fi
  done
  return 1
}

PG_BIN="$(find_pg_bin || true)"
if [ -z "$PG_BIN" ]; then
  log "postgresql-16 server binaries not found — attempting install (apt-get install -y postgresql-16)"
  if [ "$(id -u)" = "0" ] && command -v apt-get >/dev/null 2>&1; then
    if apt-get update -qq >/tmp/iep-canonical-apt.log 2>&1 && apt-get install -y -qq postgresql-16 >>/tmp/iep-canonical-apt.log 2>&1; then
      PG_BIN="$(find_pg_bin || true)"
    fi
  fi
fi
if [ -z "$PG_BIN" ]; then
  skip "postgresql-16 server binaries (initdb/pg_ctl/psql/pg_isready) are not present under /usr/lib/postgresql/16/bin and could not be installed (apt-get unavailable, this process is not root, or the install failed — see /tmp/iep-canonical-apt.log). Real-infrastructure Postgres is a hard requirement of this suite by design (RULES: real Postgres, no mocked persistence) — it does not fall back to anything else."
fi
log "using postgresql-16 binaries at $PG_BIN"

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
if ! "${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$SCRATCH/data" -o "-p $PGPORT -h 127.0.0.1 -k $SCRATCH" -l "$SCRATCH/server.log" -w start >"$SCRATCH/pg_ctl_start.log" 2>&1; then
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
  if "${PG_RUN[@]}" "$PG_BIN/pg_isready" -h 127.0.0.1 -p "$PGPORT" -U "$PG_SUPERUSER" >/dev/null 2>&1; then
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

"${PG_RUN[@]}" "$PG_BIN/psql" -h 127.0.0.1 -p "$PGPORT" -U "$PG_SUPERUSER" -d postgres -v ON_ERROR_STOP=1 \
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
log "running packages/db migrations against $DATABASE_URL ..."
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
