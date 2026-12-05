import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

// Decision D1 ships account entry v2 and activation v2 in a new store binary only. The runtime version is a
// fingerprint, which hashes the resolved Expo config but not environment variables, so app.config.js records
// both flags in `extra`. Without that, an update exported with the production profile would match a binary
// built before the flags were turned on.
const require = createRequire(import.meta.url);
const appConfig = require("../../app.config.js") as (input: { config: Record<string, unknown> }) => {
  extra?: Record<string, unknown>;
};
const KEYS = ["EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2", "EXPO_PUBLIC_ACTIVATION_V2", "EXPO_PUBLIC_CLERK_PASSKEY_DOMAIN"] as const;

function resolveWith(env: Partial<Record<(typeof KEYS)[number], string>>) {
  const prev = KEYS.map((key) => [key, process.env[key]] as const);
  for (const key of KEYS) {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
  try {
    return appConfig({ config: { name: "aivo", extra: { keep: 1 } } });
  } finally {
    for (const [key, value] of prev) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("D1: the launch flags are part of the resolved config the fingerprint hashes", () => {
  assert.deepEqual(resolveWith({}).extra, { keep: 1, accountEntryV2: false, activationV2: false, speechCaptureBuild: false });
  const on = resolveWith({ EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2: "true", EXPO_PUBLIC_ACTIVATION_V2: "true" });
  assert.equal(on.extra?.accountEntryV2, true);
  assert.equal(on.extra?.activationV2, true);
});

test("D1: the production profile turns on both launch flags, keeps the studio off and leaves Clerk SMS off", () => {
  const eas = JSON.parse(readFileSync(new URL("../../eas.json", import.meta.url), "utf8"));
  const env = eas.build.production.env;
  assert.equal(env.EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2, "true");
  assert.equal(env.EXPO_PUBLIC_ACTIVATION_V2, "true");
  assert.equal(env.EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO, "false");
  // docs/auth/account-entry-v2-release.md step 2: no Clerk phone sign-in for the v2 cohort.
  assert.equal(env.EXPO_PUBLIC_CLERK_SMS_ENABLED, "false");
});
