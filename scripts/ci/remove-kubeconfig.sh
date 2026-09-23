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
#   - refuses a relative path, a non-canonical one (a `.`/`..` segment or an
#     empty one), a directory, a symlink, or a path outside $RUNNER_TEMP when
#     RUNNER_TEMP is set — a mis-set KUBECONFIG can never make the cleanup
#     delete something else. Containment is decided on the REAL paths
#     (`realpath -m`: every symlink and `..` resolved), never on the string:
#     a lexical prefix match accepted "$RUNNER_TEMP/../x" and a symlinked
#     directory under RUNNER_TEMP (P03 review);
#   - removes the file's parent directory only while it is strictly inside
#     RUNNER_TEMP, never RUNNER_TEMP itself;
#   - never prints the file's contents (it prints only the outcome).
# =============================================================================
set -uo pipefail

# shellcheck source=scripts/ci/write-kubeconfig.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/write-kubeconfig.sh"

refuse_kubeconfig_cleanup() {
  echo "::error title=Kubeconfig cleanup refused::$1" >&2
  return 1
}

remove_kubeconfig() {
  local path="${1:-}" temp_root="" resolved parent
  if [ -z "${path}" ]; then
    echo "remove-kubeconfig: no kubeconfig path was selected; nothing to remove."
    return 0
  fi
  case "${path}" in
    /*) ;;
    *) refuse_kubeconfig_cleanup "the kubeconfig path must be absolute."; return 1 ;;
  esac
  case "${path}/" in
    */./* | */../* | *//*)
      refuse_kubeconfig_cleanup "the kubeconfig path is not canonical (a '.', '..' or empty segment)."
      return 1
      ;;
  esac
  # The REAL path: every symlinked directory resolved (GNU realpath -m; the
  # file itself may be absent). Unresolvable → refused, never guessed.
  if ! resolved="$(realpath -m -- "${path}" 2>/dev/null)"; then
    refuse_kubeconfig_cleanup "the kubeconfig path cannot be resolved."
    return 1
  fi
  if [ -n "${RUNNER_TEMP:-}" ]; then
    if ! temp_root="$(realpath -m -- "${RUNNER_TEMP}" 2>/dev/null)"; then
      refuse_kubeconfig_cleanup "RUNNER_TEMP cannot be resolved."
      return 1
    fi
    # (A RUNNER_TEMP of "/" contains nothing: "//"* never matches a real path.)
    case "${resolved}" in
      "${temp_root}"/*) ;;
      *) refuse_kubeconfig_cleanup "the kubeconfig path is not under RUNNER_TEMP."; return 1 ;;
    esac
  fi
  # The path itself (canonical, so its parents are real directories) must be
  # a regular file: a symlink — even to another file under RUNNER_TEMP — is
  # refused, so the cleanup never removes anything but PATH.
  if [ -L "${path}" ] || [ -d "${path}" ]; then
    refuse_kubeconfig_cleanup "the kubeconfig path is not a regular file."
    return 1
  fi
  if [ ! -e "${resolved}" ]; then
    echo "remove-kubeconfig: no kubeconfig at the selected path; nothing to remove."
  else
    cleanup_sensitive_file "${resolved}"
    if [ -e "${resolved}" ]; then
      echo "::error title=Kubeconfig cleanup failed::the kubeconfig could not be removed." >&2
      return 1
    fi
    echo "remove-kubeconfig: kubeconfig removed."
  fi
  parent="$(dirname -- "${resolved}")"
  if [ -z "${temp_root}" ] || [ "${parent}" != "${temp_root}" ]; then
    rmdir -- "${parent}" 2>/dev/null || true
  fi
  return 0
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  remove_kubeconfig "${1:-}" || exit 1
fi
