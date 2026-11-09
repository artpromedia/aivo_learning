import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { resolveReview } from "@/server/services/trust/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ decision: z.enum(["clear", "escalate"]) });

/**
 * POST /api/trust/review/:id/resolve — resolve a HITL safety-review item (trust:manage).
 * "clear" closes it; "escalate" notifies the counselor, keeps it open, and raises a
 * crisis signal on the event spine. Both paths are audited by the service.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { id } = await params;
    const result = await resolveReview(db, auth.actor, id, parsed.data.decision);
    if (!result) return fail("NOT_FOUND", "No such review item", 404);
    return ok(result);
  });
}
