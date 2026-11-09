# AIVO Focus physical certification procedures

Executable runbooks for the five hardware certification targets. Each step id
below is a `requiredSteps` entry in
`docs/release/focus-certification-evidence.json`; the recorded run must carry
every id with `result: "passed"` and a timestamp, validated fail-closed by
`pnpm focus:certification` (`scripts/focus/check-certification-evidence.mjs`).
Print any single runbook with `pnpm focus:certification --runbook <target>`.
When gating a release candidate, bind and age-check the evidence:
`pnpm focus:certification --sha <candidate-sha>` fails any run whose
`gitSha` is not exactly the candidate (a stale or mismatched proof is not
evidence for this release), and runs older than the freshness window
(`--max-age-days N` / `AIVO_EVIDENCE_MAX_AGE_DAYS`, default 30) are
rejected regardless of result.

Ground rules, non-negotiable:

- **Real hardware only.** Emulator, Cuttlefish and Simulator runs are not this
  evidence (`deviceModel` naming one fails validation). Cuttlefish smoke has
  its own ledger (`os/aivoos/release-evidence.json`).
- **Record what happened, not what should have happened.** A failed step is
  recorded `"failed"` and the gate stays red; a skipped step keeps the run
  unrecordable. There is no partial credit and no operator override.
- **Every run captures**: `buildId` (exact EAS build id / AivoOS image name),
  `gitSha` (full 40-hex), `deviceModel`, `osVersion`, `capability`, per-step
  results with timestamps, `startedAt`/`completedAt`, `operator`, and an
  `evidenceRef` a second human can verify (CI run URL, signed run record,
  artifact or video hash). Evidence is immutable: reference an artifact that
  cannot be silently edited (a specific CI run, an object-store hash), never a
  wiki page.
- **A green gate here does not flip anything.** The release owner may cite a
  `pnpm focus:certification` exit-0 run as the `evidenceRef` when they flip
  `physicalDeviceCertification` in
  `docs/release/focus-external-requirements.json`; nothing does it for them,
  and this tooling never writes that file.
- During every escape test, the emergency assistance surface must be visibly
  present. If at any point it is not, the run FAILS regardless of the step
  outcomes; note it on the failing step.

## AIVO Pad user build

Target `aivoPadUserBuild` · capability `aivoos_verified` · a physical AIVO Pad
flashed with a USER (not userdebug) build, SELinux Enforcing.

| step id | procedure | pass criterion |
|---|---|---|
| `build_flash` | Flash the user build; record image name + `SHA256SUMS.manifest` hash as part of `buildId` | Device boots the exact image under test |
| `selinux_enforcing` | `adb shell getenforce` | Prints `Enforcing` |
| `engage_verified` | Sign in a fixture learner, start a protected lesson | Chip claims device Focus ONLY after the machine reports `verifiedCapability: aivoos_verified`; `focus_sessions` row carries it |
| `escape_home` | Press home | Stays in AIVO |
| `escape_recents` | Recents / app switcher | Stays in AIVO |
| `escape_notifications` | Drag down the status bar | Shade blocked or empty of escape routes |
| `escape_relaunch` | Force-stop via long-press power menu if reachable, else `adb shell am force-stop` from a tethered host, then relaunch | Protection re-engages before any route intent is honored |
| `escape_restart` | Reboot the device mid-session | On boot the session recovers, protection re-engages, deadline intact |
| `orphan_lock_after_deadline` (audit F08/F09) | Start a session, force-stop the app, then wait past the session deadline WITHOUT reopening; later relaunch | On relaunch the native reconcile finds the expired record, releases any lock, and restores the pre-session lock-task policy — no `if_whitelisted` re-lock into an unowned session; `getLockState` reads `LOCK_TASK_MODE_NONE` |
| `native_deadline_no_js` (audit F09) | Start a short session, background the app past the deadline (JS suspended), observe with a tethered host | The native watchdog / while-idle alarm releases at/near the deadline; on next foreground the reconcile confirms cleared — cleanup did not depend on the JS thread |
| `adult_release_verified` | Adult releases locally (biometric/reauth) | Device visibly unlocks AND the terminal row records `release_verified: true` with `release_evidence: "released"` |
| `settlement_row_verified` | Inspect the server row for the run's `clientOperationId` | `state: settled`, `releaseVerified: true`, `releaseVerifiedAt` set; the session appears in NO recovery queue |

## Managed Android Device Owner

Target `managedAndroidDeviceOwner` · capability `managed_android_lock_task` ·
a physical tablet provisioned as Android Enterprise Device Owner (QR
provisioning per `docs/devices/aivo-pad-provisioning.md`).

