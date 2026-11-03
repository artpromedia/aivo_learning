import { describe, expect, it } from "vitest";
import {
  classifyComplianceControl,
  complianceControlTone,
  summarizeComplianceEvidence,
  type WireComplianceControl,
} from "../compliance-evidence";
const control: WireComplianceControl = {
  id: "https-ingress",
  label: "TLS",
  status: "pass",
};
describe("server compliance evidenceState", () => {
  it.each(["observed", "verified"])(
    "allows green only for pass + %s",
    (evidenceState) => {
      const evidence = classifyComplianceControl({ ...control, evidenceState });
      expect(evidence.evidenceLevel).toBe(evidenceState);
      expect(complianceControlTone(evidence)).toBe("ok");
    },
  );
  it.each(["configured", "stale", "unknown", undefined, null, "pass", {}, 1])(
    "never greens missing/invalid/unverified evidence %j",
    (evidenceState) => {
      const evidence = classifyComplianceControl({ ...control, evidenceState });
      expect(evidence.evidenceLevel).toBe(
        ["configured", "stale", "unknown"].includes(evidenceState as string)
          ? evidenceState
          : "unknown",
      );
      expect(complianceControlTone(evidence)).not.toBe("ok");
    },
  );
  it.each(["warn", "fail", "unknown", "invalid"])(
    "never greens non-pass %s even with valid evidence",
    (status) => {
      for (const evidenceState of ["observed", "verified"]) {
        const evidence = classifyComplianceControl({
          ...control,
          status,
          evidenceState,
        });
        expect(evidence.evidenceLevel).toBe(evidenceState);
        expect(complianceControlTone(evidence)).not.toBe("ok");
      }
    },
  );
  it("uses server evidenceState rather than control IDs, timestamp heuristics or evidence text", () => {
    expect(
      classifyComplianceControl({
        ...control,
        id: "new-control",
        evidenceState: "verified",
        lastCheckedAt: "bad",
      }).evidenceLevel,
    ).toBe("verified");
    expect(
      classifyComplianceControl({ ...control, evidence: "verified" })
        .evidenceLevel,
    ).toBe("unknown");
    expect(
      classifyComplianceControl({ ...control, evidenceState: "configured" })
        .basis,
    ).toBe("platformB.complianceWork.basis.configured");
  });
  it("returns translation metadata for evidence descriptions", () => {
    expect(classifyComplianceControl({ ...control, evidenceState: "verified" })).toMatchObject({ basis: "platformB.complianceWork.basis.serverState", basisValues: { state: "verified" } });
    expect(classifyComplianceControl(control).basis).toBe("platformB.complianceWork.basis.unknown");
  });
  it("counts every evidence level and handles empty controls", () => {
    expect(summarizeComplianceEvidence([])).toEqual({
      verified: 0,
      observed: 0,
      configured: 0,
      stale: 0,
      unknown: 0,
    });
    const rows = ["verified", "observed", "configured", "stale", "unknown"].map(
      (evidenceState) =>
        classifyComplianceControl({ ...control, evidenceState }),
    );
    expect(summarizeComplianceEvidence(rows)).toEqual({
      verified: 1,
      observed: 1,
      configured: 1,
      stale: 1,
      unknown: 1,
    });
  });
});
