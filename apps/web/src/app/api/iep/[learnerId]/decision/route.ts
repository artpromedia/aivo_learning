import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, guard, fail } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { recordDecision, type DecisionAuthority, type DecisionValue } from "@/server/services/iep/approvals";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/iep/:learnerId/decision — record a review / approval / consent /
 * acknowledgement decision on an exact version. Gated on iep:read because
 * parents (consent holders) and caregivers (acknowledgement) do not hold
 * iep:write; the REAL authorization is the server-side team-membership +
 * authority check inside recordDecision.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as {
      versionId?: string; authority?: DecisionAuthority; decision?: DecisionValue; reason?: string;
    };
    if (!body.versionId || !body.authority || !body.decision) {
      return fail("INVALID", "versionId, authority, and decision are required", 400);
    }
    try {
      return ok(
        await recordDecision(db, actor, learnerId, {
          versionId: body.versionId,
          authority: body.authority,
          decision: body.decision,
          reason: body.reason,
        }),
      );
    } catch (err) {
      const mapped = iepDomainResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}
