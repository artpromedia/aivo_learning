# AIVO Pad board configuration — HARDWARE PLACEHOLDER.
#
# The ODM replaces the TODO(ODM) section with the SoC vendor's board support
# (kernel, partitions, vendor blobs). The AivoOS-owned lines below must
# survive that merge; the Cuttlefish target (aivo_pad_cf) uses Cuttlefish's
# own BoardConfig and is unaffected by this file.

# ---- AivoOS-owned (keep) ---------------------------------------------------
# SELinux policy for the first-boot provisioning service. The drafted policy
# is bring-up permissive (sepolicy/aivoos_provision.te); the ODM removes the
# `permissive` line and ships enforcing — smoke test must stay green.
SYSTEM_EXT_PRIVATE_SEPOLICY_DIRS += device/aivo/pad/sepolicy

# ---- TODO(ODM): board support ---------------------------------------------
# TARGET_BOARD_PLATFORM :=            # SoC platform (octa-core Cortex-A78 part)
# TARGET_ARCH := arm64
# TARGET_CPU_ABI := arm64-v8a
# BOARD_KERNEL_CMDLINE / kernel prebuilt or source config
# Partition layout, AVB/verified-boot keys (release infra, never this repo)
