import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { createEnrollment, listEnrollments, ENROLLMENT_MAX_TTL_MINUTES } from "@/server/services/devices/enrollment";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/devices/enrollments — enrollment codes (expiry applied), newest first. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await listEnrollments(db, auth.actor));
  });
}

const Body = z.object({
  name: z.string().max(80).optional(),
  pool: z.string().max(64).optional(),
  ttlMinutes: z.number().int().min(5).max(ENROLLMENT_MAX_TTL_MINUTES).optional(),
});

/**
 * POST /api/devices/enrollments — mint a one-time enrollment code
 * (device:manage). The response carries the raw code + the Android Enterprise
 * provisioning payload EXACTLY ONCE; only the hash is stored.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const apiBase = new URL(req.url).origin;
    return ok(await createEnrollment(db, auth.actor, { ...parsed.data, apiBase }));
  });
}
