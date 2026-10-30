import { describe, expect, it } from "vitest";
import { classifyComplianceControl, summarizeComplianceEvidence, type WireComplianceControl } from "../compliance-evidence";

const now = Date.parse("2026-10-01T12:00:00Z");
const control: WireComplianceControl = { id: "https-ingress", label: "TLS", status: "pass", lastCheckedAt: new Date(now).toISOString() };

describe("compliance evidence", () => {
  it.each(["NODE_ENV=production", "NODE_ENV=development", "verified"])('never verifies an environment label %s', (evidence) => {
    expect(classifyComplianceControl({ ...control, evidence }, now)).toMatchObject({ reported: "pass", evidenceLevel: "configured", candidate: null });
  });
  it("marks old timestamps stale", () => {
    expect(classifyComplianceControl({ ...control, lastCheckedAt: "2026-09-29T00:00:00Z" }, now).evidenceLevel).toBe("stale");
  });
  it.each([undefined, "not a date", "2027-01-01T00:00:00Z"])("rejects missing, invalid or future time %s", (lastCheckedAt) => {
    expect(classifyComplianceControl({ ...control, lastCheckedAt }, now).evidenceLevel).toBe("unknown");
  });
  it.each(["fail", "unknown"])("preserves reported %s without upgrading evidence", (status) => {
    expect(classifyComplianceControl({ ...control, status }, now)).toMatchObject({ reported: status, evidenceLevel: "unknown" });
  });
  it("does not upgrade probe errors even with pass", () => {
    expect(classifyComplianceControl({ ...control, evidence: "Probe error: timeout" }, now).evidenceLevel).toBe("unknown");
  });
  it("does not infer a basis for new ids", () => {
    expect(classifyComplianceControl({ ...control, id: "new-control" }, now)).toMatchObject({ evidenceLevel: "unknown", basis: "No known evidence basis for this control." });
  });
  it.each(["rate-limit", "step-up-enforcement", "audit-immutable", "aes-at-rest", "gitleaks-ci"])("classifies %s as configuration only", (id) => {
    expect(classifyComplianceControl({ ...control, id }, now).evidenceLevel).toBe("configured");
  });
  it.each(["jwt-rs256", "mfa-adoption", "tenant-isolation"])("classifies %s as observed, never verified", (id) => {
    expect(classifyComplianceControl({ ...control, id }, now).evidenceLevel).toBe("observed");
  });
  it("counts every level and preserves empty counts", () => {
    expect(summarizeComplianceEvidence([])).toEqual({ verified: 0, observed: 0, configured: 0, stale: 0, unknown: 0 });
    const controls = [control, { ...control, id: "jwt-rs256" }, { ...control, lastCheckedAt: "2020-01-01" }, { ...control, status: "fail" }];
    expect(summarizeComplianceEvidence(controls.map((c) => classifyComplianceControl(c, now)))).toEqual({ verified: 0, observed: 1, configured: 1, stale: 1, unknown: 1 });
  });
});
