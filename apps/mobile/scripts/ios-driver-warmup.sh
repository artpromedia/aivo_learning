#!/usr/bin/env bash
set -euo pipefail

max_tries="${1:-4}"
if [[ ! "$max_tries" =~ ^[1-9][0-9]*$ ]]; then
  echo "Usage: $0 [positive_max_tries]" >&2
  exit 2
fi

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
bundle_id="$(
  APP_JSON="$script_dir/../app.json" node -p 'require(process.env.APP_JSON).expo.ios.bundleIdentifier'
)"
warmup_yaml="${RUNNER_TEMP:-$(mktemp -d)}/driver-warmup.yaml"

# Pay the XCUITest cold-start outside the flow's retry and budget; earlier
# shards spent both attempts starting the driver and starved later flows.
# Open the custom scheme twice to consume its install-time LaunchServices alert
# before any flow can inherit the prompt.
cat > "$warmup_yaml" <<EOF
appId: ${bundle_id}
---
- launchApp
- openLink: "aivo://signin?method=legacy"
- repeat:
    times: 4
    commands:
      - runFlow:
          when:
            visible: "Open in .*AIVO.*"
          commands:
            - tapOn: "Open"
      - waitForAnimationToEnd:
          timeout: 3000
- openLink: "aivo://signin?method=legacy"
- repeat:
    times: 4
    commands:
      - runFlow:
          when:
            visible: "Open in .*AIVO.*"
          commands:
            - tapOn: "Open"
      - waitForAnimationToEnd:
          timeout: 3000
- stopApp
EOF

strip=()
while IFS= read -r name; do
  if [[ "$name" == MAESTRO_* && "$name" != MAESTRO_CLI_* && "$name" != MAESTRO_DRIVER_* ]]; then
    strip+=(-u "$name")
  fi
done < <(compgen -e)

# Flow variables include PIN digits, and Maestro logs its environment.
for ((attempt = 1; attempt <= max_tries; attempt += 1)); do
  echo "driver warm-up attempt $attempt"
  if env "${strip[@]+"${strip[@]}"}" maestro test "$warmup_yaml"; then
    echo "driver ready (attempt $attempt)"
    exit 0
  fi
done

echo "::error title=iOS driver warm-up::XCUITest driver failed to start after ${max_tries} attempts — runner infrastructure failure (no flow evidence consumed)."
exit 1
