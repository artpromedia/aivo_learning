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
├── VERSION                   ← single-line release stamp → ro.aivoos.version
├── release-evidence.json     ← fail-closed hardware-release ledger
│                               (pnpm aivoos:evidence; starts all-absent)
├── build/
│   ├── Dockerfile            ← reproducible AOSP build env (pins AOSP_TAG)
│   └── build.sh              ← pin + sync AOSP, graft the device tree, build,
│                               dist artifacts + SHA256SUMS manifest
├── ci/
│   └── aivoos-image.yml      ← build-runner CI template; the always-on
│                               validation CI is .github/workflows/aivoos-ci.yml
├── test/
│   └── smoke.sh              ← boot + owner + version + selinux (+ lock-task
│                               when INSTRUMENTED=1) smoke, tiered exit 0/2
└── device/aivo/pad/          ← the AOSP device tree graft (→ device/aivo/pad)
    ├── AndroidProducts.mk    ← lunch combos incl. production-shaped -user
    ├── aivoos_common.mk      ← shared AivoOS product bits
    ├── aivo_pad.mk           ← hardware target (ODM completes BoardConfig)
    ├── aivo_pad_cf.mk        ← Cuttlefish verification target (no BSP needed)
    ├── BoardConfig.mk        ← hardware board placeholder (TODO(ODM) markers)
    ├── prebuilts/AivoLearning/  ← drop point for the release APK (not in git)
    ├── provision/            ← boot provisioning + pre-auth agent launch
    └── sepolicy/             ← domain + property policy (enforcing on -user)
```

Companion scripts (repo side, linted by aivoos-ci):

```
scripts/aivoos/
├── fetch-release-apk.sh          ← fetch + VERIFY the signed APK (fail-closed)
├── launch-cuttlefish.sh          ← boot the built image on a KVM runner + smoke
├── check-sepolicy.sh             ← CI gate: no permissive reaches a -user build
└── check-release-evidence.mjs    ← pnpm aivoos:evidence (fail-closed readiness)
```

## What each piece does

### Pre-installed AIVO app
`prebuilts/AivoLearning/Android.bp` imports `AivoLearning.apk` (the signed
release build out of `apps/mobile` / EAS) as a **privileged, presigned**
product app. The APK is not committed — `build.sh` fails with instructions
if it is missing.

### First-boot device-owner provisioning + pre-auth device agent
`provision/init.aivoos.rc` starts `aivoos-provision.sh` on every boot once
`sys.boot_completed=1`. The device-owner step is a one-shot (guarded by
`persist.aivoos.provisioned`) that runs:

```
dpm set-device-owner --user 0 com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver
```

— the same operation the device lab performs over adb, done by the image
itself before anyone sees the launcher. Once this succeeds, the app's
existing lesson-lock module gets full Lock Task Mode with zero app changes.
`ro.setupwizard.mode=DISABLED` keeps the out-of-box wizard away from a
dedicated device.

On success the script stamps `persist.aivoos.enrolled_at` (epoch seconds
when provisioning **settled on-device** — the server-side enrollment
redemption is the app's own step and this timestamp does not claim it), and
on every provisioned boot it publishes
`persist.aivoos.enrollment_staged` (presence of the factory staging file —
sepolicy grants the provisioning domain `getattr` only, so the enrollment
code is unreadable by, and never logged from, that domain) and launches the
app into its **pre-auth device-agent** path:

```
am start --user 0 -a android.intent.action.MAIN -c android.intent.category.LAUNCHER \
  -n com.aivo.mobile/.MainActivity --ez aivoPreAuthDeviceAgent true
