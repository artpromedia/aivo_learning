#!/usr/bin/env bash
#
# Family adaptive-learning GOLDEN JOURNEY runner (WS12) — real infrastructure.
#
#   1. locates (or installs) postgresql-16 server binaries;
#   2. initdb + starts a SCRATCH cluster (never a shared/system cluster);
#   3. ensures services/brain-svc/.venv exists (creates + installs when
#      python3 -m venv is available);
#   4. runs the Playwright golden-journey suite (e2e/playwright.golden.config.ts)
#      against the scratch cluster — the launcher migrates, imports the v2
#      bank, and boots the seven real services;
#   5. enforces a RAN-COUNT FLOOR: the suite must report at least
#      GOLDEN_MIN_PASSED (default 6) passed tests — a provisioning failure can
#      never turn this release gate into a green no-op;
#   6. always stops the scratch cluster and removes its data directory.
#
# Unlike the older iep-canonical runner, missing prerequisites FAIL (exit 1)
# by default so the gate cannot silently vanish in CI. Set
# GOLDEN_ALLOW_SKIP=1 for local machines without postgres-16/python3.
#
# Run:  pnpm e2e:golden-journey   (from the repo root)
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../../.." && pwd)"
E2E_DIR="$REPO_ROOT/e2e"
GOLDEN_MIN_PASSED="${GOLDEN_MIN_PASSED:-6}"

log() { echo "[golden-journey] $*"; }
bail() {
  echo "=================================================================="
  echo "[golden-journey] PREREQUISITE FAILURE"
  echo "[golden-journey] reason: $*"
  echo "=================================================================="
  if [ "${GOLDEN_ALLOW_SKIP:-0}" = "1" ]; then
    echo "[golden-journey] GOLDEN_ALLOW_SKIP=1 — skipping (local opt-out)."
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
    apt-get update -qq >/tmp/golden-apt.log 2>&1 && apt-get install -y -qq postgresql-16 >>/tmp/golden-apt.log 2>&1 || true
    PG_BIN="$(find_pg_bin || true)"
  fi
fi
[ -n "$PG_BIN" ] || bail "postgresql-16 server binaries unavailable (see /tmp/golden-apt.log)"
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

SCRATCH="$(mktemp -d /tmp/aivo-e2e-golden-pg.XXXXXX)"
[ "$RUN_AS_ROOT" = "1" ] && chown -R postgres:postgres "$SCRATCH"
chmod 700 "$SCRATCH"
PGPORT="$(pick_port)"
SUITE_DB="aivo_e2e_golden_journey"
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
export E2E_BASELINE_DATABASE_URL="postgresql://${PG_SUPERUSER}@127.0.0.1:${PGPORT}/${SUITE_DB}"
log "scratch database ready: $E2E_BASELINE_DATABASE_URL"

# ── 3. brain-svc venv ───────────────────────────────────────────────────────
VENV="$REPO_ROOT/services/brain-svc/.venv"
if [ ! -x "$VENV/bin/python" ]; then
  command -v python3 >/dev/null 2>&1 || bail "python3 unavailable for brain-svc venv"
  log "creating services/brain-svc/.venv..."
  (cd "$REPO_ROOT/services/brain-svc" \
    && python3 -m venv .venv \
    && .venv/bin/pip install -q -r requirements.txt) >"$SCRATCH/venv.log" 2>&1 \
    || { tail -20 "$SCRATCH/venv.log"; bail "brain-svc venv provisioning failed"; }
fi
log "brain-svc venv ready"

# ── 4. e2e deps + run ───────────────────────────────────────────────────────
if [ ! -x "$E2E_DIR/node_modules/.bin/playwright" ]; then
# ── 4. e2e deps + run ───────────────────────────────────────────────────────────
if [ ! -x "$E2E_DIR/node_modules/.bin/playwright" ]; then
  log "installing e2e npm deps..."
  (cd "$E2E_DIR" && npm install --no-audit --no-fund) >"$SCRATCH/npm.log" 2>&1 \
    || { tail -20 "$SCRATCH/npm.log"; bail "e2e npm install failed"; }
fi

# ── 4b. workspace dists the stack imports at runtime ────────────────────────
# data-governance-svc and recommendation-svc resolve @aivo/audit-svc through
# its package entry (dist/index.js) even under tsx — a fresh checkout has no
# dist and the stack dies at boot with ERR_MODULE_NOT_FOUND. Build it (and
# its workspace deps) before the launcher starts the seven services.
if [ ! -f "$REPO_ROOT/services/audit-svc/dist/index.js" ]; then
  log "building @aivo/audit-svc (runtime dist dependency)..."
  (cd "$REPO_ROOT" && pnpm --filter "@aivo/audit-svc..." build) >"$SCRATCH/audit-build.log" 2>&1 \
    || { tail -20 "$SCRATCH/audit-build.log"; bail "@aivo/audit-svc dist build failed"; }
fi

log "running the golden-journey suite..."
set +e
(cd "$E2E_DIR" && npm run test:golden-journey) 2>&1 | tee "$SCRATCH/playwright.log"
# $? after a pipeline is tee's status — take the suite's own exit code.
STATUS="${PIPESTATUS[0]}"
set -e

# ── 5. ran-count floor — a green no-op is a failure ─────────────────────────
PASSED="$(grep -Eo '[0-9]+ passed' "$SCRATCH/playwright.log" | tail -1 | grep -Eo '[0-9]+' || echo 0)"
log "suite exit=$STATUS passed=$PASSED (floor: $GOLDEN_MIN_PASSED)"
if [ "$STATUS" -ne 0 ]; then
  exit "$STATUS"
fi
if [ "${PASSED:-0}" -lt "$GOLDEN_MIN_PASSED" ]; then
  echo "[golden-journey] FAILING: only $PASSED tests passed (< $GOLDEN_MIN_PASSED) — the gate must never be a silent no-op."
  exit 1
fi
log "golden journey green ($PASSED passed)"
