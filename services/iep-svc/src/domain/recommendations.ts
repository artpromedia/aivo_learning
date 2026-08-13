/**
 * Recommendation required-chain policy (pure core).
 *
 * The chain step names mirror `@aivo/iep-contracts` fixtures
 * (`materialRecommendationFixture.requiredChain`) so contract consumers and
 * this service agree on vocabulary. `material` changes require the full
 * chain (staff approval, an amendment meeting or a written team agreement in
 * lieu of one, a Prior Written Notice, parent consent, and a re-signature on
 * the resulting content); `minor` changes require only staff approval and
 * parent notification — never patch application without a decision.
 */
import type { RecommendationMateriality } from "@aivo/iep-contracts";

export const MATERIAL_CHAIN_STEPS = [
  "staff_approval",
  "amendment_meeting_or_written_agreement",
  "prior_written_notice",
  "parent_consent",
  "authorized_signature",
] as const;

export const MINOR_CHAIN_STEPS = ["staff_approval", "parent_notification"] as const;

export type RequiredChainStep = (typeof MATERIAL_CHAIN_STEPS)[number] | (typeof MINOR_CHAIN_STEPS)[number];

export function requiredChainStepsFor(materiality: RecommendationMateriality): readonly RequiredChainStep[] {
  return materiality === "material" ? MATERIAL_CHAIN_STEPS : MINOR_CHAIN_STEPS;
}

export interface ChainSatisfactionContext {
  staffApproved: boolean;
  meetingHeldOrWrittenAgreement: boolean;
  priorWrittenNoticeIssued: boolean;
  parentConsentGranted: boolean;
  signaturesComplete: boolean;
  parentNotified: boolean;
}

export interface RequiredChainEntry {
  step: RequiredChainStep;
  satisfied: boolean;
  satisfiedBy?: string;
  at?: string;
}

function satisfiedFor(step: RequiredChainStep, ctx: ChainSatisfactionContext): boolean {
  switch (step) {
    case "staff_approval":
      return ctx.staffApproved;
    case "amendment_meeting_or_written_agreement":
      return ctx.meetingHeldOrWrittenAgreement;
    case "prior_written_notice":
      return ctx.priorWrittenNoticeIssued;
    case "parent_consent":
      return ctx.parentConsentGranted;
    case "authorized_signature":
      return ctx.signaturesComplete;
    case "parent_notification":
      return ctx.parentNotified;
    default:
      return false;
  }
}

/** Server-computed chain — never client-supplied. */
export function computeRequiredChain(
  materiality: RecommendationMateriality,
  ctx: ChainSatisfactionContext,
): RequiredChainEntry[] {
  return requiredChainStepsFor(materiality).map((step) => ({ step, satisfied: satisfiedFor(step, ctx) }));
}

export function isChainComplete(chain: readonly { satisfied: boolean }[]): boolean {
  return chain.length > 0 && chain.every((c) => c.satisfied);
}
