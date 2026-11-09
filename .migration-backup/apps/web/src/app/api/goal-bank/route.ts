import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { listGoalBank } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, _ctx: unknown) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const q = new URL(req.url).searchParams.get("q") ?? undefined;
    return ok(await listGoalBank(db, auth.actor, q));
  });
}
