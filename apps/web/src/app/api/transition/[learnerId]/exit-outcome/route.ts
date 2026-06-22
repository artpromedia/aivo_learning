import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { recordExitOutcome } from "@/server/services/transition/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  exitReason: z.enum(["graduated", "aged_out", "dropped", "transferred"]).optional(),
  inHigherEd: z.boolean().optional(),
  competitivelyEmployed: z.boolean().optional(),
  otherEngagement: z.boolean().optional(),
});

/** POST /api/transition/:learnerId/exit-outcome — record an Indicator-14 post-school survey. */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await recordExitOutcome(db, auth.actor, learnerId, parsed.data);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
