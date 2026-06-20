import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { setGuardrail } from "@/server/services/trust/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const body = (await req.json().catch(() => ({}))) as { id?: string; enabled?: boolean };
    if (!body.id || typeof body.enabled !== "boolean") return fail("BAD_REQUEST", "id + enabled required", 400);
    return ok(await setGuardrail(db, auth.actor, body.id, body.enabled));
  });
}
