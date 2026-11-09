import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { getTransitionPlan, upsertTransitionPlan } from "@/server/services/transition/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/transition/:learnerId — the plan + activities + live Indicator-13 checklist. */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await getTransitionPlan(db, auth.actor, learnerId);
    if (!result) return fail("NOT_FOUND", "No transition plan / no access", 404);
    return ok(result);
  });
}

const Body = z.object({
  studentAge: z.number().int().min(0).max(30).optional(),
  eduGoal: z.string().max(500).optional(),
  employmentGoal: z.string().max(500).optional(),
  independentGoal: z.string().max(500).optional(),
  independentNotApplicable: z.boolean().optional(),
  transitionAssessmentOn: z.boolean().optional(),
  studentInvited: z.boolean().optional(),
  agencyInvited: z.boolean().optional(),
  agencyConsent: z.boolean().optional(),
  notifyAgeOfMajority: z.boolean().optional(),
});

/** PUT /api/transition/:learnerId — create/update the transition plan (iep:write). */
export async function PUT(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await upsertTransitionPlan(db, auth.actor, learnerId, parsed.data);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
