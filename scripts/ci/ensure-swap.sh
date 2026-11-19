#!/usr/bin/env bash
# ensure-swap.sh <minimum-total-swap-MiB>
#
# Makes sure the runner has at least the given amount of swap before a job
# starts a memory-hungry process, and prints `free -m` before and after so the
# job log records what the machine had.
#
# WHY: the browser lanes run `next dev --turbopack` next to Chromium. Measured
# on the w2/w3 learner lane, the dev server alone grows to about 7.2 GB and the
# machine's used memory rises by about 8.2 GB, more than the 7.9 GB of RAM a
# hosted runner has. The lane passes on runners that carry 3 GB of swap. On
# E2E run 44566295678 it was shut down twice at the same test, on two runners
# from a different pool, with "The runner has received a shutdown signal" and
# exit 143, which is how a hosted runner that has run out of memory ends.
#
# The script never fails the job. If swap cannot be added it prints a warning
# and exits 0, and the lane runs with what the runner has, as it did before.
set -euo pipefail

want_mb="${1:-}"
case "${want_mb}" in
  '' | *[!0-9]*)
    echo "usage: ensure-swap.sh <minimum-total-swap-MiB>" >&2
    exit 2
    ;;
esac

swap_file="${ENSURE_SWAP_FILE:-/swapfile-aivo-ci}"

total_swap_mb() {
  free -m | awk '/^Swap:/ { print $2 }'
}

echo "memory before:"
free -m

have_mb="$(total_swap_mb)"
have_mb="${have_mb:-0}"
if [ "${have_mb}" -ge "${want_mb}" ]; then
  echo "swap: ${have_mb} MiB present, ${want_mb} MiB wanted; nothing to add"
  exit 0
fi

add_mb=$((want_mb - have_mb))
echo "swap: ${have_mb} MiB present, ${want_mb} MiB wanted; adding ${add_mb} MiB at ${swap_file}"

# Chained with && so the first failing command decides the result: a function
# called as an `if` condition runs with errexit off.
add_swap() {
  sudo rm -f "${swap_file}" \
    && { sudo fallocate -l "${add_mb}M" "${swap_file}" 2>/dev/null \
      || sudo dd if=/dev/zero of="${swap_file}" bs=1M count="${add_mb}" status=none; } \
    && sudo chmod 600 "${swap_file}" \
    && sudo mkswap "${swap_file}" >/dev/null \
    && sudo swapon "${swap_file}"
}

if add_swap; then
  echo "memory after:"
  free -m
else
  echo "::warning::ensure-swap: could not add ${add_mb} MiB of swap at ${swap_file}; continuing with ${have_mb} MiB"
  sudo rm -f "${swap_file}" 2>/dev/null || true
fi
