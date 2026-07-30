import { NextResponse } from "next/server";
import { guard } from "@/server/core/http";
import { remindContributor } from "@/server/services/assessment/baselineContributors";
import { requireParentSagaContext, compositeResponse, clientIdempotencyKey } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/parent/learners/:learnerId/baseline-contributors/:requirementId/remind
 *
 * Resend the pending family-svc invitation behind a baseline requirement.
 * Honest outcome: a non-pending invitation (already accepted / cancelled)
 * is a named failure, never a fake "reminded".
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ learnerId: string; requirementId: string }> },
) {
  return guard(async () => {
    const { learnerId, requirementId } = await params;
    const setup = await requireParentSagaContext(learnerId);
    if (setup instanceof NextResponse) return setup;

    const result = await remindContributor(setup.ctx, {
      learnerId,
      requirementId,
      idempotencyKey: clientIdempotencyKey(req),
    });
    return compositeResponse(result);
  });
}
