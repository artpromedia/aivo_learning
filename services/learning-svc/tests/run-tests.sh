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

parallel_tests=()
explainer_tests=()
for test_file in "$@"; do
  if [[ "$test_file" == tests/lesson-explainer.test.ts ]]; then
    explainer_tests+=("$test_file")
  else
    parallel_tests+=("$test_file")
  fi
done

status=0
if ((${#explainer_tests[@]})); then
  # This suite retires a globally shared explainer asset while other suites use it.
  tsx --test "${explainer_tests[@]}" || status=$?
fi
if ((${#parallel_tests[@]})) || (($# == 0)); then
  tsx --test "${parallel_tests[@]}" || { result=$?; ((status != 0)) || status=$result; }
fi
exit "$status"
