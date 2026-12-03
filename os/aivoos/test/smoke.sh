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
#   6. (INSTRUMENTED=1) lock-task ENGAGEMENT: starts the app and reads
#      lockTaskModeState from dumpsys. LOCKED is the only passing state —
#      PINNED is reported as pinned and is NEVER presented as locked;
#   7. (INSTRUMENTED=1) lock-task RELEASE: force-stops the app's task and
#      re-reads the OS state. NONE is the only passing state — an image that
#      engages but cannot demonstrably release is not ship-ready.
#
# SHIP TIER REQUIRES THE INSTRUMENTED SUITE (audit F12). A run with
# INSTRUMENTED=0 can PASS its static checks but tops out at bring-up tier:
# an enforcement gate that never exercised enforcement has proven nothing
# ship-worthy, and the old default let exactly that read as ship-green.
#
# Exit tiering (honest, machine-consumable):
#   0 — ship-gate green: self-provisioned + enforcing + instrumented
#       lock-task LOCKED AND released to NONE.
#   1 — hard failure (missing app/prop/owner, or permissive on a user build).
#   2 — bring-up tier: owner works but self-provisioning/enforcing/lock-task
#       engagement-or-release/instrumentation incomplete. NOT ship-ready,
#       and says so.
#
# STRUCTURED PROOF (audit F12): set SMOKE_REPORT=/path/to/report.json and
# every observation lands as machine-readable JSON — per-step results, the
# tier, and the identity bindings CI supplies (AIVOOS_SOURCE_SHA,
# AIVOOS_IMAGE_HASH, AIVOOS_APK_SIGNER are recorded verbatim; absent ones
# are recorded as "" — never invented). Consumers must gate on the REPORT's
# fields, not on exit code 0 alone.
#
# Usage: smoke.sh [adb-serial]
#   env TARGET_VARIANT=user|userdebug   expected build variant (optional)
#   env INSTRUMENTED=1                  run the lock-task engage+release suite
#   env SMOKE_REPORT=path.json          write the structured report
#   env AIVOOS_SOURCE_SHA / AIVOOS_IMAGE_HASH / AIVOOS_APK_SIGNER
#                                       identity bindings recorded verbatim
set -uo pipefail

SERIAL="${1:-}"
ADB=(adb)
[ -n "$SERIAL" ] && ADB=(adb -s "$SERIAL")

ADMIN_COMPONENT="com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver"
PKG="com.aivo.mobile"
MAIN_ACTIVITY="$PKG/.MainActivity"
TARGET_VARIANT="${TARGET_VARIANT:-}"
INSTRUMENTED="${INSTRUMENTED:-0}"
SMOKE_REPORT="${SMOKE_REPORT:-}"
STARTED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

say()  { printf '[aivoos-smoke] %s\n' "$*"; }

# Per-step ledger for the structured report: "id:result" pairs.
STEPS=()
step() { STEPS+=("$1:$2"); }

json_escape() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }

write_report() {
  # $1 = tier, $2 = outcome (pass|fail)
  [ -n "$SMOKE_REPORT" ] || return 0
  local steps_json="" first=1
  for entry in "${STEPS[@]}"; do
    local id="${entry%%:*}" result="${entry#*:}"
    [ $first = 1 ] || steps_json+=" ,"
    first=0
    steps_json+="{\"id\":\"$(json_escape "$id")\",\"result\":\"$(json_escape "$result")\"}"
  done
  cat > "$SMOKE_REPORT" <<EOF
{
  "schema": "aivoos-smoke-report/1",
  "outcome": "$2",
  "tier": "$1",
  "startedAt": "$STARTED_AT",
  "finishedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "sourceSha": "$(json_escape "${AIVOOS_SOURCE_SHA:-}")",
  "imageHash": "$(json_escape "${AIVOOS_IMAGE_HASH:-}")",
  "apkSigner": "$(json_escape "${AIVOOS_APK_SIGNER:-}")",
  "appVersion": "$(json_escape "${APP_VERSION:-}")",
  "osVersion": "$(json_escape "${OS_VERSION:-}")",
  "variant": "$(json_escape "${TARGET_VARIANT:-}")",
  "selinux": "$(json_escape "${enforce:-}")",
  "selfProvisioned": ${SELF_PROVISIONED:-0},
  "instrumented": ${INSTRUMENTED},
  "lockTask": "$(json_escape "${LOCK_TASK:-not-run}")",
  "lockTaskRelease": "$(json_escape "${LOCK_RELEASE:-not-run}")",
  "steps": [ $steps_json ]
}
EOF
  say "structured report written to $SMOKE_REPORT"
}

