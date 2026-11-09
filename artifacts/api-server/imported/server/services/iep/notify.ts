/**
 * IEP tasks + notification outbox (ADR 0010, Phase 13).
 *
 * Tasks are the actionable inbox (deep-linked to learner + version + section,
 * resolved server-side when the underlying action completes). Notifications are
 * the announcement fan-out (in-app + email) written through a durable outbox in
 * the SAME transaction scope as the domain change and delivered by a retrying
 * worker. Both are deduplicated by an explicit key so event replays can never
 * double-notify.
 *
 * Email delivery goes through a seam: when EMAIL_WEBHOOK_URL is configured the
 * worker POSTs the rendered message there (the deployment's mail relay);
 * otherwise email rows stay honestly `pending` (never fake-"sent") while in-app
 * rows deliver immediately to the task-center surfaces.
 */
import { and, asc, eq, inArray, lte, or, isNull } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { bumpIepMetric } from "./metrics";

export type IepTaskKind =
  | "missing_assessment"
  | "draft_ready"
  | "review_assigned"
  | "mention"
  | "changes_requested"
  | "approval_required"
  | "signature_required"
  | "recommendation_pending"
  | "amendment_proposed"
  | "recommendation_applied"
  | "review_overdue"
  | "generation_failed";

export interface CreateTaskInput {
  tenantId: string;
  assigneeId: string;
  assigneeRole?: string;
  learnerId: string;
  profileId?: string;
  versionId?: string;
  sectionKey?: string;
  kind: IepTaskKind;
  title: string;
  body?: string;
  deepLink: string;
  dueAt?: Date;
  sourceRef?: string;
  /** Stable replay-safe identity; defaults to kind:assignee:learner:version. */
  dedupeKey?: string;
}

/** Create a task (idempotent on dedupeKey). Returns the row or null when deduped. */
export async function createTask(db: Db, input: CreateTaskInput): Promise<s.IepTaskRow | null> {
  const dedupeKey = input.dedupeKey ?? `${input.kind}:${input.assigneeId}:${input.learnerId}:${input.versionId ?? ""}:${input.sectionKey ?? ""}`;
  const rows = await db
    .insert(s.iepTasks)
    .values({
      tenantId: input.tenantId,
      assigneeId: input.assigneeId,
      assigneeRole: input.assigneeRole ?? "",
      learnerId: input.learnerId,
      profileId: input.profileId ?? "",
      versionId: input.versionId ?? "",
      sectionKey: input.sectionKey ?? "",
      kind: input.kind,
      title: input.title,
      body: input.body ?? "",
      deepLink: input.deepLink,
      dueAt: input.dueAt,
      sourceRef: input.sourceRef ?? "",
      dedupeKey,
    })
    .onConflictDoNothing({ target: [s.iepTasks.dedupeKey] })
    .returning();
  const task = rows[0] ?? null;
  if (task) {
    await publish(db, {
      type: EVENTS.IEP_TASK_CREATED,
      tenantId: input.tenantId,
      subjectId: input.learnerId,
      source: "iep-tasks",
      payload: { taskId: task.id, kind: task.kind, assigneeId: task.assigneeId, deepLink: task.deepLink },
    });
  }
  return task;
}

/** Server-side task resolution when the underlying action completes. */
export async function completeTasks(
  db: Db,
  tenantId: string,
  filter: { learnerId: string; kinds: IepTaskKind[]; assigneeId?: string; versionId?: string; completedBy?: string },
): Promise<number> {
  const conds = [
    eq(s.iepTasks.tenantId, tenantId),
    eq(s.iepTasks.learnerId, filter.learnerId),
    eq(s.iepTasks.status, "open"),
    inArray(s.iepTasks.kind, filter.kinds),
  ];
  if (filter.assigneeId) conds.push(eq(s.iepTasks.assigneeId, filter.assigneeId));
  if (filter.versionId) conds.push(eq(s.iepTasks.versionId, filter.versionId));
  const rows = await db
    .update(s.iepTasks)
    .set({ status: "completed", completedAt: new Date(), completedBy: filter.completedBy ?? "system", updatedAt: new Date() })
    .where(and(...conds))
    .returning({ id: s.iepTasks.id });
  return rows.length;
}

export interface NotifyInput {
  tenantId: string;
  learnerId: string;
  kind: string;
  subject: string;
  body: string;
  deepLink: string;
  recipients: Array<{ personId: string; role?: string }>;
  payload?: Record<string, unknown>;
  /** Stable prefix for replay-safe dedupe (row key = prefix:recipient:channel). */
  dedupePrefix: string;
}

/**
 * Queue in-app + email notifications for each recipient (idempotent per
 * dedupeKey). In-app rows are immediately `delivered` (they ARE the inbox);
 * email rows start `pending` for the delivery worker.
 */
