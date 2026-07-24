import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { canAssess, getOrCreateAssessment, markSubmitted } from "@/server/services/assessment/store";
import {
  enqueueAssessmentSync,
  processAssessmentOutbox,
  visibleSyncStatus,
} from "@/server/services/assessment/outbox";
import { appendAudit } from "@/server/core/audit";
import { publish } from "@/server/events/bus";
import { EVENTS, type AssessmentSubmittedPayload } from "@/server/events/types";
import {
  ROLE_INSTRUMENT_VERSION,
  validateRoleSubmission,
  type AssessorRole,
  type RoleAssessmentAnswers,
} from "@/lib/assessment/constructs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ASSESSOR_ROLES = new Set(["parent", "caregiver", "teacher", "therapist"]);

/** Legacy-instrument fallback completeness: the canonical access trio. */
const LEGACY_REQUIRED_PARENT_KEYS = [
  "communicationMode.mode",
  "deviceInteraction.mode",
  "responseMethod.method",
];

function isConstructCell(v: unknown): boolean {
  return !!v && typeof v === "object" && !Array.isArray(v) && ("v" in (v as object) || "k" in (v as object));
}

/**
 * POST /api/assessments/:learnerId/submit — the explicit final submission
 * transition (ADR 0009 §3). Atomically (one transaction):
 *   1. validates role-specific completeness — "not observed", "doesn't
 *      apply", and "unsure" are complete answers; nobody is forced to guess;
 *   2. sets submitted/submittedAt and bumps submissionVersion;
 *   3. enqueues the canonical sync outbox row (idempotent by
 *      `${assessmentId}:${submissionVersion}`);
 *   4. appends the audit record and the typed `assessment.submitted` event.
 * Then drains the outbox once inline (best effort) and returns the visible
 * status: draft | submitted | sync_pending | synced | sync_failed.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;

    const role = auth.actor.role;
    if (!ASSESSOR_ROLES.has(role)) {
      return fail("FORBIDDEN", "Only an assessor role can submit an assessment.", 403);
    }

    const body = (await req.json().catch(() => null)) as {
      relationship?: string;
      locale?: string;
    } | null;

    const db = await getDb();
    if (!(await canAssess(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "You can’t provide an assessment for this learner.", 403);
    }

    const current = await getOrCreateAssessment(db, auth.actor, learnerId);
    const answers = current.answers ?? {};

    // Completeness gate. Role-instrument answers ({v,k,…} cells) validate
    // against the construct registry; legacy plain answers keep the original
    // canonical-trio requirement for parent/caregiver.
    const usesConstructCells = Object.values(answers).some(isConstructCell);
    let missing: string[] = [];
    if (usesConstructCells) {
      missing = validateRoleSubmission(role as AssessorRole, answers as RoleAssessmentAnswers).missing;
    } else if (role === "parent" || role === "caregiver") {
      missing = LEGACY_REQUIRED_PARENT_KEYS.filter((k) => {
        const v = answers[k];
        return !(typeof v === "string" && v);
      });
    } else if (Object.keys(answers).length === 0) {
      missing = ["any_section"];
    }
    if (missing.length > 0) {
      return NextResponse.json(
        {
          status: "error",
          error: {
            code: "INCOMPLETE",
            message:
              "Some required questions are unanswered. “Not observed”, “doesn’t apply”, and “I’m not sure” count as answers.",
            missing,
            ref: "AIVO-422-INCOMPLETE",
          },
        },
        { status: 422 },
      );
    }

    const relationship =
      typeof body?.relationship === "string" && body.relationship.trim()
        ? body.relationship.trim().slice(0, 80)
        : role;

    const submittedRow = await db.transaction(async (txRaw) => {
      const tx = txRaw as unknown as typeof db;
      const row = await markSubmitted(tx, {
        learnerId,
        respondentId: auth.actor.id,
        relationship,
        instrumentVersion: usesConstructCells ? ROLE_INSTRUMENT_VERSION : "legacy-instrument/1",
        locale: typeof body?.locale === "string" ? body.locale.slice(0, 20) : undefined,
      });
      await enqueueAssessmentSync(tx, {
        tenantId: auth.actor.tenantId,
        learnerId,
        assessmentId: row.id,
        respondentId: auth.actor.id,
        respondentRole: role,
        submissionVersion: row.submissionVersion,
      });
      await publish<AssessmentSubmittedPayload>(tx, {
        type: EVENTS.ASSESSMENT_SUBMITTED,
        tenantId: auth.actor.tenantId,
        subjectId: learnerId,
        source: "assessment-submit",
        payload: {
          learnerId,
          assessmentId: row.id,
          respondentId: auth.actor.id,
          respondentRole: role,
          respondentRelationship: relationship,
          submissionVersion: row.submissionVersion,
          instrumentVersion: row.instrumentVersion,
        },
      });
      return row;
    });

    // Submission is auditable and attributable (append-only; never fails the submit).
    try {
      await appendAudit(db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "assessment_submitted",
        resource: `assessment/${learnerId}`,
        subjectId: learnerId,
        details: {
          assessmentId: submittedRow.id,
          submissionVersion: submittedRow.submissionVersion,
          relationship,
        },
      });
    } catch {
      /* best-effort audit — the event + outbox rows are the durable records */
    }

    // Best-effort immediate drain so the happy path lands `synced` right away.
    try {
      await processAssessmentOutbox(db, { limit: 3 });
    } catch {
      /* worker/scheduler retries; the outbox row is durable */
    }

    const fresh = await getOrCreateAssessment(db, auth.actor, learnerId);
    return ok({
      ...fresh,
      syncStatus: visibleSyncStatus({ submitted: fresh.submitted, syncStatus: fresh.syncStatus }),
    });
  });
}
