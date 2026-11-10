/**
 * Qualified content review — reviewer notifications (producer side).
 *
 * The queue tells people about THEIR work through the transactional outbox
 * (audience comms-svc, POST /api/comms/internal/content-review-event):
 *
 *   content_review.assigned        a lease was assigned to a reviewer —
 *                                  enqueued in the same transaction as the
 *                                  lease, so a lease never exists unannounced;
 *   content_review.lease_expiring  the lease ends within LEASE_EXPIRING_WITHIN_MS
 *                                  (found by the sweep; once per lease);
 *   content_review.escalated       a group's leases kept expiring — sent to the
 *                                  operator inbox CONTENT_REVIEW_ESCALATION_EMAIL,
 *                                  in the same transaction that flags it.
 *
 * Every event is idempotent on its key (once per lease / per escalation).
 * A reviewer with no address (no contact_email and a reviewer_id that is not
 * an email) and an escalation with no operator inbox are NOT enqueued: they
 * are counted as `unrouted` in the sweep result, and the queue keeps showing
 * the lease / the escalated state, so nothing is reported as sent that was
 * not. The payload names the item, group, lease end and packet — never
 * learner data (review items are curriculum content).
 */
import { and, eq, gt, lte } from "drizzle-orm";
import { contentReviewAssignments, contentReviewers, enqueueAdaptiveEvent } from "@aivo/db";
import { findReviewableItem } from "./registry.js";

export const CONTENT_REVIEW_EVENT_PATH = "/api/comms/internal/content-review-event";
export const LEASE_EXPIRING_WITHIN_MS = 48 * 3_600_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type AssignmentRow = typeof contentReviewAssignments.$inferSelect;
type ReviewerRow = typeof contentReviewers.$inferSelect;

export interface NotificationCounts {
  assigned: number;
  expiring: number;
  escalated: number;
  /** Events that had nowhere to go (no reviewer address / no operator inbox). */
  unrouted: number;
}

export const emptyCounts = (): NotificationCounts => ({ assigned: 0, expiring: 0, escalated: 0, unrouted: 0 });

/** Where a reviewer's notifications go, or null when they cannot be emailed. */
export function reviewerAddress(r: Pick<ReviewerRow, "reviewerId" | "contactEmail"> | null | undefined): string | null {
  if (!r) return null;
  if (r.contactEmail && EMAIL_RE.test(r.contactEmail)) return r.contactEmail;
  return EMAIL_RE.test(r.reviewerId) ? r.reviewerId : null;
}

export function escalationInbox(env: NodeJS.ProcessEnv = process.env): string | null {
  const v = (env.CONTENT_REVIEW_ESCALATION_EMAIL ?? "").trim();
  return EMAIL_RE.test(v) ? v : null;
}

function itemFacts(a: AssignmentRow) {
  const item = findReviewableItem(a.contentKind, a.contentKey);
  const group = item?.requiredGroups.find((g) => g.id === a.groupId);
  const packet = (process.env.CONTENT_REVIEW_PACKET_URL ?? "").trim();
  return {
    title: item?.title ?? `${a.contentKind} ${a.contentKey}`,
    contentKind: a.contentKind,
    contentKey: a.contentKey,
    contentVersion: a.contentVersion,
    groupId: a.groupId,
    groupLabel: group?.label ?? a.groupId,
    ...(/^https:\/\//.test(packet) ? { packetUrl: packet } : {}),
  };
}

async function enqueue(tx: any, eventType: string, a: AssignmentRow, key: string, payload: Record<string, unknown>): Promise<boolean> {
  const r = await enqueueAdaptiveEvent(tx, {
    eventType,
    aggregateType: "content_review_assignment",
    aggregateId: a.id,
    payload,
    sourceService: "learning-svc",
    audience: "comms-svc",
    targetPath: CONTENT_REVIEW_EVENT_PATH,
    idempotencyKey: key,
    maxAttempts: 6,
  });
  return r.enqueued;
}

async function reviewerOf(tx: any, reviewerId: string): Promise<ReviewerRow | null> {
  const [r] = await tx.select().from(contentReviewers).where(eq(contentReviewers.reviewerId, reviewerId)).limit(1);
  return r ?? null;
}

/** Call in the lease's own transaction. */
export async function notifyAssigned(tx: any, a: AssignmentRow): Promise<"enqueued" | "unrouted"> {
  const reviewer = await reviewerOf(tx, a.reviewerId);
  const to = reviewerAddress(reviewer);
  if (!to) return "unrouted";
  await enqueue(tx, "content_review.assigned", a, `content-review:${a.id}:assigned`, {
    to,
    reviewerName: reviewer?.reviewerName ?? "",
    leaseExpiresAt: a.leaseExpiresAt.toISOString(),
    ...itemFacts(a),
  });
  return "enqueued";
}

/** Call in the transaction that flags the escalation. */
export async function notifyEscalated(tx: any, a: AssignmentRow, expiredLeases: number): Promise<"enqueued" | "unrouted"> {
  const to = escalationInbox();
  if (!to) return "unrouted";
  await enqueue(tx, "content_review.escalated", a, `content-review:escalated:${a.contentKind}:${a.contentKey}:v${a.contentVersion}:${a.groupId}`, {
    to,
    expiredLeases: String(expiredLeases),
    ...itemFacts(a),
  });
  return "enqueued";
}

/** Once per lease: leases that end within the window and are still held. */
export async function notifyExpiringLeases(db: any, now: Date): Promise<Pick<NotificationCounts, "expiring" | "unrouted">> {
  const soon: AssignmentRow[] = await db
    .select()
    .from(contentReviewAssignments)
    .where(
      and(
        eq(contentReviewAssignments.status, "assigned"),
        gt(contentReviewAssignments.leaseExpiresAt, now),
        lte(contentReviewAssignments.leaseExpiresAt, new Date(now.getTime() + LEASE_EXPIRING_WITHIN_MS)),
      ),
    );
  let expiring = 0;
  let unrouted = 0;
  for (const a of soon) {
    // A lease that was SHORT from the start already said when it ends.
    if (a.leaseExpiresAt.getTime() - a.createdAt.getTime() <= LEASE_EXPIRING_WITHIN_MS) continue;
    const reviewer = await reviewerOf(db, a.reviewerId);
    const to = reviewerAddress(reviewer);
    if (!to) {
      unrouted += 1;
      continue;
    }
    const fresh = await enqueue(db, "content_review.lease_expiring", a, `content-review:${a.id}:lease_expiring`, {
      to,
      reviewerName: reviewer?.reviewerName ?? "",
      leaseExpiresAt: a.leaseExpiresAt.toISOString(),
      ...itemFacts(a),
    });
    if (fresh) expiring += 1;
  }
  return { expiring, unrouted };
}
