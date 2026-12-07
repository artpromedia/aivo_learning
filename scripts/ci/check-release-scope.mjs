#!/usr/bin/env node
/**
 * check-release-scope.mjs  (pnpm audit:release-scope — release gate)
 *
 * FIRST-RELEASE SCOPE GATE. The initial mobile store submission is Core AIVO
 * Learning: Free/Pro/Premium, every product role, adaptive learning,
 * assessment, learning profile, tutors, progress, privacy and account
 * management. AIVO Focus is deliberately OUT — preserved in the tree, shipped
 * only by the `production-focus-future` build profile.
 *
 * This gate proves the exclusion of the ARTIFACT, not of the source. Four
 * independent checks, because each covers a leak the others cannot see:
 *
 *   A. AUTOLINK — `modules/aivo-focus/expo-module.config.json` must not be
 *      committed. Expo autolinking discovers a local native module by that
 *      exact filename, and modules/aivo-focus/ios/*.swift import
 *      FamilyControls, ManagedSettings and DeviceActivity. With the file
 *      present, EVERY archive links the whole Family Controls stack — with or
 *      without an entitlement authorizing it. Gating only the entitlement
 *      (the state before this gate existed) left exactly that dormant native
 *      functionality in the binary.
 *
 *   B. PROFILES — eas.json store profiles must pin the initial scope:
 *      EXPO_PUBLIC_FOCUS_ENABLED="false" and no AIVO_FOCUS_IOS. The future
 *      profile must set both, so "excluded" never quietly becomes "deleted".
 *
 *   C. NATIVE — the PREBUILT ios/ project must contain none of the native
 *      forbidden tokens (entitlement keys, framework names, extension target
 *      names, the Focus App Group). This is the only check that inspects what
 *      is actually submitted rather than what the config promises. Run
 *      `expo prebuild` first, or pass --prebuild to have this script do it.
 *
 *   D. METADATA — store listing copy must not name a product the binary does
 *      not sell (App Review guideline 2.3, accurate metadata). The Focus
 *      product has no App Store Connect / Play record for this release, so
 *      advertising it offers a purchase that cannot complete.
 *
 * NOT A CHECK, deliberately: "the string aivo.focus.monthly must be absent
 * from the JS bundle". An unreferenced id in a bundle is not a store
 * violation — offering a nonexistent product is. Literal-absence would fail on
 * the drift-locked store-identity mirror and the route-parity table (both of
 * which must keep naming Focus, because the web product still has it), and the
 * only way to pass would be to weaken the gate. Reachability is asserted
 * instead, directly against the shipping modules, by
 * apps/mobile/src/__tests__/release-scope.test.ts (structure) and
 * apps/mobile/src/__tests__/components/release-scope-nav.test.tsx (behaviour).
 *
 * SINGLE SOURCE OF TRUTH: the forbidden-token list and the env-var names are
 * PARSED from packages/mobile-store-contract/src/index.ts. This script never
 * restates them, so the contract cannot drift from its own auditor.
 *
 * SELF-TEST (house auditor pattern): every invocation first replays the
 * committed fixtures in scripts/ci/__fixtures__/release-scope/ through the
 * same scan engine and FAILS CLOSED if a planted violation goes undetected or
 * a clean control is flagged. `--self-test` runs only that phase, verbosely.
 *
 * Flags: --json · --quiet · --self-test · --prebuild (generate ios/ first) ·
 *        --require-native (missing prebuild output is a FINDING, not a skip —
 *        this is what the release workflow uses).
 * Output: .sweep/findings-release-scope.json (house findings shape).
 * Exit: 1 on any finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..", "..");

const SCRIPT_NAME = "check-release-scope";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-release-scope.json");
const FIXTURES_DIR = path.join(ROOT, "scripts", "ci", "__fixtures__", "release-scope");

const MOBILE = path.join(ROOT, "apps", "mobile");
const CONTRACT_SRC = path.join(ROOT, "packages", "mobile-store-contract", "src", "index.ts");
const FOCUS_MODULE_DIR = path.join(MOBILE, "modules", "aivo-focus");
const LESSON_LOCK_MODULE_DIR = path.join(MOBILE, "modules", "lesson-lock");
const IOS_DIR = path.join(MOBILE, "ios");

/** Store profiles that ship the FIRST release. */
const INITIAL_STORE_PROFILES = ["preview", "production"];
/** The preserved future profile. */
const FUTURE_PROFILE = "production-focus-future";

