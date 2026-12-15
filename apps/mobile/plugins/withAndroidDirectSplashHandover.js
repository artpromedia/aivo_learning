const { withMainActivity } = require("expo/config-plugins");
const { addImports } = require("@expo/config-plugins/build/android/codeMod");
const { mergeContents } = require("@expo/config-plugins/build/utils/generateCode");

const TAG = "aivo-direct-splash-handover";

// Android 12+ (API 31+): expo-splash-screen's SplashScreenManager.registerOnActivity()
// unconditionally registers setOnExitAnimationListener(), opting MainActivity into
// ActivityTaskManager's Binder splash-screen handover. On a busy 2-core emulator
// (exact-release run 49390751469, Android shard 5: login-teacher,
// clerk-email-wrong-code, language-family-parent), exceeding the 2 s handover window
// logs "Activity transferring splash screen timeout" and leaves a permanent
// animationType=starting_reveal leash on MainActivity, forcing every injected input
// event to wait out a 5 s WindowManager animation timeout (10 s per key -> 120 s
// inputText DEADLINE_EXCEEDED).
//
// Clearing the exit animation listener immediately after registerOnActivity(this) in
// MainActivity.onCreate (before super.onCreate and before first resume) keeps
// SplashScreenManager's OnPreDrawListener (preventAutoHideAsync / hideAsync) intact
// while letting SystemUI remove the starting window directly on the first drawn
// frame with no handover IPC and no stale listener flag on later warm starts.
//
// Must be listed BEFORE "expo-splash-screen" in app.json's plugins array because
// Expo executes withMainActivity mods in LIFO order.
module.exports = function withAndroidDirectSplashHandover(config) {
  return withMainActivity(config, (mod) => {
    const { contents, language } = mod.modResults;
    const isJava = language === "java";

    if (!/SplashScreenManager\.registerOnActivity\(this\);?/.test(contents)) {
      throw new Error(
        "withAndroidDirectSplashHandover requires SplashScreenManager.registerOnActivity(this) " +
          'to already be present in MainActivity. Place "./plugins/withAndroidDirectSplashHandover" ' +
          'BEFORE "expo-splash-screen" in app.json (Expo runs withMainActivity mods LIFO).',
      );
    }

    const withBuildImport = addImports(contents, ["android.os.Build"], isJava);
    const anchor = /\/\/ @generated end expo-splashscreen/.test(withBuildImport)
      ? /\/\/ @generated end expo-splashscreen/
      : /SplashScreenManager\.registerOnActivity\(this\);?/;

    const body = isJava
      ? [
          "    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {",
          "      getSplashScreen().clearOnExitAnimationListener();",
          "    }",
        ].join("\n")
      : [
          "    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {",
          "      splashScreen.clearOnExitAnimationListener()",
          "    }",
        ].join("\n");

    mod.modResults.contents = mergeContents({
      src: withBuildImport,
      tag: TAG,
      anchor,
      offset: 1,
      comment: "    //",
      newSrc: body,
    }).contents;

    return mod;
  });
};
