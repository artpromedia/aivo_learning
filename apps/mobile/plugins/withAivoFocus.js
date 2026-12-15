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
 *  - config.extra.eas.build.experimental.ios.appExtensions is populated
 *    so EAS Build can provision credentials per extension bundle id.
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
 *
 * RELEASE SCOPE (packages/mobile-store-contract MOBILE_RELEASE_PROFILES): the
 * FIRST store release is the "initial" profile — Core AIVO Learning without
 * AIVO Focus. Two things make that provable rather than hoped for:
 *
 *  1. ENTITLEMENTS + EXTENSIONS are added only when AIVO_FOCUS_IOS=1 (below).
 *  2. THE NATIVE MODULE ITSELF is un-autolinked by default. Expo autolinking
 *     discovers a local module by the presence of `expo-module.config.json`
 *     (expo-modules-autolinking EXPO_MODULE_CONFIG_FILENAMES), so the
 *     committed file is `expo-module.config.future.json` and this plugin
 *     MATERIALIZES the real name at prebuild only for a Focus-enabled
 *     profile. Without that step `modules/aivo-focus/ios/*.swift` — which
 *     `import FamilyControls`, `ManagedSettings` and `DeviceActivity` — is
 *     never compiled into the archive at all.
 *
 *     Gating only the entitlements would have left the whole Family Controls
 *     stack linked into a binary no screen can reach: exactly the "dormant
 *     native functionality" the first-release scope forbids, and a far worse
 *     review risk than a missing entitlement (the frameworks are visible to
 *     static analysis whether or not an entitlement authorizes them).
 *
 * The two flags must AGREE. A half-configured build (native on, JS off, or the
 * reverse) is refused by assertReleaseScopeEnv rather than silently resolved —
 * see the scope check in the plugin body.
 */
