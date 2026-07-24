import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getVersion } from "@/server/services/iep/versions";
import { assertCanReadLearner } from "@/server/core/scope";
import { appendAudit } from "@/server/core/audit";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/versions/:versionId — full immutable version content (for review + compare). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string; versionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, versionId } = await params;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    const version = await getVersion(db, auth.actor.tenantId, versionId);
    if (!version || version.learnerId !== learnerId) return fail("NOT_FOUND", "Version not found", 404);
    await appendAudit(db, {
      tenantId: auth.actor.tenantId, actorId: auth.actor.id, actorRole: auth.actor.role,
      action: "view_iep_version", resource: `iep/version/${versionId}`, subjectId: learnerId,
    });
    return ok({
      id: version.id,
      versionNumber: version.versionNumber,
      versionHash: version.versionHash,
      source: version.source,
      status: version.status,
      createdByKind: version.createdByKind,
      changeSummary: version.changeSummary,
      evidenceSnapshotId: version.evidenceSnapshotId,
      parentVersionId: version.parentVersionId,
      aiMeta: version.aiMeta,
      content: version.content,
      activatedAt: version.activatedAt?.toISOString() ?? null,
      createdAt: version.createdAt.toISOString(),
    });
  });
}
