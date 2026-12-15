import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const MOBILE_ROOT = path.resolve(import.meta.dirname, "..", "..");

const { withPlugins } = require(
  path.join(MOBILE_ROOT, "node_modules/@expo/config-plugins"),
) as {
  withPlugins: (
    config: Record<string, unknown>,
    plugins: unknown[],
  ) => {
    mods: {
      android?: {
        mainActivity?: (arg: {
          modResults: { contents: string; language: "kt" | "java" };
        }) => Promise<{ modResults: { contents: string; language: "kt" | "java" } }>;
      };
    };
  };
};

const SAMPLE_MAIN_ACTIVITY_KT = `package com.aivo.mobile

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    setTheme(R.style.AppTheme);
    super.onCreate(null)
  }
}
`;

const SAMPLE_MAIN_ACTIVITY_JAVA = `package com.aivo.mobile;

import android.os.Bundle;
import com.facebook.react.ReactActivity;

public class MainActivity extends ReactActivity {
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    setTheme(R.style.AppTheme);
    super.onCreate(null);
  }
}
`;

function loadAppJson() {
  return JSON.parse(fs.readFileSync(path.join(MOBILE_ROOT, "app.json"), "utf8")) as {
    expo: { plugins: Array<string | [string, Record<string, unknown>]> };
  };
}

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSourceFiles(full));
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

async function applySplashPlugins(contents: string, language: "kt" | "java"): Promise<string> {
  const appJson = loadAppJson();
  const relevant = appJson.expo.plugins.filter((entry) => {
    const name = Array.isArray(entry) ? entry[0] : entry;
    return (
      name === "expo-splash-screen" ||
      name === "./plugins/withLaunchStatusBar" ||
      name === "./plugins/withAndroidDirectSplashHandover"
    );
  });
  const cfg = withPlugins(
    {
      ...appJson.expo,
      _internal: { projectRoot: MOBILE_ROOT },
      mods: {},
    },
    relevant,
  );
  assert.ok(cfg.mods.android?.mainActivity, "splash plugins must configure android.mainActivity");
  const result = await cfg.mods.android.mainActivity({
    modResults: { contents, language },
  });
  return result.modResults.contents;
}

test("D19 M2/M6: app.json registers direct Android splash handover before expo-splash-screen (LIFO order) and clears exit listener in MainActivity.onCreate", async () => {
  const appJson = loadAppJson();
  const pluginNames = appJson.expo.plugins.map((entry) => (Array.isArray(entry) ? entry[0] : entry));
  const directIdx = pluginNames.indexOf("./plugins/withAndroidDirectSplashHandover");
  const splashIdx = pluginNames.indexOf("expo-splash-screen");

  assert.ok(directIdx >= 0, "app.json must register ./plugins/withAndroidDirectSplashHandover");
  assert.ok(splashIdx >= 0, "app.json must register expo-splash-screen");
  assert.ok(
    directIdx < splashIdx,
    "withAndroidDirectSplashHandover must precede expo-splash-screen so its withMainActivity mod runs after SplashScreenManager.registerOnActivity(this)",
  );

  const generatedKt = await applySplashPlugins(SAMPLE_MAIN_ACTIVITY_KT, "kt");
  const registerIdx = generatedKt.indexOf("SplashScreenManager.registerOnActivity(this)");
  const clearIdx = generatedKt.indexOf("splashScreen.clearOnExitAnimationListener()");
  const superIdx = generatedKt.indexOf("super.onCreate(null)");

  assert.ok(registerIdx >= 0, "SplashScreenManager.registerOnActivity(this) must remain intact so preventAutoHideAsync/hideAsync still hold the native splash");
  assert.ok(clearIdx > registerIdx, "splashScreen.clearOnExitAnimationListener() must run after SplashScreenManager.registerOnActivity(this)");
  assert.ok(superIdx > clearIdx, "splashScreen.clearOnExitAnimationListener() must run before super.onCreate(null) and before first resume");
  assert.match(
    generatedKt,
    /if\s*\(\s*Build\.VERSION\.SDK_INT\s*>=\s*Build\.VERSION_CODES\.S\s*\)\s*\{\s*\n\s*splashScreen\.clearOnExitAnimationListener\(\)\s*\n\s*\}/,
    "clearOnExitAnimationListener must be guarded by Build.VERSION.SDK_INT >= Build.VERSION_CODES.S for minSdkVersion 24 compatibility",
  );
  assert.match(generatedKt, /^import android\.os\.Build$/m, "android.os.Build must be imported");

  // Re-running prebuild mods must be idempotent.
  const rerunKt = await applySplashPlugins(generatedKt, "kt");
  assert.equal(
    rerunKt.match(/clearOnExitAnimationListener/g)?.length,
    1,
    "re-running prebuild must not duplicate clearOnExitAnimationListener",
  );

  // Java MainActivity support (in case a template uses Java).
  const generatedJava = await applySplashPlugins(SAMPLE_MAIN_ACTIVITY_JAVA, "java");
  assert.match(generatedJava, /^import android\.os\.Build;$/m);
  assert.match(
    generatedJava,
    /SplashScreenManager\.registerOnActivity\(this\);[\s\S]*if\s*\(\s*Build\.VERSION\.SDK_INT\s*>=\s*Build\.VERSION_CODES\.S\s*\)\s*\{\s*\n\s*getSplashScreen\(\)\.clearOnExitAnimationListener\(\);\s*\n\s*\}[\s\S]*super\.onCreate\(null\);/,
  );
});

test("D19 M2/M6: direct splash handover plugin fails loudly if SplashScreenManager.registerOnActivity is missing (plugin misordering guard)", async () => {
  const plugin = require(path.join(MOBILE_ROOT, "plugins/withAndroidDirectSplashHandover.js")) as (
    config: Record<string, unknown>,
  ) => {
    mods: {
      android: {
        mainActivity: (arg: {
          modResults: { contents: string; language: "kt" | "java" };
        }) => Promise<unknown>;
      };
    };
  };
  const cfg = plugin({ name: "test", slug: "test", mods: {} });
  await assert.rejects(
    () =>
      cfg.mods.android.mainActivity({
        modResults: { contents: SAMPLE_MAIN_ACTIVITY_KT, language: "kt" },
      }),
    /SplashScreenManager\.registerOnActivity/,
    "plugin must refuse to run silently before expo-splash-screen",
  );
});

test("D19 M2/M6: app JS never calls SplashScreen.setOptions (which would re-register setOnExitAnimationListener on Android 12+)", () => {
  const roots = [
    path.join(MOBILE_ROOT, "src"),
    path.join(MOBILE_ROOT, "App.tsx"),
    path.join(MOBILE_ROOT, "index.js"),
  ];
  const files = roots.flatMap((p) => (fs.statSync(p).isDirectory() ? collectSourceFiles(p) : [p]));
  const offenders: string[] = [];
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    if (/SplashScreen\.setOptions\s*\(/.test(src)) {
      offenders.push(path.relative(MOBILE_ROOT, file));
    }
  }
  assert.deepEqual(
    offenders,
    [],
    "calling SplashScreen.setOptions re-installs Android's exit animation listener and reintroduces the starting_reveal handover timeout (run 49390751469)",
  );
});
