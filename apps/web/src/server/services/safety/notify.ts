/**
 * Safety-incident notifier (child-safety). On SAFETY_CRISIS_DETECTED it
 * records a durable, per-recipient delivery INTENT for every ASSIGNED
 * responsible adult, then leaves actual delivery to the recoverable drainer
 * in ./delivery.ts.
 *
 * A09 correctness rules enforced here:
 *  - Recipients are the learner's guardians + the learner's ASSIGNED
 *    counselors (IEP service providers), never "every therapist in the
 *    tenant".
 *  - The queued message contains NO raw crisis text and NO private learner
 *    record — only a short instruction and an AUTHENTICATED detail link.
 *  - Nothing here claims an adult was contacted. The row is "queued"; only a
 *    real provider acceptance (delivery.ts) advances it, and the audit
 *    describes what actually happened (a delivery intent was recorded).
 *  - Idempotent per REVIEW: the dedupe key is tenant+learner+review+recipient+
 *    channel, so a redelivered event AND an operator re-escalating the same
 *    case never create a second intent for the same adult. The one thing a
 *    replay does change is a row that already FAILED (channel outage,
 *    attempts exhausted): it is re-queued for a real retry. Only the
 *    no-review fallback keeps the older per-event key.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { iepProfiles, iepServices } from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { subscribeDurable } from "../../events/durable";
import { EVENTS } from "../../events/types";

/** Minutes after which an unacknowledged safety case is surfaced to operators. */
const ESCALATION_MINUTES = 30;

/**
 * The recipient notice page (app/safety/notice/[reviewId]): gated on the
 * recipient's own session, it shows only their own rows for this review —
 * the learner's name, next steps, the lifelines and an acknowledge action —
 * never the crisis text. Guardians and counselors both open it.
 */
export function detailLinkFor(reviewId: string): string {
  const base = (process.env.APP_BASE_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  return `${base}/safety/notice/${encodeURIComponent(reviewId)}`;
}

export type ResponsibleAdult = { id: string; role: "guardian" | "counselor" };

/**
 * The learner's ASSIGNED responsible adults: guardians (learners.guardianIds)
 * plus the counselors actually assigned to them via an IEP service line
 * (iep_services.provider_id → iep_profiles.learner_id). Never the whole
 * tenant's therapist roster.
 */
export async function resolveResponsibleAdults(
  db: Db,
  tenantId: string,
  learnerId: string,
): Promise<{ recipients: ResponsibleAdult[]; learnerName: string }> {
  const [learner] = await db
    .select()
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));
  const learnerName = learner ? `${learner.firstName} ${learner.lastName}`.trim() : learnerId;
  const guardianIds = learner?.guardianIds ?? [];

  const assigned = await db
    .select({ providerId: iepServices.providerId })
    .from(iepServices)
    .innerJoin(iepProfiles, eq(iepServices.profileId, iepProfiles.id))
    .where(and(eq(iepServices.tenantId, tenantId), eq(iepProfiles.learnerId, learnerId)));

  const seen = new Set<string>();
  const recipients: ResponsibleAdult[] = [];
  for (const id of guardianIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    recipients.push({ id, role: "guardian" });
  }
  for (const row of assigned) {
    const id = row.providerId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    recipients.push({ id, role: "counselor" });
  }
  return { recipients, learnerName };
}

export interface CrisisNotifyInput {
  tenantId: string;
  learnerId: string;
  reason: string;
  reviewId?: string;
  /** Unique source-event key — makes the delivery intent idempotent. */
  eventKey?: string;
}

/**
 * Record a per-recipient delivery INTENT for a crisis. Does not deliver — the
 * drainer (deliverDueSafetyNotifications) does, honestly. Returns the rows
 * this call put in the queue: newly created ones plus any failed row it
 * re-queued. A replay that changed nothing returns [].
 */
