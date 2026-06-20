import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { requestSignature } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const body = (await req.json().catch(() => ({}))) as { signerId?: string };
    if (!body.signerId) return fail("BAD_REQUEST", "signerId required", 400);
    return ok(await requestSignature(db, auth.actor, learnerId, body.signerId));
  });
}
