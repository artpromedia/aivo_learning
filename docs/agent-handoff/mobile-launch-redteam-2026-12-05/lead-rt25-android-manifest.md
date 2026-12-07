# RT-25: what the Android production build declares

Lead report, 2026-12-05. Finding RT-25 in `README.md` said the merged Android manifest likely declares a media foreground service, a boot receiver and a device-admin receiver that `docs/mobile-app/20-android-16-readiness.md:129` says do not exist. I checked this without committing `android/`.

## Method

1. Copied `apps/mobile` at `a99f6a03` into a scratch directory, linked `node_modules`, exported the `production` profile's `EXPO_PUBLIC_*` values from `eas.json`, and ran `npx expo prebuild -p android --no-install`. It finished without errors.
2. Read the generated `android/app/src/main/AndroidManifest.xml`.
3. Read the `AndroidManifest.xml` of every npm dependency and every local module under `modules/`. Gradle merges these into the app manifest.

What I could not do: run `./gradlew :app:processReleaseManifest`, because this container has no Android SDK. Manifests that come from Maven artifacts rather than npm packages are not in this list. These include Play Billing (`com.android.vending.BILLING`), Firebase Messaging (`WAKE_LOCK`, the C2DM receive permission and receiver) and Play services. Before closing RT-25, someone needs to run that Gradle task on a machine with the SDK, or open the release AAB in Android Studio's APK Analyzer.

## What the build declares

### App manifest (prebuild output)

| Item | Note |
|---|---|
| `INTERNET`, `VIBRATE`, `MODIFY_AUDIO_SETTINGS` | Expected |
| `RECORD_AUDIO` with `tools:node="remove"` | Correct: `app.json` `blockedPermissions` works |
| `SYSTEM_ALERT_WINDOW` | "Display over other apps". Nothing in `src/` draws an overlay. It is a sensitive permission for Designed for Families review (D2) |
| `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | Legacy storage. Also added by `expo-file-system` and `expo-image-picker`. Neither is needed for the system photo picker on current Android |
| `.MainActivity` `android:lockTaskMode="if_whitelisted"` | From `plugins/withLessonLock.js`; the readiness doc covers it |
| App Links `autoVerify` filter, 17 path prefixes on `app.aivolearning.com` | The readiness doc says 12 prefixes. The doc is out of date, and RT-24 (web links bouncing back into the app) depends on this list |

### Added by npm dependencies and local modules

| Source | Permissions | Components |
|---|---|---|
| `expo-audio` | `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `RECORD_AUDIO` (removed by the app manifest), `MODIFY_AUDIO_SETTINGS` | `AudioControlsService` (foreground service type `mediaPlayback`), `AudioRecordingService` (type `microphone`), both not exported |
| `expo-notifications` | `RECEIVE_BOOT_COMPLETED`, `POST_NOTIFICATIONS` | `ExpoFirebaseMessagingService`, receiver `NotificationsService` (handles boot to reschedule local notifications), `NotificationForwarderActivity`, all not exported |
| `modules/lesson-lock` | none | **`LessonLockAdminReceiver`, exported, `BIND_DEVICE_ADMIN`, `DEVICE_ADMIN_ENABLED`/`DISABLED`/`PROFILE_PROVISIONING_COMPLETE`**; `LessonLockProvisioningActivity`, exported, `GET_PROVISIONING_MODE`/`ADMIN_POLICY_COMPLIANCE`; `FocusExpiryReceiver`, not exported |
| `expo-image-picker` | `CAMERA`, legacy storage | `ExpoCropImageActivity`, a file provider |
| `expo-file-system`, `expo-sharing` | `INTERNET`, legacy storage | File providers, not exported |
| `expo-network`, `expo-updates` | `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` | none |

RT-25 is confirmed for all three components. The production build declares two foreground services, a boot-completed permission with a receiver that handles it, and an exported device-admin receiver. The readiness doc says "no foreground services, no exact alarms, no boot receivers". That is wrong for this build.

### Are they used?

- **Foreground services.** No code in `src/` plays audio in the background. `setAudioModeAsync` is called only with `playsInSilentMode` and `allowsRecording`. The `expo-audio` plugin entry in `app.json` sets `recordAudioAndroid: false` and leaves `enableBackgroundRecording` at its default of false. Both services are declared but never started. Play Console still asks for a foreground-service declaration and a video for each declared type when an app targets API 34 or higher.
- **Boot receiver.** `scheduleNotificationAsync` appears nowhere in `src/`, so no local notifications need rescheduling after a reboot.
- **Device admin.** The receiver does nothing on unmanaged installs (the manifest comment says so), but Play review sees an exported `BIND_DEVICE_ADMIN` receiver in a children's app regardless. This is decision D8.

