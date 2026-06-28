/**
 * Safety-incident notifier (child-safety). Subscribes to SAFETY_CRISIS_DETECTED and records a durable
 * notification for every responsible adult — the learner's guardians + the tenant's counselors —
 * closing the loop between detection (brain/guardrails) and a human. Ported from aivo-platform's
 * parentNotification.service. Tenant-scoped + audited; real email/push plugs into the deliver() seam.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { subscribeDurable } from "../../events/durable";
import { EVENTS } from "../../events/types";

/**
 * Delivery seam — real email/push/SMS dispatch plugs in here (comms-svc). Until a channel is wired the
 * record stays "queued"; returning "sent" would be dishonest. Deferred, documented (PORT-NOTES).
 */
export async function deliverSafetyNotification(_row: s.SafetyNotificationRow): Promise<"sent" | "queued" | "failed"> {
  return "queued";
}

export interface CrisisNotifyInput {
  tenantId: string;
  learnerId: string;
  reason: string;
  reviewId?: string;
}

/** Record (and attempt to deliver) a crisis notification to guardians + counselors. Returns the rows. */
export async function notifyCrisis(db: Db, input: CrisisNotifyInput): Promise<s.SafetyNotificationRow[]> {
  const [learner] = await db
    .select()
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, input.tenantId), eq(s.learners.id, input.learnerId)));
  const name = learner ? `${learner.firstName} ${learner.lastName}` : input.learnerId;
  const guardianIds = learner?.guardianIds ?? [];
  // Counselors = the tenant's clinical staff (therapists/SLP/OT).
  const counselors = await db
    .select({ id: s.people.id })
    .from(s.people)
    .where(and(eq(s.people.tenantId, input.tenantId), eq(s.people.role, "therapist")));

  const recipients: Array<{ id: string; role: "guardian" | "counselor" }> = [
    ...guardianIds.map((id) => ({ id, role: "guardian" as const })),
    ...counselors.map((c) => ({ id: c.id, role: "counselor" as const })),
  ];

  const subject = `Safety alert: please check in with ${name} now`;
  const body =
    `Our safety monitor detected crisis language during ${name}'s session. A human review is open and ` +
    `a counselor has been notified. Please check in with ${name} right away. Detected: ${input.reason}.`;

  const created: s.SafetyNotificationRow[] = [];
  for (const r of recipients) {
    const [row] = await db
      .insert(s.safetyNotifications)
      .values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        reviewId: input.reviewId ?? "",
        recipientId: r.id,
        recipientRole: r.role,
        channel: "email",
        subject,
        body,
        reason: input.reason,
        status: "queued",
      })
      .returning();
    const status = await deliverSafetyNotification(row);
    if (status !== row.status) {
      await db
        .update(s.safetyNotifications)
        .set({ status, sentAt: status === "sent" ? new Date() : null })
        .where(eq(s.safetyNotifications.id, row.id));
    }
    created.push({ ...row, status });
  }

  await appendAudit(db, {
    tenantId: input.tenantId,
    actorId: "safety-monitor",
    actorRole: "system",
    action: "notify_crisis",
    resource: "safety/notification",
    subjectId: input.learnerId,
    outcome: "OK",
    details: { recipients: recipients.length, guardians: guardianIds.length, counselors: counselors.length },
  });
  return created;
}

let registered = false;
/**
 * Wire the crisis → notification subscriber. Durable + idempotent: a redelivered or replayed
 * SAFETY_CRISIS_DETECTED never double-notifies guardians, and a transient failure (DB blip,
 * comms outage) is retried then dead-lettered rather than silently lost — a child-safety alert
 * is exactly the side-effect that must not be dropped. Idempotent registration; called from bootstrap.
 */
export function registerSafetyNotifier(): void {
  if (registered) return;
  registered = true;
  subscribeDurable(EVENTS.SAFETY_CRISIS_DETECTED, "safety-notifier", async (db, event) => {
    const reason = String((event.payload as { reason?: string }).reason ?? "crisis language detected");
    await notifyCrisis(db, { tenantId: event.tenantId, learnerId: event.subjectId, reason });
  });
}
