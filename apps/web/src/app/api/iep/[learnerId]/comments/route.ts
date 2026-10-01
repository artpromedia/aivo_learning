import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, guard, fail } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { addComment, listComments } from "@/server/services/iep/review";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/comments?versionId=&sectionKey= — threaded review discussion. */
export async function GET(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    // Parents + caregivers comment too — team membership is the write gate, iep:read the surface gate.
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const url = new URL(req.url);
    try {
      return ok(
        await listComments(db, actor, learnerId, {
          versionId: url.searchParams.get("versionId") ?? undefined,
          sectionKey: url.searchParams.get("sectionKey") ?? undefined,
        }),
      );
    } catch (err) {
      const mapped = iepDomainResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}

/** POST /api/iep/:learnerId/comments — add a comment / suggested edit / clarification / change request. */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read"); // authority is enforced by team membership server-side
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as {
      versionId?: string; sectionKey?: string; itemRef?: string;
      kind?: "comment" | "suggest_edit" | "request_clarification" | "change_request";
      body?: string; suggestedPatch?: unknown; parentId?: string;
    };
    if (!body.versionId || !body.sectionKey || !body.body) return fail("INVALID", "versionId, sectionKey, and body are required", 400);
    try {
      return ok(
        await addComment(db, actor, learnerId, {
          versionId: body.versionId,
          sectionKey: body.sectionKey,
          itemRef: body.itemRef,
          kind: body.kind ?? "comment",
          body: body.body,
          suggestedPatch: body.suggestedPatch,
          parentId: body.parentId,
        }),
      );
    } catch (err) {
      const mapped = iepDomainResponse(err);
      if (mapped) return mapped;
      throw err;
    }
  });
}
