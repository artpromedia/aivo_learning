#!/usr/bin/env bash
set -uo pipefail

cleanup() {
  local test_status=$?
  trap - EXIT
  if ! pnpm exec tsx tests/helpers/cleanup-whole-learner-policy-seed.ts; then
    echo "Failed to clean up the whole-learner policy test fixture" >&2
    exit 1
  fi
  exit "$test_status"
}

trap cleanup EXIT
tsx --test "$@"
