import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * @clerk/expo native autolinking exclusion (ADR 0022 mobile step).
 *
 * While the store build ships AUTH_PROVIDER=legacy, @clerk/expo's native
 * module must NOT autolink: its ClerkKit SPM insertion crashes react-native's
 * spm.rb during `pod install` (nil target → "undefined method
 * `package_product_dependencies`"), and its Android SDK pulls okhttp 5.x
 * transitives that fail :app:mergeReleaseJavaResource on duplicate META-INF
 * entries — both without the package's config plugin registered. The JS
 * surface stays importable (its native loader is try/catch → null).
 *
 * WHEN MOBILE FLIPS TO CLERK (EXPO_PUBLIC_AUTH_PROVIDER != legacy): remove the
 * exclusion, register the @clerk/expo config plugin in app.config.ts (it owns
 * the iOS 17 deployment floor + Android packaging exclusions), and delete this
 * test's exclusion assertions.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(here, "../../package.json"), "utf8")) as {
  expo?: { autolinking?: { exclude?: string[] } };
  dependencies?: Record<string, string>;
};
// Expo config may live in app.json or a config module — scan whichever exist.
const appConfig = ["app.json", "app.config.ts", "app.config.js"]
  .map((f) => {
    try {
      return readFileSync(path.join(here, "../..", f), "utf8");
    } catch {
      return "";
    }
  })
  .join("\n");

test("@clerk/expo native module is excluded from autolinking while legacy ships", () => {
  assert.ok(
    pkg.expo?.autolinking?.exclude?.includes("@clerk/expo"),
    "package.json must exclude @clerk/expo from expo autolinking (native build breaks; see header)",
  );
});

test("exclusion and config plugin are not active simultaneously", () => {
  const excluded = pkg.expo?.autolinking?.exclude?.includes("@clerk/expo") ?? false;
  const pluginRegistered = /["']@clerk\/expo["']/.test(appConfig);
  assert.ok(
    !(excluded && pluginRegistered),
    "@clerk/expo is both autolinking-excluded and plugin-registered — pick one (cutover flips both together)",
  );
});

test("legacy remains the default auth provider for store builds", () => {
  const easJson = JSON.parse(readFileSync(path.join(here, "../../eas.json"), "utf8")) as {
    build: Record<string, { env?: Record<string, string> }>;
  };
  const prodEnv = easJson.build.production?.env ?? {};
  const provider = prodEnv.EXPO_PUBLIC_AUTH_PROVIDER ?? "legacy";
  if (provider === "legacy") {
    assert.ok(
      pkg.expo?.autolinking?.exclude?.includes("@clerk/expo"),
      "legacy store build requires the @clerk/expo autolinking exclusion",
    );
  } else {
    assert.ok(
      !pkg.expo?.autolinking?.exclude?.includes("@clerk/expo"),
      "clerk-enabled store build must NOT exclude @clerk/expo native module",
    );
  }
});
