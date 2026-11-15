import { NextResponse } from "next/server";
import { guard } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { compositeAuditDetails, remindContributor } from "@/server/services/assessment/baselineContributors";
import { requireParentSagaContext, compositeResponse, clientIdempotencyKey } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/parent/learners/:learnerId/baseline-contributors/:requirementId/remind
 *
 * Resend the pending family-svc invitation behind a baseline requirement.
 * Honest outcome: a non-pending invitation (already accepted / cancelled)
 * is a named failure, never a fake "reminded". Parent-PII surface — the
 * reminder send is audited.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ learnerId: string; requirementId: string }> },
) {
  return guard(async ({ correlationId }) => {
    const { learnerId, requirementId } = await params;
    const setup = await requireParentSagaContext(learnerId, correlationId);
    if (setup instanceof NextResponse) return setup;

    const result = await remindContributor(setup.ctx, {
      learnerId,
      requirementId,
      idempotencyKey: clientIdempotencyKey(req),
    });

    try {
      await appendAudit(await getDb(), {
        tenantId: setup.actor.tenantId,
        actorId: setup.actor.id,
        actorRole: setup.actor.role,
        action: "baseline_contributor_reminded",
        resource: `baseline-contributors/${learnerId}/${requirementId}`,
        subjectId: learnerId,
        details: compositeAuditDetails(result, correlationId),
      });
    } catch {
      /* audit is best-effort; the composite result is returned regardless */
    }

    return compositeResponse(result);
  });
}
