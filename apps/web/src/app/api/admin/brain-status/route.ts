import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { isAdmin } from "@/server/core/rbac";
import { getDb } from "@/server/db/client";
import { brainStates } from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import type { DistrictBrainStatusCounts } from "@/lib/brain-clone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/brain-status — tenant-scoped Learning Brain aggregate for R3 (wire BC-07).
 * Counts only, zero insight contents. Metrics the web store does not durably track
 * (needs-more-evidence rollups, failed-build counts — those live with brain-svc) are served as
 * null so the UI renders "—" instead of a fabricated zero. Audited.
 */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    if (!isAdmin(auth.actor.role)) {
      return fail("FORBIDDEN", "District/school administrators only", 403);
    }

    const db = await getDb();
    const rows = await db
      .select({ approvalStatus: brainStates.approvalStatus })
      .from(brainStates)
      .where(eq(brainStates.tenantId, auth.actor.tenantId));

    const counts: DistrictBrainStatusCounts = {
      approvedActive: rows.filter((r) => r.approvalStatus === "approved" || r.approvalStatus === "amended").length,
      waitingOnFamilyReview: rows.filter((r) => r.approvalStatus === "pending_parent_review").length,
      needsMoreEvidence: null,
      failedBuilds: null,
    };

    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "view_district_brain_status",
      resource: "admin/brain-status",
    });
    return ok(counts);
  });
}
