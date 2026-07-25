# AivoOS common product bits — everything that makes a build "AivoOS",
# shared by the hardware target (aivo_pad) and the Cuttlefish verification
# target (aivo_pad_cf). Implements docs/devices/aivo-pad-provisioning.md:
# change the contract there first.

AIVOOS_VERSION := 1.0.0-dev

# The AIVO app, pre-installed as a privileged product app (presigned release
# APK dropped into prebuilts/AivoLearning/ by the build pipeline).
PRODUCT_PACKAGES += \
    AivoLearning

# First-boot device-owner provisioning: sets
#   com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver
# as device owner so Lesson Lock runs in full Lock Task Mode. One-shot,
# guarded by persist.aivoos.provisioned (see provision/aivoos-provision.sh).
PRODUCT_COPY_FILES += \
    device/aivo/pad/provision/aivoos-provision.sh:$(TARGET_COPY_OUT_PRODUCT)/bin/aivoos-provision.sh \
    device/aivo/pad/provision/init.aivoos.rc:$(TARGET_COPY_OUT_PRODUCT)/etc/init/init.aivoos.rc

# Dedicated device: no out-of-box setup wizard; boot straight to AIVO.
# ro.aivoos.version is surfaced to the fleet console via device heartbeat.
PRODUCT_PRODUCT_PROPERTIES += \
    ro.setupwizard.mode=DISABLED \
    ro.aivoos.version=$(AIVOOS_VERSION)

# Sanity: the admin component this image provisions. Kept as a build-time
# constant so a rename anywhere breaks loudly instead of silently shipping a
# non-provisioning image. Must match PAD_ADMIN_COMPONENT in
# apps/web/src/server/services/devices/enrollment.ts.
AIVOOS_ADMIN_COMPONENT := com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver
