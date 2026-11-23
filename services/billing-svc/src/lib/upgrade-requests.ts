/**
 * Parent upgrade-request workflow (§7).
 *
 * Creates a durable `learner_upgrade_requests` row and enqueues the parent
 * email via the outbox. Idempotency/cooldown is enforced by a dedupe key
 * (learner | parent | reason | subject | tutor | current plan) and the
 * partial-unique index on pending rows, so repeated learner taps never
 * spam the parent. No billing detail or sensitive learner-profile data is
 * exposed to the learner or placed in the email.
 */

import { and, desc, eq } from "drizzle-orm";
import { learnerUpgradeRequests } from "@aivo/db";
import {
  denialToUpgradeReason,
  displayPriceForOffer,
  resolveOfferVersion,
  getPlanDefinition,
  getSubjectMeta,
  getTutorMeta,
  isSubjectId,
  isTutorKey,
  type LearnerTutorAccess,
  type PlanId,
  type SubjectId,
  type TutorKey,
} from "@aivo/billing-entitlements";
import { enqueueOutbox } from "./outbox.js";
import { acquisitionOfferVersion } from "./stripe.js";

export interface CreateUpgradeRequestInput {
  learner: { id: string; tenantId: string | null; parentId: string | null; name: string | null };
  requestedByUserId: string | null;
  requestedSubjectId?: SubjectId | null;
  requestedTutorKey?: TutorKey | null;
  /** The resolver decision that triggered the gate. */
  access: LearnerTutorAccess;
  /**
   * The version stamped on the learner's current purchase, so the email
   * prices the current plan as the family holds it. Omitted for Free.
   */
  storedPlanVersion?: string | null;
  /** Deep-link base, e.g. https://app.aivo.dev. */
  appBaseUrl?: string;
}

export interface UpgradeRequestResult {
  id: string;
  status: string;
  created: boolean;
  reason: string;
  recommendedPlanId: PlanId | null;
  /** Safe learner-facing confirmation route (no billing detail). */
  confirmationRoute: string;
}

function dedupeKey(parts: {
  learnerId: string;
  parentId: string | null;
  reason: string;
  subjectId?: string | null;
  tutorKey?: string | null;
  currentPlan: string;
}): string {
  return [
    parts.learnerId,
    parts.parentId ?? "none",
    parts.reason,
    parts.subjectId ?? "",
    parts.tutorKey ?? "",
    parts.currentPlan,
  ].join("|");
}

export async function createUpgradeRequest(
  db: any,
  input: CreateUpgradeRequestInput,
): Promise<UpgradeRequestResult> {
  const { learner, access } = input;
  const atSelectableLimit =
    access.planId === "pro" &&
    access.upgradeAction === "replace_pro_subject";
  const reason = denialToUpgradeReason(access.denialReason, access.planId, atSelectableLimit);
  const parentId = learner.parentId;
  const key = dedupeKey({
    learnerId: learner.id,
    parentId,
    reason,
    subjectId: input.requestedSubjectId ?? null,
    tutorKey: input.requestedTutorKey ?? null,
    currentPlan: access.planId,
  });

  // Insert; the partial-unique on (dedupe_key) WHERE status='pending'
  // makes repeated taps a no-op while one is open.
  const inserted = await db
    .insert(learnerUpgradeRequests)
    .values({
      learnerId: learner.id,
      tenantId: learner.tenantId ?? "",
      requestedByUserId: input.requestedByUserId ?? null,
      requestedSubjectId: input.requestedSubjectId ?? null,
      requestedTutorKey: input.requestedTutorKey ?? null,
      currentPlanId: access.planId,
      recommendedPlanId: access.recommendedPlanId ?? null,
      reason,
      status: "pending",
      parentUserId: parentId,
      notificationStatus: "pending",
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      dedupeKey: key,
    })
    .onConflictDoNothing()
    .returning({ id: learnerUpgradeRequests.id });

  if (inserted[0]) {
    // Enqueue exactly one parent email per open request.
    await enqueueOutbox(db, {
      aggregateType: "learner_upgrade_request",
      aggregateId: inserted[0].id,
      eventType: "parent.upgrade_email_enqueued",
      idempotencyKey: `upgrade_email:${key}`,
      payload: buildEmailPayload(input, reason, input.appBaseUrl),
    });
    return {
      id: inserted[0].id,
      status: "pending",
      created: true,
      reason,
      recommendedPlanId: access.recommendedPlanId,
      confirmationRoute: `/learner/upgrade-requested?learnerId=${learner.id}`,
    };
  }

  // A pending request already exists — return it without re-emailing.
  const [existing] = await db
    .select({ id: learnerUpgradeRequests.id, status: learnerUpgradeRequests.status })
    .from(learnerUpgradeRequests)
    .where(
      and(
        eq(learnerUpgradeRequests.dedupeKey, key),
        eq(learnerUpgradeRequests.status, "pending"),
      ),
    )
    .orderBy(desc(learnerUpgradeRequests.createdAt))
    .limit(1);
  return {
    id: existing?.id ?? "",
    status: existing?.status ?? "pending",
    created: false,
    reason,
    recommendedPlanId: access.recommendedPlanId,
    confirmationRoute: `/learner/upgrade-requested?learnerId=${learner.id}`,
  };
}

