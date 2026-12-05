import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * FIRST-RELEASE SCOPE — the gate that keeps AIVO Focus out of the initial
 * store submission.
 *
 * Three independent layers are asserted here, because any one of them alone
 * would be a promise rather than a guarantee:
 *
 *   1. CONFIG   — eas.json profiles carry coherent flags, and the Focus
 *                 native module is un-autolinked in the committed tree.
 *   2. GATE     — lib/releaseScope.ts parses the flag fail-closed and the
 *                 canonical contract agrees with the mobile mirror.
 *   3. WIRING   — every reachability path (nav, destinations, App router,
 *                 Settings row, purchase rails) actually consults the gate.
 *
 * Layer 3 is asserted STRUCTURALLY (source-text, the same house pattern as
 * aivo-focus-contract.test.ts / focus-contract.test.ts) because these modules
 * import through babel aliases that Node's type-stripping runner cannot
 * resolve. The BEHAVIOURAL half — nav really returns no Focus row, the screen
 * really is not navigable — lives in the jest suite,
 * src/__tests__/components/release-scope-nav.test.tsx, which has the aliases.
 * Structure without behaviour would pass on a gate wired to a constant; the
 * two suites together are what makes the exclusion provable.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(HERE, "../..");
const REPO_ROOT = path.resolve(MOBILE_ROOT, "../..");

const read = (rel: string): string =>
  fs.readFileSync(path.resolve(MOBILE_ROOT, rel), "utf8");

const CONTRACT = fs.readFileSync(
  path.resolve(REPO_ROOT, "packages/mobile-store-contract/src/index.ts"),
  "utf8",
);

/* ------------------------------ 1. config -------------------------------- */

test("the Focus native module is NOT autolinked in the committed tree", () => {
  const moduleDir = path.resolve(MOBILE_ROOT, "modules/aivo-focus");

  // expo-modules-autolinking discovers a local module by these exact
  // filenames (EXPO_MODULE_CONFIG_FILENAMES). Neither may be committed: with
  // one present, modules/aivo-focus/ios/*.swift — which import FamilyControls,
  // ManagedSettings and DeviceActivity — compile into EVERY archive, whether
  // or not an entitlement authorizes them. That is the dormant native
  // functionality the first release must not ship.
  for (const name of ["expo-module.config.json", "unimodule.json"]) {
    assert.equal(
      fs.existsSync(path.join(moduleDir, name)),
      false,
      `modules/aivo-focus/${name} is committed — the Focus native module would autolink into the ` +
        "first-release archive. The committed name is expo-module.config.future.json; " +
        "plugins/withAivoFocus.js materializes the active name only for a Focus-enabled profile.",
    );
  }

  // …and the future config must still exist, or the future profile silently
  // stops shipping Focus and nothing notices.
  assert.ok(
    fs.existsSync(path.join(moduleDir, "expo-module.config.future.json")),
    "modules/aivo-focus/expo-module.config.future.json is missing — the preserved future " +
      "implementation can no longer be linked by the production-focus-future profile",
  );
});

test("eas.json store profiles are pinned to the initial release scope", () => {
  const eas = JSON.parse(read("eas.json")) as {
    build: Record<string, { env?: Record<string, string>; extends?: string }>;
  };

  for (const name of ["preview", "production"]) {
    const env = eas.build[name]?.env ?? {};
    assert.equal(
      env.EXPO_PUBLIC_FOCUS_ENABLED,
      "false",
      `eas.json build.${name} must set EXPO_PUBLIC_FOCUS_ENABLED="false" — an unset flag is ` +
        "fail-closed at runtime, but stating it keeps the profile's scope readable and auditable",
    );
    assert.equal(
      env.AIVO_FOCUS_IOS,
      undefined,
      `eas.json build.${name} must NOT set AIVO_FOCUS_IOS — it would add Family Controls ` +
        "entitlements and three Focus app-extension targets to a store build",
    );
  }

  // The preserved future profile: Focus is not deleted, it ships from here.
  const future = eas.build["production-focus-future"];
  assert.ok(future, "eas.json must keep a production-focus-future profile — the future release " +
    "must have a home that is not the production profile");
  assert.equal(future.env?.EXPO_PUBLIC_FOCUS_ENABLED, "true");
  assert.equal(future.env?.AIVO_FOCUS_IOS, "1");
});

