import { describe, it, expect } from "vitest";
import { parseAllowedHosts, isHostAllowed, normaliseHost } from "@/lib/host";

describe("host validation (origin-bypass protection §6)", () => {
  const allowed = parseAllowedHosts("admin.aivolearning.com, web-platform-admin.aivo-prod.svc.cluster.local, localhost:3200");

  it("accepts the canonical platform host", () => {
    expect(isHostAllowed("admin.aivolearning.com", allowed)).toBe(true);
    expect(isHostAllowed("ADMIN.AIVOLEARNING.COM", allowed)).toBe(true);
  });

  it("accepts the in-cluster service host for health probes", () => {
    expect(isHostAllowed("web-platform-admin.aivo-prod.svc.cluster.local", allowed)).toBe(true);
  });

  it("rejects the customer enterprise host", () => {
    expect(isHostAllowed("district.aivolearning.com", allowed)).toBe(false);
  });

  it("rejects a forged / spoofed Host header", () => {
    expect(isHostAllowed("evil.example.com", allowed)).toBe(false);
    expect(isHostAllowed("admin.aivolearning.com.evil.example.com", allowed)).toBe(false);
  });

  it("rejects empty/missing host (fail closed)", () => {
    expect(isHostAllowed("", allowed)).toBe(false);
    expect(isHostAllowed(null, allowed)).toBe(false);
    expect(isHostAllowed(undefined, allowed)).toBe(false);
  });

  it("matches a port-less allowlist entry against a request carrying a port", () => {
    expect(isHostAllowed("admin.aivolearning.com:443", allowed)).toBe(true);
  });

  it("normalises host casing/whitespace", () => {
    expect(normaliseHost("  Admin.Aivolearning.Com  ")).toBe("admin.aivolearning.com");
  });
});