```

The `aivoPreAuthDeviceAgent` boolean extra is the contract with the app side
(lesson-lock module scope): started headless-at-boot, no user signed in —
bring up the device agent (staged-enrollment redemption, policy sync) before
any human interaction.

### SELinux: enforcing on -user, permissive only for bring-up
`sepolicy/` carries the full policy: the `aivoos_provision` domain with a
documented per-rule enforcing baseline (`aivoos_provision.te`), property
types (`property.te`) and `property_contexts` labeling `persist.aivoos.*` /
`ro.aivoos.*` (without which `setprop` is denied under enforcing — i.e. this
is what makes provisioning genuinely work on a production build). The
bring-up `permissive aivoos_provision;` is `userdebug_or_eng`-wrapped:
**compiled out of every `-user` build**, which therefore boots fully
enforcing with the default kernel cmdline (`androidboot.selinux` untouched).
`scripts/aivoos/check-sepolicy.sh` (CI) fails any change that lets
permissive reach a `-user` target.

### Version stamping (`ro.aivoos.version`)
`os/aivoos/VERSION` (single line) is the release stamp. `build.sh` copies it
to `device/aivo/pad/VERSION` at graft time and `aivoos_common.mk` reads it at
inherit time into `PRODUCT_PRODUCT_PROPERTIES` → `ro.aivoos.version` in
`/product/build.prop`; the build **hard-errors** if the file is missing (an
unstamped release cannot build). App-side contract (lesson-lock module,
implemented separately): read it with
`android.os.SystemProperties.get("ro.aivoos.version", "")` — app-readable via
`get_prop(appdomain, aivoos_ro_prop)` — and report it on
`/api/devices/sync`; empty string means "not an AivoOS device", never
fabricate a version.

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
Cuttlefish virtual device — no vendor BSP required, in `-userdebug`
(bring-up) and `-user` (production-shaped, enforcing) variants.
`scripts/aivoos/launch-cuttlefish.sh` boots the built image on a KVM runner;
`test/smoke.sh` then asserts, in order: the AIVO app is preloaded (+
version); the setup wizard is disabled; `ro.aivoos.version` is stamped; the
device owner is our pinned component **set by the image's own first-boot
service** (falling back to the adb path and saying so — exit 2, bring-up
tier); SELinux is Enforcing (hard-fail if a `-user` build is not); and, with
`INSTRUMENTED=1`, that lock task actually reaches `LOCKED` (PINNED is
reported as pinned and never presented as locked). Exit 0 is the ship gate
the ODM's BSP merge must keep green; exit 2 is bring-up and says so.

## Build

```sh
# one-time: build the container (pins AOSP_TAG + the repo launcher by sha256)
docker build -t aivoos-build os/aivoos/build

# fetch + VERIFY the signed release APK (fail-closed; needs
# AIVO_PAD_APK_URL/APK_FILE + AIVO_PAD_APK_CERT_SHA256):
scripts/aivoos/fetch-release-apk.sh \
  os/aivoos/device/aivo/pad/prebuilts/AivoLearning/AivoLearning.apk

# build the Cuttlefish verification image (~350–400 GB disk, hours on 32 cores)
docker run --rm -v /big/disk/aosp:/aosp \
  -v "$PWD/os/aivoos:/kit:ro" \
  aivoos-build /kit/build/build.sh aivo_pad_cf-user

# boot it + run the smoke test (KVM host)
scripts/aivoos/launch-cuttlefish.sh \
  /big/disk/aosp/dist/aivo_pad_cf-user-android-15.0.0_r1-$(cat os/aivoos/VERSION) \
  --smoke --variant user
