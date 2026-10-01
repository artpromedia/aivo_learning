import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, guard, fail } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { acceptSuggestedEdit, rejectSuggestedEdit, resolveComment } from "@/server/services/iep/review";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/:learnerId/comments/:commentId — {action: accept|reject|resolve, note?}. */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string; commentId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, commentId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as { action?: string; note?: string };
    try {
      switch (body.action) {
        case "accept":
          return ok(await acceptSuggestedEdit(db, actor, learnerId, commentId));
        case "reject":
          return ok(await rejectSuggestedEdit(db, actor, learnerId, commentId, body.note));
        case "resolve":
          return ok(await resolveComment(db, actor, learnerId, commentId, body.note));
        default:
          return fail("INVALID", "action must be accept | reject | resolve", 400);
      }
    } catch (err) {
      const mapped = iepDomainResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}