const { withDangerousMod, withEntitlementsPlist, withXcodeProject } = require("expo/config-plugins");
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
    // One catalog per supported app locale (audit F13) — keep in lockstep
    // with apps/web/messages/*.json.
    resources: [
      "en.lproj/Localizable.strings",
      "ja.lproj/Localizable.strings",
      "fr.lproj/Localizable.strings",
      "pt.lproj/Localizable.strings",
      "de.lproj/Localizable.strings",
    ],
  },
  {
    name: "AivoFocusShieldAction",
    bundleSuffix: "ShieldAction",
    extensionPoint: "com.apple.ManagedSettingsUI.shield-action-service",
    // AivoFocusAppGroup.swift: the action extension records the adult-help
    // tap into App Group storage (its only real capability — audit F13).
    sources: ["ShieldActionExtension.swift", "AivoFocusAppGroup.swift"],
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

  // Every path carries the target's folder (relative to ios/). The xcode lib
  // looks up an existing file reference, and an existing build file, by path
  // alone. With bare names, the second target that listed
  // AivoFocusAppGroup.swift reused the first target's reference and build
  // file: one build file in two Sources phases and one reference in two
  // groups, which CocoaPods refuses to save ("no parent for object") and
  // which would compile one target's copy into both. A path with the folder
  // in it is unique per target, so each target gets its own reference, in its
  // own group, and its own build file for its own copy.
  const inTargetFolder = (file) => `${target.name}/${file}`;
  const sources = target.sources.map(inTargetFolder);
  const resources = target.resources.map(inTargetFolder);
  const groupFiles = [
    ...sources,
    ...resources,
    inTargetFolder(`${target.name}-Info.plist`),
    inTargetFolder(`${target.name}.entitlements`),
  ];
  const group = proj.addPbxGroup(groupFiles, target.name);
  // The group is a name only: its children already carry the folder, and a
  // group path on top would resolve them to <target>/<target>/<file>.
  delete group.pbxGroup.path;
  const mainGroupId = proj.getFirstProject().firstProject.mainGroup;
  proj.addToPbxGroup(group.uuid, mainGroupId);

  const nativeTarget = proj.addTarget(
    target.name,
    "app_extension",
    target.name,
    `${appBundleId}.${target.bundleSuffix}`,
  );
  proj.addBuildPhase(sources, "PBXSourcesBuildPhase", "Sources", nativeTarget.uuid);
  proj.addBuildPhase(resources, "PBXResourcesBuildPhase", "Resources", nativeTarget.uuid);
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

/**
 * The whole Xcode project step: the three extension targets, with the fixed id
 * sequence. The mod in the plugin body calls this and changes nothing else in
 * the project, so the contract test runs the same step on a small project
 * without the Expo CLI.
 */
function addExtensionTargets(proj, appBundleId, marketingVersion) {
  withDeterministicUuids(proj, () => {
    ensureDependencySections(proj);
    for (const target of EXTENSION_TARGETS) {
      addExtensionTarget(proj, target, appBundleId, marketingVersion);
    }
    removeEmptyCopyFilesPhases(proj);
  });
}

/** Module-config filenames: the committed future name, and the name Expo
 * autolinking actually discovers. Kept here so the audit can assert both. */
const MODULE_CONFIG_FUTURE = "expo-module.config.future.json";
const MODULE_CONFIG_ACTIVE = "expo-module.config.json";

/**
 * Refuse the inconsistent flag states rather than picking a winner.
 *
 * Mirrors assertReleaseScopeEnv in @aivo/mobile-store-contract (this plugin is
 * plain CommonJS run by the Expo CLI and cannot import the TS package; the
 * contract test pins the two implementations to the same rules).
 */
function assertScopeFlags(env) {
  const js = (env.EXPO_PUBLIC_FOCUS_ENABLED ?? "").trim();
  const native = (env.AIVO_FOCUS_IOS ?? "").trim();
  if (js !== "" && js !== "true" && js !== "false") {
    throw new Error(
      `withAivoFocus: EXPO_PUBLIC_FOCUS_ENABLED must be exactly "true" or "false" (got "${js}") — ` +
        "release scope is never inferred from loose truthiness.",
    );
  }
  if (native !== "" && native !== "1" && native !== "0") {
    throw new Error(
      `withAivoFocus: AIVO_FOCUS_IOS must be exactly "1" or "0" (got "${native}") — ` +
        "the prebuild gate is not a truthiness test.",
    );
  }
  const jsOn = js === "true";
  const nativeOn = native === "1";
  if (nativeOn && !jsOn) {
    throw new Error(
      "withAivoFocus: AIVO_FOCUS_IOS=1 with EXPO_PUBLIC_FOCUS_ENABLED!=true would ship Family " +
        "Controls entitlements, three Focus app-extension targets and the FamilyControls/" +
        "ManagedSettings/DeviceActivity native module for a feature no screen can reach. " +
        "Dormant native functionality is refused by the first-release scope — set both flags or neither " +
        "(build profile `production-focus-future` in eas.json sets both).",
    );
  }
  if (jsOn && !nativeOn) {
    throw new Error(
      "withAivoFocus: EXPO_PUBLIC_FOCUS_ENABLED=true with AIVO_FOCUS_IOS!=1 would ship a reachable " +
        "iOS Focus Center whose device controls cannot work, plus a paywall for a store product with " +
        "no App Store Connect record. Set both flags or neither.",
    );
  }
  return jsOn && nativeOn;
}

module.exports = function withAivoFocus(config) {
  // RELEASE GATE (docs/mobile-app/22-ios-family-controls.md + the release-scope
  // note in this file's header): store-distribution signing fails until Apple
  // grants the Family Controls distribution entitlement, AND the first store
  // release deliberately excludes Focus entirely. Entitlements, extension
  // targets and the native module are added only when the profile opts in with
  // BOTH flags.
  if (!assertScopeFlags(process.env)) {
    console.warn(
      "withAivoFocus: skipped (initial release scope) — iOS ships without Focus " +
        "entitlements, extension targets or the FamilyControls native module. " +
        "Build profile `production-focus-future` enables them.",
    );
    return config;
  }
  const appBundleId = config.ios && config.ios.bundleIdentifier;
  if (!appBundleId) {
    throw new Error("withAivoFocus: ios.bundleIdentifier must be set in app.json");
  }
  const marketingVersion = config.version || "1.0.0";

  // EAS needs extension metadata before prebuild creates the Xcode targets.
  // Keep unrelated metadata (especially projectId) and avoid duplicates.
  const extra = config.extra || {};
  const eas = extra.eas || {};
  const build = eas.build || {};
  const experimental = build.experimental || {};
  const ios = experimental.ios || {};
  const existingExtensions = ios.appExtensions || [];
  config.extra = {
    ...extra,
    eas: {
      ...eas,
      build: {
        ...build,
        experimental: {
          ...experimental,
          ios: {
            ...ios,
            appExtensions: [
              ...existingExtensions.filter(
                (extension) => !EXTENSION_TARGETS.some((target) => target.name === extension.targetName),
              ),
              ...EXTENSION_TARGETS.map((target) => ({
                targetName: target.name,
                bundleIdentifier: `${appBundleId}.${target.bundleSuffix}`,
                entitlements: {
                  [FAMILY_CONTROLS_ENTITLEMENT]: true,
                  [APP_GROUPS_ENTITLEMENT]: [APP_GROUP],
                },
              })),
            ],
          },
        },
      },
    },
  };

  // Materialize the Expo module config so autolinking discovers the native
  // module. This runs during prebuild's dangerous-mod phase, i.e. BEFORE
  // `pod install` resolves modules, which is the only window where writing the
  // file still changes what gets compiled. The written file is gitignored:
  // expo-module.config.future.json is the committed source of truth.
  config = withDangerousMod(config, [
    "ios",
    (cfg) => {
      const moduleDir = path.join(cfg.modRequest.projectRoot, "modules", "aivo-focus");
      const future = path.join(moduleDir, MODULE_CONFIG_FUTURE);
      const active = path.join(moduleDir, MODULE_CONFIG_ACTIVE);
      if (!fs.existsSync(future)) {
        throw new Error(
          `withAivoFocus: missing ${future}. The Focus native module cannot be linked without ` +
            "its committed module config; restore it from git rather than hand-writing one.",
        );
      }
      fs.copyFileSync(future, active);
      console.warn(
        "withAivoFocus: materialized modules/aivo-focus/expo-module.config.json — this build " +
          "LINKS FamilyControls/ManagedSettings/DeviceActivity. Never use this profile for the " +
          "first store release.",
      );
      return cfg;
    },
  ]);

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

    addExtensionTargets(proj, appBundleId, marketingVersion);

    return cfg;
  });

  return config;
};

// Exported for the contract test (single source of truth assertions).
module.exports.APP_GROUP = APP_GROUP;
module.exports.EXTENSION_TARGETS = EXTENSION_TARGETS;
module.exports.FAMILY_CONTROLS_ENTITLEMENT = FAMILY_CONTROLS_ENTITLEMENT;
module.exports.addExtensionTargets = addExtensionTargets;
