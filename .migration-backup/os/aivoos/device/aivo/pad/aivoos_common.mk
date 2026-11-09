# AivoOS common product bits — everything that makes a build "AivoOS",
# shared by the hardware target (aivo_pad) and the Cuttlefish verification
# target (aivo_pad_cf). Implements docs/devices/aivo-pad-provisioning.md:
# change the contract there first.

# Release stamp. The single source of truth is os/aivoos/VERSION (one line);
# build/build.sh copies it to device/aivo/pad/VERSION when it grafts this
# tree into the AOSP checkout. Read at inherit time so every product that
# inherits this file is stamped, and HARD-ERROR when absent — an unstamped
# "release" must never build (fail closed, no silent 1.0.0-dev fallback).
AIVOOS_VERSION := $(strip $(shell cat device/aivo/pad/VERSION 2>/dev/null))
ifeq ($(AIVOOS_VERSION),)
$(error device/aivo/pad/VERSION missing or empty — build via os/aivoos/build/build.sh, \
which stamps it from os/aivoos/VERSION; hand-grafted trees must copy that file too)
endif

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
#
# ro.aivoos.version — the on-device release identity. Lands in
# /product/build.prop (PRODUCT_PRODUCT_PROPERTIES is the modern spelling of
# PRODUCT_PROPERTY_OVERRIDES for product-partition props), is labeled
# aivoos_ro_prop (sepolicy/property_contexts) and app-readable
# (get_prop(appdomain, ...) in sepolicy/property.te). CONTRACT for the app
# side (lesson-lock module, other agent's scope): read it with
# android.os.SystemProperties.get("ro.aivoos.version", "") and include it in
# the /api/devices/sync body; empty string ⇒ not an AivoOS device — never
# fabricate a version. Nothing else surfaces it today; test/smoke.sh asserts
# it is present on the image.
PRODUCT_PRODUCT_PROPERTIES += \
    ro.setupwizard.mode=DISABLED \
    ro.aivoos.version=$(AIVOOS_VERSION)

# Sanity: the admin component this image provisions. Kept as a build-time
# constant so a rename anywhere breaks loudly instead of silently shipping a
# non-provisioning image. Must match PAD_ADMIN_COMPONENT in
# apps/web/src/server/services/devices/enrollment.ts.
AIVOOS_ADMIN_COMPONENT := com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver
