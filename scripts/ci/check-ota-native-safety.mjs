#!/usr/bin/env node
// =============================================================================
// scripts/ci/check-ota-native-safety.mjs
// -----------------------------------------------------------------------------
// PRE-PUBLISH OTA safety gate — runs BEFORE `eas update` in the Mobile
// workflow's publish-update job (.github/workflows/mobile.yml). It diffs the
// push range for native-affecting paths and encodes BOTH runtimeVersion
// policies, enforcing whichever apps/mobile/app.json declares:
//
//   * policy == "fingerprint"  → PASS, with an informational note when
//     native-affecting files changed: EAS computes a new native fingerprint,
//     so the OTA is automatically withheld from binaries built before the
//     change (stale binaries keep their embedded bundle; ship a native build
//     to deliver it).
//   * policy != "fingerprint" (appVersion / pinned string / sdkVersion / …)
//     → FAIL (exit 1) when native-affecting files changed in the range
//     WITHOUT the corresponding version bump — publishing would hand an
//     incompatible JS bundle to binaries whose runtimeVersion still matches.
//   * app.json fails to parse → ALWAYS FAIL. A gate that cannot read the
//     policy must not guess.
//
// Native-affecting paths (relative to the repo root):
//   apps/mobile/package.json        (only when a dependency section changed)
//   apps/mobile/package-lock.json
//   apps/mobile/app.json
//   apps/mobile/app.config.{js,ts,mjs,cjs,json}
//   apps/mobile/eas.json
//   apps/mobile/plugins/**
//   apps/mobile/android/**  apps/mobile/ios/**   (if present — CNG project)
//
// CLI:  node scripts/ci/check-ota-native-safety.mjs --base <sha> --head <sha>
//                                                   [--repo <dir>]
//       --base may be empty or all-zeros (branch-create push): head^ is used.
//
// Unit tests: scripts/ci/__tests__/check-ota-native-safety.test.mjs (node:test)
// exercise the exported pure functions with fixture JSON strings plus a
// scratch-git CLI smoke test. The module only runs main() when invoked
// directly, so importing it for tests has no side effects.
// =============================================================================

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(__dirname, "..", "..");

export const MOBILE_DIR = "apps/mobile";
export const APP_JSON_PATH = `${MOBILE_DIR}/app.json`;
export const PACKAGE_JSON_PATH = `${MOBILE_DIR}/package.json`;

/**
 * Classify a repo-relative path.
 * @returns {"package-json"|"native"|null} "package-json" needs the extra
 * dependency-section comparison; "native" is native-affecting outright;
 * null is OTA-safe.
 */
export function classifyPath(p) {
  if (p === PACKAGE_JSON_PATH) return "package-json";
  if (p === `${MOBILE_DIR}/package-lock.json`) return "native";
  if (p === APP_JSON_PATH) return "native";
  if (/^apps\/mobile\/app\.config\.(js|ts|mjs|cjs|json)$/.test(p)) return "native";
  if (p === `${MOBILE_DIR}/eas.json`) return "native";
  if (p.startsWith(`${MOBILE_DIR}/plugins/`)) return "native";
  // Local Expo native modules (Kotlin/Swift sources, e.g. modules/lesson-lock)
  // compile into the binary — never OTA-shippable.
  if (p.startsWith(`${MOBILE_DIR}/modules/`)) return "native";
  // patch-package patches rewrite installed node_modules (potentially native
  // build tooling or native sources) at install time.
  if (p.startsWith(`${MOBILE_DIR}/patches/`)) return "native";
  if (p.startsWith(`${MOBILE_DIR}/android/`)) return "native";
  if (p.startsWith(`${MOBILE_DIR}/ios/`)) return "native";
  return null;
}

const DEP_SECTIONS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies", "overrides"];

/**
 * True when any dependency section of apps/mobile/package.json differs between
 * base and head. Script/metadata-only edits are OTA-safe. Unparsable or
 * missing sides are treated as changed (fail-closed).
 */
export function dependencySectionsChanged(basePackageJsonText, headPackageJsonText) {
  if (basePackageJsonText == null || headPackageJsonText == null) return true;
  let base;
  let head;
  try {
    base = JSON.parse(basePackageJsonText);
    head = JSON.parse(headPackageJsonText);
  } catch {
    return true;
  }
  return DEP_SECTIONS.some(
    (s) => JSON.stringify(base?.[s] ?? null) !== JSON.stringify(head?.[s] ?? null),
  );
}

