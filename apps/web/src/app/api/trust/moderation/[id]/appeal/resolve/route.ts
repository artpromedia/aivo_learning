import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { resolveAppeal } from "@/server/services/trust/moderation";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ outcome: z.enum(["uphold", "overturn"]) });

/** POST /api/trust/moderation/:id/appeal/resolve — reviewer upholds/overturns an appeal (trust:manage). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { id } = await params;
    const result = await resolveAppeal(db, auth.actor, id, parsed.data.outcome);
    if (!result) return fail("NOT_FOUND", "No such case under appeal", 404);
    return ok(result);
  });
}
