import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { decideModeration } from "@/server/services/trust/moderation";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ decision: z.enum(["approved", "soft_block", "hard_block", "escalated"]), reason: z.string().max(500).optional() });

/** POST /api/trust/moderation/:id/decide — moderator decision (trust:manage). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { id } = await params;
    const result = await decideModeration(db, auth.actor, id, parsed.data.decision, parsed.data.reason ?? "");
    if (!result) return fail("NOT_FOUND", "No such moderation case", 404);
    return ok(result);
  });
}
