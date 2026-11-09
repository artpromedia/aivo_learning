import { describe, it, expect } from "vitest";
import { diagnoseCapabilityManifest } from "../capability-diagnostics";
import { resolveAuthCapabilities } from "../capabilities";
import { serverCapabilityDiagnosis } from "../provider-mode";
import { createHash } from "node:crypto";

const sha256Hex = (raw: string) => createHash("sha256").update(raw).digest("hex");

const NOW = Date.parse("2026-10-15T00:00:00Z");
const manifest = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    schema: 1,
    generatedAt: "2026-10-14T00:00:00Z",
    frontendApi: "clerk.staging.aivolearning.com",
    methods: { email_code: "ok", password: "ok", phone_code: "ok", google: "ok", apple: "ok", microsoft: "ok" },
    ...over,
  });
const diag = (raw: string | null, expectedFrontendApi: string | null = "clerk.staging.aivolearning.com") =>
  diagnoseCapabilityManifest({ manifestJson: raw, expectedFrontendApi, nowMs: NOW, maxAgeHours: 168, sha256Hex });

describe("diagnoseCapabilityManifest", () => {
  it("valid manifest: metadata, digest and remaining lifetime", () => {
    const d = diag(manifest());
    expect(d).toMatchObject({ status: "valid", schemaValid: true, ageHours: 24, hoursUntilExpiry: 144, maxAgeHours: 168 });
    expect(d.frontendApi).toBe("clerk.staging.aivolearning.com");
    expect(d.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(d.methods?.google).toBe("ok");
  });

  it("names absent, malformed and invalid-timestamp manifests", () => {
    expect(diag(null).status).toBe("absent");
    expect(diag("  ").status).toBe("absent");
    expect(diag("{not json").status).toBe("malformed");
    expect(diag(JSON.stringify({ schema: 2, generatedAt: "x", methods: {} })).status).toBe("malformed");
    expect(diag(manifest({ generatedAt: "yesterday" })).status).toBe("invalid_timestamp");
  });

  it("distinguishes expiry from clock skew and agrees with the resolver on both", () => {
    const expired = manifest({ generatedAt: "2026-09-04T11:39:45Z" });
    const future = manifest({ generatedAt: "2026-10-15T02:00:00Z" });
    expect(diag(expired)).toMatchObject({ status: "expired", hoursUntilExpiry: expect.any(Number) });
    expect(diag(expired).hoursUntilExpiry).toBeLessThan(0);
    expect(diag(future).status).toBe("future_dated");
    expect(diag(manifest({ generatedAt: "2026-10-15T00:30:00Z" })).status).toBe("valid");
    for (const raw of [expired, future]) {
      const caps = resolveAuthCapabilities({ clerkUiEnabled: true, smsFlag: true, socialFlag: true, manifestJson: raw, nowMs: NOW });
      expect(caps.methods.google).toBe("stale_certification");
    }
  });

  it("flags a manifest certified against a different Clerk instance", () => {
    const d = diag(manifest({ frontendApi: "clerk.aivolearning.com" }));
    expect(d).toMatchObject({ status: "wrong_instance", frontendApi: "clerk.aivolearning.com", expectedFrontendApi: "clerk.staging.aivolearning.com" });
    expect(diag(manifest({ frontendApi: undefined })).status).toBe("wrong_instance");
    expect(diag(manifest(), null).status).toBe("valid");
  });

  it("server diagnosis reads the same env as serverAuthCapabilities and never echoes the raw value", () => {
    const raw = manifest({ generatedAt: new Date().toISOString() });
    const d = serverCapabilityDiagnosis({ CLERK_METHOD_CAPABILITIES: raw, CLERK_CAPABILITIES_MAX_AGE_HOURS: "72" } as unknown as NodeJS.ProcessEnv);
    expect(d.status).toBe("valid");
    expect(d.maxAgeHours).toBe(72);
    expect(JSON.stringify(d)).not.toContain(raw);
  });
});
