import { assertLocalLessonRuntime } from "@/server/services/lesson-shell/local-runtime";
/**
 * GET /api/lesson-shell/ledger/:learnerId — the adult-console evidence the
 * SessionSummary payload does not carry: the ADAPT/RETEACH ledger (teacher
 * drill-in) and the gentle-scoring counts (therapist roll-up). Projected from
 * the stored shell state + event log, never derived beyond what the runtime
 * recorded — see server/services/lesson-shell/adultLedger.ts.
 *
 * Same gate as every other adult lesson-shell read: `progress:read` plus the
 * shared learner-access scope guard (403 without a real relationship).
 */
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { readAdultLedger } from "@/server/services/lesson-shell/adultLedger";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    assertLocalLessonRuntime();
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    return ok({ sessions: await readAdultLedger(db, auth.actor.tenantId, learnerId) });
  });
}
