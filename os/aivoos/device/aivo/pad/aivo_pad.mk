# AIVO Pad — the shipping hardware target.
#
# Inherits a generic arm64 base until the ODM merges the real BSP; the ODM
# replaces the inherit line below with their SoC vendor's device base (kernel,
# vendor blobs, partitions) and completes BoardConfig.mk. Everything AivoOS-
# specific stays in aivoos_common.mk — do NOT fork it per board.
$(call inherit-product, $(SRC_TARGET_DIR)/product/core_64_bit.mk)
$(call inherit-product, $(SRC_TARGET_DIR)/product/aosp_base_telephony.mk)
$(call inherit-product, device/aivo/pad/aivoos_common.mk)

PRODUCT_NAME := aivo_pad
PRODUCT_DEVICE := pad
PRODUCT_BRAND := AIVO
PRODUCT_MODEL := AIVO Pad
PRODUCT_MANUFACTURER := AIVO Learning

PRODUCT_CHARACTERISTICS := tablet
