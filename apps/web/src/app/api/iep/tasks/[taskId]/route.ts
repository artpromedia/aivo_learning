import { and, eq } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/tasks/:taskId — {action: complete|dismiss} on the caller's OWN task. */
export async function POST(req: Request, { params }: { params: Promise<{ taskId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { taskId } = await params;
    const body = (await req.json().catch(() => ({}))) as { action?: string };
    if (body.action !== "complete" && body.action !== "dismiss") return fail("INVALID", "action must be complete | dismiss", 400);
    const rows = await db
      .update(s.iepTasks)
      .set({
        status: body.action === "complete" ? "completed" : "dismissed",
        completedAt: new Date(),
        completedBy: auth.actor.id,
        updatedAt: new Date(),
      })
      .where(and(eq(s.iepTasks.tenantId, auth.actor.tenantId), eq(s.iepTasks.id, taskId), eq(s.iepTasks.assigneeId, auth.actor.id), eq(s.iepTasks.status, "open")))
      .returning({ id: s.iepTasks.id, status: s.iepTasks.status, kind: s.iepTasks.kind, learnerId: s.iepTasks.learnerId, profileId: s.iepTasks.profileId });
    if (rows.length === 0) return fail("NOT_FOUND", "Task not found or not yours", 404);
    // A dismissed review/consent/signature task is a governance decision — the
    // reviewer chose not to act — so it belongs on the hash-chained trail
    // alongside the decisions themselves, not only in the task row.
    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: body.action === "complete" ? "iep_task_completed" : "iep_task_dismissed",
      resource: `iep_task/${rows[0].id}`,
      subjectId: rows[0].learnerId,
      details: { kind: rows[0].kind, profileId: rows[0].profileId },
    });
    return ok({ id: rows[0].id, status: rows[0].status });
  });
}