/**
 * Inline exemption marker. A metadata line that CARRIES this marker is
 * documenting the exclusion rather than advertising the feature — the
 * guardrail note in LISTING.md is the intended (and currently only) use.
 * Deliberately verbose so it cannot be typed by accident.
 */
const METADATA_EXEMPT_MARKER = "release-scope:post-v1";

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");
const SELF_TEST_ONLY = args.has("--self-test");
const DO_PREBUILD = args.has("--prebuild");
const REQUIRE_NATIVE = args.has("--require-native");

// ---------------------------------------------------------------------------
// Contract parsing — the token list and flag names come from ONE place.
// ---------------------------------------------------------------------------

/** Parse FIRST_RELEASE_FORBIDDEN_TOKENS out of the contract source. */
export function parseForbiddenTokens(contractSource) {
  const start = contractSource.indexOf("FIRST_RELEASE_FORBIDDEN_TOKENS");
  if (start < 0) return [];
  // The array literal runs to the first "];" after the declaration.
  const end = contractSource.indexOf("];", start);
  const block = contractSource.slice(start, end < 0 ? undefined : end);
  const out = [];
  const entryRe =
    /token:\s*"((?:[^"\\]|\\.)*)"\s*,\s*kind:\s*"(native|metadata)"\s*,\s*why:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = entryRe.exec(block)) !== null) {
    out.push({ token: m[1], kind: m[2], why: m[3] });
  }
  return out;
}

/** Parse a `export const NAME = "value" as const;` string constant. */
export function parseConst(contractSource, name) {
  const m = new RegExp(`${name}\\s*=\\s*"([^"]+)"\\s*as const`).exec(contractSource);
  return m ? m[1] : null;
}

// ---------------------------------------------------------------------------
// Scan engines (shared by the real run and the self-test).
// ---------------------------------------------------------------------------

/**
 * Scan a generated native project tree for forbidden native tokens.
 * `files` is a list of { rel, text } so the self-test can drive it without a
 * real prebuild.
 */
export function scanNativeFiles(files, tokens) {
  const findings = [];
  const native = tokens.filter((t) => t.kind === "native");
  for (const { rel, text } of files) {
    for (const { token, why } of native) {
      let idx = text.indexOf(token);
      if (idx < 0) continue;
      const line = text.slice(0, idx).split("\n").length;
      findings.push({
        severity: "P0",
        file: rel,
        line,
        rule: "native-focus-in-artifact",
        message:
          `first-release artifact contains "${token}" — ${why}. The submitted archive must not ` +
          "carry AIVO Focus in any form; build profile `production-focus-future` is where it ships.",
        evidence: text.split("\n")[line - 1]?.trim().slice(0, 200) ?? "",
      });
    }
  }
  return findings;
}

/**
 * Scan store-listing copy for products/features the release does not ship.
 * A line carrying METADATA_EXEMPT_MARKER documents the exclusion instead of
 * advertising the feature and is not a finding.
 */
