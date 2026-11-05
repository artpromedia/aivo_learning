/**
 * Durable role-specific task center (ADR 0011 Phase 10, design handoff
 * BD-12 / board N1).
 *
 * Serves the `notification_tasks` rows the Main Brain writes (recommendation
 * lifecycle, findings, teacher review requests) to their AUDIENCE — a task
 * is readable and actionable only by the user it was created for. States
 * follow the durable lifecycle: pending → delivered/failed → read →
 * completed (plus suppressed/expired via the sweep). A delivery failure
 * never erases the row; marking read/complete never deletes it.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { verifyJWT } from "@aivo/security";
import { notificationTasks } from "@aivo/db";
import { emitCommsAudit } from "../lib/audit.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

async function requireUser(req: any, reply: any): Promise<{ sub: string } | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE })) as { sub?: string };
    if (!payload?.sub) {
      reply.status(401).send({ error: "Invalid token" });
      return null;
    }
    return { sub: payload.sub };
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
}

export function registerNotificationTaskRoutes(app: FastifyInstance, db: any): void {
  // Audience-scoped task list, newest first. `status` filters; default
  // shows actionable states (everything except completed/expired).
  app.get("/api/comms/tasks", async (req: any, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    if (!db) return reply.status(503).send({ error: "database unavailable" });
    const status = (req.query?.status as string | undefined) ?? "active";
    const max = Math.min(100, Math.max(1, Number(req.query?.limit ?? 50) || 50));
    const conditions = [eq(notificationTasks.audienceUserId, user.sub)];
    if (status === "active") {
      conditions.push(
        inArray(notificationTasks.status, ["pending", "delivered", "failed", "read"]),
      );
    } else if (status !== "all") {
      conditions.push(eq(notificationTasks.status, status));
    }
    const rows = await db
      .select()
      .from(notificationTasks)
      .where(and(...conditions))
      .orderBy(desc(notificationTasks.createdAt))
      .limit(max);
    const [counts] = await db
      .select({
        unread: sql<number>`COUNT(*) FILTER (WHERE ${notificationTasks.readAt} IS NULL AND ${notificationTasks.status} IN ('pending','delivered','failed'))`,
        escalated: sql<number>`COUNT(*) FILTER (WHERE ${notificationTasks.escalatedAt} IS NOT NULL AND ${notificationTasks.completedAt} IS NULL)`,
      })
      .from(notificationTasks)
      .where(eq(notificationTasks.audienceUserId, user.sub));
    return {
      tasks: rows.map((t: typeof notificationTasks.$inferSelect) => ({
        id: t.id,
        kind: t.kind,
        title: t.title,
        body: t.body,
        deepLink: t.deepLink,
        learnerId: t.learnerId,
        findingId: t.findingId,
        recommendationId: t.recommendationId,
        priority: t.priority,
        status: t.status,
        audienceRole: t.audienceRole,
        deliveredAt: t.deliveredAt,
        readAt: t.readAt,
        completedAt: t.completedAt,
        escalatedAt: t.escalatedAt,
        expiresAt: t.expiresAt,
        createdAt: t.createdAt,
      })),
      unreadCount: Number(counts?.unread ?? 0),
      escalatedCount: Number(counts?.escalated ?? 0),
    };
  });

  // Owner-only state transitions. Both are idempotent; neither deletes.
  app.post("/api/comms/tasks/:id/read", async (req: any, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    if (!db) return reply.status(503).send({ error: "database unavailable" });
    const [row] = await db
      .update(notificationTasks)
      .set({ readAt: sql`COALESCE(${notificationTasks.readAt}, NOW())`, status: "read", updatedAt: new Date() })
      .where(
        and(
          eq(notificationTasks.id, req.params.id),
          eq(notificationTasks.audienceUserId, user.sub),
          inArray(notificationTasks.status, ["pending", "delivered", "failed", "read"]),
        ),
      )
      .returning({
        id: notificationTasks.id,
        readAt: notificationTasks.readAt,
        tenantId: notificationTasks.tenantId,
        learnerId: notificationTasks.learnerId,
      });
    if (!row) return reply.status(404).send({ error: "task not found" });
    // Task acknowledgment is part of the escalation record: "was this seen"
    // gates the 72h escalation sweep, so the transition is audit-logged.
    await emitCommsAudit({
      db,
      request: req,
      eventType: "NOTIFICATION_TASK_READ",
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      userId: user.sub,
      resourceId: row.id,
    });
    return { id: row.id, readAt: row.readAt };
  });

  app.post("/api/comms/tasks/:id/complete", async (req: any, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;
    if (!db) return reply.status(503).send({ error: "database unavailable" });
    const [row] = await db
      .update(notificationTasks)
      .set({
        completedAt: sql`COALESCE(${notificationTasks.completedAt}, NOW())`,
        readAt: sql`COALESCE(${notificationTasks.readAt}, NOW())`,
        status: "completed",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(notificationTasks.id, req.params.id),
          eq(notificationTasks.audienceUserId, user.sub),
        ),
      )
      .returning({
        id: notificationTasks.id,
        completedAt: notificationTasks.completedAt,
        tenantId: notificationTasks.tenantId,
        learnerId: notificationTasks.learnerId,
      });
    if (!row) return reply.status(404).send({ error: "task not found" });
    await emitCommsAudit({
      db,
      request: req,
      eventType: "NOTIFICATION_TASK_COMPLETED",
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      userId: user.sub,
      resourceId: row.id,
    });
    return { id: row.id, completedAt: row.completedAt };
  });
}

export const TASK_ESCALATION_AFTER_HOURS = 72;

/**
 * BD-12 escalation/expiry sweep (fleet-safe via the caller's startSafeCron):
 *   - expired: past expires_at while still open → status "expired";
 *   - escalated: high-priority tasks unread past the escalation window get
 *     escalated_at stamped ONCE — the durable marker task centers sort on
 *     and the digest pipeline re-pings from. Nothing is deleted.
 */
export async function runTaskEscalationSweep(
  db: any,
  now: Date = new Date(),
): Promise<{ expired: number; escalated: number }> {
  const expired = await db
    .update(notificationTasks)
    .set({ status: "expired", updatedAt: now })
    .where(
      and(
        inArray(notificationTasks.status, ["pending", "delivered", "failed", "read"]),
        lt(notificationTasks.expiresAt, now),
      ),
    )
    .returning({ id: notificationTasks.id });
  const cutoff = new Date(now.getTime() - TASK_ESCALATION_AFTER_HOURS * 3_600_000);
  const escalated = await db
    .update(notificationTasks)
    .set({ escalatedAt: now, updatedAt: now })
    .where(
      and(
        inArray(notificationTasks.status, ["pending", "delivered", "failed"]),
        isNull(notificationTasks.readAt),
        isNull(notificationTasks.escalatedAt),
        isNull(notificationTasks.completedAt),
        lt(notificationTasks.createdAt, cutoff),
        or(
          eq(notificationTasks.priority, "high"),
          eq(notificationTasks.kind, "recommendation_ready_for_review"),
        ),
      ),
    )
    .returning({ id: notificationTasks.id });
  return { expired: expired.length, escalated: escalated.length };
}
