import { NextResponse } from "next/server";
import { fail, guard } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { compositeAuditDetails, patchRequirement } from "@/server/services/assessment/baselineContributors";
import { requireParentSagaContext, compositeResponse, clientIdempotencyKey } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/parent/learners/:learnerId/baseline-contributors/:requirementId
 *
 * Toggle a parent-managed baseline requirement between required/optional
 * and/or change its due date (assessment-svc PUT with replace-the-parent-slice
 * semantics — idempotent; identical content is an upstream no-op).
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ learnerId: string; requirementId: string }> },
) {
  return guard(async ({ correlationId }) => {
    const { learnerId, requirementId } = await params;
    const setup = await requireParentSagaContext(learnerId, correlationId);
    if (setup instanceof NextResponse) return setup;

    const body = (await req.json().catch(() => null)) as {
      required?: boolean;
      dueAt?: string | null;
    } | null;
    if (!body || (body.required === undefined && body.dueAt === undefined)) {
      return fail("NOTHING_TO_CHANGE", "Provide required and/or dueAt.", 400);
    }
    if (body.required !== undefined && typeof body.required !== "boolean") {
      return fail("INVALID_REQUIRED", "required must be a boolean.", 400);
    }
    if (body.dueAt != null && Number.isNaN(new Date(body.dueAt).getTime())) {
      return fail("INVALID_DUE_AT", "dueAt must be an ISO date or null.", 400);
    }

    const result = await patchRequirement(setup.ctx, {
      learnerId,
      requirementId,
      required: body.required,
      dueAt: body.dueAt,
      idempotencyKey: clientIdempotencyKey(req),
    });

    // Parent-PII child-record mutation — audited like its sibling routes.
    try {
      await appendAudit(await getDb(), {
        tenantId: setup.actor.tenantId,
        actorId: setup.actor.id,
        actorRole: setup.actor.role,
        action: "baseline_requirement_updated",
        resource: `baseline-contributors/${learnerId}/${requirementId}`,
        subjectId: learnerId,
        details: {
          required: body.required ?? null,
          dueAtChanged: body.dueAt !== undefined,
          ...compositeAuditDetails(result, correlationId),
        },
      });
    } catch {
      /* audit is best-effort; the composite result is returned regardless */
    }

    return compositeResponse(result);
  });
}
