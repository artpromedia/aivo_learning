#!/usr/bin/env bash
# AivoOS smoke test — the CI gate for any image (Cuttlefish or hardware).
#
# Asserts, against a booted device on adb:
#   1. the AIVO app (com.aivo.mobile) is pre-installed, and reports its
#      versionName;
#   2. the setup wizard is disabled (dedicated-device boot);
#   3. ro.aivoos.version is present and non-empty (release stamp from
#      os/aivoos/VERSION via aivoos_common.mk);
#   4. the DEVICE OWNER is the pinned admin component (`dpm list-owners`,
#      falling back to dumpsys device_policy on builds without list-owners)
#      — via the image's own first-boot service (persist.aivoos.provisioned
#      marker) where sepolicy is integrated; where it is not yet (bring-up),
#      falls back to the adb path AND SAYS SO (exit 2);
#   5. SELinux mode: Enforcing is required for ship tier; when
#      TARGET_VARIANT=user is passed, anything but Enforcing is a HARD FAIL
#      (a user build must never boot permissive);
#   6. (INSTRUMENTED=1 only, best-effort tier) lock-task engagement: starts
#      the app and reads lockTaskModeState from dumpsys. LOCKED is the only
#      passing state — PINNED is reported as pinned and is NEVER presented
#      as locked; failure to reach LOCKED degrades the run to bring-up tier.
#
# Exit tiering (honest, machine-consumable):
#   0 — ship-gate green: self-provisioned + enforcing (+ lock task LOCKED
#       when instrumented).
#   1 — hard failure (missing app/prop/owner, or permissive on a user build).
#   2 — bring-up tier: owner works but self-provisioning/enforcing/lock-task
#       incomplete. NOT ship-ready, and says so.
#
# Usage: smoke.sh [adb-serial]
#   env TARGET_VARIANT=user|userdebug   expected build variant (optional)
#   env INSTRUMENTED=1                  run the lock-task engagement check
set -uo pipefail

SERIAL="${1:-}"
ADB=(adb)
[ -n "$SERIAL" ] && ADB=(adb -s "$SERIAL")

ADMIN_COMPONENT="com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver"
PKG="com.aivo.mobile"
MAIN_ACTIVITY="$PKG/.MainActivity"
TARGET_VARIANT="${TARGET_VARIANT:-}"
INSTRUMENTED="${INSTRUMENTED:-0}"

say()  { printf '[aivoos-smoke] %s\n' "$*"; }
die()  { say "FAIL: $*"; exit 1; }

ashell() { "${ADB[@]}" shell "$@" 2>/dev/null | tr -d '\r'; }

say "waiting for device + boot completion (up to 5 min)"
"${ADB[@]}" wait-for-device || die "no device on adb"
for _ in $(seq 1 60); do
  [ "$(ashell getprop sys.boot_completed)" = "1" ] && break
  sleep 5
done
[ "$(ashell getprop sys.boot_completed)" = "1" ] || die "device never finished booting"

say "1/6 AIVO app pre-installed + version"
"${ADB[@]}" shell pm path "$PKG" >/dev/null 2>&1 || die "$PKG is not installed — APK preload missing"
APP_VERSION="$(ashell dumpsys package "$PKG" | sed -n 's/^[[:space:]]*versionName=//p' | head -n1)"
[ -n "$APP_VERSION" ] || APP_VERSION="unknown"
say "   $PKG versionName=$APP_VERSION"

say "2/6 setup wizard disabled"
mode="$(ashell getprop ro.setupwizard.mode)"
[ "$mode" = "DISABLED" ] || die "ro.setupwizard.mode='$mode' (want DISABLED)"

say "3/6 ro.aivoos.version present"
OS_VERSION="$(ashell getprop ro.aivoos.version)"
[ -n "$OS_VERSION" ] || die "ro.aivoos.version is empty — image not stamped (os/aivoos/VERSION + aivoos_common.mk)"
say "   ro.aivoos.version=$OS_VERSION"

