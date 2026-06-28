#!/usr/bin/env bash
# =============================================================================
# coverage-gate.sh — MEASURED unit-coverage floor (ratchet)
# -----------------------------------------------------------------------------
# Runs the coverage-enabled vitest suite for each GATED package. Each package's
# vitest.config.ts declares coverage.thresholds pinned JUST BELOW its real,
# measured coverage (see the comment block in each config + docs/devops/
# coverage-gate.md). Vitest exits non-zero when coverage drops below a floor,
# so this script fails the CI build on any regression.
#
# This is ADDITIVE to `pnpm turbo test` (which still runs the full suite with
# no coverage threshold). The gate only covers packages whose coverage has been
# measured and is stable; see the doc for which packages are NOT yet gated and
# why.
#
# Gated packages (floors are measured baselines, raise them as coverage grows):
#   @aivo/events        lines/stmts 95  funcs 95  branches 90   (measured 100%)
#   @aivo/homework-svc  lines 58 stmts 55 funcs 58 branches 48
#                       (measured lines 59.83 / stmts 56.79 / funcs 60.41 / br 49.76)
#
# Run locally:   bash scripts/ci/coverage-gate.sh
# Exit non-zero if any gated package falls below its floor.
# =============================================================================
set -euo pipefail

# Packages under the gate. Add a package here ONLY after measuring its coverage
# and pinning thresholds in its vitest.config.ts (never a blind number).
GATED_PACKAGES=(
  "@aivo/events"
  "@aivo/homework-svc"
)

fail=0
for pkg in "${GATED_PACKAGES[@]}"; do
  echo "::group::coverage gate — ${pkg}"
  if pnpm --filter "${pkg}" exec vitest run --coverage; then
    echo "PASS  ${pkg} meets its coverage floor"
  else
    echo "FAIL  ${pkg} regressed below its measured coverage floor"
    fail=1
  fi
  echo "::endgroup::"
done

if [ "${fail}" -ne 0 ]; then
  echo "Unit coverage gate FAILED — coverage dropped below a measured floor." >&2
  echo "Raise the offending package's tests back over the floor in its vitest.config.ts baseline." >&2
  exit 1
fi

echo "Unit coverage gate PASSED — all gated packages meet their measured floor."
