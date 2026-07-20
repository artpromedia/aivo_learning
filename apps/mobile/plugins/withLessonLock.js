/**
 * Expo config plugin for the AIVO Pad Lesson Lock.
 *
 * Prebuild-time Android manifest changes the native module needs:
 *  - MainActivity gets android:lockTaskMode="if_whitelisted" — when a device
 *    owner (AivoOS factory provisioning / MDM dedicated-device enrollment)
 *    whitelists the app via setLockTaskPackages, startLockTask() enters full
 *    Lock Task Mode silently; on unmanaged devices Android falls back to
 *    screen pinning with the user-consent prompt. Emergency calls are never
 *    blocked — that is the lock-task platform default and nothing here (or in
 *    the native module) opts out of it.
 */
const { withAndroidManifest } = require("expo/config-plugins");

module.exports = function withLessonLock(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    const activities = app?.activity ?? [];
    const main = activities.find(
      (a) => a.$?.["android:name"] === ".MainActivity" || a.$?.["android:name"]?.endsWith(".MainActivity"),
    );
    if (main) main.$["android:lockTaskMode"] = "if_whitelisted";
    return cfg;
  });
};
