import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assessmentAccess, getOrCreateAssessment, markSubmitted } from "@/server/services/assessment/store";
import {
  enqueueAssessmentSync,
  processAssessmentOutbox,
  submissionHash,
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
import {
  buildEducationContextProjection,
  projectEducationContext,
  type EducationContextProjectionOutcome,
} from "@/server/services/assessment/education-context";
import { getServiceSession } from "@/lib/services/auth";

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
/**
 * The answers changed between the completeness gate's read and the submit
 * write (a section saved by another tab or a queued request). Submitting them
 * would submit content that was never validated, so the transaction rolls
 * back and the caller gets the same typed conflict as a double submit.
 */
class SubmitAnswersChangedError extends Error {
  constructor() {
    super("assessment_answers_changed_during_submit");
    this.name = "SubmitAnswersChangedError";
  }
}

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
    const access = await assessmentAccess(db, auth.actor, learnerId);
    if (!access) {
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

    // Education-context projection (CTX program) — parent submissions carry
    // the structured context section; its mode-dependent requirements (a
    // confirmed school-bound context must bind to a school; a confirmed
    // hybrid must map ≥1 subject; no two primaries per subject) surface
    // through the SAME 422 INCOMPLETE contract so the parent sees one
    // complete list.
    // A co-parent seat never carries education-decision authority (ADR 0009
    // §3), so its answers never rewrite the learner's canonical context.
    const projection =
      role === "parent" && access !== "co_parent"
        ? buildEducationContextProjection(answers)
        : { present: false, problems: [], payload: null, confirmed: false };
    for (const p of projection.problems) if (!missing.includes(p)) missing.push(p);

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

    // Project the structured education context into the canonical learner
    // context (identity-svc's affiliation command) BEFORE marking submitted:
    // a projection failure blocks the submit, so "assessment submitted but
    // canonical context missing" cannot happen. `sourceRef` uses the NEXT
    // submissionVersion and doubles as the Idempotency-Key — a retry after a
    // partial failure (projected, then the local tx failed) replays
    // idempotently instead of rewriting history.
    let contextOutcome: EducationContextProjectionOutcome = {
      kind: "skipped",
      reason: projection.present ? "not_parent" : "no_section",
    };
    if (projection.present && projection.payload) {
      const session = await getServiceSession();
      const sourceRef = `assessment:${current.id}:v${current.submissionVersion + 1}`;
      contextOutcome = session
        ? await projectEducationContext({
            session,
            learnerId,
            payload: projection.payload,
            sourceRef,
          })
        : { kind: "failed", reason: "no_session" };
      if (contextOutcome.kind === "failed") {
        // Typed, honest failure — NOTHING was submitted; the parent retries.
        return fail(
          "CONTEXT_PROJECTION_FAILED",
          "We couldn’t save the learning context to the family profile, so the assessment was not submitted. Nothing was lost — please try again.",
          502,
        );
      }
    }

    let queued: { clientAssessmentId: string; payloadHash: string } | null = null;
    const submittedRow = await db
      .transaction(async (txRaw) => {
      const tx = txRaw as unknown as typeof db;
      // expectedVersion pins the increment to the version this request READ
      // (and baked into the projection sourceRef): a concurrent submit that
      // already advanced it yields null → typed conflict, never an event or
      // outbox row carrying a version whose projection never happened.
      const row = await markSubmitted(tx, {
        tenantId: auth.actor.tenantId,
        respondentRole: role,
        learnerId,
        respondentId: auth.actor.id,
        relationship,
        instrumentVersion: usesConstructCells ? ROLE_INSTRUMENT_VERSION : "legacy-instrument/1",
        locale: typeof body?.locale === "string" ? body.locale.slice(0, 20) : undefined,
        expectedVersion: current.submissionVersion,
      });
      if (!row) return null;
      // The answers the completeness gate validated are the answers being
      // submitted: a section saved between that read and this write would be
      // submitted unvalidated, so it is a conflict, never a silent submit.
      const submittedAnswers = (row.responses as Record<string, unknown>) ?? {};
      if (submissionHash(submittedAnswers) !== submissionHash(answers)) {
        throw new SubmitAnswersChangedError();
      }
      // The EXACT submitted version rides in the outbox row, captured here in
      // the same transaction: delivery sends this snapshot, never the live row.
      queued = await enqueueAssessmentSync(tx, {
        tenantId: auth.actor.tenantId,
        learnerId,
        assessmentId: row.id,
        respondentId: auth.actor.id,
        respondentRole: role,
        submissionVersion: row.submissionVersion,
        snapshot: {
          answers: submittedAnswers,
          respondentRelationship: row.respondentRelationship ?? null,
          instrumentVersion: row.instrumentVersion ?? null,
          locale: row.locale ?? null,
        },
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
      })
      .catch((err: unknown) => {
        // Rolled back: nothing was marked submitted, queued or published.
        if (err instanceof SubmitAnswersChangedError) return null;
        throw err;
      });

    if (!submittedRow) {
      // A concurrent request already submitted this version (double-click /
      // queued mobile retry). The other request's submit is the record —
      // answering conflict here keeps events, outbox rows and provenance
      // one-per-submission instead of stamping a phantom version.
      return fail(
        "SUBMIT_CONFLICT",
        "This assessment was just submitted by another request. Refresh to see the submitted state.",
        409,
      );
    }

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
          educationContextProjection: contextOutcome.kind,
          ...(contextOutcome.kind === "skipped" ? { projectionSkipped: contextOutcome.reason } : {}),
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
    const queuedVersion = queued as { clientAssessmentId: string; payloadHash: string } | null;
    return ok({
      ...fresh,
      syncStatus: visibleSyncStatus({ submitted: fresh.submitted, syncStatus: fresh.syncStatus }),
      // The receipt for THIS submission: which actor, in which role and
      // tenant, submitted which exact version (its content hash), under which
      // instrument revision. `clientAssessmentId` is the id the canonical
      // service dedupes on; `syncStatus` above is the row's CURRENT status.
      receipt: {
        assessmentId: submittedRow.id,
        learnerId,
        tenantId: auth.actor.tenantId,
        respondentId: auth.actor.id,
        respondentRole: role,
        respondentRelationship: submittedRow.respondentRelationship ?? null,
        submissionVersion: submittedRow.submissionVersion,
        instrumentVersion: submittedRow.instrumentVersion ?? null,
        clientAssessmentId: queuedVersion?.clientAssessmentId ?? null,
        payloadHash: queuedVersion?.payloadHash ?? null,
        submittedAt: submittedRow.submittedAt ? submittedRow.submittedAt.toISOString() : null,
      },
      // Honest projection outcome ("projected" | "skipped"): a failed
      // projection never reaches this response — it blocked the submit.
      educationContext: contextOutcome.kind,
    });
  });
}
