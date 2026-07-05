import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import {
  getScratchPadSession,
  patchScratchPadSession,
} from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PatchBody = z.object({
  status: z.enum(["draft", "active", "submitted", "reviewed", "abandoned"]).optional(),
  prompt: z.string().max(2000).optional(),
});

/** GET /api/learn/scratch-pad/sessions/:sessionId — load a session (adult reads ledgered). */
export async function GET(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { sessionId } = await params;
    const result = await getScratchPadSession(db, auth.actor, sessionId);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("notFound" in result) return fail("NOT_FOUND", "Session not found", 404);
    return ok(result);
  });
}

/** PATCH /api/learn/scratch-pad/sessions/:sessionId — guarded status transitions. */
export async function PATCH(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, PatchBody);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { sessionId } = await params;
    const result = await patchScratchPadSession(db, auth.actor, sessionId, parsed.data);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("notFound" in result) return fail("NOT_FOUND", "Session not found", 404);
    if ("error" in result && typeof result.error === "string") {
      return fail("INVALID", result.error, result.error === "invalid_status_transition" ? 409 : 400);
    }
    return ok(result);
  });
}
