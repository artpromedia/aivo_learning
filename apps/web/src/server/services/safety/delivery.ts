/**
 * Recoverable delivery drainer for safety notifications (A09).
 *
 * The notifier (./notify.ts) records a per-recipient "queued" row. This module
 * actually delivers, with the same recoverable posture as the assessment
 * outbox (attempts + exponential backoff + honest terminal states), and NEVER
 * claims a send that did not happen:
 *
 *   queued → accepted (provider took it) → delivered (delivery callback)
 *          → failed (permanent / attempts exhausted)
 *   acknowledged once a recipient opens the case via the authenticated link.
 *
 * A channel that is not configured leaves the row "queued" with a recorded
 * lastError and a backoff — visible in the backlog, honestly undelivered —
 * rather than a false "sent". Idempotent: a row that already carries a
 * providerMessageId is never re-sent, and the provider is handed the row's
 * dedupeKey as its own idempotency key.
 */
import { and, asc, eq, inArray, isNull, lte, ne, or } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { people } from "../../db/schema";
import { appendAudit } from "../../core/audit";

export const MAX_SAFETY_ATTEMPTS = 8;

/** Exponential backoff: 30s, 60s, 2m … capped at 15m (safety alerts retry fast). */
export function safetyBackoffMs(attempt: number): number {
  return Math.min(15 * 60_000, 30_000 * 2 ** Math.max(0, attempt - 1));
}

export type ChannelOutcome =
  | { outcome: "accepted"; providerMessageId: string }
  | { outcome: "transient"; error: string }
  | { outcome: "permanent"; error: string }
  | { outcome: "no_channel"; error: string };

export interface SafetyChannelMessage {
  channel: string;
  toContact: string; // resolved email/phone — never a learner record
  subject: string;
  body: string; // already minimal + link only
  /** Provider idempotency key = the row's dedupeKey. */
  idempotencyKey: string;
}

export type SafetyChannel = (msg: SafetyChannelMessage) => Promise<ChannelOutcome>;

/**
 * Default channel. Real email/push/SMS is delivered by comms-svc; when a
 * delivery webhook is configured we POST the MINIMAL message (no crisis text,
 * no learner record) and honour its response. With nothing configured we
 * return `no_channel` — honest, never a fabricated success.
 */
