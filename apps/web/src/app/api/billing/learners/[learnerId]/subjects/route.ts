/**
 * GET/PUT /api/billing/learners/:learnerId/subjects — web-local Pro subject selections.
 *
 * Self-contained-topology counterpart of billing-svc's subjects routes. Reads/writes the
 * `selected_subjects` on the learner's local plan assignment (the entitlement the
 * `billing.plan.activated` chain maintains). Mirrors billing-svc's semantics honestly:
 *   - selections are only available on an ACTIVE Pro plan (409 otherwise);
 *   - only Pro-selectable subjects are accepted (400 otherwise);
 *   - at most the plan's selectable limit (400 otherwise);
 *   - the write is persisted + audited before success is claimed.
 */
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withEnrollmentTransaction, certificationRequestContext, UnsupportedEnrollmentError } from "@aivo/billing-entitlements/qualification";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import {
  scopeLocalLearner,
  loadLocalAssignment,
  toLearnerSubjectsInfo,
} from "@/server/services/billing/learnerPlanReads";
import {
  LOCAL_PLAN_CATALOG,
  isProSelectableSubjectId,
} from "@/server/services/billing/localPlanCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();

    const learner = await scopeLocalLearner(db, auth.actor, learnerId);
    if (!learner) return fail("NOT_FOUND", "Learner not found", 404);

    const assignment = await loadLocalAssignment(db, auth.actor.tenantId, learnerId);
    return ok(toLearnerSubjectsInfo(learnerId, assignment));
  });
}

const PutBody = z.object({ subjects: z.array(z.string().min(1)).max(20) });

export async function PUT(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    // Changing paid-plan subject selections is a billing decision → parent/admin gate.
    const auth = await authorize("billing:manage");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const parsed = await parseJson(req, PutBody);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();

    const learner = await scopeLocalLearner(db, auth.actor, learnerId);
    if (!learner) return fail("NOT_FOUND", "Learner not found", 404);

    const subjects = [...new Set(parsed.data.subjects)];
    for (const id of subjects) {
      if (!isProSelectableSubjectId(id)) {
        return fail("INVALID_SUBJECT", `Invalid or non-selectable subject: ${id}`, 400);
      }
    }
    const limit = LOCAL_PLAN_CATALOG.pro.selectableSubjectLimit;
    if (subjects.length > limit) {
      return fail("SUBJECT_LIMIT", `Pro includes at most ${limit} additional subjects`, 400);
    }

    const assignment = await loadLocalAssignment(db, auth.actor.tenantId, learnerId);
    if (!assignment || assignment.status !== "active" || assignment.planId !== "pro") {
      return fail(
        "PLAN_NOT_PRO",
        "Additional subject selection is only available on the Pro plan",
        409,
      );
    }

    try {
    await withEnrollmentTransaction(db, { operation: "subjects", tenantId: auth.actor.tenantId, learnerId, planId: "pro", subjects, ...certificationRequestContext(auth.actor, req.headers, "subject-enrollment") }, async (tx) => {
    await tx
      .update(s.learnerPlanAssignments)
      .set({ selectedSubjects: subjects, updatedAt: new Date() })
      .where(
        and(
          eq(s.learnerPlanAssignments.id, assignment.id),
          eq(s.learnerPlanAssignments.tenantId, auth.actor.tenantId),
        ),
      );

    await appendAudit(tx, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "learner_subjects_selected",
      resource: "billing/subjects",
      subjectId: learnerId,
      details: { subjects },
    });
    });
    } catch (error) {
      if (error instanceof UnsupportedEnrollmentError) return fail(error.code, error.message, error.statusCode);
      throw error;
    }

    return ok({ learnerId, selectedSubjects: subjects });
  });
}
