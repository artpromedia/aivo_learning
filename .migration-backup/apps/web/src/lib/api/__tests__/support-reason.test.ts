import { describe, expect, it } from "vitest";
import { requiresSupportReason, supportReasonHeader, validateSupportReason } from "../support-reason";

describe("support reason helpers (B03)", () => {
  it("validates 10 to 200 characters after trimming", () => {
    expect(validateSupportReason("   short   ")).toBe("tooShort");
    expect(validateSupportReason("x".repeat(10))).toBeNull();
    expect(validateSupportReason("x".repeat(201))).toBe("tooLong");
  });
  it("sends ASCII verbatim and percent-encodes anything a header cannot carry", () => {
    expect(supportReasonHeader("Reviewing pin request")).toEqual({ "x-support-reason": "Reviewing pin request" });
    expect(supportReasonHeader("مراجعة طلب التثبيت")["x-support-reason"]).toBe(encodeURIComponent("مراجعة طلب التثبيت"));
    expect(supportReasonHeader("  ")).toEqual({});
    expect(supportReasonHeader(undefined)).toEqual({});
  });
  it("applies to district and platform admins only", () => {
    expect(requiresSupportReason("district_admin")).toBe(true);
    expect(requiresSupportReason("platform_admin")).toBe(true);
    expect(requiresSupportReason("teacher")).toBe(false);
    expect(requiresSupportReason(undefined)).toBe(false);
  });
});
