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
 *   - an ENDED sponsorship that still governs THIS learner (a school,
 *     district or sponsor-org tenant) → typed 409 `SPONSORSHIP_ENDED` (h4).
 *     The resolver denies that learner every lesson, Free included, so
 *     "activated" would be false. Nothing is written and no email is sent. A
 *     family's ended sponsorship grants nothing (`tenantRowGrant`), so a
 *     family's child is on Free and never reaches this;
 *   - otherwise the resolver serves the learner Free ($0, no card, no
 *     subscription row) and the explicit choice is recorded — idempotently:
 *     repeating it is the same answer, and the "what Free includes" email is
 *     keyed once per parent (outbox idempotency key). "Activated" is decided
 *     by the resolver itself (`freeChoiceFor`), so it cannot disagree with
 *     what the learner is served.
 *
 * A paid subscription that belongs to a SIBLING is untouched either way.
 */
import { asc, eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { freeChoiceFor, isLivePaidCoverage } from "@aivo/billing-entitlements";
import {
  loadLearnerEffectivePlan,
  loadTenantSubscriptionPlan,
  type EffectivePlan,
} from "./learner-assignments.js";

/** Stable machine code for "this learner/tenant already holds a live paid plan". */
export const SUBSCRIPTION_ACTIVE_CODE = "SUBSCRIPTION_ACTIVE" as const;

/**
 * Stable machine code for "an ended sponsorship still governs this learner"
 * (h4): a school, district or sponsor-org learner whose contract has ended.
 * The resolver denies that learner every lesson, Free included, so "Free
 * activated" would be false. Nothing is written. A FAMILY's ended sponsorship
 * never reaches this: it grants nothing and the child is on Free
 * (`tenantRowGrant`).
 */
export const SPONSORSHIP_ENDED_CODE = "SPONSORSHIP_ENDED" as const;

/**
 * Stable machine code for "this request must name the learner": a legacy,
 * learner-less Free activation for a tenant whose learners do not all resolve
 * the same way (h4). Answered 422 — never 409, so no client can mistake it
 * for "your plan is active".
 */
export const LEARNER_REQUIRED_CODE = "LEARNER_REQUIRED" as const;

/**
 * The most learners a learner-less request is resolved across. A family has
 * a handful; past this bound the request is refused as ambiguous rather than
 * resolving an unbounded roster per call.
 */
export const LEGACY_FREE_MAX_LEARNERS = 25;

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
export function paidCoverage(
  eff: Pick<EffectivePlan, "planId" | "status" | "source" | "sponsorshipType">,
): PaidCoverage | null {
  if (eff.planId === "free" || !isLivePaidCoverage(eff.planId, eff.status)) return null;
  return { plan: eff.planId, status: eff.status, source: eff.source, sponsorshipType: eff.sponsorshipType };
}

export interface EndedSponsorship {
  plan: EffectivePlan["planId"];
  status: string;
  source: EffectivePlan["source"];
  sponsorshipType: EffectivePlan["sponsorshipType"];
}

/**
 * What an explicit Free choice means for this resolved plan
 * (`freeChoiceFor`, shared with the entitlement runtime):
 *   - `covered`: live paid coverage, a typed SUBSCRIPTION_ACTIVE;
 *   - `sponsorship_ended`: an ended sponsorship governs, and the resolver
 *     denies the learner, so the choice is refused (SPONSORSHIP_ENDED);
 *   - `free`: the resolver serves this learner Free, so "activated" is true.
 */
export type FreeChoice =
  | { kind: "free" }
  | { kind: "covered"; coverage: PaidCoverage }
  | { kind: "sponsorship_ended"; ended: EndedSponsorship };

export function freeChoice(
  eff: Pick<EffectivePlan, "planId" | "status" | "source" | "sponsorshipType" | "storedPlan" | "enterpriseContractId">,
): FreeChoice {
  const coverage = paidCoverage(eff);
  if (coverage) return { kind: "covered", coverage };
  if (freeChoiceFor(eff) === "free") return { kind: "free" };
  return {
    kind: "sponsorship_ended",
    ended: { plan: eff.planId, status: eff.status, source: eff.source, sponsorshipType: eff.sponsorshipType },
  };
}

export type LegacyFreeDecision =
  /** Every learner the request could mean resolves to Free: record the choice. */
  | { kind: "free" }
  /** The learner(s) the request can mean are covered: a typed 409, nothing written. */
  | { kind: "covered"; coverage: PaidCoverage; basis: "tenant_row" | "only_learner" }
  /** An ended sponsorship governs the learner(s) the request can mean: a typed 409, nothing written. */
  | { kind: "sponsorship_ended"; ended: EndedSponsorship; basis: "tenant_row" | "only_learner" }
  /** Some learners are not on Free and some are (or too many to resolve): name the learner. */
  | { kind: "ambiguous"; learnerCount: number };

/**
 * A Free activation that does NOT name a learner (builds that predate P05,
 * and the web plan step reached without a learner) — decided with the SAME
 * per-learner rule, never from the tenant row alone (h4, P05 review).
 *
 * The old legacy check answered 409 whenever the tenant's newest row was
 * live and paid. With 2+ learners that row covers nobody
 * (`loadLearnerEffectivePlan`), so a family adding a child from a field build
 * kept dead-ending at the plan station on a claim that was false for that
 * child. Now:
 *
 *   0 learners   the tenant row is what the first child will resolve to (the
 *                fallback applies), so a live paid row is coverage and an
 *                organization's ended sponsorship is SPONSORSHIP_ENDED;
 *   1 learner    that learner's canonical effective plan decides — the
 *                request can only mean them;
 *   2+ learners  each learner's canonical plan is resolved. If every child
 *                is on Free, Free is what every child has, whichever one the
 *                parent meant: the choice is recorded. Otherwise the server
 *                cannot know whether the parent is choosing Free for a child
 *                on Free or one that is not — refused as AMBIGUOUS with a
 *                typed error rather than guessed (unknown is never answered
 *                as "activated", "already covered" or "sponsorship ended").
 *
 * Nothing is written by the decision; the route writes only on `free`.
 */
export async function decideLegacyFreeActivation(db: any, tenantId: string): Promise<LegacyFreeDecision> {
  const roster: Array<{ id: string }> = await db
    .select({ id: learners.id })
    .from(learners)
    .where(eq(learners.tenantId, tenantId))
    .orderBy(asc(learners.id))
    .limit(LEGACY_FREE_MAX_LEARNERS + 1);

  const decided = (choice: FreeChoice, basis: "tenant_row" | "only_learner"): LegacyFreeDecision => {
    if (choice.kind === "covered") return { kind: "covered", coverage: choice.coverage, basis };
    if (choice.kind === "sponsorship_ended") return { kind: "sponsorship_ended", ended: choice.ended, basis };
    return { kind: "free" };
  };

  if (roster.length === 0) {
    // No tenant row, or one that grants nothing (a family's ended
    // sponsorship), is what the first child will resolve to: Free.
    const tenantPlan = await loadTenantSubscriptionPlan(db, tenantId);
    return tenantPlan ? decided(freeChoice(tenantPlan), "tenant_row") : { kind: "free" };
  }
  if (roster.length > LEGACY_FREE_MAX_LEARNERS) return { kind: "ambiguous", learnerCount: roster.length };

  const choices: FreeChoice[] = [];
  for (const learner of roster) {
    choices.push(freeChoice(await loadLearnerEffectivePlan(db, learner.id, tenantId)));
  }
  if (roster.length === 1) return decided(choices[0], "only_learner");
  return choices.every((c) => c.kind === "free") ? { kind: "free" } : { kind: "ambiguous", learnerCount: roster.length };
}
