/**
 * Consent decision authority (pure core).
 *
 * IDEA reserves consent decisions to the parent/guardian, or — after rights
 * transfer at the age of majority — the eligible student themself (34
 * C.F.R. §300.520). `sped_iep_plans` (and every table this wave can see)
 * carries NO rights-transfer flag: `spedIepPlans` has no
 * `rightsTransferredAt`/similar column, and neither does
 * `sped_transition_plans` beyond `ageOfMajorityProvidedAt` (the NOTICE date,
 * not a transfer-of-rights flag). Per the wave-2 spec ("if no such field
 * exists, guardian-only and note it"): consent decisions are GUARDIAN-ONLY
 * until a rights-transfer field is added to the schema. This is flagged
 * again in the wave-2 report as a follow-up (a true field, not a route-layer
 * workaround, is the correct fix once legal sign-off on the transfer model
 * lands).
 */
import type { IepRelationship } from "../lib/authz.js";

/** Guardian-only decision authority (see module doc for the rights-transfer gap). */
export function canDecideConsent(relationships: readonly IepRelationship[]): boolean {
  return relationships.includes("guardian");
}

export interface ConsentDecisionLinkedSignature {
  consentEstablishing: boolean;
  signerPersonId: string;
  validity: "valid" | "voided";
}

/**
 * Consent is never inferred FROM a signature — a caller may only cite an
 * existing signature as the decision's evidence when that exact signature's
 * signed language itself establishes consent (`consentEstablishing`), it is
 * still valid, and it was signed by the same person deciding now.
 */
export function linkedSignatureIssues(
  signature: ConsentDecisionLinkedSignature | null,
  decidingPersonId: string,
): string[] {
  if (!signature) return ["linked-signature-not-found"];
  const issues: string[] = [];
  if (!signature.consentEstablishing) issues.push("linked-signature-not-consent-establishing");
  if (signature.validity !== "valid") issues.push("linked-signature-voided");
  if (signature.signerPersonId !== decidingPersonId) issues.push("linked-signature-signer-mismatch");
  return issues;
}
