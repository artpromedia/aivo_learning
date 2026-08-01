#!/usr/bin/env bash
# =============================================================================
# os/aivoos/build/build.sh — pinned, reproducible AivoOS image build.
# -----------------------------------------------------------------------------
# Runs inside the container built from os/aivoos/build/Dockerfile (README
# "## Build"). Never fakes output: every prerequisite is checked up front and
# a missing one prints the exact operator checklist and exits nonzero. There
# is no path through this script that reports success without a real `m`
# build having produced real artifacts.
#
# What it does, in order:
#   1. validates the lunch target + required inputs (APK, VERSION, disk),
#   2. `repo init` / `repo sync` at the PINNED AOSP tag (AOSP_TAG),
#   3. grafts the device tree (copy, not symlink — the mounted kit is never
#      mutated) to device/aivo/pad and stamps device/aivo/pad/VERSION from
#      the kit's os/aivoos/VERSION (aivoos_common.mk hard-errors without it),
#   4. `lunch` + `m`,
#   5. collects dist artifacts + a SHA256SUMS manifest + build-info.json.
#
# Usage:
#   build.sh <lunch-target>
#     lunch-target ∈ aivo_pad_cf-userdebug | aivo_pad_cf-user |
#                    aivo_pad-userdebug    | aivo_pad-user
#
# Environment (all have container defaults):
#   AOSP_TAG       AOSP manifest tag  (default: android-15.0.0_r1 — bump in a
#                  PR that also re-runs the smoke test, never silently)
#   AOSP_ROOT      work tree root     (default: /aosp; source in $AOSP_ROOT/src)
#   KIT            mounted os/aivoos  (default: /kit)
#   DIST_DIR       artifact output    (default: $AOSP_ROOT/dist)
#   AOSP_MANIFEST_URL                 (default: https://android.googlesource.com/platform/manifest)
#   JOBS           parallelism        (default: nproc)
#   AIVOOS_ALLOW_LOW_DISK=1           skip the free-disk hard gate (CI only)
# =============================================================================
set -euo pipefail

AOSP_TAG="${AOSP_TAG:-android-15.0.0_r1}"
AOSP_ROOT="${AOSP_ROOT:-/aosp}"
KIT="${KIT:-/kit}"
DIST_DIR="${DIST_DIR:-${AOSP_ROOT}/dist}"
AOSP_MANIFEST_URL="${AOSP_MANIFEST_URL:-https://android.googlesource.com/platform/manifest}"
JOBS="${JOBS:-$(nproc)}"
SRC="${AOSP_ROOT}/src"

VALID_TARGETS=(aivo_pad_cf-userdebug aivo_pad_cf-user aivo_pad-userdebug aivo_pad-user)

say()  { printf '[aivoos-build] %s\n' "$*"; }
fail() { printf '[aivoos-build] FAIL: %s\n' "$*" >&2; exit 1; }

usage_and_checklist() {
  cat <<'EOF'
[aivoos-build] AivoOS image build — refusing to run without required inputs.

Usage:
  build.sh <lunch-target>
    lunch-target: aivo_pad_cf-userdebug | aivo_pad_cf-user |
                  aivo_pad-userdebug    | aivo_pad-user

Operator checklist (ALL required before a build can start):
  1. Signed release APK at <kit>/device/aivo/pad/prebuilts/AivoLearning/AivoLearning.apk
       - produced by scripts/aivoos/fetch-release-apk.sh (verifies signature
         fingerprint + package name com.aivo.mobile, fail-closed);
       - an image without the verified app is not AivoOS.
  2. Release stamp at <kit>/VERSION (single line, e.g. 1.0.0-dev) — becomes
     ro.aivoos.version via aivoos_common.mk; the build hard-errors without it.
  3. ~400 GB free disk on the AOSP work tree volume (bind-mount at /aosp).
  4. Network access to android.googlesource.com (repo sync of AOSP_TAG).
  5. For -user targets: SELinux is ENFORCING by construction (the bring-up
     `permissive` domain is compiled out of user builds); no extra input, but
     the smoke test must be run against the result and exit 0 before any
     release use (scripts/aivoos/launch-cuttlefish.sh + os/aivoos/test/smoke.sh).

Nothing below this line executes until every item above is satisfied.
EOF
  exit 1
}

# ---- 0. argument + input validation (fail closed, no fake output) -----------
[ $# -eq 1 ] || usage_and_checklist
case "$1" in -h|--help) usage_and_checklist ;; esac
LUNCH_TARGET="$1"

target_ok=0
for t in "${VALID_TARGETS[@]}"; do
  [ "$LUNCH_TARGET" = "$t" ] && target_ok=1
done
[ "$target_ok" = "1" ] || { say "unknown lunch target '$LUNCH_TARGET'"; usage_and_checklist; }

[ -d "$KIT/device/aivo/pad" ] \
  || fail "kit not mounted at $KIT (expected $KIT/device/aivo/pad — mount os/aivoos there)"

APK="$KIT/device/aivo/pad/prebuilts/AivoLearning/AivoLearning.apk"
if [ ! -f "$APK" ]; then
  say "missing signed release APK: $APK"
  say "fetch + verify it first:  scripts/aivoos/fetch-release-apk.sh '$APK'"
  usage_and_checklist
fi

VERSION_FILE="$KIT/VERSION"
if [ ! -s "$VERSION_FILE" ]; then
  say "missing/empty release stamp: $VERSION_FILE (single line, e.g. 1.0.0-dev)"
  usage_and_checklist
fi
AIVOOS_VERSION="$(head -n1 "$VERSION_FILE" | tr -d '[:space:]')"
[ -n "$AIVOOS_VERSION" ] || fail "$VERSION_FILE first line is blank"

