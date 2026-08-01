# AivoOS on Cuttlefish — the hardware-free verification target CI builds and
# smoke-tests (test/smoke.sh). Same AivoOS bits as the Pad, on the AOSP
# virtual device, so "boots with AIVO as device owner" is provable before any
# BSP exists.
#
# NOTE: the Cuttlefish base product path is stable across recent AOSP
# releases but is release-owned — if a pinned-tag bump moves it, fix it here
# in the same PR as the AOSP_TAG change (build/build.sh + build/Dockerfile).
#
# Variants (AndroidProducts.mk): aivo_pad_cf-user is the production-shaped
# verification build — SELinux ENFORCING (the userdebug_or_eng-wrapped
# `permissive aivoos_provision` is compiled out), which is what makes
# "self-provisions device owner, enforcing" (smoke exit 0) provable with no
# hardware. aivo_pad_cf-userdebug stays permissive-for-bring-up ONLY.
$(call inherit-product, device/google/cuttlefish/vsoc_x86_64/phone/aosp_cf.mk)
$(call inherit-product, device/aivo/pad/aivoos_common.mk)

PRODUCT_NAME := aivo_pad_cf
PRODUCT_MODEL := AIVO Pad (Cuttlefish)
PRODUCT_BRAND := AIVO
PRODUCT_MANUFACTURER := AIVO Learning
