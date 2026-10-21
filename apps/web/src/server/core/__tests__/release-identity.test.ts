import { afterEach, describe, expect, it } from "vitest";
import { FLAG_DEFAULTS } from "@/lib/marketing/flags";
import { enterpriseFlagDigest, marketingFlagSource, releaseIdentity } from "../release-identity";

const saved = process.env.MARKETING_FLAGS;
afterEach(() => {
  if (saved === undefined) delete process.env.MARKETING_FLAGS;
  else process.env.MARKETING_FLAGS = saved;
});

describe("release identity (UX pack UX-0 / Q01)", () => {
  it("keeps the sha contract verify-release-identity.sh reads, null outside image builds", () => {
    expect(releaseIdentity({ GIT_SHA: "04cd8e6f2dfb" }, new Date("2026-10-20T00:00:00Z")).sha).toBe("04cd8e6f2dfb");
    expect(releaseIdentity({}).sha).toBeNull();
  });

  it("says where marketing flags came from — unset, parsed, or invalid (defaults apply)", () => {
    expect(marketingFlagSource({})).toBe("defaults");
    expect(marketingFlagSource({ MARKETING_FLAGS: '{"pricing.annual.enabled":true}' })).toBe("env");
    expect(marketingFlagSource({ MARKETING_FLAGS: "{not json" })).toBe("invalid");
    expect(marketingFlagSource({ MARKETING_FLAGS: "[1,2]" })).toBe("invalid");
  });

  it("reports the RESOLVED marketing flag values", () => {
    delete process.env.MARKETING_FLAGS;
    expect(releaseIdentity({}).flags.marketing).toEqual({ source: "defaults", values: { ...FLAG_DEFAULTS } });
    process.env.MARKETING_FLAGS = JSON.stringify({ "focus.readiness": true });
    const id = releaseIdentity({ MARKETING_FLAGS: process.env.MARKETING_FLAGS });
    expect(id.flags.marketing.source).toBe("env");
    expect(id.flags.marketing.values["focus.readiness"]).toBe(true);
  });

  it("digests enterprise flags: stable for equal sets, different for drift, values never listed", () => {
    const a = enterpriseFlagDigest({ NODE_ENV: "production" });
    const b = enterpriseFlagDigest({ NODE_ENV: "production" });
    const drift = enterpriseFlagDigest({ NODE_ENV: "production", AIVO_FEATURE_HOLIDAY_PLANS: "true" });
    expect(a).toEqual(b);
    expect(a.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(a.count).toBeGreaterThan(0);
    expect(drift.digest).not.toBe(a.digest);
    expect(JSON.stringify(releaseIdentity({}).flags.enterprise)).not.toContain("holiday");
  });
});
