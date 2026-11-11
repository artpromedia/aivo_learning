import { describe, expect, it } from "vitest";
import { evaluateSignatureEvidence, resolveTeamAuthorityBasis, versionHashMismatch } from "./signatures.js";

describe("versionHashMismatch", () => {
  it("is false when the presented hash matches the version's current content hash", () => {
    expect(versionHashMismatch("abc123", "abc123")).toBe(false);
  });

  it("is true when the version's content has moved on", () => {
    expect(versionHashMismatch("abc123", "def456")).toBe(true);
  });
});

describe("resolveTeamAuthorityBasis", () => {
  it("resolves the membership matching the exact signing role", () => {
    expect(
      resolveTeamAuthorityBasis("case_manager", [
        { role: "case_manager", relationshipBasis: "sped_team_memberships:m1" },
        { role: "special_education_teacher", relationshipBasis: "sped_team_memberships:m2" },
      ]),
    ).toBe("sped_team_memberships:m1");
  });

  it("returns null when no active membership matches the signing role", () => {
    expect(resolveTeamAuthorityBasis("lea_representative", [])).toBeNull();
  });
});

describe("evaluateSignatureEvidence", () => {
  it("accepts a typed signature with a typed name and nothing else", () => {
    expect(evaluateSignatureEvidence({ signatureKind: "typed", typedName: "A. Signer" })).toEqual({ ok: true });
  });

  it("refuses methods whose evidence this service cannot verify", () => {
    expect(evaluateSignatureEvidence({ signatureKind: "drawn", drawnSignatureDocumentId: "d" })).toMatchObject({ ok: false, status: 409, code: "signature_method_not_enabled" });
    expect(evaluateSignatureEvidence({ signatureKind: "external_esign", externalEnvelopeId: "e" })).toMatchObject({ ok: false, status: 409, code: "signature_method_not_enabled" });
    expect(evaluateSignatureEvidence({ signatureKind: "anything-else" })).toMatchObject({ ok: false, code: "signature_method_not_enabled" });
  });

  it("refuses a typed signature with a blank name or another method's evidence attached", () => {
    expect(evaluateSignatureEvidence({ signatureKind: "typed", typedName: "  " })).toMatchObject({ ok: false, status: 400, code: "signature_evidence_missing" });
    expect(evaluateSignatureEvidence({ signatureKind: "typed", typedName: "A", drawnSignatureDocumentId: "d" })).toMatchObject({ ok: false, status: 400, code: "signature_evidence_mismatch" });
  });
});
