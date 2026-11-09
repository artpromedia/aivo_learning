/**
 * Care-team invite SEND outcomes: denial codes → `team.hub.*` recovery copy,
 * and the invite+require saga composite → what the parent is told.
 *
 * family-svc refuses an invite it will not create with a structured code
 * (the @aivo/billing-entitlements limit envelope or a policy/scope code).
 * Every surface that sends invites maps the code through this one table so a
 * plan denial always reads as a denial — never as a transient failure or a
 * half-finished invite.
 */
import type { BaselineContributorComposite } from "@/lib/api";

export type InviteSendDenialKey =
  | "denySeatLimit"
  | "denyRoleNotIncluded"
  | "denySubscriptionInactive"
  | "denyOrgAssignment"
  | "denyNotAllowed";

const INVITE_SEND_DENIAL_KEY: Record<string, InviteSendDenialKey> = {
  LEARNER_RELATIONSHIP_LIMIT_REACHED: "denySeatLimit",
  LEARNER_RELATIONSHIP_CONTRACT_LIMIT_REACHED: "denySeatLimit",
  "policy.denied_seat_limit": "denySeatLimit",
  LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED: "denyRoleNotIncluded",
  LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE: "denySubscriptionInactive",
  LEARNER_RELATIONSHIP_ORG_ASSIGNMENT_REQUIRED: "denyOrgAssignment",
  "scope.school_not_assigned": "denyNotAllowed",
  "scope.organization_mismatch": "denyNotAllowed",
};

export function inviteSendDenialKey(code: unknown): InviteSendDenialKey | undefined {
  return typeof code === "string" && Object.hasOwn(INVITE_SEND_DENIAL_KEY, code)
    ? INVITE_SEND_DENIAL_KEY[code]
    : undefined;
}

/**
 * What a saga response means for the parent. Only a REQUIREMENT-leg failure is
 * a true partial (the invite exists, the requirement anchor did not land); an
 * INVITATION-leg failure means nothing was created, and a structured
 * family-svc refusal (plan seat / role / subscription / scope) is a denial
 * that a retry cannot fix — it must never read as a half-finished invite.
 */
export type SagaOutcome =
  | { kind: "complete" }
  | { kind: "partial" }
  | { kind: "failed" }
  | { kind: "denied"; denialKey: InviteSendDenialKey; recommendedPlanId: string | null };

export function sagaOutcome(
  response: { status: string; data?: BaselineContributorComposite | null },
): SagaOutcome {
  const composite = response.status === "success" ? response.data : null;
  if (!composite) return { kind: "failed" };
  if (!composite.partial) return { kind: "complete" };
  if (composite.failedLeg !== "invitation") return { kind: "partial" };
  const denialKey = inviteSendDenialKey(composite.invitation?.code);
  if (!denialKey) return { kind: "failed" };
  const plan = composite.invitation?.recommendedPlanId;
  return { kind: "denied", denialKey, recommendedPlanId: typeof plan === "string" && plan ? plan : null };
}
