#!/system/bin/sh
# AivoOS first-boot provisioning — set the AIVO app as DEVICE OWNER so
# Lesson Lock runs in full Lock Task Mode (no pinning prompt).
#
# Same operation the device lab performs over adb (`dpm set-device-owner`),
# executed by the image itself before anyone reaches the launcher. One-shot:
# persist.aivoos.provisioned records the outcome; a device that already has
# a device owner (QR/MDM-provisioned before first boot, or a re-run) is left
# untouched — this script must never fight another owner.
#
# Contract: docs/devices/aivo-pad-provisioning.md §1/§4b. The component name
# below must equal AIVOOS_ADMIN_COMPONENT (aivoos_common.mk) and
# PAD_ADMIN_COMPONENT (apps/web enrollment service).

ADMIN_COMPONENT="com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver"
MARKER="persist.aivoos.provisioned"

log_i() { log -p i -t aivoos "$1"; }

state="$(getprop "$MARKER")"
if [ -n "$state" ]; then
    log_i "provisioning already settled ($state); nothing to do"
    exit 0
fi

# Respect an existing owner instead of failing loudly forever.
if dumpsys device_policy | grep -q "Device Owner:"; then
    log_i "a device owner already exists; marking settled without changes"
    setprop "$MARKER" preowned
    exit 0
fi

if dpm set-device-owner --user 0 "$ADMIN_COMPONENT"; then
    setprop "$MARKER" 1
    log_i "device owner set: $ADMIN_COMPONENT"
    exit 0
fi

# Do NOT set the marker on failure — the service retries on next boot, and
# the failure is visible in logcat + the fleet console (device never reports
# lock_task capability).
log_i "FAILED to set device owner ($ADMIN_COMPONENT); will retry next boot"
exit 1
