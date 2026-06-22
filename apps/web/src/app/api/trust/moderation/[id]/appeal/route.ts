import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { requestAppeal } from "@/server/services/trust/moderation";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ note: z.string().min(1).max(500) });

/** POST /api/trust/moderation/:id/appeal — a learner/guardian appeals a block (learn:participate). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { id } = await params;
    const result = await requestAppeal(db, auth.actor, id, parsed.data.note);
    if (!result) return fail("NOT_APPEALABLE", "No such case, or it is not a block that can be appealed", 404);
    return ok(result);
  });
}