die() {
  say "FAIL: $*"
  write_report "failed" "fail"
  exit 1
}

ashell() { "${ADB[@]}" shell "$@" 2>/dev/null | tr -d '\r'; }

read_lock_task() {
  local raw
  raw="$(ashell dumpsys activity lockTaskMode)"
  [ -n "$raw" ] || raw="$(ashell dumpsys activity | grep -i lockTaskModeState | head -n1)"
  case "$raw" in
    *LOCKED*|*lockTaskModeState=1*)  printf 'locked' ;;
    *PINNED*|*lockTaskModeState=2*)  printf 'pinned' ;;  # NOT locked — never presented as locked
    *NONE*|*lockTaskModeState=0*)    printf 'none' ;;
    *)                               printf 'unavailable' ;;
  esac
}

say "waiting for device + boot completion (up to 5 min)"
"${ADB[@]}" wait-for-device || die "no device on adb"
for _ in $(seq 1 60); do
  [ "$(ashell getprop sys.boot_completed)" = "1" ] && break
  sleep 5
done
[ "$(ashell getprop sys.boot_completed)" = "1" ] || die "device never finished booting"

say "1/7 AIVO app pre-installed + version"
"${ADB[@]}" shell pm path "$PKG" >/dev/null 2>&1 || die "$PKG is not installed — APK preload missing"
APP_VERSION="$(ashell dumpsys package "$PKG" | sed -n 's/^[[:space:]]*versionName=//p' | head -n1)"
[ -n "$APP_VERSION" ] || APP_VERSION="unknown"
say "   $PKG versionName=$APP_VERSION"
step "app_preinstalled" "passed"

say "2/7 setup wizard disabled"
mode="$(ashell getprop ro.setupwizard.mode)"
[ "$mode" = "DISABLED" ] || die "ro.setupwizard.mode='$mode' (want DISABLED)"
step "setup_wizard_disabled" "passed"

say "3/7 ro.aivoos.version present"
OS_VERSION="$(ashell getprop ro.aivoos.version)"
[ -n "$OS_VERSION" ] || die "ro.aivoos.version is empty — image not stamped (os/aivoos/VERSION + aivoos_common.mk)"
say "   ro.aivoos.version=$OS_VERSION"
step "os_version_stamped" "passed"