function runtimeVersionOf(appJson) {
  return appJson?.expo?.runtimeVersion;
}

function policyLabel(rv) {
  if (rv == null) return "(unset — SDK default)";
  if (typeof rv === "string") return `pinned string "${rv}"`;
  if (typeof rv === "object" && typeof rv.policy === "string") return `policy "${rv.policy}"`;
  return JSON.stringify(rv);
}

/**
 * Pure decision core (unit-tested with fixture strings — no git, no fs).
 *
 * @param {object} input
 * @param {string} input.headAppJsonText        apps/mobile/app.json at head (required)
 * @param {string|null} input.baseAppJsonText   apps/mobile/app.json at base (null if absent)
 * @param {string[]} input.changedFiles         repo-relative changed paths in the range
 * @param {string|null} [input.basePackageJsonText] apps/mobile/package.json at base
 * @param {string|null} [input.headPackageJsonText] apps/mobile/package.json at head
 * @returns {{ ok: boolean, failures: string[], notes: string[], nativeChanged: string[] }}
 */
export function evaluateOtaSafety({
  headAppJsonText,
  baseAppJsonText,
  changedFiles,
  basePackageJsonText = null,
  headPackageJsonText = null,
}) {
  const failures = [];
  const notes = [];

  // (b) an unparsable app.json ALWAYS fails — the gate cannot know the policy.
  let head;
  try {
    head = JSON.parse(headAppJsonText);
  } catch (err) {
    return {
      ok: false,
      failures: [`${APP_JSON_PATH} failed to parse at head: ${err?.message ?? err}. Refusing to publish an OTA whose runtimeVersion policy is unknowable.`],
      notes,
      nativeChanged: [],
    };
  }

  // Collect native-affecting changes; package.json only counts when a
  // dependency section actually changed.
  const nativeChanged = [];
  for (const file of changedFiles) {
    const kind = classifyPath(file);
    if (kind === "native") nativeChanged.push(file);
    else if (kind === "package-json") {
      if (dependencySectionsChanged(basePackageJsonText, headPackageJsonText)) {
        nativeChanged.push(`${file} (dependency sections changed)`);
      } else {
        notes.push(`${file} changed but no dependency section differs — treated as OTA-safe.`);
      }
    }
  }

  const headRv = runtimeVersionOf(head);
  const isFingerprint = typeof headRv === "object" && headRv !== null && headRv.policy === "fingerprint";

  if (isFingerprint) {
    // (a) fingerprint policy: never blocks. EAS hashes the native layer per
    // build/update, so an incompatible OTA physically cannot reach a stale
    // binary — it is withheld, not crashed on.
    if (nativeChanged.length > 0) {
      notes.push(
        `Native-affecting files changed in this range: ${nativeChanged.join(", ")}. ` +
          `SAFE under the "fingerprint" runtimeVersion policy: EAS computes a new native fingerprint for this update, so it is WITHHELD from binaries built before the change. ` +
          `Installed apps keep working on their embedded bundle; run a native build + store release to deliver these changes (Actions -> Mobile -> build).`,
      );
    } else {
      notes.push("JS/asset-only range under the fingerprint policy — this OTA reaches every installed binary.");
    }
    return { ok: true, failures, notes, nativeChanged };
  }

  // Non-fingerprint policy declared in app.json — the gate enforces the
  // manual-bump contract that policy implies.
  const label = policyLabel(headRv);
  if (nativeChanged.length === 0) {
    notes.push(`runtimeVersion ${label} (not fingerprint), but no native-affecting files changed in this range — OTA is compatible.`);
    return { ok: true, failures, notes, nativeChanged };
  }

  let base = null;
  if (baseAppJsonText != null) {
    try {
      base = JSON.parse(baseAppJsonText);
    } catch {
      base = null; // unreadable base → cannot prove a bump → fail below
    }
  }

  let bumped = false;
  let bumpWhat = "";
  if (base != null) {
    const baseRv = runtimeVersionOf(base);
    if (typeof headRv === "string" || typeof baseRv === "string") {
      bumped = JSON.stringify(baseRv) !== JSON.stringify(headRv);
      bumpWhat = "the pinned runtimeVersion string";
    } else if (headRv?.policy === "appVersion") {
      bumped = base?.expo?.version !== head?.expo?.version;
      bumpWhat = "expo.version (appVersion policy)";
    } else if (headRv?.policy === "sdkVersion") {
      bumped = base?.expo?.sdkVersion !== head?.expo?.sdkVersion;
      bumpWhat = "expo.sdkVersion (sdkVersion policy)";
    } else {
      // Unknown/other manual policy: accept either a runtimeVersion change or
      // a version change as the bump signal.
      bumped =
        JSON.stringify(baseRv) !== JSON.stringify(headRv) || base?.expo?.version !== head?.expo?.version;
      bumpWhat = "runtimeVersion/expo.version";
    }
  }

  if (bumped) {
    notes.push(
      `Native-affecting files changed (${nativeChanged.join(", ")}) and ${bumpWhat} was bumped — EAS will withhold this OTA from binaries on the old runtimeVersion. Ship a native build so devices catch up.`,
    );
    return { ok: true, failures, notes, nativeChanged };
  }

  failures.push(
    `runtimeVersion ${label} is NOT "fingerprint" and native-affecting files changed in this range without a version bump: ${nativeChanged.join(", ")}. ` +
      `Publishing would serve an incompatible JS bundle to binaries whose runtimeVersion still matches. ` +
      `Fix: switch app.json to { "runtimeVersion": { "policy": "fingerprint" } } (repo standard — see apps/mobile/DEPLOYMENT.md), or bump the version that drives the declared policy in the same push, then re-run.`,
  );
  return { ok: false, failures, notes, nativeChanged };
}

