import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { activateIep, evaluateActivationGate } from "@/server/services/iep/activation";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/activate — the activation-gate report (every check, no side effects). */
export async function GET(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const url = new URL(req.url);
    return ok(await evaluateActivationGate(db, actor, learnerId, url.searchParams.get("profileId") ?? undefined));
  });
}

/**
 * POST /api/iep/:learnerId/activate — the ONLY path from approved → active.
 * Fails closed with the full gate report; there is no bypass.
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
      return ok(await activateIep(db, actor, learnerId, body.profileId));
    } catch (err) {
      const mapped = iepDomainResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}
