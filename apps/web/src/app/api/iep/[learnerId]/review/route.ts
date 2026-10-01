import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, guard, fail } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { markSectionReviewed } from "@/server/services/iep/review";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/:learnerId/review — mark a section reviewed for a version. */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as { versionId?: string; sectionKey?: string };
    if (!body.versionId || !body.sectionKey) return fail("INVALID", "versionId and sectionKey are required", 400);
    try {
      return ok(await markSectionReviewed(db, actor, learnerId, body.versionId, body.sectionKey));
    } catch (err) {
      const mapped = iepDomainResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}
