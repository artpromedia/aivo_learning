import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { setGuardrail } from "@/server/services/trust/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { key } = await params;
    const body = (await req.json().catch(() => ({}))) as { enabled?: boolean };
    return ok(await setGuardrail(db, auth.actor, key, body.enabled !== false));
  });
}
