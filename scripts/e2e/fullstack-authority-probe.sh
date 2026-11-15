#!/usr/bin/env bash
# fullstack-authority-probe.sh — boot the fullstack certification launcher
# (e2e/fullstack/launcher.ts) services-only, on databases of its own, and
# prove the per-request access-token authority check is ON in identity-svc,
# admin-svc and billing-svc (scripts/e2e/assert-access-token-authority.mjs:
# a live session is honoured, the same bearer after its session row is
# deleted is refused, a session-less platform bearer is refused). Then tear
# the stack down.
#
# Services only (CERT_SKIP_WEB=1): the web app plays no part in the check,
# and the services' memory (about 1.5 GB) is all this adds to the runner.
# Run it after e2e/fullstack/run.sh, never beside it: both use the same
# ports. The databases default to names the certification run never uses,
# so this boot cannot disturb that run's state.
#
# Requires what run.sh requires: the repo-root pnpm install, Postgres at
# CERT_PG_BASE, the RS256 keypair in .local/jwt-keys, and services/audit-svc
# built (run.sh builds it when it is missing).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
RUNTIME_DIR="$ROOT/e2e/.fullstack"
LOG="${AUTHORITY_PROBE_LOG:-$RUNTIME_DIR/authority-launcher.log}"

export CERT_SKIP_WEB=1
export CERT_SERVICES_DB="${AUTHORITY_PROBE_SERVICES_DB:-aivo_authority_probe}"
export CERT_WEB_DB="${AUTHORITY_PROBE_WEB_DB:-aivo_authority_probe_web}"

mkdir -p "$RUNTIME_DIR"
rm -f "$RUNTIME_DIR/runtime.json"

reap() {
  if [[ -f "$RUNTIME_DIR/pids" ]]; then
    while read -r pid; do
      [[ -n "$pid" ]] || continue
      kill -9 -- "-$pid" 2>/dev/null || true
      kill -9 "$pid" 2>/dev/null || true
    done <"$RUNTIME_DIR/pids"
    rm -f "$RUNTIME_DIR/pids"
  fi
}

reap
echo "[authority-probe] booting the fullstack services (no web) on ${CERT_SERVICES_DB}…"
"$ROOT/packages/db/node_modules/.bin/tsx" "$ROOT/e2e/fullstack/launcher.ts" >"$LOG" 2>&1 &
LAUNCHER_PID=$!
cleanup() {
  kill "$LAUNCHER_PID" 2>/dev/null || true
  wait "$LAUNCHER_PID" 2>/dev/null || true
  reap
}
trap cleanup EXIT

ready=0
for _ in $(seq 1 360); do
  if ! kill -0 "$LAUNCHER_PID" 2>/dev/null; then
    echo "[authority-probe] launcher died during boot; tail of its log:" >&2
    tail -40 "$LOG" >&2
    exit 1
  fi
  if grep -q "FULLSTACK_STACK_READY" "$LOG"; then
    ready=1
    break
  fi
  sleep 1
done
if [[ "$ready" != "1" ]]; then
  echo "[authority-probe] the services did not become ready in 360 s; tail of the launcher log:" >&2
  tail -40 "$LOG" >&2
  exit 1
fi

node "$ROOT/scripts/e2e/assert-access-token-authority.mjs" "$RUNTIME_DIR/runtime.json"