say "4/6 device owner is $ADMIN_COMPONENT"
owner_set() {
  # dpm list-owners is the first-class query; fall back to the device_policy
  # dump for builds where the subcommand is unavailable.
  ashell dpm list-owners | grep -q "$ADMIN_COMPONENT" \
    || ashell dumpsys device_policy | grep -q "$ADMIN_COMPONENT"
}

SELF_PROVISIONED=0
MARKER="$(ashell getprop persist.aivoos.provisioned)"
if owner_set; then
  say "   device owner set by the image (persist.aivoos.provisioned='${MARKER:-unset}')"
  if [ -n "$MARKER" ]; then
    SELF_PROVISIONED=1
  else
    say "   owner present but self-provision marker unset — treating as NOT self-provisioned"
  fi
else
  say "   image did not self-provision (sepolicy not integrated yet?) — trying the adb path"
  "${ADB[@]}" shell dpm set-device-owner --user 0 "$ADMIN_COMPONENT" >/dev/null 2>&1
  owner_set || die "device owner cannot be set at all — admin component broken"
fi
STAGED="$(ashell getprop persist.aivoos.enrollment_staged)"
SETTLED_AT="$(ashell getprop persist.aivoos.enrolled_at)"

say "5/6 SELinux mode"
enforce="$(ashell getenforce)"
say "   getenforce=$enforce expected_variant=${TARGET_VARIANT:-unspecified}"
if [ "$TARGET_VARIANT" = "user" ] && [ "$enforce" != "Enforcing" ]; then
  die "user build is '$enforce' — a -user image must be Enforcing (check-sepolicy gate + BoardConfig)"
fi

LOCK_TASK="not-run"
if [ "$INSTRUMENTED" = "1" ]; then
  say "6/6 lock-task engagement (INSTRUMENTED)"
  "${ADB[@]}" shell am start --user 0 \
    -a android.intent.action.MAIN -c android.intent.category.LAUNCHER \
    -n "$MAIN_ACTIVITY" --ez aivoPreAuthDeviceAgent true >/dev/null 2>&1
  sleep 10
  # lockTaskModeState lives in the activity dump; the dedicated subcommand
  # output differs across releases, so grep the authoritative field.
  lt_raw="$(ashell dumpsys activity lockTaskMode)"
  [ -n "$lt_raw" ] || lt_raw="$(ashell dumpsys activity | grep -i lockTaskModeState | head -n1)"
  case "$lt_raw" in
    *LOCKED*|*lockTaskModeState=1*)  LOCK_TASK="locked" ;;
    *PINNED*|*lockTaskModeState=2*)  LOCK_TASK="pinned" ;;  # NOT locked — never presented as locked
    *NONE*|*lockTaskModeState=0*)    LOCK_TASK="none" ;;
    *)                               LOCK_TASK="unavailable" ;;
  esac
  say "   lockTaskModeState=$LOCK_TASK"
else
  say "6/6 lock-task engagement skipped (set INSTRUMENTED=1 to run)"
fi

TIER="ship"
[ "$SELF_PROVISIONED" = "1" ] || TIER="bring-up"
[ "$enforce" = "Enforcing" ]  || TIER="bring-up"
if [ "$INSTRUMENTED" = "1" ] && [ "$LOCK_TASK" != "locked" ]; then
  TIER="bring-up"
fi

say "report:"
say "  app_installed=yes app_version=$APP_VERSION"
say "  ro_aivoos_version=$OS_VERSION"
say "  device_owner=yes self_provisioned=$SELF_PROVISIONED marker='${MARKER:-unset}'"
say "  enrollment_staged='${STAGED:-unset}' provision_settled_at='${SETTLED_AT:-unset}'"
say "  selinux=$enforce expected_variant=${TARGET_VARIANT:-unspecified}"
say "  lock_task=$LOCK_TASK instrumented=$INSTRUMENTED"
say "  tier=$TIER"

if [ "$TIER" = "ship" ]; then
  say "PASS — image self-provisions device owner, enforcing. Ship-gate green."
  exit 0
fi
say "PASS (bring-up tier) — device owner works, but self-provisioning/enforcing/"
say "lock-task is incomplete (self=$SELF_PROVISIONED, selinux=$enforce, lock_task=$LOCK_TASK)."
say "NOT ship-ready."
exit 2
