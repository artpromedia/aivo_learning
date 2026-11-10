#!/usr/bin/env bash
# Installs the pinned Maestro CLI with bounded retries and proves the result.
#
# The upstream installer's exit status is never trusted: when its release
# download fails it prints "Downloaded zip archive is corrupt" and exits 0.
# Mobile E2E #1145 lost android-build and four iOS lanes that way to a single
# GitHub 504 — the step went green and every later step hit
# "maestro: command not found". Success here means the installed binary
# reports exactly MAESTRO_VERSION.
set -euo pipefail

version="${MAESTRO_VERSION:-}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || {
  echo "::error::MAESTRO_VERSION must pin an x.y.z release, got '${version}'" >&2
  exit 1
}
maestro_dir="${MAESTRO_DIR:-$HOME/.maestro}"
attempts=4
delay="${MAESTRO_INSTALL_RETRY_DELAY_SECONDS:-15}"
[[ "$delay" =~ ^[0-9]+$ ]] || { echo "Invalid MAESTRO_INSTALL_RETRY_DELAY_SECONDS: $delay" >&2; exit 1; }

work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT

for ((attempt = 1; attempt <= attempts; attempt++)); do
  echo "Installing Maestro CLI $version (attempt $attempt/$attempts)"
  if curl -fsSL --retry 3 --retry-delay 5 --connect-timeout 20 --max-time 120 \
      -o "$work/install.sh" "https://get.maestro.mobile.dev" \
    && MAESTRO_DIR="$maestro_dir" MAESTRO_VERSION="$version" bash "$work/install.sh"; then
    installed="$(MAESTRO_CLI_NO_ANALYTICS=1 "$maestro_dir/bin/maestro" --version 2>/dev/null | tail -n 1 || true)"
    if [[ "$installed" == "$version" ]]; then
      echo "Maestro CLI $installed installed at $maestro_dir/bin"
      exit 0
    fi
    echo "::warning::Maestro installer exited 0 but $maestro_dir/bin/maestro reports '${installed:-nothing}', not $version"
  else
    echo "::warning::Maestro installer failed"
  fi
  if ((attempt < attempts)); then
    rm -rf -- "$maestro_dir/tmp"
    sleep $((delay * attempt))
  fi
done

echo "::error::Maestro CLI $version could not be installed after $attempts attempts"
exit 1