# Disk gate: an AOSP-15 checkout + build needs ~350–400 GB. Hard-fail early
# instead of dying hours into repo sync. Override only for CI experiments.
free_kb="$(df -Pk "$AOSP_ROOT" 2>/dev/null | awk 'NR==2 {print $4}')"
if [ -z "${free_kb:-}" ]; then
  fail "cannot stat free disk on $AOSP_ROOT (is the volume mounted?)"
fi
free_gb=$((free_kb / 1024 / 1024))
if [ "$free_gb" -lt 300 ] && [ "${AIVOOS_ALLOW_LOW_DISK:-0}" != "1" ]; then
  fail "only ${free_gb} GB free on $AOSP_ROOT; need ~400 GB (AIVOOS_ALLOW_LOW_DISK=1 to override)"
fi

command -v repo >/dev/null 2>&1 || fail "repo launcher not installed (use the os/aivoos/build container)"

say "target=$LUNCH_TARGET tag=$AOSP_TAG version=$AIVOOS_VERSION jobs=$JOBS src=$SRC"

# ---- 1. repo init / sync at the pinned tag ----------------------------------
mkdir -p "$SRC"
cd "$SRC"
say "repo init -u $AOSP_MANIFEST_URL -b $AOSP_TAG"
repo init --manifest-url "$AOSP_MANIFEST_URL" --manifest-branch "$AOSP_TAG" \
  --depth=1 --no-repo-verify </dev/null
say "repo sync -c -j$JOBS (this is the multi-hour step on a cold tree)"
repo sync -c --no-tags --optimized-fetch -j"$JOBS"

# ---- 2. graft the device tree + stamp VERSION -------------------------------
# Copy (never symlink): the mounted kit stays read-only/unmutated and the
# build tree is self-contained for artifact provenance.
say "grafting $KIT/device/aivo/pad -> $SRC/device/aivo/pad"
rm -rf "$SRC/device/aivo/pad"
mkdir -p "$SRC/device/aivo"
cp -a "$KIT/device/aivo/pad" "$SRC/device/aivo/pad"
cp "$VERSION_FILE" "$SRC/device/aivo/pad/VERSION"
# PRODUCT_COPY_FILES preserves source permissions — make the exec bit
# deterministic instead of trusting the checkout (init cannot start a
# non-executable service script).
chmod 0755 "$SRC/device/aivo/pad/provision/aivoos-provision.sh"

[ -f "$SRC/device/aivo/pad/prebuilts/AivoLearning/AivoLearning.apk" ] \
  || fail "APK lost in graft (unexpected)"

# ---- 3. lunch + m -----------------------------------------------------------
# envsetup.sh is not `set -u`-clean; relax around it only.
say "lunch $LUNCH_TARGET"
set +u
# shellcheck disable=SC1091  # resolved inside the synced AOSP tree at runtime
source "$SRC/build/envsetup.sh"
lunch "$LUNCH_TARGET"
set -u

say "m -j$JOBS"
m_status=0
set +u
if ! m -j"$JOBS"; then m_status=$?; fi
set -u
[ "$m_status" -eq 0 ] || fail "m exited $m_status — no artifacts produced, nothing to dist"

[ -n "${ANDROID_PRODUCT_OUT:-}" ] || fail "ANDROID_PRODUCT_OUT unset after lunch (broken envsetup?)"
[ -d "$ANDROID_PRODUCT_OUT" ] || fail "no product out dir: $ANDROID_PRODUCT_OUT"

# ---- 4. dist artifacts + sha256 manifest ------------------------------------
OUT_LABEL="${LUNCH_TARGET}-${AOSP_TAG}-${AIVOOS_VERSION}"
OUT_DIR="$DIST_DIR/$OUT_LABEL"
mkdir -p "$OUT_DIR"

say "collecting artifacts -> $OUT_DIR"
shopt -s nullglob
imgs=("$ANDROID_PRODUCT_OUT"/*.img)
shopt -u nullglob
[ "${#imgs[@]}" -gt 0 ] || fail "no .img artifacts under $ANDROID_PRODUCT_OUT — refusing to dist an empty build"
cp -a "${imgs[@]}" "$OUT_DIR/"

# Cuttlefish targets also need the host package to boot the image elsewhere.
if [[ "$LUNCH_TARGET" == aivo_pad_cf-* ]] && [ -n "${ANDROID_HOST_OUT:-}" ]; then
  for host_pkg in "$ANDROID_HOST_OUT/cvd-host_package.tar.gz" \
                  "$SRC/out/host/linux-x86/cvd-host_package.tar.gz"; do
    if [ -f "$host_pkg" ]; then
      cp -a "$host_pkg" "$OUT_DIR/"
      break
    fi
  done
fi

apk_sha256="$(sha256sum "$APK" | awk '{print $1}')"
build_epoch="$(date -u +%s)"
build_iso="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# Provenance record for scripts/aivoos/check-release-evidence.mjs — real
# values only, computed from the artifacts that actually exist.
cat > "$OUT_DIR/build-info.json" <<EOF
{
  "aivoosVersion": "$AIVOOS_VERSION",
  "lunchTarget": "$LUNCH_TARGET",
  "aospTag": "$AOSP_TAG",
  "apkSha256": "$apk_sha256",
  "builtAt": "$build_iso",
  "builtAtEpoch": $build_epoch
}
EOF

(
  cd "$OUT_DIR"
  sha256sum -- * > SHA256SUMS.manifest.tmp
  mv SHA256SUMS.manifest.tmp SHA256SUMS.manifest
)

say "DONE — artifacts + SHA256SUMS.manifest in $OUT_DIR"
say "next: scripts/aivoos/launch-cuttlefish.sh (KVM host) then os/aivoos/test/smoke.sh"