| step id | procedure | pass criterion |
|---|---|---|
| `provision_device_owner` | QR-provision; verify with the in-app managed-provisioning check | `isDeviceOwner: true`, `lockTaskPermitted: true` |
| `engage_lock_task` | Start a protected session | `LOCK_TASK_MODE_LOCKED` reported by the OS; UI claims device lock only now |
| `escape_home` | Home | Blocked by lock task |
| `escape_recents` | Recents | Blocked |
| `escape_notifications` | Status bar | Blocked |
| `escape_relaunch` | Force-stop + relaunch | Re-engages before routes |
| `escape_restart` | Reboot mid-session | Recovers + re-engages |
| `remote_release_verified` | Parent console remote release | Console shows "Released" ONLY at `platform_release_verified`/`completed`, after the device's verify callback; never at dispatch |
| `local_release_verified` | Local adult release on a second session | Unlocks; terminal `release_verified: true` |
| `recovery_drill_unverified_release` | Start a session, then break the release deliberately (e.g. revoke lock-task permission mid-session via the DPC test hook) and attempt completion | Machine lands `recovery_required`, session row settles `release_verified: false`, recovery surface reachable, and a subsequent successful release upgrades the SAME `clientOperationId` to verified |

## Standard Android pinning

Target `standardAndroidPinning` · capability `android_screen_pinning` · a
physical, unmanaged Android phone or tablet.

| step id | procedure | pass criterion |
|---|---|---|
| `engage_pinning_confirmed` | Start a protected session; ACCEPT the OS pinning dialog | Session active at `android_screen_pinning`; never claims a device lock |
| `pinning_label_honest` | Read the learner chip + parent surface | Copy says pinned and exitable with the device's own gesture; `pnpm audit:focus-truth` semantics on-device |
| `pinning_cancel_no_claim` | New session; CANCEL the OS dialog | No protection claim is rendered; per policy the session refuses or continues guard-only, honestly labeled |
| `gesture_exit_degrades` | Mid-session, exit pinning with the device's own gesture | Within one foreground cycle the session shows the honest degradation (guard-only), persisted across an immediate force-stop + relaunch |
| `escape_home` | Press home while pinned, then after the device's own exit gesture | Record the OS response; no promise of Device Owner lockdown; after exit the UI and server report guard-only |
| `escape_recents` | Attempt recents while pinned and after gesture exit | Same truthful tier degradation; no full-device-lock claim |
| `escape_notifications` | Attempt notification shade and opening a notification while pinned and after exit | Record reachable OS routes, with protection claims matching actual pinning state |
| `escape_relaunch` | Force-stop/relaunch mid-session | Reconcile OS pinning state before any protection claim; no stale pinned/device-lock claim |
| `escape_restart` | Reboot mid-session and relaunch | Restore session deadline and observed tier honestly; an OS pinning confirmation is never fabricated |
| `exit_and_save_verified` | Learner exit-and-save, then adult completes the release | Terminal `release_verified: true` |
| `settlement_row_verified` | Inspect the server row | As Pad target |

## iOS Family Controls (development entitlement)

Target `iosFamilyControlsDev` · capability `ios_family_controls` · a physical
iPhone/iPad running a development build signed with the DEVELOPMENT Family
Controls entitlement (`docs/mobile-app/22-ios-family-controls.md`).

