import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { cancelEnrollment } from "@/server/services/devices/enrollment";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/devices/enrollments/:id/cancel — revoke a pending code (audited). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { id } = await params;
    const result = await cancelEnrollment(db, auth.actor, id);
    if (!result) return fail("NOT_FOUND", "Enrollment not found", 404);
    return ok(result);
  });
}
