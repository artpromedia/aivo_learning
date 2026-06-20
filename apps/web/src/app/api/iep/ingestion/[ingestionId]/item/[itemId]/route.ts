import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { decideItem } from "@/server/services/iep/ingestion";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ decision: z.enum(["accepted", "amended", "rejected", "pending"]), editedText: z.string().max(20_000).optional() });

/** POST /api/iep/ingestion/:id/item/:itemId — record a per-item accept/amend/reject/reopen decision. */
export async function POST(req: Request, { params }: { params: Promise<{ ingestionId: string; itemId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { ingestionId, itemId } = await params;
    const result = await decideItem(db, auth.actor, ingestionId, itemId, parsed.data);
    if (!result) return fail("NOT_FOUND", "Ingestion or item not found", 404);
    return ok(result);
  });
}
