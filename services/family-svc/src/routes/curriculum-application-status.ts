/**
 * SG11 — did the published syllabus actually reach learner pacing?
 *
 *   GET /api/teacher/curriculum/versions/:versionId/application-status
 *
 * "Published" and "pacing applied" are different facts. Publication commits
 * the curriculum assignment and an outbox event in one transaction;
 * brain-svc then accepts that event and fans the change out to each
 * learner's pacing plan. This route answers from the DURABLE record of that
 * fan-out (`pacing_application_receipts`, migration 0406, written by
 * brain-svc) and from nothing else:
 *
 *   applied  every live scope of the version has a receipt brain-svc closed
 *            as applied (every learner's refresh committed);
 *   pending  accepted, fan-out unfinished — or published and the event is
 *            still waiting in the outbox, or scheduled for a future date;
 *   failed   the fan-out (or the event delivery) exhausted its attempts;
 *   unknown  there is no evidence either way. Never rendered as success.
 *
 * A publish acknowledgement alone is therefore never reported as applied:
 * with no receipt the best this route can say is `pending` (the event is
 * provably still queued) or `unknown`.
 *
 * Read-only, teacher-only, and bound to the same ownership rule as every
 * other version route (`loadOwnVersion`) — a version the caller does not
 * own is a 404, not a status.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import { adaptiveEventOutbox, curriculumAssignments, pacingApplicationReceipts } from "@aivo/db";
import { authenticateRequest, isUuid } from "../auth.js";
import { loadOwnVersion } from "./curriculum-workspace.js";
import { getCurriculumApplicationStatusSchema } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

export type PacingApplicationStatus = "applied" | "pending" | "failed" | "unknown";

export interface ScopeApplicationStatus {
  scopeType: string;
  scopeId: string;
  status: PacingApplicationStatus;
  /** Null when brain-svc has recorded no receipt for this scope. */
  receiptId: string | null;
  /** Why, when the status is not a plain `applied` (closed vocabulary). */
  detail: string | null;
}

export interface CurriculumApplicationStatus {
  versionId: string;
  pacing: { status: PacingApplicationStatus; receiptId: string | null; appliedAt: string | null };
  scopes: ScopeApplicationStatus[];
}

/** Assignment states that govern (or will govern) learners. */
const LIVE_ASSIGNMENT_STATUSES = ["active", "scheduled"] as const;

/** Reasons this route itself derives (brain-svc's own details pass through). */
export const DETAIL_EVENT_QUEUED = "event_queued";
export const DETAIL_EVENT_DELIVERY_FAILED = "event_delivery_failed";
export const DETAIL_NO_RECEIPT = "no_receipt";
export const DETAIL_NO_LIVE_ASSIGNMENT = "no_live_assignment";

/** Details brain-svc writes; anything else is withheld rather than echoed. */
const KNOWN_RECEIPT_DETAILS = new Set([
  "fan_out_in_progress",
  "awaiting_effective_date",
  "refresh_failed_retrying",
  "refresh_failed",
  "no_affected_learners",
  "assignment_superseded",
  "assignment_ended",
  "stale_event_after_end",
]);

interface ReceiptRow {
  id: string;
  curriculumAssignmentId: string;
  status: string;
  detail: string | null;
  appliedAt: Date | null;
  pendingLearnerIds: unknown;
}

interface OutboxRow {
  idempotencyKey: string;
  status: string;
}

/**
 * One scope's status from its newest receipt. Fails closed: `applied` needs
 * the receipt to say applied AND carry an applied time AND have no learner
 * left pending; an unrecognised receipt status is `unknown`.
 */
export function scopeStatusFromReceipt(receipt: ReceiptRow | undefined, outbox: OutboxRow | undefined): {
  status: PacingApplicationStatus;
  receiptId: string | null;
  detail: string | null;
  appliedAt: Date | null;
} {
  if (!receipt) {
    // No receipt: brain-svc has not durably accepted the event. The outbox
    // row (written in the publication transaction) says whether it is still
    // on its way. A DELIVERED row without a receipt proves nothing about
    // pacing (the store may predate receipts) — unknown, never applied.
    // Outbox vocabulary (packages/db adaptive-outbox): pending | delivering
    // | failed (will be retried) | dead_letter (attempts exhausted) |
    // delivered.
    const s = String(outbox?.status ?? "").toLowerCase();
    if (s === "pending" || s === "delivering" || s === "failed") {
      return { status: "pending", receiptId: null, detail: DETAIL_EVENT_QUEUED, appliedAt: null };
    }
    if (s === "dead_letter") {
      return { status: "failed", receiptId: null, detail: DETAIL_EVENT_DELIVERY_FAILED, appliedAt: null };
    }
    return { status: "unknown", receiptId: null, detail: DETAIL_NO_RECEIPT, appliedAt: null };
  }
  const detail = receipt.detail && KNOWN_RECEIPT_DETAILS.has(receipt.detail) ? receipt.detail : null;
  const pending = Array.isArray(receipt.pendingLearnerIds) ? receipt.pendingLearnerIds.length : null;
  if (receipt.status === "applied") {
    return receipt.appliedAt && pending === 0
      ? { status: "applied", receiptId: receipt.id, detail, appliedAt: receipt.appliedAt }
      : { status: "unknown", receiptId: receipt.id, detail, appliedAt: null };
  }
  if (receipt.status === "pending") return { status: "pending", receiptId: receipt.id, detail, appliedAt: null };
  if (receipt.status === "failed") return { status: "failed", receiptId: receipt.id, detail, appliedAt: null };
  // `superseded` on a still-live assignment (a stale event), or a status
  // this build does not know: no claim about current pacing.
  return { status: "unknown", receiptId: receipt.id, detail, appliedAt: null };
}

