import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { connectIntegration } from "@/server/services/integrations/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const body = (await req.json().catch(() => ({}))) as { id?: string };
    if (!body.id) return fail("BAD_REQUEST", "id required", 400);
    return ok(await connectIntegration(db, auth.actor, body.id));
  });
}
