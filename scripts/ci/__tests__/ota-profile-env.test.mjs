// =============================================================================
// ota-profile-env.test.mjs
// -----------------------------------------------------------------------------
// Unit tests (node:test) for scripts/ci/ota-profile-env.mjs, the RT-45 guard
// that makes the OTA publish in .github/workflows/mobile.yml carry the same
// EXPO_PUBLIC_* values as the production store binary.
//
// Run: node --test scripts/ci/__tests__/ota-profile-env.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  bundleProblems,
  checkExport,
  envMismatches,
  formatGithubEnv,
  resolveProfileEnv,
} from "../ota-profile-env.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(HERE, "..", "ota-profile-env.mjs");
const REAL_EAS_JSON = resolve(HERE, "..", "..", "..", "apps", "mobile", "eas.json");

const EAS = {
  build: {
    production: {
      channel: "production",
      env: {
        EXPO_PUBLIC_API_URL: "https://app.example.test",
        EXPO_PUBLIC_AUTH_PROVIDER: "dual",
        EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_abcdefghijklmnop",
        NOT_PUBLIC: "secret-looking",
      },
    },
    future: {
      extends: "production",
      env: { EXPO_PUBLIC_FOCUS_ENABLED: "true" },
      ios: { env: { EXPO_PUBLIC_DISTRIBUTION: "appstore" } },
    },
    loop: { extends: "loop" },
  },
};

const EXPECTED = resolveProfileEnv(EAS, "production");

// ----------------------------------------------------------------------------- resolveProfileEnv

test("resolveProfileEnv keeps only EXPO_PUBLIC_* keys", () => {
  assert.deepEqual(EXPECTED, {
    EXPO_PUBLIC_API_URL: "https://app.example.test",
    EXPO_PUBLIC_AUTH_PROVIDER: "dual",
    EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_abcdefghijklmnop",
  });
});

test("resolveProfileEnv follows extends and applies a named platform block", () => {
  const ios = resolveProfileEnv(EAS, "future", "ios");
  assert.equal(ios.EXPO_PUBLIC_AUTH_PROVIDER, "dual");
  assert.equal(ios.EXPO_PUBLIC_FOCUS_ENABLED, "true");
  assert.equal(ios.EXPO_PUBLIC_DISTRIBUTION, "appstore");
  const android = resolveProfileEnv(EAS, "future", "android");
  assert.equal(android.EXPO_PUBLIC_DISTRIBUTION, undefined);
});

test("resolveProfileEnv refuses per-platform public values without --platform", () => {
  assert.throws(() => resolveProfileEnv(EAS, "future"), /EXPO_PUBLIC_DISTRIBUTION per platform/);
});

test("resolveProfileEnv refuses unknown and cyclic profiles", () => {
  assert.throws(() => resolveProfileEnv(EAS, "nope"), /no build profile "nope"/);
  assert.throws(() => resolveProfileEnv(EAS, "loop"), /extends itself/);
});

test("the real eas.json production profile resolves with Clerk in dual mode", () => {
  const env = resolveProfileEnv(JSON.parse(readFileSync(REAL_EAS_JSON, "utf8")), "production");
  assert.equal(env.EXPO_PUBLIC_AUTH_PROVIDER, "dual");
  assert.match(env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, /^pk_live_/);
  assert.ok(env.EXPO_PUBLIC_API_URL);
});

// ----------------------------------------------------------------------------- env and bundle checks

test("formatGithubEnv writes sorted KEY=VALUE lines and refuses newlines", () => {
  assert.equal(formatGithubEnv({ B: "2", A: "1" }), "A=1\nB=2");
  assert.throws(() => formatGithubEnv({ A: "1\n2" }), /multi-line/);
});

test("envMismatches reports missing and overridden values", () => {
  assert.deepEqual(envMismatches(EXPECTED, { ...EXPECTED }), []);
  const problems = envMismatches(EXPECTED, { ...EXPECTED, EXPO_PUBLIC_API_URL: "", EXPO_PUBLIC_AUTH_PROVIDER: undefined });
  assert.equal(problems.length, 2);
  assert.match(problems.join("\n"), /EXPO_PUBLIC_API_URL is ""/);
  assert.match(problems.join("\n"), /EXPO_PUBLIC_AUTH_PROVIDER is not set/);
});

