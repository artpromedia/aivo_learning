import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { releaseBrowserFocusSessionAsGuardian } from "@/server/services/focus/browserSessions";
import { scopeGuardianLearner } from "../../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string; id: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId, id } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    const result = await releaseBrowserFocusSessionAsGuardian(db, auth.actor, { learnerId, id });
    if (!result) return fail("NOT_FOUND", "Browser focus session not found", 404);
    if ("error" in result) return fail("ROLE_NOT_ALLOWED", "Your role is not permitted to release this session", 403);
    return ok(result);
  });
}
