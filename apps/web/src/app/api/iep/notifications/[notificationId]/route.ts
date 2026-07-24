import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { markNotificationRead } from "@/server/services/iep/notify";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/notifications/:notificationId — mark the caller's own notification read. */
export async function POST(_req: Request, { params }: { params: Promise<{ notificationId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { notificationId } = await params;
    const marked = await markNotificationRead(db, auth.actor.tenantId, auth.actor.id, notificationId);
    if (!marked) return fail("NOT_FOUND", "Notification not found or not yours", 404);
    return ok({ read: true });
  });
}
