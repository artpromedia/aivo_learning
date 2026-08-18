import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * @clerk/expo ships JS-ONLY in this app (ADR 0022 mobile cutover, iOS 15+).
 *
 * The sign-in screens are custom flows (useSignIn/useSignUp/useSSO + OS
 * browser SSO) — no native Clerk views. The native module stays
 * autolinking-EXCLUDED and the config plugin stays UNREGISTERED because:
 *   - the plugin forces an iOS 17.0 deployment floor (ClerkKit requirement)
 *     and we support iOS 15;
 *   - with the module autolinked but the plugin absent, BOTH platforms fail
 *     to build (iOS spm.rb nil-target crash; Android duplicate META-INF).
 * The provider degrades cleanly: every ClerkExpoModule call site is
 * null-guarded (its Expo Go path). If Clerk's native UI is ever wanted,
 * remove the exclusion AND register the plugin together — accepting iOS 17.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(here, "../../package.json"), "utf8")) as {
  expo?: { autolinking?: { exclude?: string[] } };
};
const app = JSON.parse(readFileSync(path.join(here, "../../app.json"), "utf8")) as {
  expo: { plugins?: (string | [string, ...unknown[]])[] };
};
const eas = JSON.parse(readFileSync(path.join(here, "../../eas.json"), "utf8")) as {
  build: Record<string, { env?: Record<string, string> }>;
};

const pluginRegistered = (app.expo.plugins ?? []).some(
  (p) => p === "@clerk/expo" || (Array.isArray(p) && p[0] === "@clerk/expo"),
);
const excluded = pkg.expo?.autolinking?.exclude?.includes("@clerk/expo") ?? false;

test("@clerk/expo runs JS-only: native excluded, plugin unregistered (iOS 15 floor)", () => {
  assert.ok(excluded, "@clerk/expo must be autolinking-excluded (JS-only mode; iOS 15 support)");
  assert.ok(
    !pluginRegistered,
    "@clerk/expo config plugin must NOT be registered (it forces iOS 17); exclusion+plugin flip together",
  );
});

test("every clerk-mode EAS profile carries a shaped publishable key", () => {
  for (const [name, profile] of Object.entries(eas.build)) {
    const env = profile.env ?? {};
    const mode = env.EXPO_PUBLIC_AUTH_PROVIDER ?? "legacy";
    if (mode === "legacy") continue;
    assert.match(
      env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "",
      /^pk_(test|live)_/,
      `profile "${name}" is ${mode} but EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is not a pk_test_/pk_live_ key`,
    );
  }
});

test("store production profile does not ship a placeholder key", () => {
  const env = eas.build.production?.env ?? {};
  if ((env.EXPO_PUBLIC_AUTH_PROVIDER ?? "legacy") !== "legacy") {
    assert.ok(
      !/PENDING|placeholder/i.test(env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ""),
      "production EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is still a placeholder — set the real pk_live_ key before building for the stores",
    );
    assert.match(
      env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "",
      /^pk_live_/,
      "production must use a pk_live_ publishable key (pk_test_ keys point at the dev instance)",
    );
  }
});
