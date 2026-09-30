#!/usr/bin/env bash
# =============================================================================
# fetch-mobile-store-baseline.sh --out <dir>
# -----------------------------------------------------------------------------
# Downloads the STORE BASELINE: the mobile-release-evidence.json of the newest
# successful production "Mobile Release" run whose evidence is a PASS
# production release (a store build, or a carry-forward of one). Writes
# <dir>/mobile-release-evidence.json and <dir>/run-id; writes nothing when no
# such release exists (the caller then builds). Needs GH_TOKEN (actions: read)
# and GITHUB_REPOSITORY.
# =============================================================================
set -euo pipefail

out=""
while [ $# -gt 0 ]; do
  case "$1" in
    --out) out="${2:-}"; shift 2 ;;
    *) echo "usage: $0 --out <dir>" >&2; exit 2 ;;
  esac
done
[ -n "${out}" ] || { echo "usage: $0 --out <dir>" >&2; exit 2; }
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
mkdir -p "${out}"

runs="$(
  gh run list --repo "${GITHUB_REPOSITORY}" --workflow "Mobile Release" --event workflow_dispatch \
    --status success --limit 100 --json databaseId,startedAt,displayTitle \
    | jq -r '[.[] | select(.displayTitle | startswith("Mobile Release production — "))] | sort_by(.startedAt) | reverse | .[].databaseId'
)"

for run_id in ${runs}; do
  tmp="$(mktemp -d)"
  if gh run download "${run_id}" --repo "${GITHUB_REPOSITORY}" --name mobile-release-evidence --dir "${tmp}" 2>/dev/null; then
    ev="$(find "${tmp}" -name 'mobile-release-evidence.json' -type f | head -1)"
    if [ -n "${ev}" ] && EV="${ev}" node -e '
        const d = JSON.parse(require("node:fs").readFileSync(process.env.EV, "utf8"));
        process.exit(d.track === "production" && d.profile === "production" && d.result === "PASS" ? 0 : 1);
      ' 2>/dev/null; then
      cp "${ev}" "${out}/mobile-release-evidence.json"
      printf '%s\n' "${run_id}" > "${out}/run-id"
      echo "Store baseline: Mobile Release run ${run_id}."
      rm -rf "${tmp}"
      exit 0
    fi
  fi
  rm -rf "${tmp}"
done
echo "No PASS production store release found — no store baseline."
