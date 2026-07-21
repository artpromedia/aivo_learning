# AivoOS integration kit

Everything that makes an AOSP build "AivoOS" for the AIVO Pad, authored and
reviewed in this repo. It implements the frozen provisioning contract
(`docs/devices/aivo-pad-provisioning.md`): the image pre-installs the AIVO
app as a privileged app, sets it as **device owner on first boot** (so
Lesson Lock runs in full Lock Task Mode with no pinning prompt), disables
the setup wizard for dedicated-device boot, and optionally stages a
per-device enrollment code from the factory line.

The actual image build does NOT run in the app repo's CI — AOSP needs
~300–400 GB of disk and a large builder. This kit gives that builder (and
the ODM) a pinned, reproducible recipe plus a hardware-free verification
target (Cuttlefish) so "AivoOS boots with AIVO as device owner and
auto-enrolls" is a testable claim before any hardware exists.

## Layout

```
os/aivoos/
├── README.md                 ← you are here (incl. ODM handoff checklist)
├── build/
│   ├── Dockerfile            ← reproducible AOSP build environment
│   └── build.sh              ← pin + sync AOSP, graft the device tree, build
├── ci/
│   └── aivoos-image.yml      ← CI template (copy to .github/workflows on the
│                               build runner repo; needs a self-hosted runner)
├── test/
│   └── smoke.sh              ← Cuttlefish boot + device-owner/enrollment smoke
└── device/aivo/pad/          ← the AOSP device tree graft (→ device/aivo/pad)
    ├── AndroidProducts.mk
    ├── aivoos_common.mk      ← shared AivoOS product bits
    ├── aivo_pad.mk           ← hardware target (ODM completes BoardConfig)
    ├── aivo_pad_cf.mk        ← Cuttlefish verification target (no BSP needed)
    ├── BoardConfig.mk        ← hardware board placeholder (TODO(ODM) markers)
    ├── prebuilts/AivoLearning/  ← drop point for the release APK (not in git)
    ├── provision/            ← first-boot device-owner provisioning
    └── sepolicy/             ← policy for the provisioning service
```

## What each piece does

### Pre-installed AIVO app
`prebuilts/AivoLearning/Android.bp` imports `AivoLearning.apk` (the signed
release build out of `apps/mobile` / EAS) as a **privileged, presigned**
product app. The APK is not committed — `build.sh` fails with instructions
if it is missing.

### First-boot device-owner provisioning
`provision/init.aivoos.rc` starts `aivoos-provision.sh` once
`sys.boot_completed=1`. The script is a one-shot (guarded by
`persist.aivoos.provisioned`) that runs:

```
dpm set-device-owner --user 0 com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver
```

— the same operation the device lab performs over adb, done by the image
itself before anyone sees the launcher. Once this succeeds, the app's
existing lesson-lock module gets full Lock Task Mode with zero app changes.
`ro.setupwizard.mode=DISABLED` keeps the out-of-box wizard away from a
dedicated device.

### Factory enrollment staging (optional, per-device)
The factory line may drop a per-device file at:

```
/oem/aivoos/enrollment.json
{ "enrollmentCode": "AIVO-XXXX-XXXX", "apiBase": "https://app.aivolearning.com" }
```

The app's `ProvisioningStore` falls back to this file when no QR-provisioned
extras exist, so a factory-imaged Pad self-enrolls on first launch exactly
like the QR path (single-use semantics preserved: once redeemed or refused,
the app marks the staged code consumed and never re-reads it). Lines that
can't personalize `/oem` simply skip this — deployment staff type a one-time
code once instead.

### Verification without hardware (Cuttlefish)
`aivo_pad_cf` builds the same AivoOS product bits on top of AOSP's
Cuttlefish virtual device — no vendor BSP required. `test/smoke.sh` boots it
and asserts, in order: the AIVO app is preloaded; the setup wizard is
disabled; the device owner is our pinned component (running the first-boot
service where sepolicy is integrated, otherwise falling back to the adb path
and saying so); and lock task engages. This is the CI gate the ODM's BSP
merge must keep green.

## Build

```sh
# one-time: build the container
docker build -t aivoos-build os/aivoos/build

# build the Cuttlefish verification image (~350 GB disk, hours on 32 cores)
docker run --rm -v /big/disk/aosp:/aosp \
  -v "$PWD/os/aivoos:/kit" -v /path/to/AivoLearning.apk:/kit/device/aivo/pad/prebuilts/AivoLearning/AivoLearning.apk \
  aivoos-build /kit/build/build.sh aivo_pad_cf-userdebug
```

`build.sh` pins the AOSP tag (`AOSP_TAG`, default `android-15.0.0_r1` — bump
deliberately, in a PR that also re-runs the smoke test), syncs, symlinks
`device/aivo/pad` into the tree, and runs the build.

## Honest status — what is done vs. what the ODM finishes

| Piece | Status |
|---|---|
| Product/device tree, preloaded privileged AIVO app | ✅ in this kit |
| First-boot device-owner provisioning (script + rc) | ✅ in this kit |
| SELinux policy for the provisioning service | ⚠️ drafted in `sepolicy/`; marked **permissive for bring-up** — MUST be enforcing before ship (checklist item) |
| Factory enrollment staging (`/oem/aivoos/enrollment.json`) | ✅ app-side fallback shipped; line-side personalization is the ODM's |
| Cuttlefish verification target + smoke test | ✅ in this kit (runs on a KVM-capable builder) |
| Hardware BoardConfig / kernel / vendor blobs | ❌ ODM deliverable (`BoardConfig.mk` placeholders) |
| Release signing | ❌ release infra (HSM) — never in this repo |
| 5-year security update pipeline | ❌ ops workstream (image rebuild cadence on ASB tags) |

## ODM handoff checklist

1. Merge your BSP (kernel, vendor, board config) under the `aivo_pad`
   target; do not rename the admin component or touch `provision/`.
2. Wire `sepolicy/` via your BoardConfig (`SYSTEM_EXT_PRIVATE_SEPOLICY_DIRS`),
   remove the `permissive` line, and get the smoke test green **enforcing**.
3. Keep `/oem` app-readable (AOSP default labeling) if the line stages
   enrollment files; personalize per device, never per batch (codes are
   single-use).
4. `test/smoke.sh` green on Cuttlefish AND on first hardware, enforcing,
   before any factory run.
5. Security-update cadence: rebuild on monthly ASB tags; `ro.aivoos.version`
   carries the AivoOS release string surfaced in the admin console.
