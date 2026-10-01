import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { promoteToActive } from "@/server/services/iep/service";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/iep/:learnerId/promote — LEGACY alias. ADR 0010: delegates to the
 * server-enforced activation gate and fails closed (409 + the full gate report)
 * unless every review/approval/consent/signature condition holds.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as { profileId?: string };
    try {
      return ok(await promoteToActive(db, actor, learnerId, body.profileId));
    } catch (err) {
      const mapped = iepDomainResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}