export async function queueNotifications(db: Db, input: NotifyInput): Promise<number> {
  const people = input.recipients.length
    ? await db.select().from(s.people).where(eq(s.people.tenantId, input.tenantId))
    : [];
  const peopleById = new Map(people.map((p) => [p.id, p]));
  let queued = 0;
  for (const recipient of input.recipients) {
    const person = peopleById.get(recipient.personId);
    const channels: Array<"inapp" | "email"> = person?.email ? ["inapp", "email"] : ["inapp"];
    for (const channel of channels) {
      const rows = await db
        .insert(s.iepNotificationOutbox)
        .values({
          tenantId: input.tenantId,
          recipientId: recipient.personId,
          recipientRole: recipient.role ?? person?.role ?? "",
          learnerId: input.learnerId,
          channel,
          kind: input.kind,
          subject: input.subject,
          body: input.body,
          deepLink: input.deepLink,
          payload: input.payload ?? {},
          status: channel === "inapp" ? "delivered" : "pending",
          deliveredAt: channel === "inapp" ? new Date() : null,
          dedupeKey: `${input.dedupePrefix}:${recipient.personId}:${channel}`,
        })
        .onConflictDoNothing({ target: [s.iepNotificationOutbox.dedupeKey] })
        .returning({ id: s.iepNotificationOutbox.id });
      queued += rows.length;
    }
  }
  return queued;
}

/* ── delivery worker ───────────────────────────────────────────────────────── */

const MAX_DELIVERY_ATTEMPTS = 5;

/** Email seam: POSTs to the deployment's mail relay when configured. */
async function deliverEmail(row: s.IepNotificationRow, email: string): Promise<void> {
  const url = process.env.EMAIL_WEBHOOK_URL;
  if (!url) throw new Error("email transport not configured (EMAIL_WEBHOOK_URL unset)");
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ to: email, subject: row.subject, text: `${row.body}\n\nOpen: ${row.deepLink}`, kind: row.kind }),
  });
  if (!res.ok) throw new Error(`email relay returned ${res.status}`);
}

/**
 * Deliver pending outbox rows with bounded retry + backoff. Safe to call from a
 * cron/interval or after a burst of writes; failures are recorded, never thrown.
 */
export async function deliverPendingNotifications(db: Db, limit = 50): Promise<{ delivered: number; failed: number }> {
  const now = new Date();
  const pending = await db
    .select()
    .from(s.iepNotificationOutbox)
    .where(
      and(
        eq(s.iepNotificationOutbox.status, "pending"),
        or(isNull(s.iepNotificationOutbox.nextAttemptAt), lte(s.iepNotificationOutbox.nextAttemptAt, now)),
      ),
    )
    .orderBy(asc(s.iepNotificationOutbox.createdAt))
    .limit(limit);

  let delivered = 0;
  let failed = 0;
  for (const row of pending) {
    try {
      if (row.channel === "email") {
        const [person] = await db
          .select()
          .from(s.people)
          .where(and(eq(s.people.tenantId, row.tenantId), eq(s.people.id, row.recipientId)));
        if (!person?.email) throw new Error("recipient has no email address");
        await deliverEmail(row, person.email);
      }
      await db
        .update(s.iepNotificationOutbox)
        .set({ status: "delivered", deliveredAt: new Date(), updatedAt: new Date() })
        .where(eq(s.iepNotificationOutbox.id, row.id));
      delivered += 1;
    } catch (err) {
      bumpIepMetric("notificationFailures");
      const attempts = row.attempts + 1;
      const exhausted = attempts >= MAX_DELIVERY_ATTEMPTS;
      await db
        .update(s.iepNotificationOutbox)
        .set({
          attempts,
          status: exhausted ? "failed" : "pending",
          lastError: err instanceof Error ? err.message : String(err),
          nextAttemptAt: exhausted ? null : new Date(Date.now() + 2 ** attempts * 30_000),
          updatedAt: new Date(),
        })
        .where(eq(s.iepNotificationOutbox.id, row.id));
      failed += 1;
    }
  }
  return { delivered, failed };
}

/** Mark an in-app notification read by its recipient. */
export async function markNotificationRead(db: Db, tenantId: string, recipientId: string, notificationId: string): Promise<boolean> {
  const rows = await db
    .update(s.iepNotificationOutbox)
    .set({ status: "read", readAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(s.iepNotificationOutbox.tenantId, tenantId),
        eq(s.iepNotificationOutbox.id, notificationId),
        eq(s.iepNotificationOutbox.recipientId, recipientId),
      ),
    )
    .returning({ id: s.iepNotificationOutbox.id });
  return rows.length > 0;
}