```

`build.sh` pins the AOSP tag (`AOSP_TAG`, default `android-15.0.0_r1`, ARG
in `build/Dockerfile` — bump deliberately, in a PR that also re-runs the
smoke test), syncs, **copies** `device/aivo/pad` into the tree (the mounted
kit is never mutated), stamps `VERSION`, runs the build, and writes dist
artifacts with a `SHA256SUMS.manifest` + `build-info.json` provenance
record. It refuses to run — printing the exact operator checklist instead —
when the verified APK, the VERSION stamp, disk space, or the lunch target
are missing. There is no code path that fakes success.

## CI

`.github/workflows/aivoos-ci.yml` runs on every PR touching
`os/aivoos/**` / `scripts/aivoos/**`: shellcheck + `bash -n` on all kit
scripts, the `check-sepolicy.sh` gate, hadolint on `build/Dockerfile`, the
fail-closed release-evidence status, and a **source** SBOM over `os/aivoos`
(Syft + Cosign keyless, per `sbom-sign.yml`; an **image** SBOM requires a
real build and is deliberately not claimed). The full AOSP build + Cuttlefish
smoke is `workflow_dispatch` on the self-hosted `aosp-build` label — AOSP
needs ~350–400 GB disk and KVM that GitHub-hosted runners don't have.
`os/aivoos/ci/aivoos-image.yml` remains the copyable template for a
dedicated build-runner repo.

## Release readiness (fail-closed)

`pnpm aivoos:evidence` validates `os/aivoos/release-evidence.json` — image
sha256, APK fingerprint, Cuttlefish + physical-device smoke (exit 0, fresh
within 168 h), ODM BSP, AVB keys, HSM signing, each with a verifiable
evidence ref. It exits nonzero listing every gap; the ledger ships with
every item explicitly absent, so **hardware release readiness fails closed
today** — see `docs/devices/aivoos-release-readiness.md` for the acceptance
checklist. Cuttlefish/app/backend work is not gated by it.

## Honest status — what is done vs. what the ODM finishes

| Piece | Status |
|---|---|
| Product/device tree, preloaded privileged AIVO app | ✅ in this kit |
| Boot provisioning (device owner one-shot + pre-auth agent launch) | ✅ in this kit |
| SELinux policy (domain + property labeling) | ✅ enforcing baseline in `sepolicy/`; **`-user` builds compile permissive OUT** (`userdebug_or_eng`); userdebug keeps it for bring-up denial collection ONLY; CI-gated by `scripts/aivoos/check-sepolicy.sh`. Final tightening is validated on first hardware (smoke enforcing, exit 0) |
| Version stamping (`os/aivoos/VERSION` → `ro.aivoos.version`) | ✅ in this kit; app/server surfacing is the mobile/web teams' contract (see above) |
| Factory enrollment staging (`/oem/aivoos/enrollment.json`) | ✅ app-side fallback shipped; line-side personalization is the ODM's |
| Cuttlefish verification target (+`-user` variant) + smoke test | ✅ in this kit (runs on a KVM-capable builder) |
| Build container + pinned build script + dist manifest | ✅ in this kit (`build/`) |
| Repo CI (lint, sepolicy gate, evidence, source SBOM) | ✅ `.github/workflows/aivoos-ci.yml` |
| Image SBOM | ❌ requires a real image build (aosp-build job artifacts) — not claimed |
| Hardware BoardConfig / kernel / vendor blobs | ❌ ODM deliverable (`BoardConfig.mk` placeholders; gated in `release-evidence.json`) |
| AVB / verified boot keys | ❌ release infra — never in this repo (gated in `release-evidence.json`) |
| Release signing (HSM) | ❌ release infra — never in this repo (gated in `release-evidence.json`) |
| 5-year security update pipeline | ❌ ops workstream (image rebuild cadence on ASB tags) |

## ODM handoff checklist

(The fail-closed acceptance version of this list, with evidence
requirements, is `docs/devices/aivoos-release-readiness.md`.)

1. Merge your BSP (kernel, vendor, board config) under the `aivo_pad`
   target; do not rename the admin component or touch `provision/`.
2. Keep the `sepolicy/` wiring (`SYSTEM_EXT_PRIVATE_SEPOLICY_DIRS` is
   already in `BoardConfig.mk`). Bring up on `-userdebug` (domain is
   permissive there), collect denials with audit2allow, extend
   `aivoos_provision.te` — then prove `-user` (enforcing by construction)
   green: `smoke.sh` exit 0 with `TARGET_VARIANT=user`. Never add
   `selinux=permissive` anywhere (CI rejects it).
3. Keep `/oem` app-readable (AOSP default labeling) if the line stages
   enrollment files; personalize per device, never per batch (codes are
   single-use).
4. `test/smoke.sh` green on Cuttlefish AND on first hardware, enforcing,
   before any factory run — record both runs in
   `os/aivoos/release-evidence.json` (exit 0 only; bring-up exit 2 is not
   evidence).
5. Security-update cadence: rebuild on monthly ASB tags; bump
   `os/aivoos/VERSION` per release — it becomes `ro.aivoos.version`, which
   the app reports to the fleet console once the mobile-side sync change
   lands (contract in "Version stamping" above).
