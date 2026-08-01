/**
 * Drift-locks for the AIVO Focus iOS module against the canonical
 * @aivo/focus-contract package, plus privacy/identity invariants.
 *
 * apps/mobile cannot import @aivo/focus-contract at runtime (no Metro alias —
 * babel.config.js is toolchain-owned), so modules/aivo-focus/src/surface.ts
 * carries mobile-side literal copies of the iOS enums. This test parses the
 * canonical package source and fails the build the moment any literal
 * diverges — the accepted RN pattern (see store-identity.test.ts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import {
  GUIDED_ACCESS_STATES,
  IOS_FOCUS_AUTHORIZATION_STATUSES,
  IOS_FOCUS_CAPABILITIES,
  IOS_FOCUS_CAPABILITY_STATUSES,
} from "../../modules/aivo-focus/src/surface.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(HERE, "../..");
const MODULE_DIR = path.join(MOBILE_ROOT, "modules", "aivo-focus");
const CONTRACT = fs.readFileSync(
  path.resolve(MOBILE_ROOT, "../../packages/focus-contract/src/capability.ts"),
  "utf8",
);
const PROTOCOL = fs.readFileSync(
  path.resolve(MOBILE_ROOT, "../../packages/focus-contract/src/protocol.ts"),
  "utf8",
);

const nodeRequire = createRequire(import.meta.url);
const plugin = nodeRequire(path.join(MOBILE_ROOT, "plugins", "withAivoFocus.js"));

function unionLiterals(source: string, typeName: string): string[] {
  const match = new RegExp(`export type ${typeName} =([^;]+);`).exec(source);
  assert.ok(match, `could not find type ${typeName} in focus-contract source`);
  return [...match![1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

/* ------------------- Enum drift-locks vs focus-contract ------------------- */

test("IosFocusAuthorizationStatus literals match focus-contract exactly", () => {
  assert.deepEqual(
    [...IOS_FOCUS_AUTHORIZATION_STATUSES],
    unionLiterals(CONTRACT, "IosFocusAuthorizationStatus"),
  );
});

test("GuidedAccessState literals match focus-contract exactly", () => {
  assert.deepEqual([...GUIDED_ACCESS_STATES], unionLiterals(CONTRACT, "GuidedAccessState"));
});

test("module capabilities are a subset of FocusCapability and cover the iOS tiers", () => {
  const canonical = unionLiterals(CONTRACT, "FocusCapability");
  for (const capability of IOS_FOCUS_CAPABILITIES) {
    assert.ok(canonical.includes(capability), `${capability} is not a FocusCapability`);
  }
  for (const required of [
    "ios_family_controls",
    "ios_family_controls_guided_access",
    "ios_supervised_single_app",
    "unavailable",
  ]) {
    assert.ok(
      (IOS_FOCUS_CAPABILITIES as readonly string[]).includes(required),
      `module must be able to report ${required}`,
    );
  }
});

test("capability status literals match FocusCapabilityStatus exactly", () => {
  assert.deepEqual(
    [...IOS_FOCUS_CAPABILITY_STATUSES],
    unionLiterals(CONTRACT, "FocusCapabilityStatus"),
  );
});

test("selection counts shape matches the protocol's iosSelection (counts only)", () => {
  // FocusCapabilityReport.iosSelection: { apps, categories, domains } numbers.
  assert.match(
    PROTOCOL,
    /iosSelection:\s*\{\s*apps:\s*number;\s*categories:\s*number;\s*domains:\s*number\s*\}\s*\|\s*null/,
  );
  const surface = fs.readFileSync(path.join(MODULE_DIR, "src", "surface.ts"), "utf8");
  const countsBlock = /export interface FocusSelectionCounts \{([^}]+)\}/.exec(surface);
  assert.ok(countsBlock, "FocusSelectionCounts missing from surface.ts");
  const fields = [...countsBlock![1].matchAll(/(\w+):\s*number/g)].map((m) => m[1]);
  assert.deepEqual(fields, ["apps", "categories", "domains"]);
});

/* ----------------- Plugin ↔ native single-source constants ----------------- */

test("App Group id is one constant across plugin, Swift and entitlements", () => {
  const appGroup = plugin.APP_GROUP;
  assert.equal(appGroup, "group.com.aivolearning.aivo.focus");
  const swiftAppGroup = fs.readFileSync(
    path.join(MODULE_DIR, "ios", "AivoFocusAppGroup.swift"),
    "utf8",
  );
  assert.ok(
    swiftAppGroup.includes(`static let identifier = "${appGroup}"`),
    "AivoFocusAppGroup.swift must declare the same App Group id",
  );
  for (const target of plugin.EXTENSION_TARGETS) {
    const entitlements = fs.readFileSync(
      path.join(MODULE_DIR, "ios", "targets", target.name, `${target.name}.entitlements`),
      "utf8",
    );
    assert.ok(
      entitlements.includes(`<string>${appGroup}</string>`),
      `${target.name}.entitlements must grant the App Group`,
    );
    assert.ok(
      entitlements.includes("<key>com.apple.developer.family-controls</key>"),
      `${target.name}.entitlements must carry the Family Controls entitlement`,
    );
  }
});

