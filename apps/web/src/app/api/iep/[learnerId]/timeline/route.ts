import { and, desc, eq } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { listTransitions } from "@/server/services/iep/lifecycle";
import { assertCanReadLearner, scopeActorToLearner } from "@/server/core/scope";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/timeline — the lifecycle transition history (team activity timeline). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    const [profile] = await db
      .select()
      .from(s.iepProfiles)
      .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)))
      .orderBy(desc(s.iepProfiles.updatedAt));
    if (!profile) return ok([]);
    const transitions = await listTransitions(db, actor.tenantId, profile.id);
    return ok(
      transitions.map((t) => ({
        id: t.id,
        from: t.fromState,
        to: t.toState,
        actorId: t.actorId,
        actorRole: t.actorRole,
        reason: t.reason,
        versionId: t.versionId,
        correlationId: t.correlationId,
        createdAt: t.createdAt.toISOString(),
      })),
    );
  });
}
