#!/usr/bin/env bash
set -euo pipefail

api_level="${1:?Usage: install-android-system-image.sh API_LEVEL}"
[[ "$api_level" =~ ^[0-9]+$ ]] || { echo "Invalid Android API level: $api_level" >&2; exit 1; }
sdk_root="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[[ -n "$sdk_root" && "$sdk_root" != / && -d "$sdk_root" ]] || {
  echo "ANDROID_HOME or ANDROID_SDK_ROOT must identify an existing SDK directory" >&2
  exit 1
}
sdkmanager="$sdk_root/cmdline-tools/latest/bin/sdkmanager"
package="system-images;android-${api_level};google_apis;x86_64"

(set +o pipefail; yes | "$sdkmanager" --sdk_root="$sdk_root" --licenses > /dev/null)

for attempt in 1 2 3; do
  echo "Installing $package (attempt $attempt/3)"
  if "$sdkmanager" --sdk_root="$sdk_root" --install "$package" --channel=0; then
    exit 0
  fi
  if [[ "$attempt" == 3 ]]; then
    echo "::error::Android system image installation failed after 3 attempts: $package"
    exit 1
  fi
  echo "::warning::Android system image installation failed; clearing SDK temporary downloads before retry"
  rm -rf -- "$sdk_root/.temp"
done