/** Worst-first roll-up: one failed / pending / unknown scope decides. */
export function rollUpPacingStatus(
  scopes: Array<{ status: PacingApplicationStatus; receiptId: string | null; appliedAt: Date | null }>,
): CurriculumApplicationStatus["pacing"] {
  if (scopes.length === 0) return { status: "unknown", receiptId: null, appliedAt: null };
  for (const status of ["failed", "pending", "unknown"] as const) {
    const hit = scopes.find((s) => s.status === status);
    if (hit) return { status, receiptId: hit.receiptId, appliedAt: null };
  }
  // Every scope applied: the version was fully applied when the LAST one was.
  const last = scopes.reduce((a, b) => ((b.appliedAt?.getTime() ?? 0) > (a.appliedAt?.getTime() ?? 0) ? b : a));
  return {
    status: "applied",
    receiptId: last.receiptId,
    appliedAt: last.appliedAt ? last.appliedAt.toISOString() : null,
  };
}

export async function loadCurriculumApplicationStatus(db: any, versionId: string): Promise<CurriculumApplicationStatus> {
  const assignments: Array<{ id: string; scopeType: string; scopeId: string }> = await db
    .select({
      id: curriculumAssignments.id,
      scopeType: curriculumAssignments.scopeType,
      scopeId: curriculumAssignments.scopeId,
    })
    .from(curriculumAssignments)
    .where(
      and(
        eq(curriculumAssignments.curriculumVersionId, versionId),
        inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT_STATUSES]),
      ),
    )
    .orderBy(curriculumAssignments.scopeType, curriculumAssignments.scopeId, curriculumAssignments.id);
  if (assignments.length === 0) {
    return { versionId, pacing: { status: "unknown", receiptId: null, appliedAt: null }, scopes: [] };
  }
  const assignmentIds = assignments.map((a) => a.id);

  const receipts: ReceiptRow[] = await db
    .select({
      id: pacingApplicationReceipts.id,
      curriculumAssignmentId: pacingApplicationReceipts.curriculumAssignmentId,
      status: pacingApplicationReceipts.status,
      detail: pacingApplicationReceipts.detail,
      appliedAt: pacingApplicationReceipts.appliedAt,
      pendingLearnerIds: pacingApplicationReceipts.pendingLearnerIds,
    })
    .from(pacingApplicationReceipts)
    .where(
      and(
        eq(pacingApplicationReceipts.curriculumVersionId, versionId),
        inArray(pacingApplicationReceipts.curriculumAssignmentId, assignmentIds),
      ),
    )
    .orderBy(desc(pacingApplicationReceipts.acceptedAt), desc(pacingApplicationReceipts.id));
  // Newest receipt per assignment decides; a newer stale (superseded)
  // receipt never hides an older live one for the same assignment.
  const newest = new Map<string, ReceiptRow>();
  for (const r of receipts) {
    const held = newest.get(r.curriculumAssignmentId);
    if (!held || (held.status === "superseded" && r.status !== "superseded")) newest.set(r.curriculumAssignmentId, r);
  }

  const missing = assignmentIds.filter((id) => !newest.has(id));
  const outboxByAssignment = new Map<string, OutboxRow>();
  if (missing.length > 0) {
    const keys = missing.map((id) => `curriculum-assignment-live|${id}`);
    const rows: OutboxRow[] = await db
      .select({ idempotencyKey: adaptiveEventOutbox.idempotencyKey, status: adaptiveEventOutbox.status })
      .from(adaptiveEventOutbox)
      .where(inArray(adaptiveEventOutbox.idempotencyKey, keys));
    for (const row of rows) outboxByAssignment.set(row.idempotencyKey.slice("curriculum-assignment-live|".length), row);
  }

  const resolved = assignments.map((a) => ({
    scopeType: a.scopeType,
    scopeId: a.scopeId,
    ...scopeStatusFromReceipt(newest.get(a.id), outboxByAssignment.get(a.id)),
  }));
  return {
    versionId,
    pacing: rollUpPacingStatus(resolved),
    scopes: resolved.map(({ scopeType, scopeId, status, receiptId, detail }) => ({
      scopeType,
      scopeId,
      status,
      receiptId,
      detail,
    })),
  };
}

export async function registerCurriculumApplicationStatusRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get(
    "/api/teacher/curriculum/versions/:versionId/application-status",
    { schema: getCurriculumApplicationStatusSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      if (claims.role !== "TEACHER") return reply.code(403).send({ error: "Teacher role required" });
      const { versionId } = request.params as { versionId: string };
      if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
      const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
      if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
      try {
        return await loadCurriculumApplicationStatus(db, versionId);
      } catch (err) {
        // The receipt store is unreachable (or migration 0406 is not applied
        // yet). Missing data is not an empty state and never a success: say
        // so explicitly instead of fabricating a status.
        familyRouteLog.logger.warn({ err, versionId }, "curriculum application status unavailable");
        return reply.code(503).send({ error: "Application status is unavailable" });
      }
    },
  );
}
