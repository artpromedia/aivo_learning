import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { emitAnalytics } from "@/server/services/integrations/egress-emit";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ format: z.enum(["caliper", "xapi"]) });

/** POST /api/integrations/analytics/emit — emit a Caliper/xAPI statement batch from the event spine. */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    return ok(await emitAnalytics(db, auth.actor, parsed.data.format));
  });
}
