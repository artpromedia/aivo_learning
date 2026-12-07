#!/usr/bin/env bash
#
# IX03 JOURNEYS runner (items 2–4) — real infrastructure, modeled on the
# lms-passback runner (e2e/lms-passback/scripts/run.sh) plus the
# learning-loop hosted-model refusal.
#
#   0. REFUSES to start with any hosted-model key in the environment;
#   1. locates (or installs) postgresql-16 server binaries;
#   2. initdb + starts a SCRATCH cluster (never a shared/system cluster);
#   3. ensures services/brain-svc/.venv AND services/ai-svc/.venv exist
#      (creates + installs when python3 -m venv is available), and that
#      @aivo/db's dist matches its schema source (build:if-stale);
#   4. runs the Playwright IX03 lane (e2e/playwright.ix03.config.ts): global
#      setup boots ONE stack (utils/ix03-stack/launcher.ts) — the REAL
#      family-svc, learning-svc, tutor-svc, integration-svc, brain-svc and
#      ai-svc, a fake SELF-HOSTED gateway standing in for model-serving-svc,
#      a stub Canvas and the egress guard — and journeys a, b, c run on it;
#   5. enforces a RAN-COUNT FLOOR: the lane must report at least
#      IX03_MIN_PASSED (default 18) passed tests — a provisioning failure can
#      never turn this gate into a green no-op;
#   6. always stops the scratch cluster and removes its data directory.
#
# Missing prerequisites FAIL (exit 1) by default so the gate cannot silently
# vanish in CI. Set IX03_ALLOW_SKIP=1 for local machines without
# postgres-16/python3. Nothing in the lane can reach a hosted model vendor:
# every model call goes through the real ai-svc to the fake gateway, which
# serves AIVO-family ids only, and the egress guard records + refuses
# anything that tries to leave.
#
# Run:  pnpm e2e:ix03   (from the repo root)
#       Extra arguments reach Playwright, e.g. one journey with its own floor:
#       IX03_MIN_PASSED=7 bash e2e/ix03/scripts/run.sh tests/ix03-journey-a-syllabus.e2e.spec.ts
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../../.." && pwd)"
E2E_DIR="$REPO_ROOT/e2e"
OUTPUT_DIR="$E2E_DIR/ix03/output"
IX03_MIN_PASSED="${IX03_MIN_PASSED:-18}"

log() { echo "[ix03] $*"; }
bail() {
  echo "=================================================================="
  echo "[ix03] PREREQUISITE FAILURE"
  echo "[ix03] reason: $*"
  echo "=================================================================="
  if [ "${IX03_ALLOW_SKIP:-0}" = "1" ]; then
    echo "[ix03] IX03_ALLOW_SKIP=1 — skipping (local opt-out)."
    exit 0
  fi
  exit 1
}

# ── 0. self-hosted honesty gate (mirrors evals/cli.ts, as learning-loop) ─────
# The lane proves the SELF-HOSTED path (fake gateway, AIVO models only); a
# hosted-model key anywhere in the environment would make the run
# mislabelled evidence. global-setup.ts re-asserts this before boot.
for key in ANTHROPIC_API_KEY OPENAI_API_KEY GEMINI_API_KEY GOOGLE_API_KEY GROQ_API_KEY; do
  if [ -n "${!key:-}" ]; then
    echo "[ix03] REFUSED — hosted-model configuration present: $key. Unset it before running the IX03 journeys."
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
    apt-get update -qq >/tmp/ix03-apt.log 2>&1 && apt-get install -y -qq postgresql-16 >>/tmp/ix03-apt.log 2>&1 || true
    PG_BIN="$(find_pg_bin || true)"
  fi
fi
[ -n "$PG_BIN" ] || bail "postgresql-16 server binaries unavailable (see /tmp/ix03-apt.log)"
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

SCRATCH="$(mktemp -d /tmp/aivo-e2e-ix03-pg.XXXXXX)"
[ "$RUN_AS_ROOT" = "1" ] && chown -R postgres:postgres "$SCRATCH"
chmod 700 "$SCRATCH"
PGPORT="$(pick_port)"
SUITE_DB="aivo_e2e_ix03"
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
export E2E_IX03_DATABASE_URL="postgresql://${PG_SUPERUSER}@127.0.0.1:${PGPORT}/${SUITE_DB}"
log "scratch database ready: $E2E_IX03_DATABASE_URL"

# ── 3. Python venvs (brain-svc + the REAL ai-svc) and workspace dists ──────
for svc in brain-svc ai-svc; do
  VENV="$REPO_ROOT/services/$svc/.venv"
  if [ ! -x "$VENV/bin/python" ]; then
    command -v python3 >/dev/null 2>&1 || bail "python3 unavailable for the $svc venv"
    log "creating services/$svc/.venv..."
    # Install from the repo root: requirements files are root-relative
    # (ai-svc names ./ml), as CI and docker/Dockerfile.python-service install them.
    (cd "$REPO_ROOT/services/$svc" \
      && python3 -m venv .venv \
      && cd "$REPO_ROOT" \
      && "$VENV/bin/pip" install -q -r "services/$svc/requirements.txt") >"$SCRATCH/venv-$svc.log" 2>&1 \
      || { tail -20 "$SCRATCH/venv-$svc.log"; bail "$svc venv provisioning failed"; }
  fi
  log "$svc venv ready"
done
[ -x "$REPO_ROOT/packages/db/node_modules/.bin/tsx" ] || bail "tsx missing — run the repo-root pnpm install first"
# The services import @aivo/db through its dist: rebuild it only when its
# schema source moved past the last build (lock + stamp, safe under
# concurrent suites).
(cd "$REPO_ROOT" && pnpm --filter @aivo/db run build:if-stale) >"$SCRATCH/db-build.log" 2>&1 \
  || { tail -20 "$SCRATCH/db-build.log"; bail "@aivo/db dist build failed"; }

# ── 4. e2e deps + run ───────────────────────────────────────────────────────
if [ ! -x "$E2E_DIR/node_modules/.bin/playwright" ]; then
  log "installing e2e npm deps..."
  (cd "$E2E_DIR" && npm install --no-audit --no-fund) >"$SCRATCH/npm.log" 2>&1 \
    || { tail -20 "$SCRATCH/npm.log"; bail "e2e npm install failed"; }
fi
mkdir -p "$OUTPUT_DIR"

log "running the IX03 journeys (a: syllabus, b: break, c: answer withholding)..."
set +e
(cd "$E2E_DIR" && npm run test:ix03 -- "$@") 2>&1 | tee "$OUTPUT_DIR/playwright.log"
# $? after a pipeline is tee's status — take the suite's own exit code.
STATUS="${PIPESTATUS[0]}"
set -e

# ── 5. ran-count floor — a green no-op is a failure ─────────────────────────
PASSED="$(grep -Eo '[0-9]+ passed' "$OUTPUT_DIR/playwright.log" | tail -1 | grep -Eo '[0-9]+' || echo 0)"
log "lane exit=$STATUS passed=$PASSED (floor: $IX03_MIN_PASSED)"
if [ "$STATUS" -ne 0 ]; then
  exit "$STATUS"
fi
if [ "${PASSED:-0}" -lt "$IX03_MIN_PASSED" ]; then
  echo "[ix03] FAILING: only $PASSED tests passed (< $IX03_MIN_PASSED) — the gate must never be a silent no-op."
  exit 1
fi
log "IX03 journeys green ($PASSED passed; stack log in e2e/ix03/output/)"
