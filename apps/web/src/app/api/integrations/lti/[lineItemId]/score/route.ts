import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { postLtiScore } from "@/server/services/integrations/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ userId: z.string().min(1), scoreGiven: z.number().finite(), comment: z.string().max(500).optional() });

/** LTI 1.3 AGS grade passback to the platform's gradebook. */
export async function POST(req: Request, { params }: { params: Promise<{ lineItemId: string }> }) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { lineItemId } = await params;
    return ok(await postLtiScore(db, auth.actor, lineItemId, parsed.data));
  });
}
