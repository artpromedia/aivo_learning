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

/** Consumer plans an upgrade prompt may target — Enterprise is contract-provisioned, never self-serve. */
export type UpgradePlanId = "pro" | "premium";

/** `team.seats.*` copy for a care-team role the learner's plan does not (yet) admit. */
export type InviteUpgradeMessageKey =
  | "upgrade.toPro"
  | "upgrade.toPremium"
  | "upgrade.secondParentPremium"
  | "errors.LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE";

export interface InviteUpgradePrompt {
  plan: UpgradePlanId;
  messageKey: InviteUpgradeMessageKey;
}

/**
 * A care-team role the plan does not include (e.g. a teacher on Free, a second
 * parent below Premium) is an UPGRADE PROMPT, not an error: the parent is
 * told which plan adds it and routed to the per-learner upgrade. Null when no
 * consumer plan admits the role — Premium already full, an Enterprise
 * contract/org routing (the server never recommends a consumer plan there) —
 * so those keep their plain denial copy.
 */
export function inviteUpgradePrompt(input: {
  role: string;
  recommendedPlanId: unknown;
  subscriptionInactive?: boolean;
}): InviteUpgradePrompt | null {
  const plan = input.recommendedPlanId;
  if (plan !== "pro" && plan !== "premium") return null;
  if (input.subscriptionInactive) return { plan, messageKey: "errors.LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE" };
  if (input.role === "parent" && plan === "premium") return { plan, messageKey: "upgrade.secondParentPremium" };
  return { plan, messageKey: plan === "pro" ? "upgrade.toPro" : "upgrade.toPremium" };
}

const PLAN_DENIALS: ReadonlySet<InviteSendDenialKey> = new Set([
  "denySeatLimit",
  "denyRoleNotIncluded",
  "denySubscriptionInactive",
]);

/** A send denial → its upgrade prompt; scope/org refusals never become one. */
export function denialUpgradePrompt(
  denialKey: InviteSendDenialKey,
  role: string,
  recommendedPlanId: unknown,
): InviteUpgradePrompt | null {
  if (!PLAN_DENIALS.has(denialKey)) return null;
  return inviteUpgradePrompt({
    role,
    recommendedPlanId,
    subscriptionInactive: denialKey === "denySubscriptionInactive",
  });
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

/** What family-svc reports happened to an invitation or reminder email. */
export type InviteEmailDeliveryStatus = "sent" | "queued" | "pending" | "not_sent" | "failed";

/**
 * Whether a reminder may be shown as sent. family-svc reissues the invitation
 * link whether or not the email goes out, so a 2xx alone says nothing about
 * the email: "failed" (the messaging service was unreachable or refused it)
 * and "not_sent" (no email provider is configured) mean nobody was reminded.
 * "sent", "queued" and "pending" mean the email went out or is held for
 * delivery. An answer without a delivery status comes from a service version
 * that did not report one, and keeps the meaning it had then.
 */
export function reminderWentOut(status: unknown): boolean {
  return status !== "failed" && status !== "not_sent";
}
