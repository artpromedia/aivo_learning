import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { decideImprovement } from "@/server/services/brain/admin";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ decision: z.enum(["approve", "amend", "deny"]), amendedValue: z.string().max(2_000).optional() });

/** POST /api/brain/improvements/:id/decide — approve / amend (edit) / deny. Applies on approve|amend. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { id } = await params;
    const result = await decideImprovement(db, auth.actor, id, parsed.data);
    if (!result) return fail("NOT_FOUND", "Improvement not found", 404);
    return ok(result);
  });
}