const REASON_TEXT: Record<string, string> = {
  weekly_minutes_exhausted: "reached the weekly learning-time limit on the Free plan",
  subject_locked: "wants to learn a subject that isn't in the current plan",
  tutor_locked: "wants to work with a tutor that isn't in the current plan",
  pro_subject_limit_reached: "wants a subject beyond the two included on Pro",
  premium_specialist_requested: "wants a specialist tutor (Speech or Social-Emotional)",
  subscription_inactive: "needs an active subscription to keep learning",
};

function firstName(name: string | null): string {
  if (!name) return "Your child";
  return name.trim().split(/\s+/)[0] || "Your child";
}

/**
 * The plans an upgrade email compares. The CURRENT plan is priced under the
 * offer the family holds (`currentOfferVersion`); the RECOMMENDED plan is
 * priced under the offer on sale, because that is what an upgrade would buy.
 */
function planComparison(
  currentPlan: PlanId,
  recommended: PlanId | null,
  currentOfferVersion: string | null | undefined,
) {
  const out: Array<{ id: PlanId; name: string; price: string }> = [];
  out.push({
    id: currentPlan,
    name: getPlanDefinition(currentPlan).displayName,
    price: displayPriceForOffer(currentPlan, currentOfferVersion),
  });
  if (recommended) {
    out.push({
      id: recommended,
      name: getPlanDefinition(recommended).displayName,
      price: displayPriceForOffer(recommended, acquisitionOfferVersion()),
    });
  }
  return out;
}

/**
 * Parent email contract: learner first name, requested subject/tutor, a
 * plain-language reason, current + recommended plan, comparison, and a
 * secure deep link. NO learning-profile, diagnosis, or disability detail.
 */
function buildEmailPayload(
  input: CreateUpgradeRequestInput,
  reason: string,
  appBaseUrl?: string,
): Record<string, unknown> {
  const { learner, access } = input;
  const base = appBaseUrl ?? process.env.APP_BASE_URL ?? "";
  const recommended = access.recommendedPlanId;
  const planParam = recommended ?? "pro";
  const subjectName =
    input.requestedSubjectId && isSubjectId(input.requestedSubjectId)
      ? getSubjectMeta(input.requestedSubjectId).name
      : null;
  const tutorName =
    input.requestedTutorKey && isTutorKey(input.requestedTutorKey)
      ? getTutorMeta(input.requestedTutorKey).displayName
      : null;
  return {
    parentUserId: learner.parentId,
    learnerFirstName: firstName(learner.name),
    requestedSubject: subjectName,
    requestedTutor: tutorName,
    reasonCode: reason,
    reasonText: REASON_TEXT[reason] ?? "would like to do more on AIVO",
    currentPlan: getPlanDefinition(access.planId).displayName,
    recommendedPlan: recommended ? getPlanDefinition(recommended).displayName : null,
    planComparison: planComparison(
      access.planId,
      recommended,
      resolveOfferVersion({
        planId: access.planId,
        storedVersion: input.storedPlanVersion,
        acquisitionVersion: acquisitionOfferVersion(),
      }).version,
    ),
    deepLink: `${base}/parent/billing/upgrade?learnerId=${learner.id}&plan=${planParam}`,
  };
}
