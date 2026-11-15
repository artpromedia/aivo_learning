import { NextResponse } from "next/server";
import { fail, guard } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import {
  inviteAndRequire,
  compositeAuditDetails,
  EVIDENCE_TYPE_FOR_ROLE,
  type ContributorRole,
} from "@/server/services/assessment/baselineContributors";
import { requireParentSagaContext, compositeResponse, clientIdempotencyKey } from "./shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES = new Set<string>(Object.keys(EVIDENCE_TYPE_FOR_ROLE));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/parent/learners/:learnerId/baseline-contributors
 *
 * Invite-and-require saga (ADR 0014): create/reuse the family-svc care-team
 * invitation, then anchor the baseline requirement in assessment-svc. Returns
 * the honest composite — HTTP 207 with `partial: true` + the failed leg named
 * when one leg fails; both legs are idempotent so a retry never duplicates.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async ({ correlationId }) => {
    const { learnerId } = await params;
    const setup = await requireParentSagaContext(learnerId, correlationId);
    if (setup instanceof NextResponse) return setup;

    const body = (await req.json().catch(() => null)) as {
      role?: string;
      email?: string;
      required?: boolean;
      dueAt?: string | null;
      discipline?: string | null;
      relationship?: string;
      specialty?: string;
    } | null;
    const role = (body?.role ?? "").trim();
    const email = (body?.email ?? "").trim();
    if (!ROLES.has(role)) {
      return fail("INVALID_ROLE", "role must be one of parent | teacher | caregiver | therapist.", 400);
    }
    if (!EMAIL_RE.test(email)) {
      return fail("INVALID_EMAIL", "A valid contributor email is required.", 400);
    }
    if (body?.dueAt != null && Number.isNaN(new Date(body.dueAt).getTime())) {
      return fail("INVALID_DUE_AT", "dueAt must be an ISO date.", 400);
    }

    const result = await inviteAndRequire(setup.ctx, {
      learnerId,
      role: role as ContributorRole,
      email,
      required: body?.required,
      dueAt: body?.dueAt ?? null,
      discipline: body?.discipline ?? null,
      relationship: body?.relationship,
      specialty: body?.specialty,
      idempotencyKey: clientIdempotencyKey(req),
    });

    try {
      const db = await getDb();
      await appendAudit(db, {
        tenantId: setup.actor.tenantId,
        actorId: setup.actor.id,
        actorRole: setup.actor.role,
        action: "baseline_contributor_invited",
        resource: `baseline-contributors/${learnerId}`,
        subjectId: learnerId,
        details: {
          role,
          required: body?.required !== false,
          ...compositeAuditDetails(result, correlationId),
        },
      });
    } catch {
      /* audit is best-effort; the composite result is returned regardless */
    }

    return compositeResponse(result);
  });
}
