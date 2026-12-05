/**
 * Expo config plugin for the AIVO Pad Lesson Lock.
 *
 * BUILD SWITCH (decision D8, 2026-12-05): Lesson Lock ships only in the AIVO
 * Pad build, never in the Play Store build. `AIVO_LESSON_LOCK_ANDROID` mirrors
 * `AIVO_FOCUS_IOS` (plugins/withAivoFocus.js):
 *
 *  - "1": the build links modules/lesson-lock and MainActivity gets
 *    android:lockTaskMode="if_whitelisted". When a device owner (AivoOS
 *    factory provisioning / MDM dedicated-device enrollment) whitelists the
 *    app via setLockTaskPackages, startLockTask() enters full Lock Task Mode
 *    silently; on unmanaged devices Android falls back to screen pinning with
 *    the user-consent prompt. Emergency calls are never blocked: that is the
 *    lock-task platform default and nothing here or in the module opts out.
 *  - unset or "0": neither. Expo autolinking discovers a local module by the
 *    file name `expo-module.config.json`, so the committed file is
 *    `expo-module.config.pad.json` and this plugin writes the discoverable
 *    name only for a Pad build. Without it the module's library manifest (the
 *    exported LessonLockAdminReceiver with BIND_DEVICE_ADMIN, the
 *    LessonLockProvisioningActivity, FocusExpiryReceiver) is never merged,
 *    and the Kotlin sources are never compiled. The JS bridge
 *    (modules/lesson-lock/index.ts) already resolves "unavailable" when the
 *    native module is absent.
 *
 * Android AIVO Focus engages through this module, so EXPO_PUBLIC_FOCUS_ENABLED
 * =true without the module is refused: it would ship a reachable Focus Center
 * that cannot lock anything. The reverse (module on, Focus off) is the legacy
 * Pad build and is allowed.
 */
const { withAndroidManifest, withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const SWITCH = "AIVO_LESSON_LOCK_ANDROID";
const MODULE_CONFIG_PAD = "expo-module.config.pad.json";
const MODULE_CONFIG_ACTIVE = "expo-module.config.json";

/** Validate the switch; refuse states that would ship a broken feature. */
function lessonLockEnabled(env) {
  const native = (env[SWITCH] ?? "").trim();
  if (native !== "" && native !== "1" && native !== "0") {
    throw new Error(`withLessonLock: ${SWITCH} must be exactly "1" or "0" (got "${native}").`);
  }
  const focus = (env.EXPO_PUBLIC_FOCUS_ENABLED ?? "").trim();
  if (focus === "true" && native !== "1") {
    throw new Error(
      `withLessonLock: EXPO_PUBLIC_FOCUS_ENABLED=true with ${SWITCH}!=1 would ship a reachable Android ` +
        "Focus Center with no lock-task module behind it. Set both (build profile `production-focus-future`) " +
        "or neither.",
    );
  }
  return native === "1";
}

module.exports = function withLessonLock(config) {
  const enabled = lessonLockEnabled(process.env);
  config = withDangerousMod(config, [
    "android",
    (cfg) => {
      const moduleDir = path.join(cfg.modRequest.projectRoot, "modules", "lesson-lock");
      const pad = path.join(moduleDir, MODULE_CONFIG_PAD);
      const active = path.join(moduleDir, MODULE_CONFIG_ACTIVE);
      if (!enabled) {
        // A file left by an earlier Pad prebuild in the same checkout would still link the module.
        if (fs.existsSync(active)) fs.rmSync(active);
        console.warn(`withLessonLock: skipped (${SWITCH} is not 1) — this Android build has no Lesson Lock module.`);
        return cfg;
      }
      if (!fs.existsSync(pad)) {
        throw new Error(`withLessonLock: missing ${pad}. Restore it from git rather than hand-writing one.`);
      }
      fs.copyFileSync(pad, active);
      console.warn("withLessonLock: linked modules/lesson-lock — AIVO Pad build only, never the Play Store build.");
      return cfg;
    },
  ]);
  if (!enabled) return config;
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

module.exports.lessonLockEnabled = lessonLockEnabled;
module.exports.LESSON_LOCK_SWITCH = SWITCH;
