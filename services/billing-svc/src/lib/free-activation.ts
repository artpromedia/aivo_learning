/**
 * Explicit Free-plan activation — WHO is already covered (P05, run
 * 35815707186 / job 107041748555).
 *
 * THE DEFECT
 *
 * `POST /api/billing/free/activate` decided "is this family already on a
 * paid plan?" from the TENANT's newest `subscriptions` row alone and answered
 * 409 whenever that row was active/trialing. Subscriptions have been strictly
 * PER LEARNER since the four-plan model (see `loadLearnerEffectivePlan`): with
 * two or more learners the tenant row covers nobody new, so a parent adding a
 * second child — who IS on Free by the canonical resolution — was refused
 * Free with "cancel it to downgrade", and the mobile onboarding dead-ended on
 * a conflict banner before the assessment. The client could only guess what
 * the 409 meant; the one it rendered ("your plan is active") would have been
 * false for that child.
 *
 * THE RULE
 *
 * When the request names the learner the choice is for, coverage is that
 * learner's CANONICAL effective plan — the same resolution tutor/learning
 * access uses (`loadLearnerEffectivePlan` + the consumer floor in
 * `resolveLearnerTutorAccess`):
 *
 *   - a live paid/sponsored plan for THIS learner → typed 409
 *     `SUBSCRIPTION_ACTIVE` naming the plan. Nothing is written, so a paid
 *     family plan is never silently downgraded; the client renders the
 *     server-confirmed "plan active" continuation;
 *   - otherwise the learner is on Free ($0, no card, no subscription row) and
 *     the explicit choice is recorded — idempotently: repeating it is the
 *     same answer, and the "what Free includes" email is keyed once per
 *     parent (outbox idempotency key).
 *
 * A paid subscription that belongs to a SIBLING is untouched either way.
 */
import { isSubscriptionActive, type SubscriptionStatus } from "@aivo/billing-entitlements";
import type { EffectivePlan } from "./learner-assignments.js";

/** Stable machine code for "this learner/tenant already holds a live paid plan". */
export const SUBSCRIPTION_ACTIVE_CODE = "SUBSCRIPTION_ACTIVE" as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

const SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set([
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "inactive",
]);

/** Same normalization the entitlement resolver applies (learner-access.ts). */
function toSubscriptionStatus(raw: string | null | undefined): SubscriptionStatus {
  const s = String(raw ?? "").toLowerCase();
  if (s === "cancelled") return "canceled";
  return (SUBSCRIPTION_STATUSES.has(s) ? s : "inactive") as SubscriptionStatus;
}

export interface PaidCoverage {
  plan: "pro" | "premium" | "enterprise";
  status: string;
  source: EffectivePlan["source"];
  sponsorshipType: EffectivePlan["sponsorshipType"];
}

/**
 * The live paid (or sponsored) plan that covers this learner right now, or
 * null when the learner resolves to Free.
 *
 * Mirrors `resolveLearnerTutorAccess`: a Pro/Premium plan whose subscription
 * is not active (lapsed trial, cancellation in effect, terminal payment
 * failure) is floored to Free — so choosing Free there is valid and nothing
 * paid is being given up. An enterprise sponsorship covers the learner until
 * it expires.
 */
export function paidCoverage(eff: EffectivePlan): PaidCoverage | null {
  if (eff.planId === "free") return null;
  if (eff.planId === "enterprise") {
    if (String(eff.status).toLowerCase() === "expired") return null;
    return { plan: "enterprise", status: eff.status, source: eff.source, sponsorshipType: eff.sponsorshipType };
  }
  if (!isSubscriptionActive(toSubscriptionStatus(eff.status))) return null;
  return { plan: eff.planId, status: eff.status, source: eff.source, sponsorshipType: eff.sponsorshipType };
}