## Proposal (decision D8; native change, needs a store build)

None of this can ship over the air. `runtimeVersion` uses the fingerprint policy, so any of these changes produces a new binary.

1. Add the unused permissions to `app.json` `android.blockedPermissions`:
   `android.permission.FOREGROUND_SERVICE`, `android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `android.permission.RECEIVE_BOOT_COMPLETED`, `android.permission.SYSTEM_ALERT_WINDOW`, `android.permission.WRITE_EXTERNAL_STORAGE`. Keep `READ_EXTERNAL_STORAGE` until homework photo upload has been tested on an Android 9 device.
2. A small config plugin (`plugins/withPlayManifestTrim.js`) that marks `expo.modules.audio.service.AudioControlsService` and `AudioRecordingService` with `tools:node="remove"`. Blocking the permissions alone leaves the service declarations, and Play Console may still ask about them.
3. Lesson Lock: done, see "Decision D8" below.
4. Update `docs/mobile-app/20-android-16-readiness.md` (background section and the App Links prefix count) in the same change.
5. Verify with `./gradlew :app:processReleaseManifest` before and after. Then test on a device: read-aloud plays with the screen on, push notifications arrive after a reboot, and homework photo upload works on Android 9 and 14.

Items 1, 2, 4 and 5 are not done. They need a store build and device checks, which the release operator owns, and they can ship in the same binary as D1 and D8.

## Decision D8: Lesson Lock is out of the Play build (done 2026-12-05)

The decision: remove the Lesson Lock module and plugin from the Play Store build and keep them for the AIVO Pad build only.

The switch is `AIVO_LESSON_LOCK_ANDROID`, the Android counterpart of `AIVO_FOCUS_IOS`. `plugins/withLessonLock.js` reads it, and it must be exactly `"1"`, `"0"` or unset.

- Unset or `"0"`: the plugin adds nothing, and it deletes a leftover `modules/lesson-lock/expo-module.config.json` from an earlier Pad prebuild. The committed config is now `expo-module.config.pad.json`, which Expo autolinking does not discover, so the module's library manifest is never merged. That removes `LessonLockAdminReceiver` (exported, `BIND_DEVICE_ADMIN`), `LessonLockProvisioningActivity` and `FocusExpiryReceiver`. `.MainActivity` gets no `lockTaskMode`.
- `"1"`: the plugin copies the Pad config to the discoverable name at prebuild and sets `lockTaskMode="if_whitelisted"`, as before.
- `EXPO_PUBLIC_FOCUS_ENABLED=true` without the switch is refused, because Android Focus engages through this module.

In `eas.json`, `development` and `production-focus-future` set the switch to `"1"`. `preview` and `production` leave it unset, and `check-release-scope.mjs` fails a store profile that sets it. `packages/mobile-store-contract` names the switch (`LESSON_LOCK_ANDROID_NATIVE_ENV`).

The JS bridge already used `requireOptionalNativeModule`, and every call returns "unavailable" without the module. In addition, `LessonLockProvider` now skips enrollment, policy sync and the lock watchdog on an Android binary without the module. `FocusDeviceAgentProvider` skips the native session reconcile and provisioning auto-enrollment there. iOS is unchanged.

What I checked in this container (Expo SDK 54, no Android SDK):

| Build | `lockTaskMode` in the prebuilt app manifest | `lesson-lock` resolved by Android autolinking |
|---|---|---|
| Switch unset (Play) | absent | no (only `aivo-locale-restart`, `stage-pointer`) |
| `AIVO_LESSON_LOCK_ANDROID=1` (Pad) | present | yes |

Autolinking is the only way the receiver and the provisioning activity reach the merged manifest, so the first row shows they are gone. I could not run Gradle here: there is no Android SDK, and the network policy blocks Google's SDK host. The merged manifest is therefore checked in CI. `mobile-e2e.yml` builds its APK with Gradle from the same native configuration as the Play build (the switch unset). A new step runs `scripts/ci/check-play-manifest.mjs --apk` on that APK, for fresh and cached binaries. The step fails if the dumped manifest contains `com.aivo.lessonlock.`, `lockTaskMode`, `BIND_DEVICE_ADMIN` or `GET_PROVISIONING_MODE`. The APK cache key now includes the native switches, so a Pad-configured APK is never reused for that check. The first E2E run after this merge is the merged-manifest proof. The release operator should also run the checker on the production AAB's manifest before submission.
