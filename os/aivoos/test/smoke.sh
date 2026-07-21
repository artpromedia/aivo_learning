#!/usr/bin/env bash
# AivoOS smoke test — the CI gate for any image (Cuttlefish or hardware).
#
# Asserts, against a booted device on adb:
#   1. the AIVO app is pre-installed;
#   2. the setup wizard is disabled (dedicated-device boot);
#   3. the DEVICE OWNER is the pinned admin component — via the image's own
#      first-boot service where sepolicy is integrated; where it is not yet
#      (bring-up), falls back to the adb path AND SAYS SO (exit 2), so a
#      pipeline can treat "green but not self-provisioning" differently from
#      "green" — the ship gate requires plain green (exit 0), enforcing.
#
# Usage: smoke.sh [adb-serial]
set -uo pipefail

SERIAL="${1:-}"
ADB=(adb)
[ -n "$SERIAL" ] && ADB=(adb -s "$SERIAL")

ADMIN_COMPONENT="com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver"
PKG="com.aivo.mobile"

say()  { printf '[aivoos-smoke] %s\n' "$*"; }
die()  { say "FAIL: $*"; exit 1; }

say "waiting for device + boot completion (up to 5 min)"
"${ADB[@]}" wait-for-device || die "no device on adb"
for _ in $(seq 1 60); do
  [ "$("${ADB[@]}" shell getprop sys.boot_completed | tr -d '\r')" = "1" ] && break
  sleep 5
done
[ "$("${ADB[@]}" shell getprop sys.boot_completed | tr -d '\r')" = "1" ] || die "device never finished booting"

say "1/3 AIVO app pre-installed"
"${ADB[@]}" shell pm path "$PKG" >/dev/null 2>&1 || die "$PKG is not installed — APK preload missing"

say "2/3 setup wizard disabled"
mode="$("${ADB[@]}" shell getprop ro.setupwizard.mode | tr -d '\r')"
[ "$mode" = "DISABLED" ] || die "ro.setupwizard.mode='$mode' (want DISABLED)"

say "3/3 device owner is $ADMIN_COMPONENT"
owner_set() { "${ADB[@]}" shell dumpsys device_policy | grep -q "$ADMIN_COMPONENT"; }

SELF_PROVISIONED=0
if owner_set; then
  marker="$("${ADB[@]}" shell getprop persist.aivoos.provisioned | tr -d '\r')"
  say "device owner set by the image (marker: '${marker:-unset}')"
  SELF_PROVISIONED=1
else
  say "image did not self-provision (sepolicy not integrated yet?) — trying the adb path"
  "${ADB[@]}" shell dpm set-device-owner --user 0 "$ADMIN_COMPONENT" >/dev/null 2>&1
  owner_set || die "device owner cannot be set at all — admin component broken"
fi

enforce="$("${ADB[@]}" shell getenforce | tr -d '\r')"
say "SELinux: $enforce"

if [ "$SELF_PROVISIONED" = "1" ] && [ "$enforce" = "Enforcing" ]; then
  say "PASS — image self-provisions device owner, enforcing. Ship-gate green."
  exit 0
fi
say "PASS (bring-up tier) — device owner works, but self-provisioning/enforcing"
say "is incomplete (self=$SELF_PROVISIONED, selinux=$enforce). NOT ship-ready."
exit 2