export function scanMetadataFiles(files, tokens) {
  const findings = [];
  const meta = tokens.filter((t) => t.kind === "metadata");
  for (const { rel, text } of files) {
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes(METADATA_EXEMPT_MARKER)) continue;
      for (const { token, why } of meta) {
        if (!line.replace(/&amp;/gi, "&").toLowerCase().includes(token.toLowerCase())) continue;
        findings.push({
          severity: "P0",
          file: rel,
          line: i + 1,
          rule: "focus-in-store-metadata",
          message:
            `store metadata names "${token}" — ${why}. App Review guideline 2.3 requires metadata ` +
            "to describe what the binary actually does; the Focus product has no store record for " +
            `this release. Remove the copy, or mark the line "${METADATA_EXEMPT_MARKER}" if it is ` +
            "documenting the exclusion rather than advertising the feature.",
          evidence: line.trim().slice(0, 200),
        });
      }
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// Real-tree checks.
// ---------------------------------------------------------------------------

function checkAutolinkGate() {
  const findings = [];
  for (const name of ["expo-module.config.json", "unimodule.json"]) {
    const p = path.join(FOCUS_MODULE_DIR, name);
    if (fs.existsSync(p)) {
      findings.push({
        severity: "P0",
        file: path.relative(ROOT, p).split(path.sep).join("/"),
        line: 0,
        rule: "focus-module-autolinked",
        message:
          `${name} is present in modules/aivo-focus — Expo autolinking discovers a local native ` +
          "module by that exact filename, so modules/aivo-focus/ios/*.swift (which import " +
          "FamilyControls, ManagedSettings and DeviceActivity) would compile into the submitted " +
          "archive regardless of entitlements. The committed name is expo-module.config.future.json; " +
          "plugins/withAivoFocus.js materializes the active name only for a Focus-enabled profile.",
        evidence: "",
      });
    }
  }
  const future = path.join(FOCUS_MODULE_DIR, "expo-module.config.future.json");
  if (!fs.existsSync(future)) {
    findings.push({
      severity: "P1",
      file: "apps/mobile/modules/aivo-focus/expo-module.config.future.json",
      line: 0,
      rule: "focus-future-config-missing",
      message:
        "the preserved future module config is gone — the brief requires the Focus implementation " +
        "to be preserved behind a future profile, not deleted. Without this file the " +
        "production-focus-future profile can no longer link the native module.",
      evidence: "",
    });
  }
  return findings;
}

/**
 * Decision D8: the Lesson Lock module ships only in the AIVO Pad build. The
 * committed config is expo-module.config.pad.json; plugins/withLessonLock.js
 * writes the discoverable name only when AIVO_LESSON_LOCK_ANDROID=1, and store
 * profiles never set that switch. scripts/ci/check-play-manifest.mjs checks
 * the built APK.
 */
export function checkLessonLockScope({ moduleDir = LESSON_LOCK_MODULE_DIR, eas, switchName }) {
  const findings = [];
  const finding = (severity, file, rule, message) => findings.push({ severity, file, line: 0, rule, message, evidence: "" });
  if (fs.existsSync(path.join(moduleDir, "expo-module.config.json"))) {
    finding("P0", "apps/mobile/modules/lesson-lock/expo-module.config.json", "lesson-lock-autolinked",
      "the active module config is present, so autolinking links the Lesson Lock module (exported device-admin " +
        "receiver, provisioning activity) into every Android build. The committed name is " +
        "expo-module.config.pad.json; plugins/withLessonLock.js writes the active name only for a Pad build.");
  }
  if (!fs.existsSync(path.join(moduleDir, "expo-module.config.pad.json"))) {
    finding("P1", "apps/mobile/modules/lesson-lock/expo-module.config.pad.json", "lesson-lock-pad-config-missing",
      "the AIVO Pad module config is gone, so no build can link Lesson Lock. Decision D8 keeps it for the Pad build.");
  }
  const build = eas?.build ?? {};
  for (const name of INITIAL_STORE_PROFILES) {
    if (build[name]?.env?.[switchName] !== undefined) {
      finding("P0", "apps/mobile/eas.json", "store-profile-lesson-lock",
        `build.${name}.env.${switchName} is set; a store profile must leave it unset so the Play build has no ` +
          "Lesson Lock module, device-admin receiver or lockTaskMode (decision D8).");
    }
  }
  const future = build[FUTURE_PROFILE];
  if (future && future.env?.[switchName] !== "1") {
    finding("P1", "apps/mobile/eas.json", "future-profile-lesson-lock",
      `build.${FUTURE_PROFILE} enables Focus, and Android Focus engages through the Lesson Lock module, so it ` +
        `must set ${switchName}="1" (plugins/withLessonLock.js refuses the build otherwise).`);
  }
  return findings;
}

function checkEasProfiles(focusEnvName, nativeEnvName) {
  const findings = [];
  const rel = "apps/mobile/eas.json";
  let eas;
  try {
    eas = JSON.parse(fs.readFileSync(path.join(MOBILE, "eas.json"), "utf8"));
  } catch (e) {
    return [{
      severity: "P0",
      file: rel,
      line: 0,
      rule: "eas-unreadable",
      message: `eas.json could not be parsed (${e.message}) — release scope cannot be verified`,
      evidence: "",
    }];
  }
  const build = eas.build ?? {};
  for (const name of INITIAL_STORE_PROFILES) {
    const env = build[name]?.env ?? {};
    if (env[focusEnvName] !== "false") {
      findings.push({
        severity: "P0",
        file: rel,
        line: 0,
        rule: "store-profile-scope",
        message:
          `build.${name}.env.${focusEnvName} is ${JSON.stringify(env[focusEnvName] ?? null)}, ` +
          'expected "false" — a store profile must state the initial release scope explicitly ' +
          "so a reader (and this gate) can see what ships without inferring it from a default.",
        evidence: "",
      });
    }
    if (env[nativeEnvName] !== undefined) {
      findings.push({
        severity: "P0",
        file: rel,
        line: 0,
        rule: "store-profile-native-focus",
        message:
          `build.${name}.env.${nativeEnvName} is set — this adds the Family Controls entitlement, ` +
          "three Focus app-extension targets and the FamilyControls native module to a STORE build.",
        evidence: "",
      });
    }
  }
  const future = build[FUTURE_PROFILE];
  if (!future) {
    findings.push({
      severity: "P1",
      file: rel,
      line: 0,
      rule: "future-profile-missing",
      message:
        `build.${FUTURE_PROFILE} is missing — Focus must remain buildable from an explicit future ` +
        "profile. Without it the feature is effectively deleted rather than deferred.",
      evidence: "",
    });
  } else {
    const env = future.env ?? {};
    if (env[focusEnvName] !== "true" || env[nativeEnvName] !== "1") {
      findings.push({
        severity: "P1",
        file: rel,
        line: 0,
        rule: "future-profile-incoherent",
        message:
          `build.${FUTURE_PROFILE} must set ${focusEnvName}="true" AND ${nativeEnvName}="1" — a ` +
          "half-configured future profile cannot actually ship Focus, so the preservation claim " +
          "would be untrue.",
        evidence: "",
      });
    }
  }
  return findings;
}

const NATIVE_SCAN_EXTS = new Set([
  ".plist", ".entitlements", ".pbxproj", ".swift", ".m", ".h", ".mm",
  ".xcconfig", ".json", ".podspec", ".rb", ".xcscheme",
]);
const NATIVE_SKIP_DIRS = new Set(["Pods", "build", ".git", "node_modules", "DerivedData"]);

function collectNativeFiles(dir, base, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!NATIVE_SKIP_DIRS.has(e.name)) collectNativeFiles(full, base, out);
    } else if (e.isFile() && NATIVE_SCAN_EXTS.has(path.extname(e.name))) {
      let text;
      try {
        text = fs.readFileSync(full, "utf8");
      } catch {
        continue;
      }
      out.push({ rel: path.relative(base, full).split(path.sep).join("/"), text });
    }
  }
  return out;
}

