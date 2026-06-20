/**
 * BFF wiring (M4) — service registry + upstream URL building.
 * Pure-function coverage for the proxy seam; the live end-to-end proof is in WIRING-REPORT.md.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { serviceBaseUrl, buildUpstreamUrl, SERVICE_ENV } from "@/lib/services/registry";

describe("service registry", () => {
  const saved = { ...process.env };
  beforeEach(() => { delete process.env.I18N_SVC_URL; });
  afterEach(() => { process.env = { ...saved }; });

  it("returns null for an unconfigured service (→ BFF 503, PGlite stays)", () => {
    expect(serviceBaseUrl("i18n")).toBeNull();
  });
  it("returns null for an unknown service key", () => {
    expect(serviceBaseUrl("not-a-service")).toBeNull();
  });
  it("resolves a configured URL and strips trailing slashes", () => {
    process.env.I18N_SVC_URL = "http://localhost:3011/";
    expect(serviceBaseUrl("i18n")).toBe("http://localhost:3011");
  });
  it("maps every known service key to an env var", () => {
    for (const key of Object.keys(SERVICE_ENV)) {
      expect(SERVICE_ENV[key]).toMatch(/_SVC_URL$|_URL$/);
    }
  });
});

describe("buildUpstreamUrl", () => {
  it("joins base + path segments + query", () => {
    expect(buildUpstreamUrl("http://svc:3011", ["api", "i18n", "locales"], "?x=1")).toBe(
      "http://svc:3011/api/i18n/locales?x=1",
    );
  });
  it("drops path-traversal segments", () => {
    expect(buildUpstreamUrl("http://svc", ["api", "..", ".", "x"], "")).toBe("http://svc/api/x");
  });
  it("url-encodes segments", () => {
    expect(buildUpstreamUrl("http://svc", ["a b", "c/d"], "")).toBe("http://svc/a%20b/c%2Fd");
  });
});
