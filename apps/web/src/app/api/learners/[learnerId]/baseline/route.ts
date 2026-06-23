import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { learnerBaselines } from "@/server/db/schema";
import { assertCanReadLearner } from "@/server/core/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/learners/:learnerId/baseline — persist the learner's baseline
 * ("discovery") quiz result so it isn't discarded. One row per learner, upserted
 * on each completion. Guardian/staff scoped.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;

    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    const body = (await req.json().catch(() => null)) as
      | { score?: number; total?: number; responses?: unknown }
      | null;
    const score = Number.isFinite(body?.score) ? Number(body!.score) : 0;
    const total = Number.isFinite(body?.total) ? Number(body!.total) : 0;
    const responses = Array.isArray(body?.responses) ? body!.responses : [];

    const [existing] = await db
      .select({ id: learnerBaselines.id })
      .from(learnerBaselines)
      .where(eq(learnerBaselines.learnerId, learnerId));

    if (existing) {
      await db
        .update(learnerBaselines)
        .set({ score, total, responses, updatedAt: new Date() })
        .where(eq(learnerBaselines.id, existing.id));
    } else {
      await db
        .insert(learnerBaselines)
        .values({ tenantId: auth.actor.tenantId, learnerId, score, total, responses });
    }
    return ok({ saved: true });
  });
}