function checkNativeArtifact(tokens) {
  if (DO_PREBUILD) {
    fs.rmSync(IOS_DIR, { recursive: true, force: true });
    execFileSync(
      "npx",
      ["expo", "prebuild", "--platform", "ios", "--no-install", "--clean"],
      {
        cwd: MOBILE,
        stdio: QUIET ? "ignore" : "inherit",
        // Prebuild under the FIRST-RELEASE scope explicitly: inheriting a
        // developer shell that happens to export AIVO_FOCUS_IOS=1 would audit
        // the wrong artifact and pass for the wrong reason.
        env: { ...process.env, EXPO_PUBLIC_FOCUS_ENABLED: "false", AIVO_FOCUS_IOS: "" },
      },
    );
  }
  if (!fs.existsSync(IOS_DIR)) {
    if (!REQUIRE_NATIVE) return { findings: [], scanned: 0, skipped: true };
    return {
      findings: [{
        severity: "P0",
        file: "apps/mobile/ios",
        line: 0,
        rule: "native-artifact-missing",
        message:
          "no prebuilt iOS project to audit, and --require-native was set. The release gate must " +
          "inspect the artifact that is actually submitted, not only the config that describes it — " +
          "run `expo prebuild --platform ios` (or pass --prebuild) before this check.",
        evidence: "",
      }],
      scanned: 0,
      skipped: false,
    };
  }
  const files = collectNativeFiles(IOS_DIR, MOBILE);
  return { findings: scanNativeFiles(files, tokens), scanned: files.length, skipped: false };
}

