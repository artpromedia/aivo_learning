/**
 * Auth-method capability contract (spec/03). The shared parity vectors are
 * the normative fixture — apps/mobile/src/__tests__/auth-capabilities.test.ts
 * runs the SAME vectors against the native mirror, so a divergence fails one
 * side's suite before it can ship a web/native behavior split.
 */
import { describe, it, expect } from "vitest";
import {
  AUTH_METHOD_IDS,
  defaultAuthCapabilities,
  methodAvailable,
  resolveAuthCapabilities,
  type AuthCapabilities,
  type CapabilityInputs,
} from "../capabilities";
import { serverAuthCapabilities } from "../provider-mode";
import vectors from "./capability-parity-vectors.json";

type Vector = {
  name: string;
  inputs: Omit<CapabilityInputs, "nowMs" | "manifestJson"> & { manifestJson: string | null };
  expect: AuthCapabilities;
};

function materializeManifest(raw: string | null): string | null {
  if (raw === "@freshManifest") return JSON.stringify(vectors.freshManifest);
  if (raw === "@allProvidersDownManifest") return JSON.stringify(vectors.allProvidersDownManifest);
  if (raw === "@staleManifest") return JSON.stringify(vectors.staleManifest);
  return raw;
}

describe("resolveAuthCapabilities — shared parity vectors", () => {
  for (const vector of vectors.cases as Vector[]) {
    it(vector.name, () => {
      const result = resolveAuthCapabilities({
        ...vector.inputs,
        manifestJson: materializeManifest(vector.inputs.manifestJson),
        nowMs: vectors.nowMs,
      });
      expect(result).toEqual(vector.expect);
    });
  }
});

describe("capability invariants", () => {
  const base: CapabilityInputs = {
    clerkUiEnabled: true,
    smsFlag: true,
    socialFlag: true,
    manifestJson: null,
    nowMs: vectors.nowMs,
  };

  it("email and password are never withdrawn by any manifest verdict", () => {
    for (const verdict of ["failed", "unavailable", "unknown"]) {
      const manifest = JSON.stringify({
        schema: 1,
        generatedAt: new Date(vectors.nowMs).toISOString(),
        methods: { email_code: verdict, password: verdict },
      });
      const caps = resolveAuthCapabilities({ ...base, manifestJson: manifest });
      expect(caps.methods.email_code).toBe("available");
      expect(caps.methods.password).toBe("available");
    }
  });

  it("a manifest dated in the future reads as stale, not as certified", () => {
    const manifest = JSON.stringify({
      schema: 1,
      generatedAt: new Date(vectors.nowMs + 24 * 60 * 60 * 1000).toISOString(),
      methods: { phone_code: "ok" },
    });
    const caps = resolveAuthCapabilities({ ...base, manifestJson: manifest });
    expect(caps.methods.phone_code).toBe("stale_certification");
    expect(caps.certifiedAt).toBeNull();
  });

  it("maxAgeHours widens or narrows the staleness window", () => {
    const manifest = JSON.stringify({
      schema: 1,
      generatedAt: new Date(vectors.nowMs - 10 * 60 * 60 * 1000).toISOString(), // 10h old
      methods: { phone_code: "ok" },
    });
    expect(
      resolveAuthCapabilities({ ...base, manifestJson: manifest, maxAgeHours: 24 }).methods
        .phone_code,
    ).toBe("available");
    expect(
      resolveAuthCapabilities({ ...base, manifestJson: manifest, maxAgeHours: 8 }).methods
        .phone_code,
    ).toBe("stale_certification");
  });

  it("methodAvailable is true only for the single rendering state", () => {
    const caps = resolveAuthCapabilities(base);
    for (const method of AUTH_METHOD_IDS) {
      expect(methodAvailable(caps, method)).toBe(caps.methods[method] === "available");
    }
  });

  it("defaultAuthCapabilities hides every optional method (absent means hidden)", () => {
    const caps = defaultAuthCapabilities();
    expect(caps.methods.phone_code).not.toBe("available");
    expect(caps.methods.passkey).not.toBe("available");
    expect(caps.methods.google).not.toBe("available");
    expect(caps.methods.apple).not.toBe("available");
    expect(caps.methods.microsoft).not.toBe("available");
    // The recovery baseline stays.
    expect(caps.methods.email_code).toBe("available");
    expect(caps.methods.password).toBe("available");
  });
});

describe("serverAuthCapabilities (env wiring)", () => {
  it("composes AUTH_PROVIDER, the flags, and the manifest env", () => {
    const env = {
      AUTH_PROVIDER: "dual",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
      CLERK_SMS_ENABLED: "true",
      CLERK_SOCIAL_ENABLED: "false",
    } as unknown as NodeJS.ProcessEnv;
    const caps = serverAuthCapabilities(env);
    expect(caps.methods.phone_code).toBe("available");
    expect(caps.methods.google).toBe("disabled_by_policy");
    expect(caps.methods.email_code).toBe("available");
  });

  it("legacy mode disables the whole surface", () => {
    const caps = serverAuthCapabilities({ AUTH_PROVIDER: "legacy" } as never);
    for (const method of AUTH_METHOD_IDS) {
      expect(caps.methods[method]).toBe("disabled_by_policy");
    }
  });

  it("an unreadable CLERK_CAPABILITIES_MAX_AGE_HOURS falls back to the default", () => {
    const manifest = JSON.stringify({
      schema: 1,
      generatedAt: new Date().toISOString(),
      methods: { phone_code: "ok", google: "ok", apple: "ok", microsoft: "ok", passkey: "ok" },
    });
    const env = {
      AUTH_PROVIDER: "clerk",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x",
      CLERK_SMS_ENABLED: "true",
      CLERK_METHOD_CAPABILITIES: manifest,
      CLERK_CAPABILITIES_MAX_AGE_HOURS: "not-a-number",
    } as unknown as NodeJS.ProcessEnv;
    expect(serverAuthCapabilities(env).methods.phone_code).toBe("available");
  });
});
