/**
 * Expo config plugin for AIVO Focus on iOS (Family Controls stack).
 *
 * Prebuild-time changes the native module (modules/aivo-focus) needs:
 *  - Main target entitlements: com.apple.developer.family-controls + the
 *    App Group (group.com.aivolearning.aivo.focus) that carries the
 *    on-device FamilyActivity selection and app↔extension reconciliation.
 *  - Three app-extension targets in the generated Xcode project, with
 *    sources copied from modules/aivo-focus/ios/targets:
 *      AivoFocusDeviceActivityMonitor  (com.aivolearning.aivo.DeviceActivityMonitor)
 *      AivoFocusShieldConfiguration    (com.aivolearning.aivo.ShieldConfiguration)
 *      AivoFocusShieldAction           (com.aivolearning.aivo.ShieldAction)
 *    Each gets its own Info.plist (NSExtension point) and entitlements
 *    (Family Controls + the same App Group).
 *  - config.ios.appExtensions is populated so EAS Build can provision
 *    credentials per extension bundle id.
 *
 * DETERMINISM: pure function of the config + module sources — no
 * timestamps, no randomness. Generated Xcode object ids come from a fixed
 * counter sequence (A1F0C005…) so repeated prebuilds produce byte-identical
 * projects. IDEMPOTENT: every step is guarded by existing-target /
 * existing-value checks, so re-running never duplicates targets, groups,
 * phases or entitlement entries.
 *
 * HONESTY NOTE (release gate): adding the Family Controls entitlement here
 * only makes DEVELOPMENT builds work. App Store distribution requires
 * Apple's Family Controls distribution-entitlement approval for the main
 * app AND all three extensions — see docs/mobile-app/22-ios-family-controls.md.
 * Nothing in this plugin may be read as that approval existing.
 */
const { withEntitlementsPlist, withXcodeProject } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const APP_GROUP = "group.com.aivolearning.aivo.focus";
const FAMILY_CONTROLS_ENTITLEMENT = "com.apple.developer.family-controls";
const APP_GROUPS_ENTITLEMENT = "com.apple.security.application-groups";

/** Extension targets — bundle ids derive from the app bundle id. */
const EXTENSION_TARGETS = [
  {
    name: "AivoFocusDeviceActivityMonitor",
    bundleSuffix: "DeviceActivityMonitor",
    extensionPoint: "com.apple.deviceactivity.monitor-extension",
    sources: ["DeviceActivityMonitorExtension.swift", "AivoFocusAppGroup.swift"],
    resources: [],
  },
  {
    name: "AivoFocusShieldConfiguration",
    bundleSuffix: "ShieldConfiguration",
    extensionPoint: "com.apple.ManagedSettingsUI.shield-configuration-service",
    sources: ["ShieldConfigurationExtension.swift"],
    resources: ["en.lproj/Localizable.strings"],
  },
  {
    name: "AivoFocusShieldAction",
    bundleSuffix: "ShieldAction",
    extensionPoint: "com.apple.ManagedSettingsUI.shield-action-service",
    sources: ["ShieldActionExtension.swift"],
    resources: [],
  },
];

function copyDirRecursive(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(src, dest);
    } else {
      fs.copyFileSync(src, dest);
    }
  }
}

/**
 * Replace the xcode lib's random uuid generator with a fixed, collision-
 * checked counter sequence for the duration of `fn` — the reason repeated
 * prebuilds emit byte-identical project files.
 */
function withDeterministicUuids(project, fn) {
  const original = project.generateUuid;
  let counter = 0;
  project.generateUuid = function generateDeterministicUuid() {
    for (;;) {
      const id = `A1F0C005${String(counter).padStart(16, "0")}`;
      counter += 1;
      if (this.allUuids().indexOf(id) < 0) return id;
    }
  };
  try {
    return fn();
  } finally {
    project.generateUuid = original;
  }
}

/**
 * The single-target Expo template ships without PBXTargetDependency /
 * PBXContainerItemProxy sections, and the xcode lib's addTargetDependency
 * silently no-ops when they are missing — the app would then not depend on
 * its extensions. Creating the empty sections first makes the dependency
 * wiring real.
 */
