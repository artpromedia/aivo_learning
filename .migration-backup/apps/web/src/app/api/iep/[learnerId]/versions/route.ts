import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { listVersions } from "@/server/services/iep/versions";
import { assertCanReadLearner, scopeActorToLearner } from "@/server/core/scope";
import { and, desc, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/versions — the immutable version timeline (metadata only; content via /versions/:id). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    const [profile] = await db
      .select()
      .from(s.iepProfiles)
      .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)))
      .orderBy(desc(s.iepProfiles.updatedAt));
    if (!profile) return ok([]);
    const versions = await listVersions(db, actor.tenantId, profile.id);
    return ok(
      versions.map((v) => ({
        id: v.id,
        versionNumber: v.versionNumber,
        versionHash: v.versionHash,
        source: v.source,
        status: v.status,
        createdByKind: v.createdByKind,
        createdBy: v.createdBy,
        changeSummary: v.changeSummary,
        evidenceSnapshotId: v.evidenceSnapshotId,
        hasArtifact: v.signedArtifact.length > 0,
        activatedAt: v.activatedAt?.toISOString() ?? null,
        supersededAt: v.supersededAt?.toISOString() ?? null,
        createdAt: v.createdAt.toISOString(),
      })),
    );
  });
}
