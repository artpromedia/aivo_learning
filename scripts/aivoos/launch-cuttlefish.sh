#!/usr/bin/env bash
# =============================================================================
# scripts/aivoos/launch-cuttlefish.sh — boot the built AivoOS Cuttlefish
# image on a KVM-capable runner and (optionally) run the smoke test.
# -----------------------------------------------------------------------------
# The counterpart of os/aivoos/build/build.sh: build.sh produces the
# aivo_pad_cf images + cvd host package; this script boots them with the
# Cuttlefish host tools (`cvd` when available, `launch_cvd` otherwise),
# waits for adb + full boot, and hands off to os/aivoos/test/smoke.sh.
#
# HONESTY: this script never simulates a boot. Every prerequisite (KVM, host
# tools, images, adb) is checked and a missing one exits nonzero with the
# operator remedy. The smoke test's exit code is passed through UNCHANGED —
# 0 ship-tier, 2 bring-up tier, 1 hard fail (see smoke.sh header).
#
# Usage:
#   launch-cuttlefish.sh <image-dir> [--smoke] [--variant user|userdebug] [--stop]
#     image-dir   directory containing the aivo_pad_cf *.img set — either
#                 $ANDROID_PRODUCT_OUT of a local build or an unpacked
#                 build.sh dist dir (…/aivo_pad_cf-<tag>-<version>).
#     --smoke     after boot, run os/aivoos/test/smoke.sh (INSTRUMENTED and
#                 TARGET_VARIANT env are forwarded; --variant sets the latter).
#     --variant   expected build variant for the smoke assertion.
#     --stop      stop any running cvd instance for this user and exit.
#
# Environment:
#   CVD_HOST_TOOLS  dir with the extracted cvd-host_package (bin/launch_cvd…).
#                   Unset: PATH, then <image-dir>/../host, then $HOME/cf.
#   BOOT_TIMEOUT_S  max seconds to wait for sys.boot_completed (default 600).
#
# Runner requirements (why this cannot run on ubuntu-latest):
#   /dev/kvm (nested virt), ~40 GB free for the CF runtime, adb installed.
#   That is exactly the self-hosted `aosp-build` runner profile in
#   .github/workflows/aivoos-ci.yml.
# =============================================================================
set -euo pipefail

say()  { printf '[launch-cuttlefish] %s\n' "$*"; }
fail() { printf '[launch-cuttlefish] FAIL: %s\n' "$*" >&2; exit 1; }

IMAGE_DIR=""
RUN_SMOKE=0
VARIANT=""
DO_STOP=0
while [ $# -gt 0 ]; do
  case "$1" in
    --smoke)   RUN_SMOKE=1 ;;
    --variant) shift; VARIANT="${1:-}" ;;
    --stop)    DO_STOP=1 ;;
    -h|--help) sed -n '2,40p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*)        fail "unknown flag: $1" ;;
    *)         [ -z "$IMAGE_DIR" ] || fail "unexpected extra argument: $1"; IMAGE_DIR="$1" ;;
  esac
  shift
done

BOOT_TIMEOUT_S="${BOOT_TIMEOUT_S:-600}"

find_host_tool() {
  # $1 = tool (cvd | launch_cvd | stop_cvd); echoes an invocable path.
  if [ -n "${CVD_HOST_TOOLS:-}" ] && [ -x "${CVD_HOST_TOOLS}/bin/$1" ]; then
    printf '%s\n' "${CVD_HOST_TOOLS}/bin/$1"; return 0
  fi
  if command -v "$1" >/dev/null 2>&1; then command -v "$1"; return 0; fi
  local d
  for d in "${IMAGE_DIR:+$IMAGE_DIR/../host}" "$HOME/cf"; do
    [ -n "$d" ] && [ -x "$d/bin/$1" ] && { printf '%s\n' "$d/bin/$1"; return 0; }
  done
  return 1
}

if [ "$DO_STOP" = "1" ]; then
  if CVD="$(find_host_tool cvd)"; then
    "$CVD" stop || true
  elif STOP="$(find_host_tool stop_cvd)"; then
    "$STOP" || true
  else
    fail "no cvd/stop_cvd host tool found to stop an instance"
  fi
  say "stopped"
  exit 0