function ensureDependencySections(proj) {
  const objects = proj.hash.project.objects;
  objects.PBXTargetDependency = objects.PBXTargetDependency || {};
  objects.PBXContainerItemProxy = objects.PBXContainerItemProxy || {};
}

/**
 * Every addTarget('app_extension') call creates a fresh "Copy Files" embed
 * phase on the app target, but all products land in the FIRST one — drop
 * the empty duplicates so the project stays clean and deterministic.
 */
function removeEmptyCopyFilesPhases(proj) {
  const phases = proj.hash.project.objects.PBXCopyFilesBuildPhase || {};
  const emptyUuids = new Set();
  for (const key of Object.keys(phases)) {
    if (key.endsWith("_comment")) continue;
    const phase = phases[key];
    if (
      phase &&
      phase.dstSubfolderSpec === 13 &&
      Array.isArray(phase.files) &&
      phase.files.length === 0
    ) {
      emptyUuids.add(key);
      delete phases[key];
      delete phases[`${key}_comment`];
    }
  }
  if (emptyUuids.size === 0) return;
  const nativeTargets = proj.pbxNativeTargetSection();
  for (const key of Object.keys(nativeTargets)) {
    if (key.endsWith("_comment")) continue;
    const target = nativeTargets[key];
    if (target && Array.isArray(target.buildPhases)) {
      target.buildPhases = target.buildPhases.filter((p) => !emptyUuids.has(p.value));
    }
  }
}

/**
 * Quote-tolerant existing-target check. The xcode lib writes target names
 * quoted ('"Name"') and its own pbxTargetByName misses them after a
 * re-parse, which would wreck idempotency on non-clean prebuilds.
 */
function hasNativeTarget(proj, name) {
  const section = proj.pbxNativeTargetSection();
  for (const key of Object.keys(section)) {
    if (key.endsWith("_comment")) continue;
    const target = section[key];
    if (target && (target.name === name || target.name === `"${name}"`)) return true;
  }
  return false;
}

function addExtensionTarget(proj, target, appBundleId, marketingVersion) {
  // Idempotency guard: never create the same target twice.
  if (hasNativeTarget(proj, target.name)) return;

  const groupFiles = [
    ...target.sources,
    ...target.resources,
    `${target.name}-Info.plist`,
    `${target.name}.entitlements`,
  ];
  const group = proj.addPbxGroup(groupFiles, target.name, target.name);
  const mainGroupId = proj.getFirstProject().firstProject.mainGroup;
  proj.addToPbxGroup(group.uuid, mainGroupId);

  const nativeTarget = proj.addTarget(
    target.name,
    "app_extension",
    target.name,
    `${appBundleId}.${target.bundleSuffix}`,
  );
  proj.addBuildPhase(target.sources, "PBXSourcesBuildPhase", "Sources", nativeTarget.uuid);
  proj.addBuildPhase(target.resources, "PBXResourcesBuildPhase", "Resources", nativeTarget.uuid);
  proj.addBuildPhase([], "PBXFrameworksBuildPhase", "Frameworks", nativeTarget.uuid);

  // addTarget seeds Debug/Release configurations keyed by PRODUCT_NAME;
  // finish them (plist path, entitlements, iOS 16 floor for the Family
  // Controls / DeviceActivity / ManagedSettingsUI frameworks).
  const configurations = proj.pbxXCBuildConfigurationSection();
  for (const key of Object.keys(configurations)) {
    const entry = configurations[key];
    if (!entry || typeof entry !== "object" || !entry.buildSettings) continue;
    const settings = entry.buildSettings;
    if (settings.PRODUCT_NAME !== `"${target.name}"`) continue;
    settings.INFOPLIST_FILE = `"${target.name}/${target.name}-Info.plist"`;
    settings.CODE_SIGN_ENTITLEMENTS = `"${target.name}/${target.name}.entitlements"`;
    settings.GENERATE_INFOPLIST_FILE = "NO";
    settings.IPHONEOS_DEPLOYMENT_TARGET = "16.0";
    settings.TARGETED_DEVICE_FAMILY = `"1,2"`;
    settings.SWIFT_VERSION = "5.0";
    settings.MARKETING_VERSION = `"${marketingVersion}"`;
    settings.CURRENT_PROJECT_VERSION = "1";
  }
}

