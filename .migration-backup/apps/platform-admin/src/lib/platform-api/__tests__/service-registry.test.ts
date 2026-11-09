import { afterEach, describe, expect, it } from "vitest";
import { isAllowedService, serviceBaseUrl } from "../service-registry";

describe("platform service registry", () => {
  afterEach(() => {
    delete process.env.FAMILY_SVC_URL;
  });

  it("allows family continuity and resolves the configured family service URL", () => {
    process.env.FAMILY_SVC_URL = "http://family-svc:3000/";
    expect(isAllowedService("family")).toBe(true);
    expect(serviceBaseUrl("family")).toBe("http://family-svc:3000");
  });

  it("does not allow services outside the platform registry", () => {
    expect(isAllowedService("family-internal")).toBe(false);
    expect(serviceBaseUrl("family-internal")).toBeNull();
  });
});
