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
3. If D8 keeps Lesson Lock out of the Play build, either exclude `lesson-lock` from Android autolinking for the `production` profile (an `expo.autolinking.android.exclude` entry driven by an env var in `app.config.js`, plus a `withLessonLock` no-op), or keep it and answer the Play device-admin declaration. The first option also drops `lockTaskMode` from `.MainActivity`.
4. Update `docs/mobile-app/20-android-16-readiness.md` (background section and the App Links prefix count) in the same change.
5. Verify with `./gradlew :app:processReleaseManifest` before and after. Then test on a device: read-aloud plays with the screen on, push notifications arrive after a reboot, and homework photo upload works on Android 9 and 14.

I have not made these changes. They need decision D8 and a store build, which the release operator owns.
