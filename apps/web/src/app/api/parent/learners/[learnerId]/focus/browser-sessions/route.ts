import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { listBrowserFocusSessionsForGuardian } from "@/server/services/focus/browserSessions";
import { scopeGuardianLearner } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    return ok(await listBrowserFocusSessionsForGuardian(db, auth.actor.tenantId, learnerId));
  });
}
