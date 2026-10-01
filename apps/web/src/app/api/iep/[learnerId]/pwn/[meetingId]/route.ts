import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, guard, fail } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getPwnDocument } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/iep/:learnerId/pwn/:meetingId — download a persisted Prior Written
 * Notice as a plain-text document. Relationship-scoped (getPwnDocument enforces
 * assertCanReadLearner + tenant + learner→meeting ownership). Replaces the old
 * non-resolvable `pwn://` URL so the legally required notice is actually
 * retrievable by staff and, per RBAC, the parent.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string; meetingId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, meetingId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const doc = await getPwnDocument(db, actor, learnerId, meetingId);
    if (!doc) return fail("NOT_FOUND", "No such notice", 404);
    const filename = `Prior-Written-Notice-${new Date(doc.issuedAt).toISOString().slice(0, 10)}.txt`;
    const body = `${doc.title}\n${"=".repeat(doc.title.length)}\n\n${doc.body}\n`;
    return new NextResponse(body, {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "content-disposition": `attachment; filename="${filename}"`,
      },
    });
  });
}
