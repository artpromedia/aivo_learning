import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { recognizeScratchPad } from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  recognitionType: z.string().max(64).optional(),
  expected: z.union([z.string().max(500), z.array(z.string().max(500)).max(50)]).optional(),
});

/**
 * POST /api/learn/scratch-pad/sessions/:sessionId/recognize — confidence-aware
 * recognition. Low confidence routes to confirmation, never to a wrong mark.
 */
export async function POST(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { sessionId } = await params;
    const result = await recognizeScratchPad(db, auth.actor, sessionId, parsed.data);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("notFound" in result) return fail("NOT_FOUND", "Session not found", 404);
    if ("error" in result && typeof result.error === "string") {
      const status = "status" in result && typeof result.status === "number" ? result.status : 400;
      return fail("INVALID", result.error, status);
    }
    return ok(result);
  });
}