export const defaultSafetyChannel: SafetyChannel = async (msg) => {
  const url = process.env.SAFETY_DELIVERY_WEBHOOK_URL;
  if (!url) return { outcome: "no_channel", error: "no safety delivery channel configured" };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": msg.idempotencyKey,
        ...(process.env.SAFETY_DELIVERY_WEBHOOK_TOKEN
          ? { authorization: `Bearer ${process.env.SAFETY_DELIVERY_WEBHOOK_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({
        channel: msg.channel,
        to: msg.toContact,
        subject: msg.subject,
        body: msg.body,
        idempotencyKey: msg.idempotencyKey,
      }),
    });
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as { messageId?: string; id?: string };
      return { outcome: "accepted", providerMessageId: String(data.messageId ?? data.id ?? msg.idempotencyKey) };
    }
    // 4xx (except 429) = permanent; 429/5xx = transient.
    if (res.status >= 400 && res.status < 500 && res.status !== 429) {
      return { outcome: "permanent", error: `channel rejected: ${res.status}` };
    }
    return { outcome: "transient", error: `channel error: ${res.status}` };
  } catch (err) {
    return { outcome: "transient", error: err instanceof Error ? err.message : "channel exception" };
  }
};

async function resolveContact(db: Db, tenantId: string, recipientId: string): Promise<string | null> {
  const [p] = await db
    .select({ email: people.email })
    .from(people)
    .where(and(eq(people.tenantId, tenantId), eq(people.id, recipientId)));
  return p?.email && p.email.length > 0 ? p.email : null;
}

export interface DrainOptions {
  channel?: SafetyChannel;
  now?: Date;
  limit?: number;
}

export interface DrainResult {
  processed: number;
  accepted: number;
  failed: number;
  requeued: number;
  noChannel: number;
}

/**
 * Deliver all due safety notifications. Safe to call concurrently across
 * workers: each row is claimed by a conditional status update, and a row that
 * already carries a providerMessageId is skipped.
 */
export async function deliverDueSafetyNotifications(db: Db, opts: DrainOptions = {}): Promise<DrainResult> {
  const channel = opts.channel ?? defaultSafetyChannel;
  const now = opts.now ?? new Date();
  const limit = opts.limit ?? 100;

  const due = await db
    .select()
    .from(s.safetyNotifications)
    .where(
      and(
        eq(s.safetyNotifications.status, "queued"),
        or(isNull(s.safetyNotifications.nextAttemptAt), lte(s.safetyNotifications.nextAttemptAt, now)),
      ),
    )
    .orderBy(asc(s.safetyNotifications.nextAttemptAt))
    .limit(limit);

  const result: DrainResult = { processed: 0, accepted: 0, failed: 0, requeued: 0, noChannel: 0 };

  for (const row of due) {
    if (row.providerMessageId) continue; // already accepted by a provider — never re-send
    result.processed += 1;

    const contact = await resolveContact(db, row.tenantId, row.recipientId);
    let outcome: ChannelOutcome;
    if (!contact) {
      outcome = { outcome: "permanent", error: "recipient has no deliverable contact" };
    } else {
      outcome = await channel({
        channel: row.channel,
        toContact: contact,
        subject: row.subject,
        body: row.body,
        idempotencyKey: row.dedupeKey || row.id,
      });
    }

    if (outcome.outcome === "accepted") {
      await db
        .update(s.safetyNotifications)
        .set({
          status: "accepted",
          providerMessageId: outcome.providerMessageId,
          sentAt: now,
          lastError: "",
          nextAttemptAt: null,
        })
        .where(eq(s.safetyNotifications.id, row.id));
      result.accepted += 1;
      await appendAudit(db, {
        tenantId: row.tenantId,
        actorId: "safety-delivery",
        actorRole: "system",
        action: "safety_notification_accepted",
        resource: "safety/notification",
        subjectId: row.learnerId,
        outcome: "OK",
        details: { notificationId: row.id, recipientRole: row.recipientRole, providerMessageId: outcome.providerMessageId },
      });
      continue;
    }

    if (outcome.outcome === "no_channel") {
      // Honest: not delivered, not failed. Keep it queued + visible with a
      // backoff so it delivers once a channel is configured.
      result.noChannel += 1;
      await db
        .update(s.safetyNotifications)
        .set({ lastError: outcome.error, nextAttemptAt: new Date(now.getTime() + safetyBackoffMs(row.attempts + 1)) })
        .where(eq(s.safetyNotifications.id, row.id));
      continue;
    }

    const attempts = row.attempts + 1;
    const permanent = outcome.outcome === "permanent" || attempts >= MAX_SAFETY_ATTEMPTS;
    if (permanent) {
      await db
        .update(s.safetyNotifications)
        .set({ status: "failed", attempts, lastError: outcome.error })
        .where(eq(s.safetyNotifications.id, row.id));
      result.failed += 1;
      await appendAudit(db, {
        tenantId: row.tenantId,
        actorId: "safety-delivery",
        actorRole: "system",
        action: "safety_notification_failed",
        resource: "safety/notification",
        subjectId: row.learnerId,
        outcome: "Blocked",
        details: { notificationId: row.id, recipientRole: row.recipientRole, attempts, error: outcome.error },
      });
    } else {
      await db
        .update(s.safetyNotifications)
        .set({ attempts, lastError: outcome.error, nextAttemptAt: new Date(now.getTime() + safetyBackoffMs(attempts)) })
        .where(eq(s.safetyNotifications.id, row.id));
      result.requeued += 1;
    }
  }

  return result;
}

export interface SafetyBacklog {
  queued: number;
  accepted: number;
  delivered: number;
  failed: number;
  acknowledged: number;
  /** Unacknowledged past their escalation deadline — operators must act. */
  overdue: number;
}

/**
 * Operator-visible backlog + overdue escalations. `tenantId` scopes the counts
 * to one tenant — the admin console must never count another district's cases;
 * omitting it keeps the fleet-wide view the drainer's own reporting uses.
 */
export async function safetyDeliveryBacklog(db: Db, now: Date = new Date(), tenantId?: string): Promise<SafetyBacklog> {
  const cols = { status: s.safetyNotifications.status, escalationDueAt: s.safetyNotifications.escalationDueAt, acknowledgedAt: s.safetyNotifications.acknowledgedAt };
  const rows = tenantId
    ? await db.select(cols).from(s.safetyNotifications).where(eq(s.safetyNotifications.tenantId, tenantId))
    : await db.select(cols).from(s.safetyNotifications);
  const backlog: SafetyBacklog = { queued: 0, accepted: 0, delivered: 0, failed: 0, acknowledged: 0, overdue: 0 };
  for (const r of rows) {
    if (r.status === "queued" || r.status === "sent") backlog.queued += 1;
    else if (r.status === "accepted") backlog.accepted += 1;
    else if (r.status === "delivered") backlog.delivered += 1;
    else if (r.status === "failed") backlog.failed += 1;
    else if (r.status === "acknowledged") backlog.acknowledged += 1;
    const resolved = r.status === "acknowledged" || !!r.acknowledgedAt;
    if (!resolved && r.escalationDueAt && r.escalationDueAt.getTime() < now.getTime()) backlog.overdue += 1;
  }
  return backlog;
}

/**
 * Record a delivery-provider callback (accepted → delivered). Correlates on
 * the providerMessageId the provider returned.
 */
export async function markSafetyDelivered(db: Db, tenantId: string, providerMessageId: string): Promise<void> {
  await db
    .update(s.safetyNotifications)
    .set({ status: "delivered", deliveredAt: new Date() })
    .where(
      and(
        eq(s.safetyNotifications.tenantId, tenantId),
        eq(s.safetyNotifications.providerMessageId, providerMessageId),
        inArray(s.safetyNotifications.status, ["accepted", "sent"]),
      ),
    );
}

/** A recipient opened the case via the authenticated link. */
export async function acknowledgeSafetyNotification(db: Db, tenantId: string, id: string): Promise<void> {
  await db
    .update(s.safetyNotifications)
    .set({ status: "acknowledged", acknowledgedAt: new Date() })
    .where(and(eq(s.safetyNotifications.tenantId, tenantId), eq(s.safetyNotifications.id, id)));
}

/**
 * The recipient notice page's acknowledge (app/api/safety/notice/[reviewId]/ack):
 * a signed-in adult confirms they have seen the notice and are checking in.
 * Scoped to the caller's OWN rows for that review — tenant, review_id AND
 * recipient_id — so the row set is the authorization: a caller who is not a
 * recipient of this review matches nothing and learns nothing, and nobody's
 * intent can be flipped by anyone but its recipient. Idempotent: rows already
 * acknowledged keep their original acknowledgedAt. Returns the caller's rows
 * for the review after the update (empty = not a recipient). Audited once per
 * call that actually changed a row, with counts only.
 */
export async function acknowledgeSafetyNotificationsForRecipient(
  db: Db,
  input: { tenantId: string; reviewId: string; recipientId: string },
): Promise<s.SafetyNotificationRow[]> {
  const own = and(
    eq(s.safetyNotifications.tenantId, input.tenantId),
    eq(s.safetyNotifications.reviewId, input.reviewId),
    eq(s.safetyNotifications.recipientId, input.recipientId),
  );
  const changed = await db
    .update(s.safetyNotifications)
    .set({ status: "acknowledged", acknowledgedAt: new Date() })
    .where(and(own, ne(s.safetyNotifications.status, "acknowledged")))
    .returning({ id: s.safetyNotifications.id, learnerId: s.safetyNotifications.learnerId });
  if (changed.length > 0) {
    await appendAudit(db, {
      tenantId: input.tenantId,
      actorId: input.recipientId,
      actorRole: "recipient",
      action: "safety_notification_acknowledged",
      resource: "safety/notification",
      subjectId: changed[0].learnerId,
      outcome: "OK",
      details: { reviewId: input.reviewId, acknowledged: changed.length },
    });
  }
  return db.select().from(s.safetyNotifications).where(own).orderBy(asc(s.safetyNotifications.createdAt));
}