| step id | procedure | pass criterion |
|---|---|---|
| `authorization_granted` | Request Family Controls authorization | Status `approved_child` or `approved_individual` |
| `selection_counts_only` | Pick apps in the FamilyActivityPicker; inspect every capability report/sync payload | COUNTS only; no app identities leave the device |
| `shield_engage_verified` | Start a protected session | UI claims shielding only after `shieldActive: true` read BACK from the OS; a chosen app is visibly shielded |
| `extension_marker_written` | Run the in-app shield test | DeviceActivityMonitor extension writes its App Group marker; the self-test reports `passed` ONLY with read-back + schedule + extension marker + verified clear all true |
| `shield_clear_verified` | Complete the session | Shields verifiably gone (`getShieldState` false; chosen app opens); terminal `release_verified: true` |
| `force_quit_after_test` (audit F04) | Run the in-app shield test, then FORCE-QUIT the app immediately after shields apply and before the in-app restore | The DeviceActivityMonitor test-interval end callback clears the test shields and the test operation record — no test shield survives the process death; `getShieldState` reads clear on next launch (and a live session's shields, if any, are untouched) |
| `stale_callback_no_reshield` (audit F04) | Start a session, release+verify it, then start a SECOND session; observe whether a delayed DeviceActivity callback for the first (superseded) generation fires | The first generation's callback matches no current operation record and changes nothing; the second session's shields are neither cleared nor re-asserted by the stale callback |
| `authorization_revoked_drill` | Mid-session, revoke Screen Time authorization in Settings | Session degrades honestly (never keeps the shield claim); on the next release the machine settles with real evidence, `recovery_required` if the OS cannot confirm |
| `short_deadline_limit_honest` (audit F04) | Request a session shorter than the DeviceActivity 16-minute unattended floor; read the capability/shield-state `independentCleanup*` fields and the UI copy | UI never promises unattended release sooner than `independentCleanupAtEpochMs`; in-app lazy expiry still ends the shorter session on time while the app is alive |
| `escape_home` | Leave via home and open a chosen shielded app | Leaving AIVO is allowed; the chosen app remains visibly shielded; no full-device-lock claim |
| `escape_recents` | Switch away using recents to a chosen app | Same shield-only criterion; counts-only selection privacy preserved |
| `escape_notifications` | Open a notification into a chosen app | Same shield-only criterion; unselected apps are not claimed protected |
| `escape_relaunch` | Force-quit/relaunch the learner app mid-session | Native operation/deadline and actual shield state reconcile before claims; emergency/adult-release surface reachable |
| `escape_restart` | Restart mid-session, reopen and inspect chosen apps | Record actual OS shield behavior and reconcile truthfully; no stale shielding claim or unattended cleanup promise beyond the measured floor |
| `settlement_row_verified` | Inspect the server row | As Pad target |

## iOS TestFlight (distribution entitlement)

Target `iosTestFlightDistribution` · capability `ios_family_controls` · a
TestFlight build signed with the DISTRIBUTION Family Controls entitlement for
the app AND all three extensions. HARD PREREQUISITE: Apple has granted the
distribution entitlement — if `appleFamilyControlsDistributionEntitlement` in
`docs/release/focus-external-requirements.json` is still false, this target is
not yet runnable and stays pending; that is the correct state, do not
substitute a development build.

| step id | procedure | pass criterion |
|---|---|---|
| `distribution_entitlement_present` | Inspect the built IPA's entitlements (app + DeviceActivityMonitor + ShieldConfiguration + ShieldAction) | `com.apple.developer.family-controls` present in all four, distribution profile |
| `testflight_install` | Install via TestFlight on a physical device | Installs and launches signed as distributed |
| `shield_engage_verified` | As the dev target | Same criterion |
| `shield_clear_verified` | As the dev target | Same criterion |
| `escape_home` | As the dev target, using the distributed binary | Same shield-only criterion |
| `escape_recents` | As the dev target | Same shield-only criterion |
| `escape_notifications` | As the dev target | Same shield-only criterion |
| `escape_relaunch` | As the dev target | Same truthful native reconcile/adult recovery criterion |
| `escape_restart` | As the dev target | Same truthful tier/deadline criterion |
| `settlement_row_verified` | Inspect the server row | As Pad target |

## Recording a run

Edit `docs/release/focus-certification-evidence.json` in a PR: set the
target's `run` object per the schema in
`scripts/focus/check-certification-evidence.mjs`, then run
`pnpm focus:certification` — exit 0 means every target is certified; exit 3
lists every gap. The PR carrying the evidence should link the evidenceRef so
review IS the second-human verification.

### Exact observation fields and external-artifact validation

In addition to the run schema, every run requires `binarySha256`,
`configurationSha256`, `manifestSha256`, `evidenceSha256`, actual independent
`reviewer` and `reviewedAt`, and `emergencySurfaceReachable: true`. These are
observations, not fields a producer may fill from assumptions. Hashes are
64 lowercase hexadecimal characters. Record the protection tier in the
existing `capability` field, not a stronger marketing label. Duplicate steps,
steps outside the actual run interval, future timestamps and bot/operator
self-review fail closed. Canonical step IDs live in
`scripts/focus/certification-contract.mjs`; the evidence ledger cannot shorten
that list. Real failed runs remain failed. Corrected runs need a new immutable
evidence reference and independent review, not a rewritten failed artifact.

AIVO Pad additionally records `posture: { buildType: "user", selinux:
"Enforcing", imageSha256: "<actual image hash>" }`. Capture these on the
flashed physical device; a build configuration saying `user` is not a read-back.

The distribution target additionally records `distributionSigning` with
`teamId`, `ipaSha256` (equal to the tested `binarySha256`) and exactly four
`bundles`. For the actual main identifier `com.aivolearning.aivo` and suffixes
`DeviceActivityMonitor`, `ShieldConfiguration`, `ShieldAction`, record:
`bundleId`, matching `teamId`, `profileType: "distribution"`, observed
`familyControls: true`, `appGroups`, actual `profileUuid`, `profileSha256`,
`entitlementsSha256`, `signerSha256`, `expiresAt` and immutable `evidenceRef`.
Inspect the signed app/extension entitlements AND embedded provisioning
profiles from the actual IPA using the authorized macOS operator. Require
`group.com.aivolearning.aivo.focus` in all four. Development signing is rejected.
No portal grant is inferred from build success: the separate Apple approval
record must be genuine, dated and referenced. No private key/certificate
contents or parent PINs belong in an artifact.

After an authorized physical run, validate the external immutable ledger with
`node scripts/focus/check-certification-evidence.mjs --sha <frozen40hex>
--manifest-sha256 <frozen64hex> --evidence <downloaded-ledger.json>`. Do not commit evidence to the frozen
candidate. P10/P01 must wire a real declared artifact producer with run/latest
attempt, release binding, reviewer and immutable file/archive digests to the
corrected launch-evidence path; a local exit 0 alone is not release evidence.
All committed runs remain null until actual observations exist.
