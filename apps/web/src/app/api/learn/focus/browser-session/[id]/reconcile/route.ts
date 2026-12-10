import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { reconcileBrowserFocusSession } from "@/server/services/focus/browserSessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  learnerId: z.string().min(1),
  browserContextId: z.string().min(8).max(64).optional(),
});

/**
 * POST /api/learn/focus/browser-session/:id/reconcile — heartbeat + truth
 * refresh for THIS browser's session. Applies lazy expiry (the absolute
 * deadline never stretches because a tab was suspended) and returns the
 * current state for the client to adopt verbatim.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const { id } = await params;
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, parsed.data.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const session = await reconcileBrowserFocusSession(db, auth.actor, {
      learnerId: parsed.data.learnerId,
      id,
      browserContextId: parsed.data.browserContextId,
    });
    if (!session) return fail("NOT_FOUND", "Browser focus session not found", 404);
    return ok({ session });
  });
}
