#!/usr/bin/env bash
#
# Production-web discovery journeys against the real baseline service stack.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../../.." && pwd)"
E2E_DIR="$REPO_ROOT/e2e"
MIN_PASSED="${DISCOVERY_UI_MIN_PASSED:-11}"

log() { echo "[discovery-ui] $*"; }
bail() {
  echo "[discovery-ui] PREREQUISITE FAILURE: $*"
  exit 1
}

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
if [ -z "$PG_BIN" ] && [ "$(id -u)" = "0" ] && command -v apt-get >/dev/null 2>&1; then
  log "postgresql-16 binaries not found — attempting apt install"
  apt-get update -qq >/tmp/discovery-ui-apt.log 2>&1 && apt-get install -y -qq postgresql-16 >>/tmp/discovery-ui-apt.log 2>&1 || true
  PG_BIN="$(find_pg_bin || true)"
fi
[ -n "$PG_BIN" ] || bail "postgresql-16 server binaries unavailable"
log "using postgresql-16 binaries at $PG_BIN"
if [ "$(id -u)" = "0" ]; then
  id -u postgres >/dev/null 2>&1 || bail "root without a 'postgres' OS user"
  sudo -n -u postgres true >/dev/null 2>&1 || bail "passwordless 'sudo -u postgres' unavailable"
  PG_RUN=(sudo -u postgres)
else
  PG_RUN=()
fi

pick_port() {
  node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close();});"
}

SCRATCH="$(mktemp -d /tmp/aivo-e2e-discovery-ui-pg.XXXXXX)"
[ "$(id -u)" = "0" ] && chown -R postgres:postgres "$SCRATCH"
chmod 700 "$SCRATCH"
PGPORT="$(pick_port)"
SUITE_DB="aivo_e2e_discovery_ui"
PG_SUPERUSER="aivo"
PG_STARTED=0
REDIS_PID=""

cleanup() {
  if [ -n "$REDIS_PID" ]; then
    kill "$REDIS_PID" >/dev/null 2>&1 || true
    wait "$REDIS_PID" >/dev/null 2>&1 || true
  fi
  if [ "$PG_STARTED" = "1" ]; then
    "${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$SCRATCH/data" -m fast stop >/dev/null 2>&1 || true
  fi
  rm -rf "$SCRATCH"
}
trap cleanup EXIT INT TERM

log "starting scratch PostgreSQL 16 on port $PGPORT"
"${PG_RUN[@]}" "$PG_BIN/initdb" -D "$SCRATCH/data" -U "$PG_SUPERUSER" -A trust --encoding=UTF8 >"$SCRATCH/initdb.log" 2>&1 \
  || { tail -30 "$SCRATCH/initdb.log"; bail "initdb failed"; }
"${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$SCRATCH/data" -o "-p $PGPORT -h 127.0.0.1 -k $SCRATCH -c fsync=off" -l "$SCRATCH/server.log" -w start >"$SCRATCH/pg_ctl.log" 2>&1 \
  || { tail -30 "$SCRATCH/server.log"; bail "pg_ctl start failed"; }
PG_STARTED=1
READY=0
for _ in $(seq 1 60); do
  "${PG_RUN[@]}" "$PG_BIN/pg_isready" -h 127.0.0.1 -p "$PGPORT" -U "$PG_SUPERUSER" >/dev/null 2>&1 && { READY=1; break; }
  sleep 0.5
done
[ "$READY" = "1" ] || { tail -30 "$SCRATCH/server.log"; bail "PostgreSQL did not become ready"; }
"${PG_RUN[@]}" "$PG_BIN/psql" -h 127.0.0.1 -p "$PGPORT" -U "$PG_SUPERUSER" -d postgres -v ON_ERROR_STOP=1 \
  -c "CREATE DATABASE ${SUITE_DB};" >/dev/null || bail "CREATE DATABASE failed"
export E2E_BASELINE_DATABASE_URL="postgresql://${PG_SUPERUSER}@127.0.0.1:${PGPORT}/${SUITE_DB}"

# The baseline stack boots the real Python brain-svc from its venv (same
# provisioning as e2e/baseline-readiness, e2e/ix03 and e2e/learning-loop).
BRAIN_VENV="$REPO_ROOT/services/brain-svc/.venv"
if [ ! -x "$BRAIN_VENV/bin/python" ]; then
  command -v python3 >/dev/null 2>&1 || bail "python3 unavailable for the brain-svc venv"
  log "creating services/brain-svc/.venv"
  (cd "$REPO_ROOT/services/brain-svc" \
    && python3 -m venv .venv \
    && .venv/bin/pip install -q -r requirements.txt) >"$SCRATCH/brain-venv.log" 2>&1 \
    || { tail -30 "$SCRATCH/brain-venv.log"; bail "brain-svc venv provisioning failed"; }
