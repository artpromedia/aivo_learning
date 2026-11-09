/**
 * Durable admin notifications (Round 2 of the customer-admin redesign).
 *
 * Writes `notification_tasks` rows — the SAME durable task-center the
 * comms-svc bell endpoints serve (GET /api/comms/tasks · POST /:id/read ·
 * /:id/complete, BD-12). One row per recipient user, deduped via the
 * partial-unique dedupe key while a task is still pending/delivered, so a
 * re-run of the same event never double-notifies. Fan-out targets are the
 * tenant's ACTIVE admin users read from the users table — never a
 * client-supplied list.
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { notificationTasks, users } from "@aivo/db";

export interface AdminNotification {
  tenantId: string;
  /** users.role values to notify, e.g. ["SCHOOL_ADMIN"]. */
  roles: string[];
  kind: string;
  title: string;
  body: string;
  /** Console path the bell deep-links to, e.g. "/admin/school/import". */
  path: string;
  learnerId?: string | null;
  priority?: "normal" | "high";
  /** Stable event key — recipient id is appended per row. */
  dedupeKey: string;
}

export interface AdminNotifyResult {
  notified: Array<{ taskId: string; userId: string }>;
  deduped: number;
  recipients: number;
}

/**
 * Insert one durable task per active recipient. Returns the created ids
 * (read-back) plus how many were deduped by the partial unique index.
 * Throws only on infrastructure failure — callers decide whether the
 * notification is best-effort (import receipts) or the operation itself
 * (IEP escalation).
 */
export async function notifyTenantAdmins(db: any, n: AdminNotification): Promise<AdminNotifyResult> {
  const recipients: Array<{ id: string; role: string }> = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(
      and(
        eq(users.tenantId, n.tenantId),
        inArray(users.role, n.roles as Array<typeof users.$inferSelect.role>),
        isNull(users.deactivatedAt),
      ),
    );

  const notified: Array<{ taskId: string; userId: string }> = [];
  let deduped = 0;
  for (const recipient of recipients) {
    const [task] = await db
      .insert(notificationTasks)
      .values({
        tenantId: n.tenantId,
        schoolId: null,
        learnerId: n.learnerId ?? null,
        audienceUserId: recipient.id,
        audienceRole: recipient.role.toLowerCase(),
        kind: n.kind,
        title: n.title,
        body: n.body,
        deepLink: { path: n.path, ...(n.learnerId ? { learnerId: n.learnerId } : {}) },
        priority: n.priority ?? "normal",
        dedupeKey: `${n.dedupeKey}:${recipient.id}`,
      })
      .onConflictDoNothing()
      .returning({ id: notificationTasks.id });
    if (task) notified.push({ taskId: task.id, userId: recipient.id });
    else deduped += 1;
  }
  return { notified, deduped, recipients: recipients.length };
}