test("app.json keeps the Focus plugin registered (the plugin, not app.json, is the gate)", () => {
  const app = JSON.parse(read("app.json")) as { expo: { plugins: unknown[] } };
  const plugins = app.expo.plugins.map((p) => (Array.isArray(p) ? p[0] : p));
  assert.ok(
    plugins.includes("./plugins/withAivoFocus"),
    "withAivoFocus must stay registered: it is what REFUSES the inconsistent flag states. " +
      "Removing it from app.json would delete the refusal along with the feature.",
  );
});

/* ------------------------------- 2. gate --------------------------------- */

test("releaseScope parses the flag fail-closed", async () => {
  const load = async (value: string | undefined) => {
    if (value === undefined) delete process.env.EXPO_PUBLIC_FOCUS_ENABLED;
    else process.env.EXPO_PUBLIC_FOCUS_ENABLED = value;
    // Cache-bust: the module reads the env at call time, but a fresh import
    // keeps each case independent of evaluation order.
    const mod = await import(`../lib/releaseScope.ts?case=${encodeURIComponent(String(value))}`);
    return mod as { focusReleaseEnabled(): boolean; releaseProfile(): string };
  };
  const prev = process.env.EXPO_PUBLIC_FOCUS_ENABLED;
  try {
    // ONLY the exact string "true" enables Focus. Everything else — unset,
    // empty, a different case, a truthy "1" — ships the initial release.
    for (const off of [undefined, "", "false", "FALSE", "True", "TRUE", "1", "yes", "  "]) {
      const m = await load(off);
      assert.equal(m.focusReleaseEnabled(), false, `flag ${JSON.stringify(off)} must NOT enable Focus`);
      assert.equal(m.releaseProfile(), "initial");
    }
    const on = await load("true");
    assert.equal(on.focusReleaseEnabled(), true);
    assert.equal(on.releaseProfile(), "focus-future");
    // Surrounding whitespace is trimmed — an env file with a trailing space
    // must not silently change what ships.
    const padded = await load("  true  ");
    assert.equal(padded.focusReleaseEnabled(), true);
  } finally {
    if (prev === undefined) delete process.env.EXPO_PUBLIC_FOCUS_ENABLED;
    else process.env.EXPO_PUBLIC_FOCUS_ENABLED = prev;
  }
});

