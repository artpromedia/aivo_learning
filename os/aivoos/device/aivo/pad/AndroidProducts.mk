# AivoOS lunch targets.
#  - aivo_pad:    the shipping AIVO Pad (ODM completes BoardConfig + BSP)
#  - aivo_pad_cf: Cuttlefish verification build — same AivoOS product bits,
#                 no vendor BSP required; what CI boots and smoke-tests.
PRODUCT_MAKEFILES := \
    $(LOCAL_DIR)/aivo_pad.mk \
    $(LOCAL_DIR)/aivo_pad_cf.mk

COMMON_LUNCH_CHOICES := \
    aivo_pad-userdebug \
    aivo_pad-user \
    aivo_pad_cf-userdebug
