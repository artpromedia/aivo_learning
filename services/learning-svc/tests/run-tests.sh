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

# choice-shuffle/v1 serves keyed choices in a per-serve order. Suites written
# against authored choice positions run with it off; ls4-choice-shuffle.test.ts
# turns it on and proves the shuffle end to end.
export LESSON_CHOICE_SHUFFLE="${LESSON_CHOICE_SHUFFLE:-off}"

if [[ "${AIVO_LEARNING_EXCLUDE_DB_CERTIFICATION:-0}" == 1 ]]; then
  # Apply the filter to this invocation only. Runner self-tests launch this
  # script again with their own test files.
  unset AIVO_LEARNING_EXCLUDE_DB_CERTIFICATION
  remaining=$(node - "$@" <<'NODE'
const { services } = require("../../scripts/ci/db-certification-manifest.json");
const suites = services.find(({ id }) => id === "learning-svc")?.suites;
if (!suites?.length) throw new Error("The learning-svc certification manifest is empty");

const all = process.argv.slice(2);
const certified = new Set(suites.map(({ file }) => file));
const missing = [...certified].filter((file) => !all.includes(file));
if (missing.length) throw new Error(`Certified files missing from the learning-svc test list: ${missing.join(", ")}`);

const remaining = all.filter((file) => !certified.has(file));
if (!remaining.length) throw new Error("No learning-svc test files remain after certification filtering");
process.stdout.write(remaining.join("\n"));
NODE
  ) || exit 1
  mapfile -t remaining_tests <<<"$remaining"
  set -- "${remaining_tests[@]}"
fi

parallel_tests=()
isolated_tests=()
for test_file in "$@"; do
  case "$test_file" in
    # lesson-explainer retires a globally shared explainer asset, and
    # lx-content-reviews clears and rewrites the global content-review table
    # that other suites read, so neither may overlap the parallel batch.
    tests/lesson-explainer.test.ts | tests/lx-content-reviews.integration.test.ts)
      isolated_tests+=("$test_file")
      ;;
    *)
      parallel_tests+=("$test_file")
      ;;
  esac
done

status=0
for test_file in "${isolated_tests[@]}"; do
  tsx --test "$test_file" || { result=$?; ((status != 0)) || status=$result; }
done
if ((${#parallel_tests[@]})) || (($# == 0)); then
  tsx --test "${parallel_tests[@]}" || { result=$?; ((status != 0)) || status=$result; }
fi
exit "$status"
