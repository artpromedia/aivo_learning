import { and, desc, eq } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { retryGeneration } from "@/server/services/iep/orchestrator";
import { assertCanReadLearner, scopeActorToLearner } from "@/server/core/scope";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/generation — latest generation attempts (status pipeline + failure refs). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    const rows = await db
      .select()
      .from(s.iepGenerations)
      .where(and(eq(s.iepGenerations.tenantId, actor.tenantId), eq(s.iepGenerations.learnerId, learnerId)))
      .orderBy(desc(s.iepGenerations.createdAt))
      .limit(10);
    return ok(
      rows.map((g) => ({
        id: g.id,
        status: g.status,
        attempts: g.attempts,
        maxAttempts: g.maxAttempts,
        model: g.model,
        promptVersion: g.promptVersion,
        latencyMs: g.latencyMs,
        correlationRef: g.correlationRef,
        error: g.error,
        resultVersionId: g.resultVersionId,
        startedAt: g.startedAt?.toISOString() ?? null,
        completedAt: g.completedAt?.toISOString() ?? null,
        createdAt: g.createdAt.toISOString(),
      })),
    );
  });
}

/** POST /api/iep/:learnerId/generation — retry the latest failed generation (staff action from the failure card). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    const body = (await req.json().catch(() => ({}))) as { generationId?: string };
    let generationId = body.generationId;
    if (!generationId) {
      const [latest] = await db
        .select()
        .from(s.iepGenerations)
        .where(and(eq(s.iepGenerations.tenantId, actor.tenantId), eq(s.iepGenerations.learnerId, learnerId)))
        .orderBy(desc(s.iepGenerations.createdAt))
        .limit(1);
      generationId = latest?.id;
    }
    if (!generationId) return fail("NOT_FOUND", "No generation to retry", 404);
    return ok(await retryGeneration(db, actor.tenantId, learnerId, generationId, actor.id));
  });
}
