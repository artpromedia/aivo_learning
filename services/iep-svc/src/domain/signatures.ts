/**
 * Signature binding rules (pure core).
 *
 * A signature binds to the EXACT immutable version content: the caller must
 * present the version's current `contentHash` back as `versionHash`, and a
 * mismatch (the version changed since the signer last saw it, or the client
 * is stale) is a hard 409 at the route layer, never a silent bind to
 * whatever the version is now.
 */

/** True when the presented hash no longer matches the version's current content hash. */
export function versionHashMismatch(providedHash: string, currentContentHash: string): boolean {
  return providedHash !== currentContentHash;
}

export interface TeamAuthority {
  role: string;
  relationshipBasis: string;
}

/**
 * Resolve the signer's authority basis from their ACTIVE team membership for
 * the exact role they are signing as. Returns null when no matching active
 * membership exists — the route refuses the signature rather than infer
 * authority from a bare role claim.
 */
export function resolveTeamAuthorityBasis(
  signerRole: string,
  memberships: readonly TeamAuthority[],
): string | null {
  const match = memberships.find((m) => m.role === signerRole);
  return match ? match.relationshipBasis : null;
}

/** Parent/guardian signers derive authority from the verified guardian relationship, not team membership. */
export function guardianAuthorityBasis(): string {
  return "verified guardian relationship";
}

/**
 * Version states a NEW signature may bind to. A superseded, historical or
 * voided version is a closed record: signing it would attach agreement to a
 * plan nobody is being asked to agree to any more.
 */
export const SIGNABLE_VERSION_STATES = ["draft", "active"] as const;

export function versionNotSignableReason(state: string): string | null {
  return (SIGNABLE_VERSION_STATES as readonly string[]).includes(state) ? null : `version_${state}`;
}

/**
 * Who in the family holds the signing decision right now (34 C.F.R. §300.520):
 * the guardian until rights transfer at the age of majority, the eligible
 * student after. Mirrors `canDecideConsent`.
 */
export function familySigningRelationship(
  relationships: readonly string[],
  rightsTransferred: boolean,
): "guardian" | "self" | null {
  if (rightsTransferred) return relationships.includes("self") ? "self" : null;
  return relationships.includes("guardian") ? "guardian" : null;
}

/**
 * Signing methods whose evidence THIS service can verify itself.
 *
 * `typed` is verified end to end here: an authenticated session, the signer's
 * live authority for the role, the exact content hash, and the typed name
 * are all checked by the capture route. `drawn` and `external_esign` rest on
 * an artifact held elsewhere (a stored drawing, a provider envelope); until
 * the capture route can fetch and verify that artifact — it belongs to this
 * signer, this tenant and this exact version hash — accepting a caller-
 * supplied id would record an unverified reference as a valid signature.
 * Add a kind here only together with its server-side verifier.
 */
export const VERIFIABLE_SIGNATURE_KINDS = ["typed"] as const;

export interface SignatureEvidenceInput {
  signatureKind: string;
  typedName?: string | null;
  drawnSignatureDocumentId?: string | null;
  externalEnvelopeId?: string | null;
}

export type SignatureEvidenceVerdict =
  | { ok: true }
  | { ok: false; status: 400 | 409; code: "signature_method_not_enabled" | "signature_evidence_missing" | "signature_evidence_mismatch"; message: string };

/** Validate that the method is one this service can verify and that its evidence is the evidence OF that method. */
export function evaluateSignatureEvidence(input: SignatureEvidenceInput): SignatureEvidenceVerdict {
  if (!(VERIFIABLE_SIGNATURE_KINDS as readonly string[]).includes(input.signatureKind)) {
    return { ok: false, status: 409, code: "signature_method_not_enabled", message: `Signing by "${input.signatureKind}" is not enabled: its evidence cannot be verified by this service yet.` };
  }
  if (input.drawnSignatureDocumentId || input.externalEnvelopeId) {
    return { ok: false, status: 400, code: "signature_evidence_mismatch", message: "A typed signature carries no drawn-signature document or external envelope reference." };
  }
  if (!input.typedName?.trim()) {
    return { ok: false, status: 400, code: "signature_evidence_missing", message: "A typed signature requires the signer's typed name." };
  }
  return { ok: true };
}