const METADATA_FILES = [
  "apps/mobile/store/appstore/LISTING.md",
  "apps/mobile/store/appstore/APPSTORE-SPEC.md",
  "apps/mobile/store/appstore/AppStore-Phone.html",
  "apps/mobile/store/appstore/AppStore-Tablet.html",
  "apps/mobile/store/playstore/LISTING.md",
  "apps/mobile/store/playstore/PLAYSTORE-SPEC.md",
  "apps/mobile/store/playstore/PlayStore-Phone.html",
  "apps/mobile/store/playstore/PlayStore-Tablet.html",
];

function checkStoreMetadata(tokens) {
  const files = [];
  for (const rel of METADATA_FILES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    files.push({ rel, text: fs.readFileSync(full, "utf8") });
  }
  return { findings: scanMetadataFiles(files, tokens), scanned: files.length };
}

// ---------------------------------------------------------------------------
// Self-test: planted violations must be detected, controls must stay clean.
// ---------------------------------------------------------------------------

const FIXTURE_EXPECTATIONS = [
  { file: "bad-entitlements.plist", engine: "native", rule: "native-focus-in-artifact", min: 1 },
  { file: "bad-project.pbxproj", engine: "native", rule: "native-focus-in-artifact", min: 2 },
  { file: "bad-listing.md", engine: "metadata", rule: "focus-in-store-metadata", min: 1 },
  { file: "bad-listing-devices.md", engine: "metadata", rule: "focus-in-store-metadata", min: 2 },
  { file: "clean-entitlements.plist", engine: "native", rule: null },
  { file: "clean-listing.md", engine: "metadata", rule: null },
  { file: "exempt-listing.md", engine: "metadata", rule: null },
];

export function runSelfTest(tokens) {
  const problems = [];
  const detail = [];
  if (tokens.length === 0) {
    problems.push(
      "no forbidden tokens parsed from packages/mobile-store-contract — the auditor has nothing " +
        "to look for and would pass everything",
    );
  }
  for (const { file, engine, rule, min } of FIXTURE_EXPECTATIONS) {
    const abs = path.join(FIXTURES_DIR, file);
    let text;
    try {
      text = fs.readFileSync(abs, "utf8");
    } catch {
      problems.push(`fixture missing: scripts/ci/__fixtures__/release-scope/${file}`);
      continue;
    }
    const input = [{ rel: `__fixture__/${file}`, text }];
    const found = engine === "native" ? scanNativeFiles(input, tokens) : scanMetadataFiles(input, tokens);
    if (rule === null) {
      if (found.length !== 0) {
        problems.push(
          `control fixture ${file} was flagged (${found.length} finding(s)) — false positive`,
        );
      } else {
        detail.push(`ok  ${file}: clean control stayed clean`);
      }
      continue;
    }
    const hits = found.filter((f) => f.rule === rule);
    if (hits.length < min) {
      problems.push(
        `planted violation NOT detected: ${file} expected >=${min} ${rule} finding(s), got ${hits.length}`,
      );
    } else {
      detail.push(`ok  ${file}: ${hits.length} ${rule} finding(s)`);
    }
  }
  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------

function writeFindings(findings) {
  const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of findings) summary[f.severity.toLowerCase()] += 1;
  const doc = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: findings.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
      if (a.file !== b.file) return a.file.localeCompare(b.file);
      return (a.line ?? 0) - (b.line ?? 0);
    }),
    summary,
  };
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

