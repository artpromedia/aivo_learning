import { authorize, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { scratchPadPreview } from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/learn/scratch-pad/sessions/:sessionId/preview — authenticated SVG
 * preview stream. No public URLs; adult access is ledgered.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { sessionId } = await params;
    const result = await scratchPadPreview(db, auth.actor, sessionId);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("notFound" in result) return fail("NOT_FOUND", "Session not found", 404);
    return new NextResponse(result.svg, {
      status: 200,
      headers: {
        "content-type": "image/svg+xml",
        "cache-control": "private, no-store",
      },
    });
  });
}
