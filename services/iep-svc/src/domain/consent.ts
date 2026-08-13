/**
 * Consent decision authority (pure core).
 *
 * IDEA reserves consent decisions to the parent/guardian, or — after rights
 * transfer at the age of majority — the eligible student themself (34
 * C.F.R. §300.520). `sped_iep_plans.rightsTransferredAt` (wave 3) is the
 * true field: while it is unset, decision authority is GUARDIAN-ONLY; once
 * set, decision authority moves to the eligible student (`self`
 * relationship) and the guardian keeps only VIEW access (a separate authz
 * path — `lib/authz.ts` `requireGuardianOnLearner` — never this decision
 * gate).
 */
import type { IepRelationship } from "../lib/authz.js";

/**
 * `rightsTransferred` reflects `sped_iep_plans.rightsTransferredAt !== null`
 * for the plan the consent belongs to. Authority is EXCLUSIVE, never
 * additive: post-transfer, a bare guardian relationship no longer qualifies
 * to DECIDE (it still qualifies to VIEW, via a different authz path).
 */
export function canDecideConsent(
  relationships: readonly IepRelationship[],
  rightsTransferred = false,
): boolean {
  return rightsTransferred ? relationships.includes("self") : relationships.includes("guardian");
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
