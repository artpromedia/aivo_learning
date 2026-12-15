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
import os from "node:os";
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

for (const [nativeFlag, jsFlag] of [
  ["", "false"],
  ["1", "false"],
  ["", "true"],
  ["1", "true"],
]) {
  test(`EAS extension metadata is gated by both Focus flags (${nativeFlag}, ${jsFlag})`, (t) => {
    const previousNative = process.env.AIVO_FOCUS_IOS;
    const previousJs = process.env.EXPO_PUBLIC_FOCUS_ENABLED;
    t.after(() => {
      if (previousNative === undefined) delete process.env.AIVO_FOCUS_IOS;
      else process.env.AIVO_FOCUS_IOS = previousNative;
      if (previousJs === undefined) delete process.env.EXPO_PUBLIC_FOCUS_ENABLED;
      else process.env.EXPO_PUBLIC_FOCUS_ENABLED = previousJs;
    });
    process.env.AIVO_FOCUS_IOS = nativeFlag;
    process.env.EXPO_PUBLIC_FOCUS_ENABLED = jsFlag;
    const config = {
      name: "AIVO",
      slug: "aivo",
      ios: { bundleIdentifier: "com.aivolearning.aivo" },
      extra: { eas: { projectId: "existing-project-id" } },
    };
    if ((nativeFlag === "1") !== (jsFlag === "true")) {
      assert.throws(() => plugin(config), /withAivoFocus:/);
      assert.deepEqual(config.extra, { eas: { projectId: "existing-project-id" } });
      return;
    }
    const result = plugin(config);
    assert.equal(result.extra.eas.projectId, "existing-project-id");
    if (nativeFlag !== "1") {
      assert.equal(result, config);
      assert.equal(result.extra.eas.build, undefined);
      return;
    }
    assert.deepEqual(
      result.extra.eas.build.experimental.ios.appExtensions,
      ["DeviceActivityMonitor", "ShieldConfiguration", "ShieldAction"].map((suffix) => ({
        targetName: `AivoFocus${suffix}`,
        bundleIdentifier: `com.aivolearning.aivo.${suffix}`,
        entitlements: {
          "com.apple.developer.family-controls": true,
          "com.apple.security.application-groups": ["group.com.aivolearning.aivo.focus"],
        },
      })),
    );
    assert.equal(result.ios.appExtensions, undefined);

    const unrelatedExtension = { targetName: "OtherExtension", bundleIdentifier: "com.example.other" };
    result.extra.other = "preserved";
    result.extra.eas.build.other = "preserved";
    result.extra.eas.build.experimental.other = "preserved";
    result.extra.eas.build.experimental.ios.other = "preserved";
    result.extra.eas.build.experimental.ios.appExtensions.push(unrelatedExtension);
    const repeated = plugin(result);
    assert.equal(repeated.extra.eas.projectId, "existing-project-id");
    assert.equal(repeated.extra.other, "preserved");
    assert.equal(repeated.extra.eas.build.other, "preserved");
    assert.equal(repeated.extra.eas.build.experimental.other, "preserved");
    assert.equal(repeated.extra.eas.build.experimental.ios.other, "preserved");
    assert.equal(repeated.extra.eas.build.experimental.ios.appExtensions.length, 4);
    assert.deepEqual(repeated.extra.eas.build.experimental.ios.appExtensions[0], unrelatedExtension);
    const expectedExtensions = structuredClone(repeated.extra.eas.build.experimental.ios.appExtensions);
    assert.deepEqual(
      plugin(repeated).extra.eas.build.experimental.ios.appExtensions,
      expectedExtensions,
    );

    const withoutExtra = plugin({
      name: "AIVO",
      slug: "aivo",
      ios: { bundleIdentifier: "com.example.custom" },
    });
    assert.deepEqual(
      withoutExtra.extra.eas.build.experimental.ios.appExtensions.map(
        (extension: { bundleIdentifier: string }) => extension.bundleIdentifier,
      ),
      ["DeviceActivityMonitor", "ShieldConfiguration", "ShieldAction"].map(
        (suffix) => `com.example.custom.${suffix}`,
      ),
    );
  });
}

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

/* -------------------- Plugin output: the Xcode project -------------------- */

