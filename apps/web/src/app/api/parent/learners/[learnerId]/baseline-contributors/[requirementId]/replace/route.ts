import { NextResponse } from "next/server";
import { fail, guard } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { compositeAuditDetails, replaceContributor } from "@/server/services/assessment/baselineContributors";
import { requireParentSagaContext, compositeResponse, clientIdempotencyKey } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/parent/learners/:learnerId/baseline-contributors/:requirementId/replace
 *
 * Replace the contributor behind a requirement: revoke the old invitation,
 * invite the new address, and re-anchor the assessment-svc requirement to the
 * new relationship. All three steps are idempotent, so a retry after a partial
 * failure cannot duplicate invitations or requirements.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ learnerId: string; requirementId: string }> },
) {
  return guard(async ({ correlationId }) => {
    const { learnerId, requirementId } = await params;
    const setup = await requireParentSagaContext(learnerId, correlationId);
    if (setup instanceof NextResponse) return setup;

    const body = (await req.json().catch(() => null)) as { email?: string } | null;
    const email = (body?.email ?? "").trim();
    if (!EMAIL_RE.test(email)) {
      return fail("INVALID_EMAIL", "A valid replacement email is required.", 400);
    }

    const result = await replaceContributor(setup.ctx, {
      learnerId,
      requirementId,
      email,
      idempotencyKey: clientIdempotencyKey(req),
    });

    try {
      const db = await getDb();
      await appendAudit(db, {
        tenantId: setup.actor.tenantId,
        actorId: setup.actor.id,
        actorRole: setup.actor.role,
        action: "baseline_contributor_replaced",
        resource: `baseline-contributors/${learnerId}/${requirementId}`,
        subjectId: learnerId,
        details: compositeAuditDetails(result, correlationId),
      });
    } catch {
      /* best-effort audit */
    }

    return compositeResponse(result);
  });
}
