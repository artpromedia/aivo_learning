#!/usr/bin/env bash
#
# LEARNING LOOP runner (IX02) — real infrastructure, modeled on the
# golden-journey runner (e2e/golden-journey/scripts/run.sh).
#
#   1. locates (or installs) postgresql-16 server binaries;
#   2. initdb + starts a SCRATCH cluster (never a shared/system cluster);
#   3. ensures services/brain-svc/.venv exists (creates + installs when
#      python3 -m venv is available);
#   4. runs the Playwright learning-loop suite
#      (e2e/playwright.learning-loop.config.ts) against the scratch cluster —
#      the launcher migrates, imports the v2 bank, and boots the eight real
#      services (assessment/family/dgov/comms/brain/learning/recommendation/
#      engagement) plus the local ai-svc double;
#   5. enforces a RAN-COUNT FLOOR: the suite must report at least
#      LEARNING_LOOP_MIN_PASSED (default 10) passed tests — a provisioning
#      failure can never turn this release gate into a green no-op;
#   6. always stops the scratch cluster and removes its data directory.
#
# Missing prerequisites FAIL (exit 1) by default so the gate cannot silently
# vanish in CI. Set LEARNING_LOOP_ALLOW_SKIP=1 for local machines without
# postgres-16/python3.
#
# Run:  pnpm e2e:learning-loop   (from the repo root)
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../../.." && pwd)"
E2E_DIR="$REPO_ROOT/e2e"
LEARNING_LOOP_MIN_PASSED="${LEARNING_LOOP_MIN_PASSED:-10}"

log() { echo "[learning-loop] $*"; }
bail() {
  echo "=================================================================="
  echo "[learning-loop] PREREQUISITE FAILURE"
  echo "[learning-loop] reason: $*"
  echo "=================================================================="
  if [ "${LEARNING_LOOP_ALLOW_SKIP:-0}" = "1" ]; then
    echo "[learning-loop] LEARNING_LOOP_ALLOW_SKIP=1 — skipping (local opt-out)."
    exit 0
  fi
  exit 1
}

# ── 0. generated-content honesty gate (mirrors evals/cli.ts) ─────────────────
# The lane proves the SELF-HOSTED serving path (local ai-svc double, model
# "aivo-educore"); a hosted-model key anywhere in the environment would make
# the run mislabelled evidence. The spec re-asserts this before boot.
for key in ANTHROPIC_API_KEY OPENAI_API_KEY GEMINI_API_KEY GOOGLE_API_KEY GROQ_API_KEY; do
  if [ -n "${!key:-}" ]; then
    echo "[learning-loop] REFUSED — hosted-model configuration present: $key. Unset it before running the learning loop."
    exit 1
  fi
done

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
    apt-get update -qq >/tmp/learning-loop-apt.log 2>&1 && apt-get install -y -qq postgresql-16 >>/tmp/learning-loop-apt.log 2>&1 || true
    PG_BIN="$(find_pg_bin || true)"
  fi
fi
[ -n "$PG_BIN" ] || bail "postgresql-16 server binaries unavailable (see /tmp/learning-loop-apt.log)"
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

SCRATCH="$(mktemp -d /tmp/aivo-e2e-loop-pg.XXXXXX)"
[ "$RUN_AS_ROOT" = "1" ] && chown -R postgres:postgres "$SCRATCH"
chmod 700 "$SCRATCH"
PGPORT="$(pick_port)"
SUITE_DB="aivo_e2e_learning_loop"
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
  log "installing e2e npm deps..."
  (cd "$E2E_DIR" && npm install --no-audit --no-fund) >"$SCRATCH/npm.log" 2>&1 \
    || { tail -20 "$SCRATCH/npm.log"; bail "e2e npm install failed"; }
fi

# Chromium for the per-test payload screenshots: reuse the machine's browser
# cache when its revision matches the installed @playwright/test (resolved
# through ITS playwright chain — a hoisted newer playwright-core from another
# dep must not decide the revision); otherwise install it.
if [ -n "${E2E_CHROMIUM_PATH:-}" ] && [ -x "$E2E_CHROMIUM_PATH" ]; then
  log "using pre-installed chromium at $E2E_CHROMIUM_PATH"
elif ! (cd "$E2E_DIR" && node -e "const { chromium } = require('playwright'); const fs = require('fs'); if (!fs.existsSync(chromium.executablePath())) process.exit(1);") >/dev/null 2>&1; then
  log "installing chromium for @playwright/test..."
  (cd "$E2E_DIR" && npx playwright install chromium) >"$SCRATCH/chromium.log" 2>&1 \
    || { tail -20 "$SCRATCH/chromium.log"; bail "playwright chromium install failed"; }
fi

# ── 4b. workspace dists the stack imports at runtime ────────────────────────
# Same prerequisite as the golden-journey runner: data-governance-svc and
# recommendation-svc resolve @aivo/audit-svc through its dist entry.
if [ ! -f "$REPO_ROOT/services/audit-svc/dist/index.js" ]; then
  log "building @aivo/audit-svc (runtime dist dependency)..."
  (cd "$REPO_ROOT" && pnpm --filter "@aivo/audit-svc..." build) >"$SCRATCH/audit-build.log" 2>&1 \
    || { tail -20 "$SCRATCH/audit-build.log"; bail "@aivo/audit-svc dist build failed"; }
fi

log "running the learning-loop suite..."
set +e
(cd "$E2E_DIR" && npm run test:learning-loop) 2>&1 | tee "$SCRATCH/playwright.log"
# $? after a pipeline is tee's status — take the suite's own exit code.
STATUS="${PIPESTATUS[0]}"
set -e

# ── 5. ran-count floor — a green no-op is a failure ─────────────────────────
PASSED="$(grep -Eo '[0-9]+ passed' "$SCRATCH/playwright.log" | tail -1 | grep -Eo '[0-9]+' || echo 0)"
log "suite exit=$STATUS passed=$PASSED (floor: $LEARNING_LOOP_MIN_PASSED)"
if [ "$STATUS" -ne 0 ]; then
  exit "$STATUS"
fi
if [ "${PASSED:-0}" -lt "$LEARNING_LOOP_MIN_PASSED" ]; then
  echo "[learning-loop] FAILING: only $PASSED tests passed (< $LEARNING_LOOP_MIN_PASSED) — the gate must never be a silent no-op."
  exit 1
fi
log "learning loop green ($PASSED passed; screenshots in e2e/learning-loop/output/)"