say "4/7 device owner is $ADMIN_COMPONENT"
owner_set() {
  # dpm list-owners is the first-class query; fall back to the device_policy
  # dump for builds where the subcommand is unavailable. Each answer is read
  # in full before grep looks at it: the dump is long, and piped into
  # `grep -q` it could be cut off at the hit, which pipefail reads as "no
  # owner".
  local answer
  answer="$(ashell dpm list-owners)" && grep -q "$ADMIN_COMPONENT" <<< "$answer" && return 0
  answer="$(ashell dumpsys device_policy)" && grep -q "$ADMIN_COMPONENT" <<< "$answer"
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
step "device_owner" "passed"
step "self_provisioned" "$([ "$SELF_PROVISIONED" = "1" ] && echo passed || echo incomplete)"
STAGED="$(ashell getprop persist.aivoos.enrollment_staged)"
SETTLED_AT="$(ashell getprop persist.aivoos.enrolled_at)"

say "5/7 SELinux mode"
enforce="$(ashell getenforce)"
say "   getenforce=$enforce expected_variant=${TARGET_VARIANT:-unspecified}"
if [ "$TARGET_VARIANT" = "user" ] && [ "$enforce" != "Enforcing" ]; then
  die "user build is '$enforce' — a -user image must be Enforcing (check-sepolicy gate + BoardConfig)"
fi
step "selinux_enforcing" "$([ "$enforce" = "Enforcing" ] && echo passed || echo incomplete)"

LOCK_TASK="not-run"
LOCK_RELEASE="not-run"
if [ "$INSTRUMENTED" = "1" ]; then
  say "6/7 lock-task engagement (INSTRUMENTED)"
  "${ADB[@]}" shell am start --user 0 \
    -a android.intent.action.MAIN -c android.intent.category.LAUNCHER \
    -n "$MAIN_ACTIVITY" --ez aivoPreAuthDeviceAgent true >/dev/null 2>&1
  sleep 10
  LOCK_TASK="$(read_lock_task)"
  say "   lockTaskModeState=$LOCK_TASK"
  step "lock_task_engaged" "$([ "$LOCK_TASK" = "locked" ] && echo passed || echo failed)"

  # RELEASE proof (audit F12): engagement alone is half the enforcement
  # story. Ending the app's task must return the OS to NONE — an image
  # that locks but cannot demonstrably release is a stranded-child machine,
  # not a ship candidate. force-stop is the OS-level bound: whatever the
  # app's own release paths do, task death must clear lock task mode.
  say "7/7 lock-task release after task end (INSTRUMENTED)"
  "${ADB[@]}" shell am force-stop "$PKG" >/dev/null 2>&1
  sleep 5
  LOCK_RELEASE="$(read_lock_task)"
  say "   post-stop lockTaskModeState=$LOCK_RELEASE"
  step "lock_task_released" "$([ "$LOCK_RELEASE" = "none" ] && echo passed || echo failed)"
else
  say "6/7 lock-task engagement skipped (set INSTRUMENTED=1 to run)"
  say "7/7 lock-task release skipped (set INSTRUMENTED=1 to run)"
  step "lock_task_engaged" "skipped"
  step "lock_task_released" "skipped"
fi

TIER="ship"
[ "$SELF_PROVISIONED" = "1" ] || TIER="bring-up"
[ "$enforce" = "Enforcing" ]  || TIER="bring-up"
# Ship tier REQUIRES the instrumented enforcement suite, green on BOTH
# halves. A skipped suite is a skipped proof, never ship-ready (audit F12).
if [ "$INSTRUMENTED" != "1" ] || [ "$LOCK_TASK" != "locked" ] || [ "$LOCK_RELEASE" != "none" ]; then
  TIER="bring-up"
fi

say "report:"
say "  app_installed=yes app_version=$APP_VERSION"
say "  ro_aivoos_version=$OS_VERSION"
say "  device_owner=yes self_provisioned=$SELF_PROVISIONED marker='${MARKER:-unset}'"
say "  enrollment_staged='${STAGED:-unset}' provision_settled_at='${SETTLED_AT:-unset}'"
say "  selinux=$enforce expected_variant=${TARGET_VARIANT:-unspecified}"
say "  lock_task=$LOCK_TASK lock_task_release=$LOCK_RELEASE instrumented=$INSTRUMENTED"
say "  tier=$TIER"

write_report "$TIER" "pass"

if [ "$TIER" = "ship" ]; then
  say "PASS — image self-provisions device owner, enforcing, lock task engaged AND released. Ship-gate green."
  exit 0
fi
say "PASS (bring-up tier) — device owner works, but self-provisioning/enforcing/"
say "instrumented lock-task engage+release is incomplete (self=$SELF_PROVISIONED,"
say "selinux=$enforce, lock_task=$LOCK_TASK, release=$LOCK_RELEASE, instrumented=$INSTRUMENTED)."
say "NOT ship-ready."
exit 2