export async function notifyCrisis(db: Db, input: CrisisNotifyInput): Promise<s.SafetyNotificationRow[]> {
  const { recipients, learnerName } = await resolveResponsibleAdults(db, input.tenantId, input.learnerId);
  const reviewId = input.reviewId ?? "";
  const eventKey = input.eventKey ?? reviewId;

  // Minimal, non-clinical content + authenticated link. No raw crisis text.
  // Without a review there is no page that can show anything, so the link is
  // omitted rather than pointed somewhere empty.
  const subject = `Safety check-in needed for ${learnerName}`;
  const body = reviewId
    ? `A safety review is open for a learner in your care. Please check in with them now and open the ` +
      `secure link for details and next steps: ${detailLinkFor(reviewId)}`
    : `A safety review is open for a learner in your care. Please check in with them now.`;

  if (recipients.length === 0) {
    // No valid recipient is itself an escalation-worthy operational state,
    // recorded honestly (not a silent success).
    await appendAudit(db, {
      tenantId: input.tenantId,
      actorId: "safety-monitor",
      actorRole: "system",
      action: "safety_notification_no_recipient",
      resource: "safety/notification",
      subjectId: input.learnerId,
      outcome: "Blocked",
      details: { reason: input.reason, reviewId },
    });
    return [];
  }

  const now = new Date();
  const escalationDueAt = new Date(now.getTime() + ESCALATION_MINUTES * 60_000);
  // Review-scoped when there is a review (one intent per adult per CASE, however
  // many events or escalate clicks it produces); per-event only as the
  // no-review fallback, where the case itself is what cannot be identified.
  const scope = reviewId ? `review:${reviewId}` : eventKey;
  const created: s.SafetyNotificationRow[] = [];
  const requeued: s.SafetyNotificationRow[] = [];
  for (const r of recipients) {
    const channel = "email";
    const dedupeKey = `${input.tenantId}:${input.learnerId}:${scope}:${r.id}:${channel}`;
    const [row] = await db
      .insert(s.safetyNotifications)
      .values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        reviewId,
        recipientId: r.id,
        recipientRole: r.role,
        channel,
        subject,
        body,
        reason: input.reason, // internal record only — never emailed
        status: "queued",
        attempts: 0,
        nextAttemptAt: now,
        escalationDueAt,
        dedupeKey,
      })
      .onConflictDoNothing({ target: [s.safetyNotifications.tenantId, s.safetyNotifications.dedupeKey] })
      .returning();
    if (row) {
      created.push(row);
      continue;
    }
    // Replay. A queued/accepted/delivered/acknowledged intent for this adult
    // already exists and is left alone. A row in terminal `failed` is the one
    // case a replay must act on: the operator re-escalating after a channel
    // outage gets a REAL retry — status back to queued, the attempt budget
    // reset, due immediately. The failure history stays in the audit chain.
    // A conditional update (not read-then-write) so two concurrent replays
    // cannot both claim the requeue.
    const [retried] = await db
      .update(s.safetyNotifications)
      .set({ status: "queued", attempts: 0, nextAttemptAt: null, lastError: "" })
      .where(
        and(
          eq(s.safetyNotifications.tenantId, input.tenantId),
          eq(s.safetyNotifications.dedupeKey, dedupeKey),
          eq(s.safetyNotifications.status, "failed"),
        ),
      )
      .returning();
    if (retried) requeued.push(retried);
  }

  // HONEST audit: a delivery INTENT was recorded (or, on a replay, left as it
  // was / re-queued). No claim that an adult was contacted — that is asserted
  // only by delivery.ts on provider acceptance. Counts only: no learner text,
  // no recipient ids.
  const replayed = recipients.length - created.length - requeued.length;
  const action =
    created.length > 0
      ? "safety_notification_enqueued"
      : requeued.length > 0
        ? "safety_notification_requeued"
        : "safety_notification_replayed";
  await appendAudit(db, {
    tenantId: input.tenantId,
    actorId: "safety-monitor",
    actorRole: "system",
    action,
    resource: "safety/notification",
    subjectId: input.learnerId,
    outcome: "OK",
    details: {
      reviewId,
      recipients: recipients.length,
      guardians: recipients.filter((x) => x.role === "guardian").length,
      counselors: recipients.filter((x) => x.role === "counselor").length,
      queued: created.length,
      requeued: requeued.length,
      replayed,
    },
  });
  return [...created, ...requeued];
}

let registered = false;
/**
 * Wire the crisis → notification subscriber. Durable + idempotent: a
 * redelivered SAFETY_CRISIS_DETECTED never double-notifies (unique dedupe key
 * per review, per event when no review is linked), and a transient failure is
 * retried then dead-lettered rather than silently lost. Enqueue only —
 * delivery is the drainer's job.
 */
export function registerSafetyNotifier(): void {
  if (registered) return;
  registered = true;
  subscribeDurable(EVENTS.SAFETY_CRISIS_DETECTED, "safety-notifier", async (db, event) => {
    const payload = (event.payload ?? {}) as { reason?: string; reviewId?: string };
    const reason = String(payload.reason ?? "crisis language detected");
    await notifyCrisis(db, {
      tenantId: event.tenantId,
      learnerId: event.subjectId,
      reason,
      reviewId: payload.reviewId,
      eventKey: event.id,
    });
  });
}