test("extension targets declare the correct NSExtension points and bundle suffixes", () => {
  const expected: Record<string, { point: string; suffix: string; principal: string }> = {
    AivoFocusDeviceActivityMonitor: {
      point: "com.apple.deviceactivity.monitor-extension",
      suffix: "DeviceActivityMonitor",
      principal: "DeviceActivityMonitorExtension",
    },
    AivoFocusShieldConfiguration: {
      point: "com.apple.ManagedSettingsUI.shield-configuration-service",
      suffix: "ShieldConfiguration",
      principal: "ShieldConfigurationExtension",
    },
    AivoFocusShieldAction: {
      point: "com.apple.ManagedSettingsUI.shield-action-service",
      suffix: "ShieldAction",
      principal: "ShieldActionExtension",
    },
  };
  assert.equal(plugin.EXTENSION_TARGETS.length, 3);
  for (const target of plugin.EXTENSION_TARGETS) {
    const spec = expected[target.name];
    assert.ok(spec, `unexpected target ${target.name}`);
    assert.equal(target.extensionPoint, spec.point);
    assert.equal(target.bundleSuffix, spec.suffix);
    const infoPlist = fs.readFileSync(
      path.join(MODULE_DIR, "ios", "targets", target.name, `${target.name}-Info.plist`),
      "utf8",
    );
    assert.ok(infoPlist.includes(`<string>${spec.point}</string>`));
    assert.ok(infoPlist.includes(`$(PRODUCT_MODULE_NAME).${spec.principal}`));
  }
});

test("plugin is registered in app.json and identities are preserved", () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(MOBILE_ROOT, "app.json"), "utf8"));
  assert.ok(
    appJson.expo.plugins.includes("./plugins/withAivoFocus"),
    "app.json must register ./plugins/withAivoFocus",
  );
  assert.ok(
    appJson.expo.plugins.includes("./plugins/withLessonLock"),
    "lesson-lock plugin must remain registered",
  );
  assert.equal(appJson.expo.ios.bundleIdentifier, "com.aivolearning.aivo");
  assert.equal(appJson.expo.android.package, "com.aivo.mobile");
});

/* --------------------------- Privacy invariants --------------------------- */

test("JS surface never mentions selection identities — counts only cross the bridge", () => {
  for (const file of ["index.ts", path.join("src", "surface.ts")]) {
    const source = fs.readFileSync(path.join(MODULE_DIR, file), "utf8");
    assert.ok(
      !/applicationToken|categoryToken|webDomainToken|FamilyActivitySelection/i.test(source),
      `${file} must not reference selection identities`,
    );
  }
});

test("Swift sources never log (selection identities must not reach any log)", () => {
  const swiftFiles: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".swift")) swiftFiles.push(full);
    }
  };
  walk(path.join(MODULE_DIR, "ios"));
  assert.ok(swiftFiles.length >= 5, "expected the module + extension Swift sources");
  for (const file of swiftFiles) {
    const source = fs.readFileSync(file, "utf8");
    assert.ok(
      !/\bprint\(|\bNSLog\(|os_log|Logger\(/.test(source),
      `${path.relative(MODULE_DIR, file)} must not log`,
    );
  }
});

test("supervised Single App Mode is OS-verified, never inferred from env vars", () => {
  const moduleSwift = fs.readFileSync(
    path.join(MODULE_DIR, "ios", "AivoFocusModule.swift"),
    "utf8",
  );
  assert.ok(
    moduleSwift.includes("requestGuidedAccessSession"),
    "the OS request is the only path to Single App Mode",
  );
  assert.ok(moduleSwift.includes("E_NOT_SUPERVISED"), "honest typed refusal must exist");
  assert.ok(
    !moduleSwift.includes("ProcessInfo.processInfo.environment"),
    "supervision must never be inferred from environment variables",
  );
});

/* ----------------------------- Plugin shape ----------------------------- */

test("plugin loads as a function and its Family Controls entitlement key is canonical", () => {
  assert.equal(typeof plugin, "function");
  assert.equal(plugin.FAMILY_CONTROLS_ENTITLEMENT, "com.apple.developer.family-controls");
});
