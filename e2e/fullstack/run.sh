#!/usr/bin/env bash
# Full-stack release-certification lane (Prompt 6).
#
#   1. Build the DEPLOYABLE apps/web (next build) unless the caller reuses
#      an existing build (FULLSTACK_SKIP_WEB_BUILD=1 — iteration only; the
#      certification run must build).
#   2. Boot the real topology via launcher.ts (Postgres + migrations +
#      identity matrix + 4 services + `next start`).
#   3. Run the fullstack Playwright project (positive + negative journeys).
#   4. Enforce the anti-silent-skip gate: the run must produce a Playwright
#      JSON report with at least FULLSTACK_MIN_JOURNEYS journeys, zero
#      skips, zero failures (scripts/ci/assert-journeys-ran.mjs — the same
#      gate staging certification uses).
#   5. Tear the stack down and exit with the honest verdict.
#
# Requires: repo-root pnpm install, e2e/ npm install, Postgres reachable at
# CERT_PG_BASE (default postgresql://postgres:test@localhost:55432).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
E2E_DIR="$(dirname "$HERE")"
ROOT="$(dirname "$E2E_DIR")"
MIN_JOURNEYS="${FULLSTACK_MIN_JOURNEYS:-19}"
REPORT="$E2E_DIR/fullstack-journey-results.json"

# data-governance-svc imports @aivo/audit-svc from dist (same prereq the
# golden-journey lane ensures).
if [[ ! -f "$ROOT/services/audit-svc/dist/index.js" ]]; then
  echo "[fullstack] building @aivo/audit-svc (data-governance dependency)…"
  (cd "$ROOT" && pnpm --filter "@aivo/audit-svc..." build)
fi

if [[ "${FULLSTACK_SKIP_WEB_BUILD:-0}" != "1" ]]; then
  echo "[fullstack] building deployable apps/web (next build)…"
  (cd "$ROOT" && pnpm --filter @aivo/web build)
else
  echo "[fullstack] FULLSTACK_SKIP_WEB_BUILD=1 — reusing existing apps/web build (iteration mode)"
fi

rm -f "$REPORT" "$E2E_DIR/.fullstack/runtime.json"

# Reap any previous stack (pidfile) and wait for the ports to drain — a
# lingering socket at preflight is the launcher's cue to bail.
if [[ -f "$E2E_DIR/.fullstack/pids" ]]; then
  while read -r pid; do
    [[ -n "$pid" ]] || continue
    kill -9 -- "-$pid" 2>/dev/null || true
    kill -9 "$pid" 2>/dev/null || true
  done <"$E2E_DIR/.fullstack/pids"
  rm -f "$E2E_DIR/.fullstack/pids"
fi
for _ in $(seq 1 15); do
  busy=0
  for port in "${CERT_WEB_PORT:-3400}" "${CERT_IDENTITY_PORT:-3401}" "${CERT_ADMIN_PORT:-3405}"               "${CERT_BILLING_PORT:-3407}" "${CERT_COMMS_PORT:-3410}"               "${CERT_GOVERNANCE_PORT:-3470}" "${CERT_SIDECAR_PORT:-3499}"; do
    if timeout 1 bash -c "echo > /dev/tcp/127.0.0.1/$port" 2>/dev/null; then busy=1; fi
  done
  [[ "$busy" == "0" ]] && break
  sleep 1
done

echo "[fullstack] booting stack…"
LAUNCHER_LOG="$E2E_DIR/.fullstack/launcher.log"
mkdir -p "$E2E_DIR/.fullstack"
"$ROOT/packages/db/node_modules/.bin/tsx" "$HERE/launcher.ts" >"$LAUNCHER_LOG" 2>&1 &
LAUNCHER_PID=$!
cleanup() {
  kill "$LAUNCHER_PID" 2>/dev/null || true
  wait "$LAUNCHER_PID" 2>/dev/null || true
  # Belt and braces: SIGKILL every recorded stack pid + its process group —
  # `next start` retitles to next-server and tsx may not forward signals.
  if [[ -f "$E2E_DIR/.fullstack/pids" ]]; then
    while read -r pid; do
      [[ -n "$pid" ]] || continue
      kill -9 -- "-$pid" 2>/dev/null || true
      kill -9 "$pid" 2>/dev/null || true
    done <"$E2E_DIR/.fullstack/pids"
    rm -f "$E2E_DIR/.fullstack/pids"
  fi
}
trap cleanup EXIT

for _ in $(seq 1 360); do
  if ! kill -0 "$LAUNCHER_PID" 2>/dev/null; then
    echo "[fullstack] launcher died during boot — tail of log:" >&2
    tail -40 "$LAUNCHER_LOG" >&2
    exit 1
  fi
  if grep -q "FULLSTACK_STACK_READY" "$LAUNCHER_LOG"; then
    break
  fi
  sleep 1
done
if ! grep -q "FULLSTACK_STACK_READY" "$LAUNCHER_LOG"; then
  echo "[fullstack] stack did not become ready — tail of log:" >&2
  tail -40 "$LAUNCHER_LOG" >&2
  exit 1
fi
echo "[fullstack] stack ready."

set +e
(cd "$E2E_DIR" && npx playwright test --config playwright.fullstack.config.ts)
PLAYWRIGHT_EXIT=$?
set -e

# The gate runs even when Playwright failed — its report names what broke,
# and a MISSING report is itself a failure.
MIN_JOURNEYS="$MIN_JOURNEYS" node "$ROOT/scripts/ci/assert-journeys-ran.mjs" "$REPORT"
GATE_EXIT=$?

if [[ "$PLAYWRIGHT_EXIT" -ne 0 ]]; then
  echo "[fullstack] Playwright exited $PLAYWRIGHT_EXIT" >&2
  exit "$PLAYWRIGHT_EXIT"
fi
exit "$GATE_EXIT"
