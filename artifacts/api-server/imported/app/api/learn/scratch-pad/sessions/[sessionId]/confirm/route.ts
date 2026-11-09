import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { confirmScratchPadRecognition } from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ recognitionId: z.string().min(1).max(128) });

/** POST /api/learn/scratch-pad/sessions/:sessionId/confirm — learner/adult confirmation. */
export async function POST(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { sessionId } = await params;
    const result = await confirmScratchPadRecognition(
      db,
      auth.actor,
      sessionId,
      parsed.data.recognitionId,
    );
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("notFound" in result) return fail("NOT_FOUND", "Recognition result not found", 404);
    return ok(result);
  });
}
