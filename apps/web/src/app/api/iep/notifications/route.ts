import { and, desc, eq, inArray } from "drizzle-orm";
import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/notifications — the caller's in-app IEP notifications (delivered + read). */
export async function GET(_req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const rows = await db
      .select()
      .from(s.iepNotificationOutbox)
      .where(
        and(
          eq(s.iepNotificationOutbox.tenantId, auth.actor.tenantId),
          eq(s.iepNotificationOutbox.recipientId, auth.actor.id),
          eq(s.iepNotificationOutbox.channel, "inapp"),
          inArray(s.iepNotificationOutbox.status, ["delivered", "read"]),
        ),
      )
      .orderBy(desc(s.iepNotificationOutbox.createdAt))
      .limit(100);
    return ok(rows);
  });
}