module.exports = function withAivoFocus(config) {
  // RELEASE GATE (docs/mobile-app/22-ios-family-controls.md): store-distribution
  // signing fails until Apple grants the Family Controls distribution
  // entitlement, so the entitlements + extension targets are added only when
  // AIVO_FOCUS_IOS=1 (set in eas.json for development builds). Flip the flag
  // on for all profiles once the grant is recorded.
  if (process.env.AIVO_FOCUS_IOS !== "1") {
    console.warn(
      "withAivoFocus: skipped (AIVO_FOCUS_IOS != 1) — iOS ships without Focus " +
        "entitlements/extensions until the Family Controls distribution grant.",
    );
    return config;
  }
  const appBundleId = config.ios && config.ios.bundleIdentifier;
  if (!appBundleId) {
    throw new Error("withAivoFocus: ios.bundleIdentifier must be set in app.json");
  }
  const marketingVersion = config.version || "1.0.0";

  // NOTE ON EXTENSION CREDENTIALS: `ios.appExtensions` is NOT part of the
  // Expo config schema (expo-doctor rejects it as an additional property), so
  // this plugin does not write it. The three extension targets are created
  // below with their own bundle ids and entitlements files in the generated
  // Xcode project; their App Group + Family Controls credentials are
  // provisioned as an operator step (EAS dashboard / credentials.json) —
  // documented in docs/mobile-app/22-ios-family-controls.md alongside the
  // Family Controls distribution-entitlement request.
  config.ios = config.ios || {};

  // Main target entitlements — additive only; associated domains, push and
  // any other existing entitlements pass through untouched.
  config = withEntitlementsPlist(config, (cfg) => {
    const entitlements = cfg.modResults;
    entitlements[FAMILY_CONTROLS_ENTITLEMENT] = true;
    const groups = Array.isArray(entitlements[APP_GROUPS_ENTITLEMENT])
      ? entitlements[APP_GROUPS_ENTITLEMENT]
      : [];
    if (!groups.includes(APP_GROUP)) groups.push(APP_GROUP);
    entitlements[APP_GROUPS_ENTITLEMENT] = groups;
    return cfg;
  });

  // Extension targets in the generated Xcode project.
  config = withXcodeProject(config, (cfg) => {
    const proj = cfg.modResults;
    const iosRoot = cfg.modRequest.platformProjectRoot;
    const moduleIosDir = path.join(
      cfg.modRequest.projectRoot,
      "modules",
      "aivo-focus",
      "ios",
    );

    for (const target of EXTENSION_TARGETS) {
      const srcDir = path.join(moduleIosDir, "targets", target.name);
      if (!fs.existsSync(srcDir)) {
        throw new Error(`withAivoFocus: missing extension sources at ${srcDir}`);
      }
      const destDir = path.join(iosRoot, target.name);
      copyDirRecursive(srcDir, destDir);
      // The monitor extension compiles the shared App Group file so store
      // ids/keys and shield logic can never drift from the app side.
      if (target.sources.includes("AivoFocusAppGroup.swift")) {
        fs.copyFileSync(
          path.join(moduleIosDir, "AivoFocusAppGroup.swift"),
          path.join(destDir, "AivoFocusAppGroup.swift"),
        );
      }
    }

    withDeterministicUuids(proj, () => {
      ensureDependencySections(proj);
      for (const target of EXTENSION_TARGETS) {
        addExtensionTarget(proj, target, appBundleId, marketingVersion);
      }
      removeEmptyCopyFilesPhases(proj);
    });

    return cfg;
  });

  return config;
};

// Exported for the contract test (single source of truth assertions).
module.exports.APP_GROUP = APP_GROUP;
module.exports.EXTENSION_TARGETS = EXTENSION_TARGETS;
module.exports.FAMILY_CONTROLS_ENTITLEMENT = FAMILY_CONTROLS_ENTITLEMENT;