test("the mobile mirror does not drift from the canonical contract", () => {
  const mirror = read("src/lib/releaseScope.ts");

  // The flag NAME is the whole contract between the build profile and the
  // binary; a rename on one side and not the other silently ships Focus.
  const nameMatch = /FOCUS_ENABLED_ENV = "([^"]+)" as const/.exec(CONTRACT);
  assert.ok(nameMatch, "FOCUS_ENABLED_ENV not found in @aivo/mobile-store-contract");
  assert.ok(
    mirror.includes(`process.env.${nameMatch![1]}`),
    `src/lib/releaseScope.ts must read process.env.${nameMatch![1]} (the canonical FOCUS_ENABLED_ENV)`,
  );

  // Profile vocabulary must match, or "initial" means different things in the
  // audit and in the app.
  const profiles = /MOBILE_RELEASE_PROFILES = \[([^\]]+)\]/.exec(CONTRACT);
  assert.ok(profiles, "MOBILE_RELEASE_PROFILES not found in the contract");
  for (const p of profiles![1].split(",").map((s) => s.trim().replace(/"/g, "")).filter(Boolean)) {
    assert.ok(
      mirror.includes(`"${p}"`),
      `release profile "${p}" is in the contract but not in the mobile mirror`,
    );
  }

  // The mirror must be read as a STATIC member expression or Expo's build-time
  // inlining does not substitute it and the release bundle reads undefined.
  // Checked against comment-STRIPPED source: the module's own prose explains
  // the computed-lookup anti-pattern by naming it, and prose is not code.
  const mirrorCode = mirror
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1 ");
  assert.ok(
    !/process\.env\[/.test(mirrorCode),
    "releaseScope.ts must not use a computed process.env lookup — Expo only inlines static " +
      "process.env.EXPO_PUBLIC_* member expressions, so a computed read is undefined in a " +
      "release bundle and every gate silently resolves to its default",
  );
});

test("the contract refuses incoherent release-scope environments", async () => {
  const contract = await import(
    "../../../../packages/mobile-store-contract/src/index.ts"
  ) as {
    assertReleaseScopeEnv(
      env: Record<string, string | undefined>,
      platform?: "ios" | "android" | "any",
    ): { field: string; problem: string }[];
    addOnIdsForRelease(p: "initial" | "focus-future"): readonly string[];
    storeProductIdsForRelease(p: "initial" | "focus-future"): readonly string[];
    releaseProfileForEnv(env: Record<string, string | undefined>): string;
  };

  // Coherent states pass.
  assert.deepEqual(contract.assertReleaseScopeEnv({}), []);
  assert.deepEqual(contract.assertReleaseScopeEnv({ EXPO_PUBLIC_FOCUS_ENABLED: "false" }), []);
  assert.deepEqual(
    contract.assertReleaseScopeEnv({ EXPO_PUBLIC_FOCUS_ENABLED: "true", AIVO_FOCUS_IOS: "1" }),
    [],
  );

  // The dangerous one: native Focus in a build whose JS cannot reach it.
  const dormant = contract.assertReleaseScopeEnv({ AIVO_FOCUS_IOS: "1" });
  assert.equal(dormant.length, 1);
  assert.match(dormant[0].problem, /dormant native functionality is refused/i);

  // The mirror-image: a reachable Focus Center with no native support on iOS.
  const orphan = contract.assertReleaseScopeEnv({ EXPO_PUBLIC_FOCUS_ENABLED: "true" }, "ios");
  assert.equal(orphan.length, 1);
  assert.match(orphan[0].problem, /set both or neither/i);

  // Android has no Family Controls stack, so only the JS flag decides there.
  assert.deepEqual(
    contract.assertReleaseScopeEnv({ EXPO_PUBLIC_FOCUS_ENABLED: "true" }, "android"),
    [],
  );

  // Loose truthiness is refused rather than coerced.
  assert.equal(contract.assertReleaseScopeEnv({ EXPO_PUBLIC_FOCUS_ENABLED: "1" }).length, 1);
  assert.equal(contract.assertReleaseScopeEnv({ AIVO_FOCUS_IOS: "true" }).length >= 1, true);

  // Scope resolution + the product catalog it implies.
  assert.equal(contract.releaseProfileForEnv({}), "initial");
  assert.equal(
    contract.releaseProfileForEnv({ EXPO_PUBLIC_FOCUS_ENABLED: "true" }),
    "focus-future",
  );
  assert.deepEqual(contract.addOnIdsForRelease("initial"), []);
  assert.deepEqual(contract.addOnIdsForRelease("focus-future"), ["focus"]);

  const initialProducts = contract.storeProductIdsForRelease("initial");
  assert.ok(
    !initialProducts.includes("aivo.focus.monthly"),
    "the initial release must not reference the Focus store product — it has no App Store " +
      "Connect / Play record, so offering it fails at the store and mismatches the listing",
  );
  assert.ok(initialProducts.includes("aivo.pro.monthly"));
  assert.ok(initialProducts.includes("aivo.premium.monthly"));
  assert.ok(contract.storeProductIdsForRelease("focus-future").includes("aivo.focus.monthly"));
});

/* ------------------------------ 3. wiring -------------------------------- */

test("every Focus reachability path consults the release gate", () => {
  // Each entry is a path a parent could otherwise use to reach the Focus
  // Center or its paywall. A new path added without a gate fails here.
  const wired: { file: string; must: RegExp; why: string }[] = [
    {
      file: "src/nav.ts",
      must: /inReleaseScope[\s\S]*focusReleaseEnabled\(\)/,
      why: "tabs, More menu and drawer are generated from the nav registry — unfiltered, the " +
        "Focus row appears in the shell",
    },
    {
      file: "src/navigation/destinations.ts",
      must: /outOfReleaseScope[\s\S]*focusReleaseEnabled\(\)/,
      why: "isNavigable decides what a deep link and restored history may render",
    },
    {
      file: "App.tsx",
      must: /focusReleaseEnabled\(\)\s*&&[\s\S]{0,120}screen === "parent-focus"/,
      why: "the router is the render-time backstop for restored or role-switched history",
    },
    {
      file: "src/screens/Settings.tsx",
      must: /focusReleaseEnabled\(\)[\s\S]{0,200}screen: "parent-focus"/,
      why: "Settings → Role access lists the Focus Center independently of the nav registry",
    },
    {
      file: "src/screens/ParentFocus.tsx",
      must: /focusInRelease/,
      why: "the paywall must not request or purchase a store product the release does not sell",
    },
  ];

  for (const { file, must, why } of wired) {
    assert.match(
      read(file),
      must,
      `${file} no longer gates AIVO Focus on the release scope — ${why}`,
    );
  }
});

test("the config plugin refuses to ship entitlements without the JS gate", () => {
  const plugin = read("plugins/withAivoFocus.js");

  // The plugin is the LAST place that can stop Family Controls entitlements,
  // three app-extension targets and the native module reaching an archive.
  assert.match(
    plugin,
    /EXPO_PUBLIC_FOCUS_ENABLED/,
    "withAivoFocus must cross-check the JS release flag — gating on AIVO_FOCUS_IOS alone lets a " +
      "build ship native Focus for a feature no screen can reach",
  );
  assert.match(
    plugin,
    /expo-module\.config\.future\.json/,
    "withAivoFocus must materialize the module config from its future name — otherwise the " +
      "native module is either always linked or never linked",
  );
  assert.match(
    plugin,
    /throw new Error/,
    "withAivoFocus must THROW on an incoherent scope, not warn: a warning scrolls past in a CI " +
      "log and the build ships anyway",
  );
});

/* ------------------- decision D8: Lesson Lock in the Play build ------------------- */

test("D8: the Lesson Lock switch is refused unless it is exactly 1 or 0, and Focus needs it on Android", async () => {
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const { lessonLockEnabled } = require("../../plugins/withLessonLock.js") as {
    lessonLockEnabled: (env: Record<string, string | undefined>) => boolean;
  };
  assert.equal(lessonLockEnabled({}), false);
  assert.equal(lessonLockEnabled({ AIVO_LESSON_LOCK_ANDROID: "0" }), false);
  assert.equal(lessonLockEnabled({ AIVO_LESSON_LOCK_ANDROID: "1" }), true);
  assert.equal(lessonLockEnabled({ AIVO_LESSON_LOCK_ANDROID: "1", EXPO_PUBLIC_FOCUS_ENABLED: "true" }), true);
  assert.throws(() => lessonLockEnabled({ AIVO_LESSON_LOCK_ANDROID: "true" }), /exactly "1" or "0"/);
  assert.throws(() => lessonLockEnabled({ EXPO_PUBLIC_FOCUS_ENABLED: "true" }), /no lock-task module/);
});

test("D8: the Lesson Lock module is not autolinked in the committed tree and store profiles leave the switch unset", () => {
  const moduleDir = path.resolve(MOBILE_ROOT, "modules/lesson-lock");
  assert.equal(fs.existsSync(path.join(moduleDir, "expo-module.config.json")), false);
  assert.equal(fs.existsSync(path.join(moduleDir, "expo-module.config.pad.json")), true);
  const eas = JSON.parse(read("eas.json"));
  for (const name of ["preview", "production"]) assert.equal(eas.build[name].env.AIVO_LESSON_LOCK_ANDROID, undefined, name);
  assert.equal(eas.build["production-focus-future"].env.AIVO_LESSON_LOCK_ANDROID, "1");
  assert.match(CONTRACT, /LESSON_LOCK_ANDROID_NATIVE_ENV = "AIVO_LESSON_LOCK_ANDROID" as const/);
});