fi
log "brain-svc venv ready"

if [ ! -x "$E2E_DIR/node_modules/.bin/playwright" ]; then
  log "installing E2E dependencies"
  (cd "$E2E_DIR" && npm install --no-audit --no-fund) >"$SCRATCH/npm.log" 2>&1 \
    || { tail -30 "$SCRATCH/npm.log"; bail "E2E npm install failed"; }
fi
if [ ! -f "$REPO_ROOT/services/audit-svc/dist/index.js" ]; then
  log "building @aivo/audit-svc runtime dependency"
  (cd "$REPO_ROOT" && pnpm --filter "@aivo/audit-svc..." build) >"$SCRATCH/audit-build.log" 2>&1 \
    || { tail -30 "$SCRATCH/audit-build.log"; bail "audit-svc build failed"; }
fi

if [ "${DISCOVERY_UI_SKIP_WEB_BUILD:-0}" != "1" ]; then
  log "building the lesson-shell workspace dependency"
  (cd "$REPO_ROOT" && pnpm --filter @aivo/lesson-shell build) 2>&1 | tee "$SCRATCH/lesson-shell-build.log"
  BUILD_STATUS="${PIPESTATUS[0]}"
  [ "$BUILD_STATUS" -eq 0 ] || bail "lesson-shell workspace build failed"
  log "building production apps/web"
  (cd "$REPO_ROOT" && pnpm --filter @aivo/web build) 2>&1 | tee "$SCRATCH/web-build.log"
  BUILD_STATUS="${PIPESTATUS[0]}"
  [ "$BUILD_STATUS" -eq 0 ] || bail "production web build failed"
fi

if [ "${CI:-}" != "true" ] || [ -z "${REDIS_URL:-}" ]; then
  command -v redis-server >/dev/null 2>&1 || bail "redis-server unavailable"
  command -v redis-cli >/dev/null 2>&1 || bail "redis-cli unavailable"
  REDIS_PORT="$(pick_port)"
  log "starting scratch Redis on port $REDIS_PORT"
  redis-server --bind 127.0.0.1 --port "$REDIS_PORT" --save "" --appendonly no --dir "$SCRATCH" \
    >"$SCRATCH/redis.log" 2>&1 &
  REDIS_PID=$!
  REDIS_READY=0
  for _ in $(seq 1 40); do
    [ "$(redis-cli -h 127.0.0.1 -p "$REDIS_PORT" ping 2>/dev/null || true)" = "PONG" ] && { REDIS_READY=1; break; }
    kill -0 "$REDIS_PID" 2>/dev/null || break
    sleep 0.25
  done
  [ "$REDIS_READY" = "1" ] || { tail -30 "$SCRATCH/redis.log"; bail "scratch Redis did not become ready"; }
  export REDIS_URL="redis://127.0.0.1:${REDIS_PORT}"
else
  log "using workflow Redis service at $REDIS_URL"
fi

log "running production-web discovery journeys"
set +e
"$REPO_ROOT/packages/db/node_modules/.bin/tsx" "$E2E_DIR/discovery-ui/launcher.ts" 2>&1 | tee "$SCRATCH/playwright.log"
STATUS="${PIPESTATUS[0]}"
set -e
PASSED="$(grep -Eo '[0-9]+ passed' "$SCRATCH/playwright.log" | tail -1 | grep -Eo '[0-9]+' || echo 0)"
SKIPPED="$(grep -Eo '[0-9]+ skipped' "$SCRATCH/playwright.log" | tail -1 | grep -Eo '[0-9]+' || echo 0)"
log "suite exit=$STATUS passed=$PASSED skipped=$SKIPPED (floor: $MIN_PASSED)"
[ "$STATUS" -eq 0 ] || exit "$STATUS"
[ "${SKIPPED:-0}" -eq 0 ] || bail "$SKIPPED journey(s) skipped"
[ "${PASSED:-0}" -ge "$MIN_PASSED" ] || bail "only $PASSED journeys passed (< $MIN_PASSED)"
log "discovery UI green ($PASSED passed)"
