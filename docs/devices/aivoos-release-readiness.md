# AivoOS hardware release readiness — fail-closed acceptance checklist

**Statement of record: AivoOS hardware release readiness is NOT met today,
and the tooling enforces that.** `pnpm aivoos:evidence`
(`scripts/aivoos/check-release-evidence.mjs`) validates
`os/aivoos/release-evidence.json` and exits nonzero listing every missing or
expired item; the ledger ships with every item explicitly absent/false. No
item below can be waived, baselined, or self-attested — each requires a
verifiable `evidenceRef` (CI run URL, dist `SHA256SUMS.manifest`, signed
acceptance record, key-ceremony record) plus a timestamp.

**What is NOT gated by this:** Cuttlefish verification builds
(`aivo_pad_cf-userdebug` / `-user`), the mobile app, and the backend remain
fully buildable and testable regardless — the integration kit
(`os/aivoos/README.md`) and its CI (`.github/workflows/aivoos-ci.yml`) run
on every PR. This document gates only the claim "an AIVO Pad hardware image
is ready to release".

## The evidence ledger

`os/aivoos/release-evidence.json` — schema authoritative in
`scripts/aivoos/check-release-evidence.mjs`. Two classes:

| Item | Class | Passes when |
|---|---|---|
| `builtImageSha256` | rolling (168 h) | sha256 of the shipped image set, from `build.sh`'s `SHA256SUMS.manifest`, with the producing CI run as evidenceRef |
| `apkFingerprint` | rolling (168 h) | signer-cert sha256 of the preloaded APK as verified by `scripts/aivoos/fetch-release-apk.sh` (matches the EAS release keystore) |
| `cuttlefishSmoke` | rolling (168 h) | `os/aivoos/test/smoke.sh` **exit 0** against the `aivo_pad_cf-user` build (`launch-cuttlefish.sh --smoke --variant user`); exit 2 (bring-up) is not evidence |
| `physicalDeviceSmoke` | rolling (168 h) | `smoke.sh` **exit 0** on real AIVO Pad hardware, `TARGET_VARIANT=user`, SELinux Enforcing |
| `odmBspDelivered` | milestone | ODM BSP accepted (checklist below) |
| `avbKeysProvisioned` | milestone | AVB/verified-boot keys provisioned in release infra |
| `hsmSigningConfigured` | milestone | HSM-backed release signing configured in release infra |

Rolling items expire after 168 h (7 days): a release must ride a *current*
build and smoke run, not last month's. `aivoosVersion` in the ledger must
equal `os/aivoos/VERSION` — bumping the version invalidates the ledger until
evidence is re-established for that release.

## Operator / ODM acceptance checklist (what "delivered" means)

### 1. ODM BSP (`odmBspDelivered`)
- Kernel (source or prebuilt + config), vendor blobs, partition layout and a
  completed `BoardConfig.mk` merged under the `aivo_pad` target — replacing
  the `TODO(ODM)` placeholders, keeping every "AivoOS-owned (keep)" line
  (sepolicy wiring, admin component, `provision/` untouched).
- SELinux: bring-up on `-userdebug` (the `aivoos_provision` domain is
  permissive there via `userdebug_or_eng`), denials folded into
  `aivoos_provision.te`; **`aivo_pad-user` boots Enforcing** (the permissive
  statement is compiled out; `scripts/aivoos/check-sepolicy.sh` rejects any
  regression, including `selinux=permissive` on a kernel cmdline).
- `/oem` remains app-readable (AOSP default labeling) where the factory line
  stages `/oem/aivoos/enrollment.json`; personalization per device, never
  per batch.
- Evidence: signed ODM acceptance record referencing the merged tree +
  `smoke.sh` exit 0 on the ODM's hardware sample.

### 2. Kernel + vendor blob maintenance
- Documented monthly ASB rebuild cadence for the kernel + vendor stack for
  the support window (5 years). This is an ops workstream; its absence keeps
  `odmBspDelivered` acceptance incomplete.

### 3. AVB / verified boot keys (`avbKeysProvisioned`)
- Verified-boot signing keys generated and held in release infrastructure —
  **never in this repository** (`BoardConfig.mk` deliberately carries no AVB
  key paths). Evidence: key-ceremony record + the vbmeta signing config
  location (not the keys).

### 4. HSM release signing (`hsmSigningConfigured`)
- Platform/release signing (APEX, platform keys, OTA signing) configured
  against the HSM; dev-key (`testkey`) builds are never releasable.
  Evidence: signing-infra config record + a signed sample artifact digest.

### 5. Physical-device certification (`physicalDeviceSmoke`)
- `os/aivoos/test/smoke.sh` exit 0 on production-candidate hardware, `-user`
  build, Enforcing. Exit 0 (ship tier) is only reachable with
  `INSTRUMENTED=1` and BOTH lock-task probes green: engage reaching `LOCKED`
  (PINNED is never accepted as locked) and the post-`force-stop` release
  probe reading `NONE` — an uninstrumented run caps at bring-up (exit 2).
- Evidence: the structured JSON report (`SMOKE_REPORT=…`, schema
  `aivoos-smoke-report/1` — per-step ledger + tier + identity bindings)
  archived with the run, serial recorded. The human-readable `report:`
  block is a courtesy summary, not the evidence artifact.

### 6. Build + app provenance (`builtImageSha256`, `apkFingerprint`)
- Image built by the pinned container (`os/aivoos/build/Dockerfile`,
  `AOSP_TAG=android-15.0.0_r1`) via `build.sh`, which emits
  `SHA256SUMS.manifest` + `build-info.json`; the APK preload fetched and
  verified fail-closed by `scripts/aivoos/fetch-release-apk.sh`
  (signer-cert fingerprint + package `com.aivo.mobile`).

## Recording evidence

Edit `os/aivoos/release-evidence.json` in a PR: set the item's
value/exitCode, `evidenceRef`, and `timestamp` (ISO-8601). Run
`pnpm aivoos:evidence` — it re-validates everything and writes
`.sweep/findings-aivoos-release-evidence.json`. The gate passing (exit 0) is
the definition of "hardware release readiness met"; until then it exits 3
listing the gaps, and that answer is the honest one.