test("bundleProblems passes an inlined bundle", () => {
  const bundle = Buffer.from('var a=("dual"??"").trim();var k="pk_live_abcdefghijklmnop";', "latin1");
  assert.deepEqual(bundleProblems(bundle, EXPECTED), []);
});

test("bundleProblems flags a bundle that still reads the auth provider at runtime", () => {
  const bundle = 'var a=(process.env.EXPO_PUBLIC_AUTH_PROVIDER??"").trim();var k="pk_live_abcdefghijklmnop";';
  assert.match(bundleProblems(bundle, EXPECTED).join("\n"), /EXPO_PUBLIC_AUTH_PROVIDER is read at runtime/);
});

test("bundleProblems flags a bundle without the Clerk key", () => {
  assert.match(bundleProblems('var a="dual";', EXPECTED).join("\n"), /CLERK_PUBLISHABLE_KEY value is missing/);
});

// ----------------------------------------------------------------------------- CLI end to end

function scratchExport(bundles) {
  const dir = mkdtempSync(join(tmpdir(), "ota-profile-env-"));
  const fileMetadata = {};
  for (const [platform, body] of Object.entries(bundles)) {
    const rel = `_expo/static/js/${platform}/entry.hbc`;
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), body);
    fileMetadata[platform] = { bundle: rel, assets: [] };
  }
  writeFileSync(join(dir, "metadata.json"), JSON.stringify({ version: 0, bundler: "metro", fileMetadata }));
  writeFileSync(join(dir, "eas.json"), JSON.stringify(EAS));
  return dir;
}

function run(args, env) {
  return spawnSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, ...env },
  });
}

test("CLI env writes the profile to GITHUB_ENV", () => {
  const dir = scratchExport({});
  try {
    const target = join(dir, "github_env");
    writeFileSync(target, "");
    const r = run(["env", "--profile", "production", "--eas-json", join(dir, "eas.json")], { GITHUB_ENV: target });
    assert.equal(r.status, 0, r.stderr);
    const written = readFileSync(target, "utf8");
    assert.match(written, /^EXPO_PUBLIC_AUTH_PROVIDER=dual$/m);
    assert.match(written, /^EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_abcdefghijklmnop$/m);
    assert.doesNotMatch(written, /NOT_PUBLIC/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI check passes a good export and fails a legacy one on every platform", () => {
  const good = 'x="pk_live_abcdefghijklmnop";';
  const bad = 'x=process.env.EXPO_PUBLIC_AUTH_PROVIDER;';
  const okDir = scratchExport({ ios: good, android: good });
  const badDir = scratchExport({ ios: good, android: bad });
  try {
    const ok = run(["check", "--profile", "production", "--dist", okDir, "--eas-json", join(okDir, "eas.json")], EXPECTED);
    assert.equal(ok.status, 0, ok.stderr);

    const wrongEnv = run(
      ["check", "--profile", "production", "--dist", okDir, "--eas-json", join(okDir, "eas.json")],
      { ...EXPECTED, EXPO_PUBLIC_AUTH_PROVIDER: "legacy" },
    );
    assert.equal(wrongEnv.status, 1);
    assert.match(wrongEnv.stderr, /EXPO_PUBLIC_AUTH_PROVIDER is "legacy"/);

    const legacy = run(["check", "--profile", "production", "--dist", badDir, "--eas-json", join(badDir, "eas.json")], EXPECTED);
    assert.equal(legacy.status, 1);
    assert.match(legacy.stderr, /android: EXPO_PUBLIC_AUTH_PROVIDER is read at runtime/);
    assert.match(legacy.stderr, /android: EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY value is missing/);
    assert.doesNotMatch(legacy.stderr, /ios:/);
  } finally {
    rmSync(okDir, { recursive: true, force: true });
    rmSync(badDir, { recursive: true, force: true });
  }
});

test("checkExport reports an unreadable export directory", () => {
  const problems = checkExport({
    expected: EXPECTED,
    processEnv: EXPECTED,
    distDir: "/nonexistent",
    readFile: () => {
      throw new Error("ENOENT");
    },
  });
  assert.match(problems.join("\n"), /cannot read \/nonexistent\/metadata.json/);
});
