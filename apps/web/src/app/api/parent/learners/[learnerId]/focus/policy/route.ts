import { NextResponse } from "next/server";
import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { FocusPolicySchema } from "@/server/services/focus/policy-schema";
import { getParentFocusPolicy, upsertParentFocusPolicy } from "@/server/services/focus/policy";
import { scopeGuardianLearner } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ config: FocusPolicySchema });

/**
 * GET /api/parent/learners/:learnerId/focus/policy — the learner's parent
 * Focus policy (safe defaults when none saved). Guardian-scoped.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    return ok(await getParentFocusPolicy(db, auth.actor.tenantId, learnerId));
  });
}

/**
 * PUT /api/parent/learners/:learnerId/focus/policy — guardian-scoped policy
 * upsert (versioned + checksummed; applies to the NEXT session). Bounds from
 * FOCUS_POLICY_LIMITS; accessibility allowances are additive-only by schema.
 */
export async function PUT(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    return ok(await upsertParentFocusPolicy(db, auth.actor, learnerId, parsed.data.config));
  });
}
