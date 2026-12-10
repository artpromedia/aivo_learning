import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { recordBrowserFocusSessionLeft } from "@/server/services/focus/browserSessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  learnerId: z.string().min(1),
  browserContextId: z.string().min(8).max(64),
});

/**
 * POST /api/learn/focus/browser-session/:id/left — pagehide beacon from the
 * tab that owns this browser Focus session. Records `leftAt` without ever
 * settling the session; ignores settled sessions and mismatched browser
 * contexts with HTTP 200 and no write.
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
    const result = await recordBrowserFocusSessionLeft(db, auth.actor, {
      learnerId: parsed.data.learnerId,
      id,
      browserContextId: parsed.data.browserContextId,
    });
    if (!result) return fail("NOT_FOUND", "Browser focus session not found", 404);
    return ok(result);
  });
}
