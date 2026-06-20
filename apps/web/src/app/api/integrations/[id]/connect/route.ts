import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { connectIntegration } from "@/server/services/integrations/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { id } = await params;
    return ok(await connectIntegration(db, auth.actor, id));
  });
}
