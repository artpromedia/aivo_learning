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
 * a conflict banner before the assessment. Even a client that understood the
 * 409 could only have claimed "your plan is active", which is false for that
 * child.
 *
 * THE RULE
 *
 * When the request names the learner the choice is for, coverage is that
 * learner's CANONICAL effective plan — the same resolution tutor/learning
 * access uses (`loadLearnerEffectivePlan` + the consumer floor in
 * `resolveLearnerTutorAccess`, shared as `isLivePaidCoverage`):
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
import { isLivePaidCoverage } from "@aivo/billing-entitlements";
import type { EffectivePlan } from "./learner-assignments.js";

/** Stable machine code for "this learner/tenant already holds a live paid plan". */
export const SUBSCRIPTION_ACTIVE_CODE = "SUBSCRIPTION_ACTIVE" as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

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
 * `isLivePaidCoverage` is the entitlement resolver's own consumer floor
 * (shared with the mobile/web plan station): a Pro/Premium plan whose
 * subscription is not active (lapsed trial, cancellation in effect, terminal
 * payment failure) is Free — so choosing Free there is valid and nothing
 * paid is being given up. An enterprise sponsorship covers until it expires.
 */
export function paidCoverage(eff: EffectivePlan): PaidCoverage | null {
  if (eff.planId === "free" || !isLivePaidCoverage(eff.planId, eff.status)) return null;
  return { plan: eff.planId, status: eff.status, source: eff.source, sponsorshipType: eff.sponsorshipType };
}
