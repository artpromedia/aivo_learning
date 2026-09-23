#!/usr/bin/env bash
# =============================================================================
# remove-kubeconfig.sh — remove EXACTLY the kubeconfig a job materialized.
# -----------------------------------------------------------------------------
#   bash scripts/ci/remove-kubeconfig.sh PATH
#
# The counterpart of write-kubeconfig.sh for jobs that write the kubeconfig to
# ONE explicit private path (P03: the Model Production Readiness Audit writes
# $RUNNER_TEMP/model-readiness-kube/config and exports it as KUBECONFIG; its
# old cleanup step looked at $KUBECONFIG while the helper had written its
# default $HOME/.kube/config, so the credential was never removed).
#
# Guarantees:
#   - removes PATH only (securely — shred when available — via the helper's
#     cleanup_sensitive_file), then its parent directory ONLY if that is now
#     empty; never a recursive delete, never a glob;
#   - idempotent: an unset/empty argument or an absent file is a no-op
#     (a cancelled or failed job may never have written it);
#   - refuses a relative path, a directory, a symlink, or a path outside
#     $RUNNER_TEMP when RUNNER_TEMP is set — a mis-set KUBECONFIG can never
#     make the cleanup delete something else;
#   - never prints the file's contents (it prints only the outcome).
# =============================================================================
set -uo pipefail

# shellcheck source=scripts/ci/write-kubeconfig.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/write-kubeconfig.sh"

remove_kubeconfig() {
  local path="${1:-}"
  if [ -z "${path}" ]; then
    echo "remove-kubeconfig: no kubeconfig path was selected; nothing to remove."
    return 0
  fi
  case "${path}" in
    /*) ;;
    *)
      echo "::error title=Kubeconfig cleanup refused::the kubeconfig path must be absolute." >&2
      return 1
      ;;
  esac
  if [ -n "${RUNNER_TEMP:-}" ]; then
    case "${path}" in
      "${RUNNER_TEMP%/}"/*) ;;
      *)
        echo "::error title=Kubeconfig cleanup refused::the kubeconfig path is not under RUNNER_TEMP." >&2
        return 1
        ;;
    esac
  fi
  if [ -L "${path}" ] || [ -d "${path}" ]; then
    echo "::error title=Kubeconfig cleanup refused::the kubeconfig path is not a regular file." >&2
    return 1
  fi
  if [ ! -e "${path}" ]; then
    echo "remove-kubeconfig: no kubeconfig at the selected path; nothing to remove."
  else
    cleanup_sensitive_file "${path}"
    if [ -e "${path}" ]; then
      echo "::error title=Kubeconfig cleanup failed::the kubeconfig could not be removed." >&2
      return 1
    fi
    echo "remove-kubeconfig: kubeconfig removed."
  fi
  rmdir -- "$(dirname -- "${path}")" 2>/dev/null || true
  return 0
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  remove_kubeconfig "${1:-}" || exit 1
fi
