/**
 * Auth-method capability contract — native side of the web/native parity pin
 * (design contract spec/03).
 *
 * The vectors are read IN PLACE from the web suite's fixture
 * (apps/web/src/lib/auth/__tests__/capability-parity-vectors.json): one file,
 * two consumers, so the two resolveAuthCapabilities implementations cannot
 * drift — a semantic change on either side fails one suite before it ships a
 * web/native behavior split. The "@…Manifest" indirection is materialized the
 * same way the web test does it.
 *
 * Also pinned here: the EXPO_PUBLIC_CLERK_SOCIAL_ENABLED parse semantics
 * (default ON — only an explicit "false" darkens, the inverse posture of the
 * SMS flag) and the device rule that passkey is forced ABSENT on native until
 * the passkey module ships (spec/13), regardless of what the pure resolver —
 * which must stay web-identical — says.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import {
  deviceAuthCapabilities,
  methodAvailable,
  resolveAuthCapabilities,
  AUTH_METHOD_IDS,
  type AuthCapabilities,
} from "../authCapabilities.ts";
import { clerkSocialEnabled } from "../authProvider.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const VECTORS_PATH = path.join(
  here,
  "..",
  "..",
  "..",
  "web",
  "src",
  "lib",
  "auth",
  "__tests__",
  "capability-parity-vectors.json",
);

interface VectorFile {
  nowMs: number;
  freshManifest: unknown;
  allProvidersDownManifest: unknown;
  staleManifest: unknown;
  cases: {
    name: string;
    inputs: {
      clerkUiEnabled: boolean;
      smsFlag: boolean;
      socialFlag: boolean;
      manifestJson: string | null;
    };
    expect: AuthCapabilities;
  }[];
}

const vectors = JSON.parse(readFileSync(VECTORS_PATH, "utf8")) as VectorFile;

/** Same materialization as the web capabilities.test.ts. */
function materializeManifest(raw: string | null): string | null {
  if (raw === "@freshManifest") return JSON.stringify(vectors.freshManifest);
  if (raw === "@allProvidersDownManifest") return JSON.stringify(vectors.allProvidersDownManifest);
  if (raw === "@staleManifest") return JSON.stringify(vectors.staleManifest);
  return raw;
}

// One test per shared vector, exactly like the web suite.
for (const vector of vectors.cases) {
  test(`parity: ${vector.name}`, () => {
    const result = resolveAuthCapabilities({
      ...vector.inputs,
      manifestJson: materializeManifest(vector.inputs.manifestJson),
      nowMs: vectors.nowMs,
    });
    assert.deepEqual(result, vector.expect);
  });
}

test("the fixture is the real shared file, not a copy (sanity on the parity pin)", () => {
  // If the web fixture moves, this test must fail loudly rather than silently
  // running zero vectors against a stale copy.
  assert.ok(VECTORS_PATH.includes(`${path.sep}web${path.sep}`));
  assert.ok(vectors.cases.length >= 8, `expected the shared vector set, got ${vectors.cases.length}`);
});

test("a manifest dated in the future reads as stale, not as certified (web invariant twin)", () => {
  const manifest = JSON.stringify({
    schema: 1,
    generatedAt: new Date(vectors.nowMs + 24 * 60 * 60 * 1000).toISOString(),
    methods: { phone_code: "ok" },
  });
  const caps = resolveAuthCapabilities({
    clerkUiEnabled: true,
    smsFlag: true,
    socialFlag: true,
    manifestJson: manifest,
    nowMs: vectors.nowMs,
  });
  assert.equal(caps.methods.phone_code, "stale_certification");
  assert.equal(caps.certifiedAt, null);
});

test("methodAvailable is true only for the single rendering state", () => {
  const caps = resolveAuthCapabilities({
    clerkUiEnabled: true,
    smsFlag: true,
    socialFlag: true,
    manifestJson: JSON.stringify(vectors.freshManifest),
    nowMs: vectors.nowMs,
  });
  for (const method of AUTH_METHOD_IDS) {
    assert.equal(methodAvailable(caps, method), caps.methods[method] === "available", method);
  }
});

// ---------------------------------------------------------------------------
// EXPO_PUBLIC_CLERK_SOCIAL_ENABLED — parse parity with web clerkSocialEnabled
// (provider-mode.ts): default ON, only the exact string "false" darkens.
// ---------------------------------------------------------------------------

function withSocialFlag(value: string | undefined, fn: () => void): void {
  const prev = process.env.EXPO_PUBLIC_CLERK_SOCIAL_ENABLED;
  if (value === undefined) delete process.env.EXPO_PUBLIC_CLERK_SOCIAL_ENABLED;
  else process.env.EXPO_PUBLIC_CLERK_SOCIAL_ENABLED = value;
  try {
    fn();
  } finally {
    if (prev === undefined) delete process.env.EXPO_PUBLIC_CLERK_SOCIAL_ENABLED;
    else process.env.EXPO_PUBLIC_CLERK_SOCIAL_ENABLED = prev;
  }
}

test("social defaults ON — an unset flag must not withdraw a live method on upgrade", () => {
  withSocialFlag(undefined, () => assert.equal(clerkSocialEnabled(), true));
});

test("only the exact string false darkens social (trim + case insensitive)", () => {
  withSocialFlag("false", () => assert.equal(clerkSocialEnabled(), false));
  withSocialFlag(" FALSE ", () => assert.equal(clerkSocialEnabled(), false));
  withSocialFlag("False", () => assert.equal(clerkSocialEnabled(), false));
});

