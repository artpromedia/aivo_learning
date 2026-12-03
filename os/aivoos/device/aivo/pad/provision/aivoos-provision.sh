#!/system/bin/sh
# AivoOS boot provisioning + pre-auth device-agent launch.
#
# Runs on EVERY boot (init.aivoos.rc, on sys.boot_completed). Two phases:
#
#  1. ONE-SHOT device-owner provisioning, guarded by
#     persist.aivoos.provisioned: set the AIVO app as DEVICE OWNER so Lesson
#     Lock runs in full Lock Task Mode (no pinning prompt). Same operation
#     the device lab performs over adb (`dpm set-device-owner`), executed by
#     the image itself before anyone reaches the launcher. A device that
#     already has a device owner (QR/MDM-provisioned before first boot, or a
#     re-run) is left untouched — this script must never fight another
#     owner. On success it also stamps persist.aivoos.enrolled_at (epoch
#     seconds when provisioning SETTLED on-device — the server-side
#     enrollment redemption is the app's own step and is NOT what this
#     timestamp claims).
#
#  2. EVERY BOOT: publish whether the factory line staged
#     /oem/aivoos/enrollment.json (persist.aivoos.enrollment_staged, a [ -f ]
#     presence check ONLY — sepolicy denies this domain read on oem files, so
#     the enrollment code can never appear in this script's hands or logs),
#     then launch the AIVO app main activity into its pre-auth device-agent
#     path. Launch contract (app side is the lesson-lock module's scope):
#       am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER
#                -n com.aivo.mobile/.MainActivity --ez aivoPreAuthDeviceAgent true
#     The boolean extra tells the app it was started headless-at-boot by the
#     image (pre-auth: no user signed in yet) so it can bring up the device
#     agent (enrollment redemption from ProvisioningStore, policy sync)
#     before any human interaction. A launch failure is logged and NON-fatal:
#     the app still starts on first user interaction.
#
# Contract: docs/devices/aivo-pad-provisioning.md §1/§4b. The component name
# below must equal AIVOOS_ADMIN_COMPONENT (aivoos_common.mk) and
# PAD_ADMIN_COMPONENT (apps/web enrollment service).

ADMIN_COMPONENT="com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver"
PKG="com.aivo.mobile"
MAIN_ACTIVITY="$PKG/.MainActivity"
MARKER="persist.aivoos.provisioned"
SETTLED_AT="persist.aivoos.enrolled_at"
STAGED="persist.aivoos.enrollment_staged"
OEM_ENROLLMENT="/oem/aivoos/enrollment.json"

log_i() { log -p i -t aivoos "$1"; }

# ---- phase 2a (every boot): factory staging presence — NEVER content -------
if [ -f "$OEM_ENROLLMENT" ]; then
    setprop "$STAGED" 1
else
    setprop "$STAGED" 0
fi

# ---- phase 1: one-shot device-owner provisioning ----------------------------
state="$(getprop "$MARKER")"
if [ -n "$state" ]; then
    log_i "provisioning already settled ($state)"
else
    # Respect an existing owner instead of failing loudly forever. The dump
    # is read in full, then searched, rather than piped into `grep -q`, which
    # stops reading at the hit and cuts dumpsys off.
    owner_present=0
    case "$(dumpsys device_policy)" in *"Device Owner:"*) owner_present=1 ;; esac
    if [ "$owner_present" = 1 ]; then
        log_i "a device owner already exists; marking settled without changes"
        setprop "$MARKER" preowned
        setprop "$SETTLED_AT" "$(date +%s)"
        state=preowned
    elif dpm set-device-owner --user 0 "$ADMIN_COMPONENT"; then
        setprop "$MARKER" 1
        setprop "$SETTLED_AT" "$(date +%s)"
        log_i "device owner set: $ADMIN_COMPONENT"
        state=1
    else
        # Do NOT set the marker on failure — the service retries on next
        # boot, and the failure is visible in logcat + the fleet console
        # (device never reports lock_task capability). No app launch either:
        # an unprovisioned boot must look unprovisioned, not half-working.
        log_i "FAILED to set device owner ($ADMIN_COMPONENT); will retry next boot"
        exit 1
    fi
fi

# ---- phase 2b (every boot, provisioning settled): pre-auth agent launch -----
if am start --user 0 \
        -a android.intent.action.MAIN -c android.intent.category.LAUNCHER \
        -n "$MAIN_ACTIVITY" \
        --ez aivoPreAuthDeviceAgent true >/dev/null 2>&1; then
    log_i "launched $PKG pre-auth device agent (boot)"
else
    log_i "WARN: could not start $MAIN_ACTIVITY at boot; app will start on user interaction"
fi

exit 0
