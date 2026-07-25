# AivoOS on Cuttlefish — the hardware-free verification target CI builds and
# smoke-tests (test/smoke.sh). Same AivoOS bits as the Pad, on the AOSP
# virtual device, so "boots with AIVO as device owner" is provable before any
# BSP exists.
#
# NOTE: the Cuttlefish base product path is stable across recent AOSP
# releases but is release-owned — if a pinned-tag bump moves it, fix it here
# in the same PR as the AOSP_TAG change (build/build.sh).
$(call inherit-product, device/google/cuttlefish/vsoc_x86_64/phone/aosp_cf.mk)
$(call inherit-product, device/aivo/pad/aivoos_common.mk)

PRODUCT_NAME := aivo_pad_cf
PRODUCT_MODEL := AIVO Pad (Cuttlefish)
PRODUCT_BRAND := AIVO
PRODUCT_MANUFACTURER := AIVO Learning