fi

[ -n "$IMAGE_DIR" ] || fail "usage: launch-cuttlefish.sh <image-dir> [--smoke] [--variant user|userdebug]"
[ -d "$IMAGE_DIR" ] || fail "image dir not found: $IMAGE_DIR"
ls "$IMAGE_DIR"/*.img >/dev/null 2>&1 \
  || fail "no *.img in $IMAGE_DIR — point at ANDROID_PRODUCT_OUT or an unpacked build.sh dist dir"

# ---- prerequisites (fail closed with remedies) ------------------------------
[ -e /dev/kvm ] || fail "/dev/kvm missing — Cuttlefish needs KVM. Run on the \
self-hosted aosp-build runner (or any KVM host); ubuntu-latest cannot boot CF."
[ -r /dev/kvm ] && [ -w /dev/kvm ] || fail "/dev/kvm not accessible — add the \
runner user to the kvm group (usermod -aG kvm \$USER) and re-login"
command -v adb >/dev/null 2>&1 || fail "adb not installed on the runner"

LAUNCHER_KIND=""
if CVD="$(find_host_tool cvd)"; then
  LAUNCHER_KIND="cvd"
elif LAUNCH="$(find_host_tool launch_cvd)"; then
  LAUNCHER_KIND="launch_cvd"
else
  fail "no Cuttlefish host tools (cvd or launch_cvd) found. Extract the \
cvd-host_package.tar.gz produced by build.sh next to the images (…/host) or \
set CVD_HOST_TOOLS=/path/to/extracted/package"
fi

# ---- boot -------------------------------------------------------------------
say "booting Cuttlefish from $IMAGE_DIR (launcher: $LAUNCHER_KIND)"
export ANDROID_PRODUCT_OUT="$IMAGE_DIR"
if [ "$LAUNCHER_KIND" = "cvd" ]; then
  "$CVD" start --daemon --system_image_dir "$IMAGE_DIR" \
    --report_anonymous_usage_stats=n \
    || fail "cvd start failed (see launcher logs above)"
else
  "$LAUNCH" --daemon --system_image_dir "$IMAGE_DIR" \
    --report_anonymous_usage_stats=n \
    || fail "launch_cvd failed (see launcher logs above)"
fi

# Default CF instance 1 adb endpoint.
SERIAL="${CUTTLEFISH_ADB_SERIAL:-0.0.0.0:6520}"
say "waiting for adb device $SERIAL (up to ${BOOT_TIMEOUT_S}s)"
adb connect "$SERIAL" >/dev/null 2>&1 || true

deadline=$(( $(date +%s) + BOOT_TIMEOUT_S ))
booted=0
while [ "$(date +%s)" -lt "$deadline" ]; do
  if [ "$(adb -s "$SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; then
    booted=1
    break
  fi
  adb connect "$SERIAL" >/dev/null 2>&1 || true
  sleep 5
done
[ "$booted" = "1" ] || fail "device did not reach sys.boot_completed=1 within ${BOOT_TIMEOUT_S}s"
say "booted: $SERIAL"

# ---- smoke hand-off ---------------------------------------------------------
if [ "$RUN_SMOKE" = "1" ]; then
  SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
  SMOKE="$SCRIPT_DIR/../../os/aivoos/test/smoke.sh"
  [ -x "$SMOKE" ] || fail "smoke test not found/executable: $SMOKE"
  # --variant wins; otherwise an inherited TARGET_VARIANT env passes through.
  effective_variant="${VARIANT:-${TARGET_VARIANT:-}}"
  say "running smoke test (variant=${effective_variant:-unspecified})"
  set +e
  TARGET_VARIANT="$effective_variant" "$SMOKE" "$SERIAL"
  rc=$?
  set -e
  # Pass the honest tier through untouched: 0 ship, 2 bring-up, 1 fail.
  say "smoke exit=$rc"
  exit "$rc"
fi

say "device up — run: os/aivoos/test/smoke.sh $SERIAL"
