import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";

/**
 * What the recipient notice page (./page.tsx) is allowed to know, read in the
 * order that keeps it honest: the caller's OWN safety_notifications rows
 * first (tenant = session tenant, review_id = the URL, recipient_id = the
 * session user). Those rows are the proof of assignment; with none of them
 * nothing else is read — not even whether the review exists — so a
 * non-recipient gets the same neutral answer for a real id and a bogus one.
 *
 * Only lifecycle columns leave this module. The row's subject, body and
 * reason (the internal record of the crisis) are never part of the result.
 */
export interface NoticeDelivery {
  /** safety_notifications.channel */
  channel: string;
  /** safety_notifications.status — queued | accepted | delivered | failed | acknowledged (sent = legacy accepted) */
  status: string;
  /** safety_notifications.acknowledged_at */
  acknowledgedAt: string | null;
}

export interface SafetyNotice {
  reviewId: string;
  /** learners.first_name + last_name in the same tenant; null when the learner row is gone. */
  learnerName: string | null;
  /** guardrail_reviews.created_at for this review; null when the review row is gone. */
  openedAt: string | null;
  /** The caller's safety_notifications.recipient_role on this review. */
  recipientRole: "guardian" | "counselor";
  /** The caller's OWN people.email — the address the channel used. Never anyone else's. */
  contact: string | null;
  deliveries: NoticeDelivery[];
  /** Latest safety_notifications.acknowledged_at across the caller's rows, or null. */
  acknowledgedAt: string | null;
}

export async function loadSafetyNotice(
  db: Db,
  input: { tenantId: string; recipientId: string; reviewId: string },
): Promise<SafetyNotice | null> {
  const mine = await db
    .select({
      learnerId: s.safetyNotifications.learnerId,
      recipientRole: s.safetyNotifications.recipientRole,
      channel: s.safetyNotifications.channel,
      status: s.safetyNotifications.status,
      acknowledgedAt: s.safetyNotifications.acknowledgedAt,
    })
    .from(s.safetyNotifications)
    .where(
      and(
        eq(s.safetyNotifications.tenantId, input.tenantId),
        eq(s.safetyNotifications.reviewId, input.reviewId),
        eq(s.safetyNotifications.recipientId, input.recipientId),
      ),
    )
    .orderBy(asc(s.safetyNotifications.createdAt));
  if (mine.length === 0) return null;

  const learnerId = mine[0].learnerId;
  const [learner] = await db
    .select({ firstName: s.learners.firstName, lastName: s.learners.lastName })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, input.tenantId), eq(s.learners.id, learnerId)));
  const [review] = await db
    .select({ createdAt: s.guardrailReviews.createdAt })
    .from(s.guardrailReviews)
    .where(and(eq(s.guardrailReviews.tenantId, input.tenantId), eq(s.guardrailReviews.id, input.reviewId)));
  const [me] = await db
    .select({ email: s.people.email })
    .from(s.people)
    .where(and(eq(s.people.tenantId, input.tenantId), eq(s.people.id, input.recipientId)));

  const acknowledged = mine
    .map((r) => r.acknowledgedAt)
    .filter((d): d is Date => d instanceof Date)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  return {
    reviewId: input.reviewId,
    learnerName: learner ? `${learner.firstName} ${learner.lastName}`.trim() || null : null,
    openedAt: review?.createdAt ? review.createdAt.toISOString() : null,
    recipientRole: mine[0].recipientRole === "counselor" ? "counselor" : "guardian",
    contact: me?.email ? me.email : null,
    deliveries: mine.map((r) => ({
      channel: r.channel,
      status: r.status,
      acknowledgedAt: r.acknowledgedAt ? r.acknowledgedAt.toISOString() : null,
    })),
    acknowledgedAt: acknowledged ? acknowledged.toISOString() : null,
  };
}
