#!/usr/bin/env node
// =============================================================================
// ota-profile-env.mjs
// -----------------------------------------------------------------------------
// RT-45 (docs/agent-handoff/mobile-launch-redteam-2026-12-05/README.md).
//
// `eas build` reads the `env` block of an eas.json build profile on the build
// worker, so a store binary carries EXPO_PUBLIC_AUTH_PROVIDER, the Clerk
// publishable key and the other production flags. `eas update` does not read
// that block: it runs the Metro export with whatever is in the process
// environment. The publish step in .github/workflows/mobile.yml used to set
// only EXPO_PUBLIC_API_URL, so an OTA from it would bundle
// authProviderMode() === "legacy" with no Clerk key, and installed apps would
// lose Clerk sign-in.
//
// This script makes the eas.json profile the single source for both paths.
//
//   env    Resolve a build profile (following `extends`) and write its
//          EXPO_PUBLIC_* values to $GITHUB_ENV (or stdout), so the export that
//          `eas update` publishes is built with the same values as the binary.
//
//   check  Fail unless (a) every EXPO_PUBLIC_* value in the profile is set to
//          the same value in this process's environment, and (b) each exported
//          bundle in <dist>/metadata.json contains the profile's Clerk
//          publishable key and no runtime reference to
//          `EXPO_PUBLIC_AUTH_PROVIDER`.
//
//          Why these two together prove the auth provider: in a production
//          export babel-preset-expo replaces every static
//          `process.env.EXPO_PUBLIC_*` read with the value it finds in the
//          environment, and an unset value becomes `undefined`, which a bundle
//          scan cannot tell apart from "dual" (the string "dual" is in the
//          bundle anyway, from the comparison in authProvider.ts). So (a)
//          checks the value babel will inline, and (b) checks that this
//          environment is the one the bundler saw: the Clerk key comes from
//          nowhere but the environment. The name check catches a
//          non-production transform, which keeps the read and resolves it at
//          runtime from `expo/virtual/env`.
//
// Usage:
//   node scripts/ci/ota-profile-env.mjs env   --profile production [--platform ios|android] [--eas-json apps/mobile/eas.json]
//   node scripts/ci/ota-profile-env.mjs check --profile production --dist apps/mobile/dist [--eas-json apps/mobile/eas.json]
//
// Unit tests: scripts/ci/__tests__/ota-profile-env.test.mjs (node:test)
// =============================================================================

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_EAS_JSON = resolve(HERE, "..", "..", "apps", "mobile", "eas.json");

export const PUBLIC_PREFIX = "EXPO_PUBLIC_";
/** Read by src/authProvider.ts; a bundle that still names it lost the value. */
export const AUTH_PROVIDER_KEY = "EXPO_PUBLIC_AUTH_PROVIDER";
export const CLERK_KEY = "EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY";

/**
 * Resolve the EXPO_PUBLIC_* env of one eas.json build profile, following
 * `extends` (parent first, child wins). Platform blocks (`ios.env`,
 * `android.env`) apply only when `platform` is given; one OTA serves both
 * platforms, so a profile whose platform blocks change an EXPO_PUBLIC_* value
 * is refused unless the caller names the platform.
 */
export function resolveProfileEnv(easJson, profileName, platform = null) {
  const build = easJson?.build ?? {};
  const chain = [];
  const seen = new Set();
  let name = profileName;
  while (name) {
    if (seen.has(name)) throw new Error(`eas.json: profile "${name}" extends itself`);
    seen.add(name);
    const profile = build[name];
    if (!profile || typeof profile !== "object") {
      throw new Error(`eas.json: no build profile "${name}"`);
    }
    chain.unshift(profile);
    name = profile.extends ?? null;
  }

  const env = {};
  const platformOverrides = new Set();
  for (const profile of chain) {
    Object.assign(env, profile.env ?? {});
    for (const p of ["ios", "android"]) {
      for (const k of Object.keys(profile[p]?.env ?? {})) {
        if (k.startsWith(PUBLIC_PREFIX)) platformOverrides.add(k);
      }
    }
  }
  if (platform) {
    for (const profile of chain) Object.assign(env, profile[platform]?.env ?? {});
  } else if (platformOverrides.size > 0) {
    const keys = [...platformOverrides].sort().join(", ");
    throw new Error(
      `eas.json: profile "${profileName}" sets ${keys} per platform; one OTA bundle cannot carry both. Pass --platform.`,
    );
  }

  const out = {};
  for (const [k, v] of Object.entries(env)) {
    if (k.startsWith(PUBLIC_PREFIX)) out[k] = String(v);
  }
  return out;
}

/** Lines for $GITHUB_ENV. Values are single-line; refuse anything else. */
export function formatGithubEnv(env) {
  return Object.entries(env)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => {
      if (/[\r\n]/.test(v)) throw new Error(`${k}: multi-line values are not supported`);
      return `${k}=${v}`;
    })
    .join("\n");
}

