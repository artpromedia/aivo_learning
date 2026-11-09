import { authorize, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getVersion } from "@/server/services/iep/versions";
import { assertCanReadLearner, scopeActorToLearner } from "@/server/core/scope";
import { appendAudit } from "@/server/core/audit";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/artifact/:versionId — download the signed activation artifact (immutable HTML). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string; versionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, versionId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    const version = await getVersion(db, actor.tenantId, versionId);
    if (!version || version.learnerId !== learnerId || !version.signedArtifact) return fail("NOT_FOUND", "No signed artifact for this version", 404);
    await appendAudit(db, {
      tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
      action: "download_iep_signed_artifact", resource: `iep/version/${versionId}`, subjectId: learnerId,
    });
    return new NextResponse(version.signedArtifact, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-disposition": `attachment; filename="IEP-signed-v${version.versionNumber}.html"`,
      },
    });
  });
}
