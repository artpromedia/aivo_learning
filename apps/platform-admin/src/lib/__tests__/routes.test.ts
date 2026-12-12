import { describe, it, expect } from "vitest";
import { isAllowedPath, isHealthPath, isForbiddenCustomerPath } from "@/lib/routes";

describe("route isolation on the platform host (§4)", () => {
  it("allows the platform surface", () => {
    expect(isAllowedPath("/")).toBe(true);
    expect(isAllowedPath("/login")).toBe(true);
    expect(isAllowedPath("/login/mfa")).toBe(true);
    expect(isAllowedPath("/platform")).toBe(true);
    expect(isAllowedPath("/platform/tenants")).toBe(true);
    expect(isAllowedPath("/platform/impersonation")).toBe(true);
    expect(isAllowedPath("/health")).toBe(true);
    expect(isAllowedPath("/api/health")).toBe(true);
    expect(isAllowedPath("/api/bff/admin/x")).toBe(true);
  });

  it("denies district/school/consumer routes (non-disclosing 404 in middleware)", () => {
    expect(isAllowedPath("/district")).toBe(false);
    expect(isAllowedPath("/district/schools")).toBe(false);
    expect(isAllowedPath("/school")).toBe(false);
    expect(isAllowedPath("/parent/home")).toBe(false);
    expect(isAllowedPath("/learner")).toBe(false);
    expect(isAllowedPath("/signup")).toBe(false);
    expect(isAllowedPath("/checkout")).toBe(false);
    expect(isAllowedPath("/admin/district")).toBe(false); // legacy combined path
  });

  it("flags forbidden customer prefixes for audit clarity", () => {
    expect(isForbiddenCustomerPath("/district/schools")).toBe(true);
    expect(isForbiddenCustomerPath("/platform/tenants")).toBe(false);
  });

  it("identifies health paths exempt from host and route checks", () => {
    expect(isHealthPath("/health")).toBe(true);
    expect(isHealthPath("/api/health")).toBe(true);
    // readinessProbe target — kubelet probes carry a pod-IP Host header, so
    // this MUST be exempt or every pod stays permanently unready.
    expect(isHealthPath("/api/ready")).toBe(true);
    expect(isHealthPath("/platform")).toBe(false);
    expect(isHealthPath("/api/ready/sub")).toBe(false);
  });
});
