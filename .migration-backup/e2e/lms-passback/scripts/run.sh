#!/usr/bin/env bash
#
# LMS PASSBACK runner (IX04) — real infrastructure, modeled on the
# learning-loop runner (e2e/learning-loop/scripts/run.sh).
#
#   1. locates (or installs) postgresql-16 server binaries;
#   2. initdb + starts a SCRATCH cluster (never a shared/system cluster);
#   3. runs the Playwright lms-passback suite
#      (e2e/playwright.lms-passback.config.ts) against the scratch cluster —
#      the launcher (e2e/utils/lms-stack/launcher.ts) migrates and boots the
#      REAL identity-svc, tenant-svc and integration-svc plus the stub LMS
#      sidecar (LTI 1.3 platform + Google Classroom API);
#   4. enforces a RAN-COUNT FLOOR: the suite must report at least
#      LMS_PASSBACK_MIN_PASSED (default 11) passed tests — a provisioning
#      failure can never turn this gate into a green no-op;
#   5. always stops the scratch cluster and removes its data directory.
#
# Missing prerequisites FAIL (exit 1) by default so the gate cannot silently
# vanish in CI. Set LMS_PASSBACK_ALLOW_SKIP=1 for local machines without
# postgres-16. The lane makes no model calls and reaches no real LMS: every
# LMS host is a stub behind the launcher's network seam.
#
# Run:  pnpm e2e:lms-passback   (from the repo root)
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../../.." && pwd)"
E2E_DIR="$REPO_ROOT/e2e"
LMS_PASSBACK_MIN_PASSED="${LMS_PASSBACK_MIN_PASSED:-11}"

log() { echo "[lms-passback] $*"; }
bail() {
  echo "=================================================================="
  echo "[lms-passback] PREREQUISITE FAILURE"
  echo "[lms-passback] reason: $*"
  echo "=================================================================="
  if [ "${LMS_PASSBACK_ALLOW_SKIP:-0}" = "1" ]; then
    echo "[lms-passback] LMS_PASSBACK_ALLOW_SKIP=1 — skipping (local opt-out)."
    exit 0
  fi
  exit 1
}

# ── 1. postgresql-16 server binaries ────────────────────────────────────────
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
  log "postgresql-16 binaries not found — attempting apt install"
  if [ "$(id -u)" = "0" ] && command -v apt-get >/dev/null 2>&1; then
    apt-get update -qq >/tmp/lms-passback-apt.log 2>&1 && apt-get install -y -qq postgresql-16 >>/tmp/lms-passback-apt.log 2>&1 || true
    PG_BIN="$(find_pg_bin || true)"
  fi
fi
[ -n "$PG_BIN" ] || bail "postgresql-16 server binaries unavailable (see /tmp/lms-passback-apt.log)"
log "using postgresql-16 binaries at $PG_BIN"

# ── 2. scratch cluster ──────────────────────────────────────────────────────
RUN_AS_ROOT=0
if [ "$(id -u)" = "0" ]; then
  RUN_AS_ROOT=1
  id -u postgres >/dev/null 2>&1 || bail "root without a 'postgres' OS user (postgres refuses to run as root)"
  sudo -n -u postgres true >/dev/null 2>&1 || bail "passwordless 'sudo -u postgres' unavailable"
  PG_RUN=(sudo -u postgres)
else
  PG_RUN=()
fi

pick_port() {
  node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close();});"
}

SCRATCH="$(mktemp -d /tmp/aivo-e2e-lms-pg.XXXXXX)"
[ "$RUN_AS_ROOT" = "1" ] && chown -R postgres:postgres "$SCRATCH"
chmod 700 "$SCRATCH"
PGPORT="$(pick_port)"
SUITE_DB="aivo_e2e_lms_passback"
PG_SUPERUSER="aivo"

log "initdb (scratch: $SCRATCH, port: $PGPORT)..."
"${PG_RUN[@]}" "$PG_BIN/initdb" -D "$SCRATCH/data" -U "$PG_SUPERUSER" -A trust --encoding=UTF8 >"$SCRATCH/initdb.log" 2>&1 \
  || { cat "$SCRATCH/initdb.log"; bail "initdb failed"; }
"${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$SCRATCH/data" -o "-p $PGPORT -h 127.0.0.1 -k $SCRATCH -c fsync=off" -l "$SCRATCH/server.log" -w start >"$SCRATCH/pg_ctl.log" 2>&1 \
  || { cat "$SCRATCH/server.log" 2>/dev/null; bail "pg_ctl start failed"; }

PG_STARTED=1
cleanup() {
  if [ "${PG_STARTED:-0}" = "1" ]; then
    "${PG_RUN[@]}" "$PG_BIN/pg_ctl" -D "$SCRATCH/data" -m fast stop >/dev/null 2>&1 || true
  fi
  rm -rf "$SCRATCH"
}
trap cleanup EXIT INT TERM

READY=0
for _ in $(seq 1 60); do
  "${PG_RUN[@]}" "$PG_BIN/pg_isready" -h 127.0.0.1 -p "$PGPORT" -U "$PG_SUPERUSER" >/dev/null 2>&1 && { READY=1; break; }
  sleep 0.5
done
[ "$READY" = "1" ] || { cat "$SCRATCH/server.log" 2>/dev/null; bail "postgres not ready within 30s"; }
"${PG_RUN[@]}" "$PG_BIN/psql" -h 127.0.0.1 -p "$PGPORT" -U "$PG_SUPERUSER" -d postgres -v ON_ERROR_STOP=1 \
  -c "CREATE DATABASE ${SUITE_DB};" >/dev/null 2>&1 || bail "CREATE DATABASE failed"
export E2E_LMS_DATABASE_URL="postgresql://${PG_SUPERUSER}@127.0.0.1:${PGPORT}/${SUITE_DB}"
log "scratch database ready: $E2E_LMS_DATABASE_URL"

# ── 3. e2e deps + run ───────────────────────────────────────────────────────
if [ ! -x "$E2E_DIR/node_modules/.bin/playwright" ]; then
  log "installing e2e npm deps..."
  (cd "$E2E_DIR" && npm install --no-audit --no-fund) >"$SCRATCH/npm.log" 2>&1 \
    || { tail -20 "$SCRATCH/npm.log"; bail "e2e npm install failed"; }
fi
[ -x "$REPO_ROOT/packages/db/node_modules/.bin/tsx" ] || bail "tsx missing — run the repo-root pnpm install first"

log "running the lms-passback suite..."
set +e
(cd "$E2E_DIR" && npm run test:lms-passback) 2>&1 | tee "$SCRATCH/playwright.log"
# $? after a pipeline is tee's status — take the suite's own exit code.
STATUS="${PIPESTATUS[0]}"
set -e

# ── 4. ran-count floor — a green no-op is a failure ─────────────────────────
PASSED="$(grep -Eo '[0-9]+ passed' "$SCRATCH/playwright.log" | tail -1 | grep -Eo '[0-9]+' || echo 0)"
log "suite exit=$STATUS passed=$PASSED (floor: $LMS_PASSBACK_MIN_PASSED)"
if [ "$STATUS" -ne 0 ]; then
  exit "$STATUS"
fi
if [ "${PASSED:-0}" -lt "$LMS_PASSBACK_MIN_PASSED" ]; then
  echo "[lms-passback] FAILING: only $PASSED tests passed (< $LMS_PASSBACK_MIN_PASSED) — the gate must never be a silent no-op."
  exit 1
fi
log "lms passback green ($PASSED passed)"
