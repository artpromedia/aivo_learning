import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { scratchPadFeedback } from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  feedbackText: z.string().min(1).max(4000),
  rubric: z.record(z.unknown()).optional(),
});

/** POST /api/learn/scratch-pad/sessions/:sessionId/feedback — adult/tutor feedback. */
export async function POST(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { sessionId } = await params;
    const result = await scratchPadFeedback(db, auth.actor, sessionId, parsed.data);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("notFound" in result) return fail("NOT_FOUND", "Session not found", 404);
    if ("error" in result && typeof result.error === "string") {
      const status = "status" in result && typeof result.status === "number" ? result.status : 400;
      return fail("INVALID", result.error, status);
    }
    return ok(result);
  });
}