const FIXTURE_PROJECT = path.join(HERE, "fixtures", "single-app-target.pbxproj");
const bare = (value: unknown) => String(value ?? "").replace(/^"|"$/g, "");

/**
 * The plugin's whole Xcode step, run on a project with one app target and read
 * back with the library the plugin writes with. No Expo CLI and no macOS: the
 * defect this guards was only ever seen in `pod install` on a macOS runner.
 */
function withExtensionTargets(projectFile: string) {
  const project = nodeRequire("xcode").project(projectFile).parseSync();
  plugin.addExtensionTargets(project, "com.example.fixture", "1.0.0");
  const objects = project.hash.project.objects;
  const entries = (section: string) =>
    Object.entries(objects[section] ?? {}).filter(([key]) => !key.endsWith("_comment"));
  return { project, objects, entries };
}

test("no build file is shared between build phases and no file reference between groups", () => {
  const { objects, entries } = withExtensionTargets(FIXTURE_PROJECT);

  // CocoaPods saves this project in its post-install hook and refuses a build
  // file that two build phases list ("no parent for object"). Two extension
  // targets compile AivoFocusAppGroup.swift, which is the case that broke.
  const phasesOf = new Map<string, string[]>();
  for (const section of Object.keys(objects).filter((name) => name.endsWith("BuildPhase"))) {
    for (const [uuid, phase] of entries(section)) {
      for (const file of phase.files ?? []) {
        phasesOf.set(file.value, [...(phasesOf.get(file.value) ?? []), uuid]);
      }
    }
  }
  for (const [uuid, buildFile] of entries("PBXBuildFile")) {
    const phases = phasesOf.get(uuid) ?? [];
    assert.ok(
      phases.length <= 1,
      `build file ${uuid} (${buildFile.fileRef_comment}) is listed by ${phases.length} build phases`,
    );
  }

  // A reference under two groups has no single folder, so the second target
  // would compile the first target's copy. Xcodeproj refuses that as well
  // ("unexpected multiple parents").
  const groupsOf = new Map<string, string[]>();
  for (const [uuid, group] of entries("PBXGroup")) {
    for (const child of group.children ?? []) {
      groupsOf.set(child.value, [...(groupsOf.get(child.value) ?? []), uuid]);
    }
  }
  for (const [uuid, reference] of entries("PBXFileReference")) {
    assert.equal(
      (groupsOf.get(uuid) ?? []).length,
      1,
      `file reference ${uuid} (${bare(reference.path)}) must sit in exactly one group`,
    );
  }
});

test("each extension target builds the files in its own folder", () => {
  const { objects, entries } = withExtensionTargets(FIXTURE_PROJECT);
  const targets = entries("PBXNativeTarget");
  const pathsIn = (target: { buildPhases: { value: string }[] }, section: string) => {
    const phase = target.buildPhases.map((entry) => objects[section]?.[entry.value]).find(Boolean);
    assert.ok(phase, `no ${section}`);
    return phase.files.map((file: { value: string }) =>
      bare(objects.PBXFileReference[objects.PBXBuildFile[file.value].fileRef].path),
    );
  };
  for (const target of plugin.EXTENSION_TARGETS) {
    const found = targets.find(([, entry]) => bare(entry.name) === target.name);
    assert.ok(found, `${target.name}: no such target`);
    // The plugin copies each target's files to ios/<target>/, the shared App
    // Group file included, so that is where each path must point.
    assert.deepEqual(
      pathsIn(found[1], "PBXSourcesBuildPhase"),
      target.sources.map((source: string) => `${target.name}/${source}`),
    );
    assert.deepEqual(
      pathsIn(found[1], "PBXResourcesBuildPhase"),
      target.resources.map((resource: string) => `${target.name}/${resource}`),
    );
  }
});

test("the Xcode step gives the same project every time and changes nothing on a second pass", (t) => {
  const written = withExtensionTargets(FIXTURE_PROJECT).project.writeSync();
  assert.equal(withExtensionTargets(FIXTURE_PROJECT).project.writeSync(), written);

  // A prebuild over an existing ios/ directory parses what the first one wrote.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aivo-focus-pbxproj-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const rewritten = path.join(dir, "project.pbxproj");
  fs.writeFileSync(rewritten, written);
  assert.equal(withExtensionTargets(rewritten).project.writeSync(), written);
});
