import { describe, expect, it } from "vitest";
import { canDecideConsent, linkedSignatureIssues, signatureBindsConsentRecord } from "./consent.js";

describe("canDecideConsent", () => {
  it("allows a guardian before rights transfer", () => {
    expect(canDecideConsent(["guardian"])).toBe(true);
    expect(canDecideConsent(["guardian"], false)).toBe(true);
  });

  it("refuses a bare self/eligible-student relationship before rights transfer", () => {
    expect(canDecideConsent(["self"])).toBe(false);
    expect(canDecideConsent(["self"], false)).toBe(false);
  });

  it("after rights transfer, allows the eligible student and refuses a bare guardian", () => {
    expect(canDecideConsent(["self"], true)).toBe(true);
    expect(canDecideConsent(["guardian"], true)).toBe(false);
  });

  it("a person holding both relationships still only decides through the currently-authoritative one", () => {
    expect(canDecideConsent(["guardian", "self"], false)).toBe(true);
    expect(canDecideConsent(["guardian", "self"], true)).toBe(true);
  });

  it("refuses every staff relationship regardless of transfer state", () => {
    expect(canDecideConsent(["case_manager", "team_member", "school_admin"])).toBe(false);
    expect(canDecideConsent(["case_manager", "team_member", "school_admin"], true)).toBe(false);
  });
});

describe("linkedSignatureIssues", () => {
  /** The consent's own record — plan- and version-bound. */
  const record = { tenantId: "t1", learnerId: "l1", planId: "plan1", versionId: "v1" };
  const base = { consentEstablishing: true, signerPersonId: "p1", validity: "valid" as const, tenantId: "t1", learnerId: "l1", planId: "plan1", versionId: "v1", versionHash: "H1" };

  it("passes a valid, consent-establishing signature by the same signer on the consent's own record", () => {
    expect(linkedSignatureIssues(base, "p1", record)).toEqual([]);
  });

  it("flags a missing signature", () => {
    expect(linkedSignatureIssues(null, "p1", record)).toEqual(["linked-signature-not-found"]);
  });

  it("flags a signature that does not itself establish consent", () => {
    expect(linkedSignatureIssues({ ...base, consentEstablishing: false }, "p1", record)).toEqual([
      "linked-signature-not-consent-establishing",
    ]);
  });

  it("flags a voided signature", () => {
    expect(linkedSignatureIssues({ ...base, validity: "voided" }, "p1", record)).toEqual([
      "linked-signature-voided",
    ]);
  });

  it("flags a signer mismatch", () => {
    expect(linkedSignatureIssues(base, "someone-else", record)).toEqual([
      "linked-signature-signer-mismatch",
    ]);
  });

  it("a signature captured on another learner's, another tenant's, another plan's or another version's record reads exactly like an unknown one (C07)", () => {
    for (const foreign of [
      { ...base, learnerId: "sibling" },
      { ...base, tenantId: "t2" },
      { ...base, planId: "other-plan-of-l1" },
      { ...base, versionId: "v2-of-plan1" },
    ]) {
      expect(linkedSignatureIssues(foreign, "p1", record)).toEqual(["linked-signature-not-found"]);
    }
    // The record check comes first: a foreign signature never leaks its other properties through a different refusal.
    expect(linkedSignatureIssues({ ...base, learnerId: "sibling", validity: "voided", consentEstablishing: false }, "p1", record)).toEqual(["linked-signature-not-found"]);
  });

  it("a plan-less consent (records release) requires only the learner match; a plan-bound consent without a version requires the plan match", () => {
    expect(linkedSignatureIssues({ ...base, planId: "any-plan", versionId: "any-version" }, "p1", { tenantId: "t1", learnerId: "l1", planId: null, versionId: null })).toEqual([]);
    expect(linkedSignatureIssues({ ...base, learnerId: "sibling" }, "p1", { tenantId: "t1", learnerId: "l1", planId: null, versionId: null })).toEqual(["linked-signature-not-found"]);
    expect(linkedSignatureIssues({ ...base, versionId: "v2-of-plan1" }, "p1", { tenantId: "t1", learnerId: "l1", planId: "plan1", versionId: null })).toEqual([]);
    expect(linkedSignatureIssues({ ...base, planId: "other-plan" }, "p1", { tenantId: "t1", learnerId: "l1", planId: "plan1", versionId: null })).toEqual(["linked-signature-not-found"]);
  });

  it("signatureBindsConsentRecord is the record rule on its own", () => {
    expect(signatureBindsConsentRecord(base, record)).toBe(true);
    expect(signatureBindsConsentRecord({ ...base, versionId: "v2" }, record)).toBe(false);
  });

  it("a signature on the consent's own version signed at an EARLIER content hash than the consent pins is refused as stale content (C07 X2)", () => {
    const pinned = { ...record, versionContentHash: "H1" };
    expect(linkedSignatureIssues(base, "p1", pinned)).toEqual([]);
    expect(linkedSignatureIssues({ ...base, versionHash: "H0" }, "p1", pinned)).toEqual(["linked-signature-stale-content"]);
    // The content rule comes after the record rule (own record, so naming the mismatch reveals nothing foreign) and composes with the others.
    expect(linkedSignatureIssues({ ...base, versionHash: "H0", learnerId: "sibling" }, "p1", pinned)).toEqual(["linked-signature-not-found"]);
    expect(linkedSignatureIssues({ ...base, versionHash: "H0", consentEstablishing: false }, "p1", pinned)).toEqual([
      "linked-signature-stale-content",
      "linked-signature-not-consent-establishing",
    ]);
  });

  it("a consent without a content pin (plan-only, or a row that predates the pin) does not compare hashes", () => {
    expect(linkedSignatureIssues({ ...base, versionHash: "H0" }, "p1", record)).toEqual([]);
    expect(linkedSignatureIssues({ ...base, versionHash: "H0" }, "p1", { ...record, versionContentHash: null })).toEqual([]);
    expect(linkedSignatureIssues({ ...base, versionHash: "H0" }, "p1", { tenantId: "t1", learnerId: "l1", planId: "plan1", versionId: null, versionContentHash: null })).toEqual([]);
  });
});
