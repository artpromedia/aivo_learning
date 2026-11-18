import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { confirmScratchPadRecognition } from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  recognitionId: z.string().min(1).max(128),
  operationId: z.string().min(1).max(128).optional(),
  resolutionMode: z
    .enum([
      "confirm_interpreted",
      "correct_text",
      "typed_fallback",
      "switch_fallback",
      "rewrite_ink",
    ])
    .optional(),
  correctedValue: z.string().max(500).optional(),
});

/** POST /api/learn/scratch-pad/sessions/:sessionId/confirm — learner/adult confirmation + G7 recourse. */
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
      {
        operationId: parsed.data.operationId,
        resolutionMode: parsed.data.resolutionMode,
        correctedValue: parsed.data.correctedValue,
      },
    );
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("notFound" in result) return fail("NOT_FOUND", "Recognition result not found", 404);
    if ("error" in result && typeof result.error === "string") {
      return fail("CONFLICT", result.error, result.status ?? 409);
    }
    return ok(result);
  });
}
