import { describe, expect, it } from "vitest";
import { canDecideConsent, linkedSignatureIssues } from "./consent.js";

describe("canDecideConsent", () => {
  it("allows a guardian", () => {
    expect(canDecideConsent(["guardian"])).toBe(true);
  });

  it("refuses a bare self/eligible-student relationship (no rights-transfer field exists yet)", () => {
    expect(canDecideConsent(["self"])).toBe(false);
  });

  it("refuses every staff relationship", () => {
    expect(canDecideConsent(["case_manager", "team_member", "school_admin"])).toBe(false);
  });
});

describe("linkedSignatureIssues", () => {
  const base = { consentEstablishing: true, signerPersonId: "p1", validity: "valid" as const };

  it("passes a valid, consent-establishing signature by the same signer", () => {
    expect(linkedSignatureIssues(base, "p1")).toEqual([]);
  });

  it("flags a missing signature", () => {
    expect(linkedSignatureIssues(null, "p1")).toEqual(["linked-signature-not-found"]);
  });

  it("flags a signature that does not itself establish consent", () => {
    expect(linkedSignatureIssues({ ...base, consentEstablishing: false }, "p1")).toEqual([
      "linked-signature-not-consent-establishing",
    ]);
  });

  it("flags a voided signature", () => {
    expect(linkedSignatureIssues({ ...base, validity: "voided" }, "p1")).toEqual([
      "linked-signature-voided",
    ]);
  });

  it("flags a signer mismatch", () => {
    expect(linkedSignatureIssues(base, "someone-else")).toEqual([
      "linked-signature-signer-mismatch",
    ]);
  });
});
