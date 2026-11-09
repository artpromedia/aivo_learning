# AIVO Pad board configuration — HARDWARE PLACEHOLDER.
#
# The ODM replaces the TODO(ODM) section with the SoC vendor's board support
# (kernel, partitions, vendor blobs). The AivoOS-owned lines below must
# survive that merge; the Cuttlefish target (aivo_pad_cf) uses Cuttlefish's
# own BoardConfig and is unaffected by this file.

# ---- AivoOS-owned (keep) ---------------------------------------------------
# SELinux policy for the first-boot provisioning service. This single line
# wires EVERYTHING in sepolicy/: the .te domain + property type files, AND
# file_contexts AND property_contexts — the sepolicy build collects
# same-named context files from SYSTEM_EXT_PRIVATE_SEPOLICY_DIRS
# automatically (system/sepolicy/contexts/Android.bp,
# `:property_contexts_files{.system_ext_private}`), so persist.aivoos.* /
# ro.aivoos.* labeling needs no extra BoardConfig hook.
#
# Enforcement: -user builds are ENFORCING (the bring-up `permissive`
# statement in aivoos_provision.te is userdebug_or_eng-wrapped and compiled
# out of user policy; androidboot.selinux is left at its default, enforcing —
# nothing in this tree may ever add selinux=permissive to a kernel cmdline).
# scripts/aivoos/check-sepolicy.sh is the CI gate for both invariants.
SYSTEM_EXT_PRIVATE_SEPOLICY_DIRS += device/aivo/pad/sepolicy

# ---- TODO(ODM): board support ---------------------------------------------
# TARGET_BOARD_PLATFORM :=            # SoC platform (octa-core Cortex-A78 part)
# TARGET_ARCH := arm64
# TARGET_CPU_ABI := arm64-v8a
# BOARD_KERNEL_CMDLINE / kernel prebuilt or source config
# Partition layout, AVB/verified-boot keys (release infra, never this repo)
