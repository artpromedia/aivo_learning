import { describe, expect, it } from "vitest";
import { aiTrainingLabel, publicRows, registerProblems, SUBPROCESSOR_REGISTER } from "./index.js";

describe("subprocessor register integrity", () => {
  it("has no structural problems", () => {
    expect(registerProblems()).toEqual([]);
  });

  it("no vendor is permitted to train on learner data", () => {
    for (const r of SUBPROCESSOR_REGISTER.records) {
      expect(r.modelTrainingAllowed).toBe(false);
    }
  });

  it("every public row is operator-approved with provenance", () => {
    for (const r of publicRows()) {
      expect(r.approval.status).toBe("approved");
      expect(r.approval.via.length).toBeGreaterThan(0);
      expect(r.approval.approvedAt.length).toBeGreaterThan(0);
    }
  });

  it("the pending email vendor is inactive and carries the discrepancy note", () => {
    const sendgrid = SUBPROCESSOR_REGISTER.records.find((r) => r.id === "twilio-sendgrid")!;
    expect(sendgrid.active).toBe(false);
    expect(sendgrid.contractStatus).toBe("pending");
    expect(sendgrid.note).toContain("Postmark");
  });

  it("contract status is honest in both directions — pending rows carry no review date, verified rows carry evidence", () => {
    for (const r of SUBPROCESSOR_REGISTER.records) {
      expect(["verification_pending", "pending", "verified"]).toContain(r.contractStatus);
      if (r.contractStatus === "verified") {
        // Operator attestation of 2026-08-26 (external-blockers row 6): a
        // verified claim must name its evidence and review date.
        expect(r.securityReviewDate).not.toBeNull();
        expect(r.attestations.length).toBeGreaterThan(0);
      } else {
        // Public certifications (e.g. PCI) may be listed while the DPA
        // verification itself is still pending — but never a review date.
        expect(r.securityReviewDate).toBeNull();
      }
    }
  });

  it("gives 30 days of change notice and keeps append-only history", () => {
    expect(SUBPROCESSOR_REGISTER.changeNoticeDays).toBe(30);
    expect(SUBPROCESSOR_REGISTER.history.length).toBeGreaterThan(0);
    expect(SUBPROCESSOR_REGISTER.history[0].approvedVia).toBe("design-handoff-2026-08-15");
  });

  it("the AI column is never softer than the record", () => {
    const anthropic = SUBPROCESSOR_REGISTER.records.find((r) => r.id === "anthropic")!;
    expect(aiTrainingLabel(anthropic)).toBe("Training prohibited by contract");
    const aws = SUBPROCESSOR_REGISTER.records.find((r) => r.id === "aws")!;
    expect(aiTrainingLabel(aws)).toBe("Not used for AI");
  });
});