test("falsy-looking values stay ON — parity with the web flag", () => {
  for (const value of ["0", "no", "off", "disabled", "true", ""]) {
    withSocialFlag(value, () => assert.equal(clerkSocialEnabled(), true, `value: ${value}`));
  }
});

// ---------------------------------------------------------------------------
// deviceAuthCapabilities — the build wrapper: env composition + the native
// passkey rule (spec/13: entry ABSENT until the native module ships).
// ---------------------------------------------------------------------------

const DEVICE_ENV_KEYS = [
  "EXPO_PUBLIC_AUTH_PROVIDER",
  "EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "EXPO_PUBLIC_CLERK_SMS_ENABLED",
  "EXPO_PUBLIC_CLERK_SOCIAL_ENABLED",
  "EXPO_PUBLIC_CLERK_METHOD_CAPABILITIES",
  "EXPO_PUBLIC_CLERK_CAPABILITIES_MAX_AGE_HOURS",
] as const;

function withDeviceEnv(env: Partial<Record<(typeof DEVICE_ENV_KEYS)[number], string>>, fn: () => void): void {
  const prev = new Map<string, string | undefined>();
  for (const key of DEVICE_ENV_KEYS) {
    prev.set(key, process.env[key]);
    const next = env[key];
    if (next === undefined) delete process.env[key];
    else process.env[key] = next;
  }
  try {
    fn();
  } finally {
    for (const key of DEVICE_ENV_KEYS) {
      const old = prev.get(key);
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
    }
  }
}

test("passkey is forced disabled_by_policy on device even where the resolver says available", () => {
  withDeviceEnv(
    { EXPO_PUBLIC_AUTH_PROVIDER: "dual", EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_abc" },
    () => {
      // The pure resolver stays web-identical (parity vectors above)…
      const resolved = resolveAuthCapabilities({
        clerkUiEnabled: true,
        smsFlag: false,
        socialFlag: true,
        manifestJson: null,
      });
      assert.equal(resolved.methods.passkey, "available");
      // …and ONLY the device wrapper narrows it: no native passkey module.
      const device = deviceAuthCapabilities();
      assert.equal(device.methods.passkey, "disabled_by_policy");
      // The rest of the snapshot passes through unchanged.
      assert.equal(device.methods.email_code, "available");
      assert.equal(device.methods.password, "available");
      assert.equal(device.methods.enterprise_sso, "available");
      assert.equal(device.methods.google, "available");
      assert.equal(device.methods.phone_code, "disabled_by_policy"); // SMS flag unset
      assert.equal(device.providerOutage, false);
    },
  );
});

test("device wrapper composes every env gate: legacy/keyless builds disable the whole surface", () => {
  withDeviceEnv({}, () => {
    const caps = deviceAuthCapabilities();
    for (const method of AUTH_METHOD_IDS) {
      assert.equal(caps.methods[method], "disabled_by_policy", method);
    }
  });
  // Non-legacy mode with a malformed (sk_) key stays dark too — clerkEnabled().
  withDeviceEnv(
    { EXPO_PUBLIC_AUTH_PROVIDER: "clerk", EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "sk_test_nope" },
    () => {
      assert.equal(deviceAuthCapabilities().methods.email_code, "disabled_by_policy");
    },
  );
});

test("device wrapper reads the manifest env closed-world and tolerates a bad max-age", () => {
  const manifest = JSON.stringify({
    schema: 1,
    generatedAt: new Date().toISOString(),
    methods: { google: "ok", apple: "unavailable", microsoft: "unavailable" },
  });
  withDeviceEnv(
    {
      EXPO_PUBLIC_AUTH_PROVIDER: "dual",
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_abc",
      EXPO_PUBLIC_CLERK_SMS_ENABLED: "true",
      EXPO_PUBLIC_CLERK_METHOD_CAPABILITIES: manifest,
      EXPO_PUBLIC_CLERK_CAPABILITIES_MAX_AGE_HOURS: "not-a-number",
    },
    () => {
      const caps = deviceAuthCapabilities();
      // Closed world: the flag is on but the manifest does not certify phone.
      assert.equal(caps.methods.phone_code, "not_configured_in_clerk");
      assert.equal(caps.methods.google, "available");
      assert.equal(caps.methods.apple, "temporarily_unavailable");
      // Baseline survives certification; unparseable max-age → default window.
      assert.equal(caps.methods.email_code, "available");
      assert.equal(caps.certifiedAt !== null, true);
    },
  );
});

test("provider outage surfaces through the device wrapper (banner state, not a shorter list)", () => {
  const manifest = JSON.stringify({
    schema: 1,
    generatedAt: new Date().toISOString(),
    methods: { google: "unavailable", apple: "unavailable", microsoft: "unavailable" },
  });
  withDeviceEnv(
    {
      EXPO_PUBLIC_AUTH_PROVIDER: "dual",
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_abc",
      EXPO_PUBLIC_CLERK_METHOD_CAPABILITIES: manifest,
    },
    () => {
      const caps = deviceAuthCapabilities();
      assert.equal(caps.providerOutage, true);
      assert.equal(caps.methods.google, "temporarily_unavailable");
      // The recovery baseline is untouched by the outage.
      assert.equal(caps.methods.email_code, "available");
    },
  );
});
