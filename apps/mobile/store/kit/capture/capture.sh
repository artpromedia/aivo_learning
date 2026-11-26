#!/usr/bin/env bash
# Capture the real store screens on one booted device and save them into
# ../captures/<dir>/. Needs Maestro, the release build installed on the device,
# and the review secrets in the environment (never printed or committed):
#   AIVO_REVIEW_PASSWORD, AIVO_REVIEW_PIN (4 digits)
#
#   ./capture.sh ios <simulator-udid> phone|tablet
#   ./capture.sh android <emulator-serial> android-phone|android-tablet
#
# Use Light mode, English (US) and default text size. The script sets the clean
# status bar (9:41, full battery, full signal) itself. Shots that need learner
# activity (01, 03, 05) or teacher curriculum (04) are not scripted here; see
# shots.json for how to set them up by hand when the review family has that data.
set -euo pipefail
PLATFORM=$1 DEVICE=$2 DIR=$3
HERE=$(cd "$(dirname "$0")" && pwd)
OUT="$HERE/../captures/$DIR"; mkdir -p "$OUT"
FLOWS="$HERE/../../../.maestro"
: "${AIVO_REVIEW_PASSWORD:?set AIVO_REVIEW_PASSWORD}" "${AIVO_REVIEW_PIN:?set AIVO_REVIEW_PIN}"
P=$AIVO_REVIEW_PIN
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
cp -R "$FLOWS" "$WORK/maestro"; cp "$HERE"/*.yaml "$WORK/maestro/"
if [ "$PLATFORM" = ios ]; then
  grep -rl "appId: com.aivo.mobile" "$WORK/maestro" | xargs sed -i '' 's/appId: com.aivo.mobile/appId: com.aivolearning.aivo/'
  xcrun simctl status_bar "$DEVICE" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
    --cellularMode active --cellularBars 4 --operatorName "" --batteryState discharging --batteryLevel 100
  shot() { sleep 2; xcrun simctl io "$DEVICE" screenshot "$OUT/$1"; }
else
  A="adb -s $DEVICE shell"; D="am broadcast -a com.android.systemui.demo -e command"
  $A settings put global sysui_demo_allowed 1
  $A $D enter >/dev/null; $A $D clock -e hhmm 0941 >/dev/null
  $A $D battery -e level 100 -e plugged false >/dev/null
  $A $D network -e wifi show -e level 4 -e fully true >/dev/null
  $A $D network -e mobile hide >/dev/null; $A $D notifications -e visible false >/dev/null
  # Google Play tablet slots are portrait.
  [ "$DIR" = android-tablet ] && $A settings put system accelerometer_rotation 0 && $A settings put system user_rotation 1
  shot() { sleep 2; adb -s "$DEVICE" exec-out screencap -p > "$OUT/$1"; }
fi
run() { maestro --device "$DEVICE" test "$@" >/dev/null; }
# Maestro reads MAESTRO_* from the environment, so secrets stay out of argv.
export MAESTRO_PARENT_EMAIL=testparent@aivolearning.com MAESTRO_PARENT_PASSWORD="$AIVO_REVIEW_PASSWORD"
export MAESTRO_PIN_1="${P:0:1}" MAESTRO_PIN_2="${P:1:1}" MAESTRO_PIN_3="${P:2:1}" MAESTRO_PIN_4="${P:3:1}"
run "$WORK/maestro/flows/login-parent.yaml"
run "$WORK/maestro/06-care-team.yaml"; shot 06-care-team.png
run "$WORK/maestro/08-learner-setup.yaml"; shot 08-calm.png
echo "Saved to $OUT. Inspect every capture before running: python compose.py --feature"
