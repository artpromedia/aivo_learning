import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { learnerBaselines } from "@/server/db/schema";
import { assertCanReadLearner } from "@/server/core/scope";
import { publishBaselineCompleted } from "@/server/services/assessment/baselineEvents";

/** Map a baseline percentage onto the brain_states functioning-level taxonomy. */
function deriveFunctioningLevel(score: number, total: number): string {
  if (total <= 0) return "STANDARD";
  const pct = score / total;
  if (pct >= 0.85) return "ADVANCED";
  if (pct >= 0.5) return "STANDARD";
  return "SUPPORTED";
}

/** Per-domain scores keyed by the responses' `domain` field, when present (else a single "overall"). */
function deriveDomainScores(responses: unknown[], score: number, total: number): Record<string, number> {
  const byDomain: Record<string, number> = {};
  for (const r of responses) {
    if (r && typeof r === "object" && "domain" in r) {
      const domain = String((r as { domain?: unknown }).domain ?? "").trim();
      if (!domain) continue;
      const correct = (r as { correct?: unknown }).correct === true ? 1 : 0;
      byDomain[domain] = (byDomain[domain] ?? 0) + correct;
    }
  }
  if (Object.keys(byDomain).length === 0) byDomain.overall = total > 0 ? score : 0;
  return byDomain;
}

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

    let baselineId: string;
    if (existing) {
      await db
        .update(learnerBaselines)
        .set({ score, total, responses, updatedAt: new Date() })
        .where(eq(learnerBaselines.id, existing.id));
      baselineId = existing.id;
    } else {
      const [created] = await db
        .insert(learnerBaselines)
        .values({ tenantId: auth.actor.tenantId, learnerId, score, total, responses })
        .returning({ id: learnerBaselines.id });
      baselineId = created.id;
    }

    // The discovery baseline is now FINALIZED — emit the typed completion signal on the spine. This is
    // the last gating input for Brain-clone readiness; the durable consumer audits it and advances the
    // learner toward a build. Best-effort: publish persists to event_log + fans out to local consumers.
    await publishBaselineCompleted(db, {
      tenantId: auth.actor.tenantId,
      learnerId,
      baselineId,
      score,
      total,
      domainScores: deriveDomainScores(responses as unknown[], score, total),
      functioningLevel: deriveFunctioningLevel(score, total),
    });

    return ok({ saved: true });
  });
}