/** Keys whose value in `processEnv` differs from the profile. */
export function envMismatches(expected, processEnv) {
  const problems = [];
  for (const [k, v] of Object.entries(expected)) {
    const actual = processEnv[k];
    if (actual === undefined) problems.push(`${k} is not set (profile value "${v}")`);
    else if (actual !== v) problems.push(`${k} is "${actual}", profile value "${v}"`);
  }
  return problems;
}

/**
 * Problems with one exported bundle's bytes. Works on plain JS and on Hermes
 * bytecode: both keep string literals as raw bytes.
 */
export function bundleProblems(bundle, expected) {
  const problems = [];
  const text = Buffer.isBuffer(bundle) ? bundle.toString("latin1") : String(bundle);
  if (expected[AUTH_PROVIDER_KEY] !== undefined && text.includes(AUTH_PROVIDER_KEY)) {
    problems.push(
      `${AUTH_PROVIDER_KEY} is read at runtime (a non-production transform); the shipped value is not fixed by this export`,
    );
  }
  const clerk = expected[CLERK_KEY];
  if (clerk && !text.includes(clerk)) {
    problems.push(`${CLERK_KEY} value is missing from the bundle`);
  }
  return problems;
}

/** Bundle paths per platform from an `expo export` metadata.json. */
export function bundlesFromMetadata(metadata) {
  const out = [];
  for (const [platform, meta] of Object.entries(metadata?.fileMetadata ?? {})) {
    if (meta?.bundle) out.push({ platform, bundle: meta.bundle });
  }
  return out;
}

export function checkExport({ expected, processEnv, distDir, readFile = readFileSync }) {
  const problems = envMismatches(expected, processEnv).map((p) => `env: ${p}`);
  const metaPath = join(distDir, "metadata.json");
  let metadata;
  try {
    metadata = JSON.parse(readFile(metaPath, "utf8"));
  } catch (err) {
    problems.push(`cannot read ${metaPath}: ${err.message}`);
    return problems;
  }
  const bundles = bundlesFromMetadata(metadata);
  if (bundles.length === 0) problems.push(`${metaPath} lists no bundles`);
  for (const { platform, bundle } of bundles) {
    let bytes;
    try {
      bytes = readFile(join(distDir, bundle));
    } catch (err) {
      problems.push(`${platform}: cannot read ${bundle}: ${err.message}`);
      continue;
    }
    for (const p of bundleProblems(bytes, expected)) problems.push(`${platform}: ${p}`);
  }
  return problems;
}

function parseArgs(argv) {
  const [mode, ...rest] = argv;
  const args = { mode, profile: null, platform: null, dist: null, easJson: DEFAULT_EAS_JSON };
  for (let i = 0; i < rest.length; i += 1) {
    const flag = rest[i];
    const value = rest[i + 1];
    if (flag === "--profile") args.profile = value;
    else if (flag === "--platform") args.platform = value;
    else if (flag === "--dist") args.dist = value;
    else if (flag === "--eas-json") args.easJson = resolve(value);
    else throw new Error(`unknown argument ${flag}`);
    i += 1;
  }
  if (args.mode !== "env" && args.mode !== "check") throw new Error("mode must be env or check");
  if (!args.profile) throw new Error("--profile is required");
  if (args.platform && args.platform !== "ios" && args.platform !== "android") {
    throw new Error("--platform must be ios or android");
  }
  if (args.mode === "check" && !args.dist) throw new Error("check needs --dist");
  return args;
}

export function main(argv = process.argv.slice(2), processEnv = process.env) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (err) {
    console.error(`ota-profile-env: ${err.message}`);
    return 2;
  }
  let expected;
  try {
    expected = resolveProfileEnv(JSON.parse(readFileSync(args.easJson, "utf8")), args.profile, args.platform);
  } catch (err) {
    console.error(`ota-profile-env: ${err.message}`);
    return 1;
  }

  if (args.mode === "env") {
    const lines = formatGithubEnv(expected);
    const target = processEnv.GITHUB_ENV;
    if (target) {
      appendFileSync(target, `${lines}\n`);
      console.log(`Exported ${Object.keys(expected).length} EXPO_PUBLIC_* values from eas.json profile "${args.profile}":`);
      for (const k of Object.keys(expected).sort()) console.log(`  ${k}`);
    } else {
      console.log(lines);
    }
    return 0;
  }

  if (!existsSync(args.dist)) {
    console.error(`ota-profile-env: ${args.dist} does not exist; run expo export first`);
    return 1;
  }
  const problems = checkExport({ expected, processEnv, distDir: args.dist });
  if (problems.length > 0) {
    for (const p of problems) {
      console.error(`::error title=OTA bundle lacks production config::${p}`);
    }
    console.error(
      `ota-profile-env: the exported bundle does not carry eas.json profile "${args.profile}". Do not publish it.`,
    );
    return 1;
  }
  console.log(`ota-profile-env: exported bundles carry eas.json profile "${args.profile}".`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