// ----------------------------------------------------------------------------- CLI

function git(repoRoot, args) {
  const res = spawnSync("git", args, { cwd: repoRoot, encoding: "utf8" });
  return { status: res.status ?? 1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

function gitShow(repoRoot, ref, file) {
  const res = git(repoRoot, ["show", `${ref}:${file}`]);
  return res.status === 0 ? res.stdout : null;
}

function parseArgs(argv) {
  const args = { base: "", head: "", repo: DEFAULT_REPO_ROOT };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--base") args.base = argv[++i] ?? "";
    else if (argv[i] === "--head") args.head = argv[++i] ?? "";
    else if (argv[i] === "--repo") args.repo = resolve(argv[++i] ?? ".");
  }
  return args;
}

export function main(argv = process.argv.slice(2)) {
  const { base: rawBase, head, repo } = parseArgs(argv);
  if (!head) {
    console.error("::error title=OTA native-safety gate::--head <sha> is required.");
    return 1;
  }
  // Branch-create pushes report an all-zeros `before`; fall back to head^.
  const base = !rawBase || /^0+$/.test(rawBase) ? `${head}^` : rawBase;

  const diff = git(repo, ["diff", "--name-only", base, head]);
  if (diff.status !== 0) {
    console.error(
      `::error title=OTA native-safety gate::git diff ${base}..${head} failed (${diff.stderr.trim()}). The gate needs full history (checkout fetch-depth: 0) and must not silently pass.`,
    );
    return 1;
  }
  const changedFiles = diff.stdout.split("\n").map((l) => l.trim()).filter(Boolean);

  // Head content from git (exact SHA), falling back to the working tree.
  let headAppJsonText = gitShow(repo, head, APP_JSON_PATH);
  if (headAppJsonText == null) {
    try {
      headAppJsonText = readFileSync(resolve(repo, APP_JSON_PATH), "utf8");
    } catch {
      console.error(`::error title=OTA native-safety gate::${APP_JSON_PATH} not readable at ${head} or in the working tree.`);
      return 1;
    }
  }
  const baseAppJsonText = gitShow(repo, base, APP_JSON_PATH);
  const headPackageJsonText = gitShow(repo, head, PACKAGE_JSON_PATH);
  const basePackageJsonText = gitShow(repo, base, PACKAGE_JSON_PATH);

  const result = evaluateOtaSafety({
    headAppJsonText,
    baseAppJsonText,
    changedFiles,
    basePackageJsonText,
    headPackageJsonText,
  });

  for (const note of result.notes) console.log(`::notice title=OTA native-safety gate::${note}`);
  for (const failure of result.failures) console.error(`::error title=OTA native-safety gate::${failure}`);
  console.log(
    result.ok
      ? `OTA native-safety gate: PASS (${result.nativeChanged.length} native-affecting change(s) in ${base}..${head}).`
      : `OTA native-safety gate: FAIL — publish blocked before eas update.`,
  );
  return result.ok ? 0 : 1;
}

const invokedDirectly =
  process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (invokedDirectly) {
  process.exit(main());
}