function main() {
  let contractSource = "";
  try {
    contractSource = fs.readFileSync(CONTRACT_SRC, "utf8");
  } catch {
    // Fall through: the self-test below fails closed on an empty token list.
  }
  const tokens = parseForbiddenTokens(contractSource);
  const focusEnvName = parseConst(contractSource, "FOCUS_ENABLED_ENV") ?? "EXPO_PUBLIC_FOCUS_ENABLED";
  const nativeEnvName = parseConst(contractSource, "FOCUS_IOS_NATIVE_ENV") ?? "AIVO_FOCUS_IOS";

  const self = runSelfTest(tokens);

  if (SELF_TEST_ONLY) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(
      self.ok
        ? `self-test PASS: ${tokens.length} contract tokens, every planted violation detected, controls clean`
        : `self-test FAIL: ${self.problems.length} problem(s)`,
    );
    process.exit(self.ok ? 0 : 1);
  }

  const findings = [];
  if (!self.ok) {
    // A gate that cannot prove its own detection power must not certify a release.
    for (const p of self.problems) {
      findings.push({
        severity: "P0",
        file: "scripts/ci/check-release-scope.mjs",
        line: 0,
        rule: "self-test",
        message: `release-scope self-test failed — detector broken, gate fails closed: ${p}`,
        evidence: "run `node scripts/ci/check-release-scope.mjs --self-test` for detail",
      });
    }
  }

  findings.push(...checkAutolinkGate());
  findings.push(...checkEasProfiles(focusEnvName, nativeEnvName));
  let easForLessonLock = null;
  try {
    easForLessonLock = JSON.parse(fs.readFileSync(path.join(MOBILE, "eas.json"), "utf8"));
  } catch {
    // checkEasProfiles already reported an unreadable eas.json.
  }
  findings.push(...checkLessonLockScope({
    eas: easForLessonLock,
    switchName: parseConst(contractSource, "LESSON_LOCK_ANDROID_NATIVE_ENV") ?? "AIVO_LESSON_LOCK_ANDROID",
  }));
  const native = checkNativeArtifact(tokens);
  findings.push(...native.findings);
  const metadata = checkStoreMetadata(tokens);
  findings.push(...metadata.findings);

  const doc = writeFindings(findings);

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  } else {
    if (!QUIET) {
      console.log(
        `check-release-scope — self-test ${self.ok ? "passed" : "FAILED"}; ` +
          `${tokens.length} contract tokens; native files scanned: ${native.scanned}` +
          `${native.skipped ? " (no prebuild output — native check SKIPPED, not proven)" : ""}` +
          `; metadata files scanned: ${metadata.scanned}`,
      );
      if (native.skipped) {
        console.log(
          "  NOTE: the submitted artifact was NOT inspected. Use --prebuild locally, or " +
            "--require-native in the release gate, to make its absence a failure.",
        );
      }
    }
    for (const f of doc.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  (${f.rule}) ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const verdict = doc.findings.length === 0 ? "PASS" : "FAIL";
    console.log(
      `${verdict}: total=${doc.summary.total} P0=${doc.summary.p0} P1=${doc.summary.p1} P2=${doc.summary.p2} P3=${doc.summary.p3}`,
    );
  }
  process.exit(doc.findings.length > 0 ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
