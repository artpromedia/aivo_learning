import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { addActivity, CATEGORIES } from "@/server/services/transition/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  category: z.enum(CATEGORIES),
  description: z.string().min(1).max(500),
  responsibleParty: z.string().max(120).optional(),
  dueDate: z.string().max(40).optional(),
  status: z.enum(["planned", "in_progress", "complete"]).optional(),
});

/** POST /api/transition/:learnerId/activity — add a coordinated activity (iep:write). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await addActivity(db, auth.actor, learnerId, parsed.data);
    if (!result) return fail("NOT_FOUND", "No transition plan for this learner (create it first)", 404);
    return ok(result);
  });
}
