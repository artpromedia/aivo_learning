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
  /** The record the signature was captured on (`sped_signatures` is always plan- and version-bound). */
  tenantId: string;
  learnerId: string;
  planId: string;
  versionId: string;
  /** `sped_signatures.version_hash` — the version's content hash at the moment of signing (the exact text signed). */
  versionHash: string;
}

/** The consent's own record — what a cited signature must have been captured on. */
export interface ConsentSignatureRecordScope {
  tenantId: string;
  learnerId: string;
  planId: string | null;
  versionId: string | null;
  /** `sped_consents.version_content_hash` — the bound version's content the family was asked about; `null` on a plan-only / pre-pin row. */
  versionContentHash?: string | null;
}

/**
 * A signature "establishes" THIS consent only when it was captured on this
 * consent's own record: the same tenant and learner, and — when the consent
 * is plan-/version-bound — the same plan and the same version (the signed
 * text is about that document, not another child's, not another plan's).
 * A plan-less consent (records release) can only require the learner match.
 */
export function signatureBindsConsentRecord(
  signature: Pick<ConsentDecisionLinkedSignature, "tenantId" | "learnerId" | "planId" | "versionId">,
  consent: ConsentSignatureRecordScope,
): boolean {
  if (signature.tenantId !== consent.tenantId || signature.learnerId !== consent.learnerId) return false;
  if (consent.planId && signature.planId !== consent.planId) return false;
  if (consent.versionId && signature.versionId !== consent.versionId) return false;
  return true;
}

/**
 * Consent is never inferred FROM a signature — a caller may only cite an
 * existing signature as the decision's evidence when that exact signature's
 * signed language itself establishes consent (`consentEstablishing`), it is
 * still valid, it was signed by the same person deciding now, AND it was
 * captured on this consent's own record (`signatureBindsConsentRecord`).
 * A signature on another learner's / another plan's / another version's
 * document reads exactly like an unknown one (`linked-signature-not-found`)
 * — the refusal never confirms that such a record exists.
 *
 * The record alone is not enough: a draft is edited in place and an edit
 * voids no signature, so a signature captured on this very version at an
 * EARLIER content hash signed a different text than the one the consent
 * pins (`versionContentHash`, 0289). Such a signature is the learner's own
 * record, so the mismatch is named (`linked-signature-stale-content`) —
 * the same "signed for stale content" notion the activation gate applies
 * to approval signatures.
 */
export function linkedSignatureIssues(
  signature: ConsentDecisionLinkedSignature | null,
  decidingPersonId: string,
  consent: ConsentSignatureRecordScope,
): string[] {
  if (!signature || !signatureBindsConsentRecord(signature, consent)) return ["linked-signature-not-found"];
  const issues: string[] = [];
  if (consent.versionContentHash && signature.versionHash !== consent.versionContentHash) issues.push("linked-signature-stale-content");
  if (!signature.consentEstablishing) issues.push("linked-signature-not-consent-establishing");
  if (signature.validity !== "valid") issues.push("linked-signature-voided");
  if (signature.signerPersonId !== decidingPersonId) issues.push("linked-signature-signer-mismatch");
  return issues;
}
