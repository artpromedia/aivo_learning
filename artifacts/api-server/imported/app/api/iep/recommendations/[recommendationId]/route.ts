import { and, eq } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { decideRecommendation, type RecommendationDecision } from "@/server/services/iep/recommendations";
import { applyPatchToContent, patchSchema } from "@/server/services/iep/patches";
import { getVersion, type IepVersionContent } from "@/server/services/iep/versions";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { assertCanReadLearner } from "@/server/core/scope";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — recommendation detail + current-vs-proposed impact preview. */
export async function GET(_req: Request, { params }: { params: Promise<{ recommendationId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { recommendationId } = await params;
    const [reco] = await db
      .select()
      .from(s.iepRecommendations)
      .where(and(eq(s.iepRecommendations.tenantId, auth.actor.tenantId), eq(s.iepRecommendations.id, recommendationId)));
    if (!reco) return fail("NOT_FOUND", "Recommendation not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, reco.learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);

    // Impact preview: apply the typed patch to the base version content (pure).
    let impact: { current: IepVersionContent | null; proposed: IepVersionContent | null; stale: boolean } = { current: null, proposed: null, stale: false };
    const base = reco.baseVersionId ? await getVersion(db, auth.actor.tenantId, reco.baseVersionId) : null;
    if (base) {
      const parsed = patchSchema.safeParse(reco.patch);
      const content = base.content as unknown as IepVersionContent;
      const [profile] = await db
        .select()
        .from(s.iepProfiles)
        .where(and(eq(s.iepProfiles.tenantId, auth.actor.tenantId), eq(s.iepProfiles.id, reco.profileId)));
      impact = {
        current: content,
        proposed: parsed.success ? applyPatchToContent(content, parsed.data) : null,
        stale: !!profile && profile.currentVersionId !== reco.baseVersionId,
      };
    }
    const decisions = await db
      .select()
      .from(s.iepRecommendationDecisions)
      .where(eq(s.iepRecommendationDecisions.recommendationId, reco.id));
    return ok({ recommendation: reco, impact, decisions });
  });
}

/** POST — decide: {decision: approve|modify|defer|reject|request_evidence, note?, modifiedPatch?}. */
export async function POST(req: Request, { params }: { params: Promise<{ recommendationId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read"); // parents hold the consent leg; team authority enforced server-side
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { recommendationId } = await params;
    const [reco] = await db
      .select()
      .from(s.iepRecommendations)
      .where(and(eq(s.iepRecommendations.tenantId, auth.actor.tenantId), eq(s.iepRecommendations.id, recommendationId)));
    if (!reco) return fail("NOT_FOUND", "Recommendation not found", 404);
    const body = (await req.json().catch(() => ({}))) as { decision?: RecommendationDecision; note?: string; modifiedPatch?: unknown };
    if (!body.decision) return fail("INVALID", "decision is required", 400);
    try {
      return ok(
        await decideRecommendation(db, auth.actor, reco.learnerId, {
          recommendationId,
          decision: body.decision,
          note: body.note,
          modifiedPatch: body.modifiedPatch,
        }),
      );
    } catch (err) {
      const mapped = iepDomainResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}
