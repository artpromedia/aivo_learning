# AIVO Pad — device-owner provisioning & enrollment contract

This is the FROZEN interface between the app/backend (this repo) and every
provisioning channel: the AivoOS factory image, Android Enterprise QR
provisioning, MDM dedicated-device enrollment, and the device lab. The
AivoOS image team builds against this document; change it here first, in the
same PR as the code change.

## Why device owner matters

Lesson Lock enforces via Android Lock Task Mode
(`apps/mobile/modules/lesson-lock`). The enforcement tier is decided by how
the device was provisioned:

| Provisioning | Lock tier | Behavior |
|---|---|---|
| AIVO app is **device owner** (AivoOS image, QR, MDM) | **Full lock task** | Home/recents/status bar blocked, no user consent prompt. Emergency calls always available (platform guarantee — the app never opts out). |
| Unmanaged install (family phone/tablet) | **Screen pinning** | OS shows a consent prompt and an intentional unpin gesture exists. UI copy must not claim more. |

An app can never grant itself device owner at runtime — the bit is set only
at provisioning time on a factory-fresh device.

## 1. The pinned admin component

```
com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver
```

Exported as `PAD_ADMIN_COMPONENT` from
`apps/web/src/server/services/devices/enrollment.ts`. Every channel below
must name exactly this component. It is declared in the lesson-lock module's
manifest with the `device_admin` meta-data and handles
`PROFILE_PROVISIONING_COMPLETE`; `LessonLockProvisioningActivity` handles the
Android 12+ `GET_PROVISIONING_MODE` / `ADMIN_POLICY_COMPLIANCE` handshake
(fully-managed mode).

## 2. Admin-extras bundle (the enrollment hand-off)

All channels that can carry `PROVISIONING_ADMIN_EXTRAS_BUNDLE` pass:

| Key | Value |
|---|---|
| `aivoEnrollmentCode` | One-time enrollment code minted in /admin/district/devices (`AIVO-XXXX-XXXX`, short-TTL, single-use, stored hashed server-side) |
| `aivoApiBase` | Absolute API origin the device should enroll against (e.g. `https://app.aivolearning.com`) |

The receiver/activity persist the bundle (`ProvisioningStore`); on first
launch the app redeems it (`autoEnroll()` in
`apps/mobile/src/lessonLock/enrollment.ts`) and then clears it. A denied
(dead) code also clears — the device never loops on a spent code; transient
network failures keep it for retry.

## 3. Enrollment redemption endpoint

```
POST /api/devices/enroll            (unauthenticated; 10/min/IP)
  { "code": "AIVO-XXXX-XXXX", "serial": "<hardware serial>", "model": "<model>" }
→ { "status": "success", "data": { "deviceId": "...", "enrollToken": "..." } }
```

- The `enrollToken` is returned **exactly once**; the server stores only its
  sha256. The device keeps it in SecureStore (`aivo.device.id` /
  `aivo.device.enrollToken`) and presents it as `Authorization: Bearer` on
  every device-facing call (`/api/devices/sync`, `/api/devices/lock-sessions`).
- All failures are one generic 403 (`ENROLLMENT_DENIED`) — wrong, expired,
  and already-used codes are indistinguishable to a prober.
- Revocation: `/api/devices/:id/revoke-enrollment` (console: "Revoke
  enrollment…"), and wipe revokes implicitly. Revoked devices fail closed and
  re-enroll only with a new code.

## 4. Provisioning channels

### a. Android Enterprise QR (production, off-the-shelf hardware)

Minted alongside each enrollment code by the district console (`/admin/district/devices` →
"Enroll device"); payload built by `buildProvisioningPayload()`:

```json
{
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME": "com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver",
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION": "$AIVO_PAD_APK_URL",
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM": "$AIVO_PAD_APK_CHECKSUM",
  "android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED": false,
  "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
    "aivoEnrollmentCode": "AIVO-XXXX-XXXX",
    "aivoApiBase": "https://app.aivolearning.com"
  }
}
```

Ops sets `AIVO_PAD_APK_URL` (release APK) and `AIVO_PAD_APK_CHECKSUM`
(url-safe base64 SHA-256 of the APK signing cert) per release channel; until
then the console labels the payload incomplete. Flow: factory-reset → tap
the welcome screen 6× → scan → device owner + auto-enrolled.

### b. AivoOS factory image (the `os/aivoos` integration kit)

Implemented as the **AivoOS integration kit** at `os/aivoos/` in this repo:
product overlay pre-installing the AIVO app as a privileged app, a
first-boot service that sets the §1 component as device owner
(`aivoos-provision.sh`, one-shot, retry-on-next-boot, never fights an
existing owner), `ro.setupwizard.mode=DISABLED`, a pinned reproducible build
environment, a Cuttlefish verification target, and `test/smoke.sh` as the
ship gate. See `os/aivoos/README.md` for the honest status table and the
ODM handoff checklist (BSP merge, enforcing sepolicy, release signing stay
external).

Per-device enrollment staging: the factory line may write

```
/oem/aivoos/enrollment.json
{ "enrollmentCode": "AIVO-XXXX-XXXX", "apiBase": "https://app.aivolearning.com" }
```

`ProvisioningStore` reads this file when no QR extras exist and marks it
consumed after redemption/refusal (the oem partition is read-only), so the
single-use semantics of §2 hold. Codes are per-device, never per-batch.
Lines that can't personalize `/oem` skip this — staff type a code once (§d).

### c. MDM dedicated-device enrollment

Jamf / Workspace ONE dedicated-device (COSU) enrollment naming the §1
component, with §2 as managed configuration / admin extras. Managed iPads
are different: they get Single App Mode profiles pushed from the policy
console (`deployKioskProfile`) — no enrollment code involved.

### d. Device lab / development

```sh
# factory-reset device, skip account setup, install a debug build, then:
adb shell dpm set-device-owner com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver
```

Full lock task is active immediately. Enroll by redeeming a minted code via
`enrollWithCode()` (dev tooling) or POST /api/devices/enroll directly, then
relaunch. The seeded demo fleet (`aivopad-demo-<serial>` tokens) exists only
in non-production seeds for exercising the endpoints without a device.

## 5. Invariants (do not regress)

1. Emergency calls are never blocked — lock task platform default; no code
   opts out.
2. The raw enrollment code and token are never stored server-side (hashes
   only) and never logged.
3. Enrollment codes are single-use and expire; concurrent double-redeem has
   exactly one winner.
4. Revocation (explicit or via wipe) must fail device auth closed on the
   next request.
5. The kiosk exit passcode never syncs to devices; overrides are verified
   server-side only.
