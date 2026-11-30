import { NextResponse } from "next/server";
import { appendAudit } from "@/server/core/audit";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { canonicalApproveDistrictBrain, canonicalDistrictBrainReview, CanonicalBrainWriteError } from "@/server/services/brain/canonicalWrites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Route = { params: Promise<{ learnerId: string }> };
const staff = new Set(["district_admin", "school_admin", "sped_lead", "teacher", "case_manager", "counselor"]);

function serviceFailure(error: unknown) {
  if (error instanceof CanonicalBrainWriteError) {
    if (error.status === 401 || error.status === 403 || error.status === 404) {
      return fail("DISTRICT_REVIEW_NOT_AVAILABLE", "District brain review is not available for this learner", error.status);
    }
    if (error.status === 400 || error.status === 409) {
      return fail("DISTRICT_REVIEW_CHANGED", "Reload the brain review before trying again", 409);
    }
  }
  return fail("DISTRICT_REVIEW_UNAVAILABLE", "The brain review service could not be reached", 503);
}

export function GET(_request: Request, { params }: Route) {
  return guard(async () => {
    const permission = await authorize("brain:read");
    if (permission instanceof NextResponse) return permission;
    const { actor } = permission;
    if (!staff.has(actor.role)) return fail("FORBIDDEN", "District staff access required", 403);
    const tenantId = actor.tenantId;
    try {
      return ok(await canonicalDistrictBrainReview((await params).learnerId, tenantId));
    } catch (error) {
      return serviceFailure(error);
    }
  });
}

export function POST(request: Request, { params }: Route) {
  return guard(async () => {
    const permission = await authorize("brain:write", "district-brain-review");
    if (permission instanceof NextResponse) return permission;
    const { actor } = permission;
    if (!staff.has(actor.role)) return fail("FORBIDDEN", "District staff access required", 403);
    const body = await request.json().catch(() => null);
    if (body?.schoolAuthorizationConfirmed !== true || body?.raiAcknowledged !== true ||
        !Number.isSafeInteger(body.version)) {
      return fail("DISTRICT_REVIEW_CONFIRMATION_REQUIRED", "School authorization and responsible AI acknowledgement are required", 400);
    }

    const { learnerId } = await params;
    const tenantId = actor.tenantId;
    try {
      const before = await canonicalDistrictBrainReview(learnerId, tenantId);
      if (before.version !== body.version || before.approvalStatus !== "pending_parent_review") {
        return fail("DISTRICT_REVIEW_CHANGED", "Reload the brain review before trying again", 409);
      }
      await canonicalApproveDistrictBrain(learnerId);
      const after = await canonicalDistrictBrainReview(learnerId, tenantId);
      if (after.approvalStatus !== "approved" || after.version <= before.version) {
        return fail("DISTRICT_REVIEW_NOT_CONFIRMED", "Brain approval could not be confirmed", 503);
      }
      try {
        await appendAudit(await getDb(), {
          tenantId,
          actorId: actor.id,
          actorRole: actor.role,
          action: "district_brain_approved",
          resource: `brain/${learnerId}`,
          details: { previousVersion: before.version, approvedVersion: after.version },
        });
      } catch {
        // Canonical approval already persisted in brain-svc; local audit write is best-effort.
      }
      return ok(after);
    } catch (error) {
      return serviceFailure(error);
    }
  });
}
