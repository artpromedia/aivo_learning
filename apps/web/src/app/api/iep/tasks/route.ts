import { and, desc, eq } from "drizzle-orm";
import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/tasks?status= — the caller's own IEP task inbox (deep-linked). */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "open";
    const rows = await db
      .select()
      .from(s.iepTasks)
      .where(
        and(
          eq(s.iepTasks.tenantId, auth.actor.tenantId),
          eq(s.iepTasks.assigneeId, auth.actor.id),
          eq(s.iepTasks.status, status),
        ),
      )
      .orderBy(desc(s.iepTasks.createdAt))
      .limit(100);
    return ok(rows);
  });
}
