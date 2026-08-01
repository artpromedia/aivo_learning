# AivoOS lunch targets.
#  - aivo_pad:    the shipping AIVO Pad (ODM completes BoardConfig + BSP)
#  - aivo_pad_cf: Cuttlefish verification build — same AivoOS product bits,
#                 no vendor BSP required; what CI boots and smoke-tests.
#
# Variants:
#  - *-userdebug: bring-up (adb root, aivoos_provision domain permissive via
#                 userdebug_or_eng — see sepolicy/aivoos_provision.te).
#  - *-user:      production-shaped — SELinux ENFORCING for every domain
#                 (the permissive statement is compiled out), no adb root.
#                 aivo_pad_cf-user is the pre-hardware proof that the image
#                 self-provisions device owner ENFORCING (smoke exit 0).
PRODUCT_MAKEFILES := \
    $(LOCAL_DIR)/aivo_pad.mk \
    $(LOCAL_DIR)/aivo_pad_cf.mk

COMMON_LUNCH_CHOICES := \
    aivo_pad-userdebug \
    aivo_pad-user \
    aivo_pad_cf-userdebug \
    aivo_pad_cf-user
