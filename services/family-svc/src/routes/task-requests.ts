/**
 * Durable role-task requests (R19, 2026-09-17 recheck / D05).
 *
 * The producer side of the previously no-producer feed kinds:
 *
 *   observation_requested  someone on a learner's team asks a CAREGIVER for
 *                          an observation about that learner;
 *   iep_input_requested    someone on a learner's team asks a THERAPIST (or
 *                          teacher/parent team member) for IEP input.
 *
 * Every operation binds verified relationships — a supplied recipient or
 * learner id is not authority:
 *   - the REQUESTER must hold a LIVE team relationship to the learner,
 *     decided canonically under the explicit TASK_REQUEST_CONTRIBUTE policy
 *     (parent-owner / co-parent, tombstone-surviving teacher relationship,
 *     active district caseload, therapist grant with the progress key);
 *   - the RECIPIENT must currently hold the receiving authority the kind
 *     requires (OBSERVATION_REQUEST_RECEIVE / IEP_INPUT_REQUEST_RECEIVE —
 *     the authority to make the requested contribution), decided the same
 *     way at creation, on every read and at completion
 *     (lib/task-request-eligibility.ts; audit A01 / C01 fix round 4, F3+F5:
 *     previously "an ACCEPTED legacy link row exists", so an ended canonical
 *     relationship kept reading and writing);
 *   - withdraw is the requester's, complete is the recipient's;
 *   - an authorization lookup failure fails CLOSED (403
 *     `authorization_unavailable`), never an empty list or a write.
 *
 * Lifecycle: REQUESTED → COMPLETED | WITHDRAWN | EXPIRED (expiry is derived
 * from dueAt at read time and persisted lazily). Creation is idempotent on
 * (requester, clientRequestId). The feed (lib/role-tasks.ts) reads REQUESTED
 * rows for the recipient, so authoritative completion clears the card.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, gte, inArray, isNull, ne, or } from "drizzle-orm";
import { caregiverObservations, iepGoals, learners, roleTaskRequests } from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { isIepCanonicalCutoverEnabled } from "../lib/iep-cutover.js";
import {
  authorizeLearnerRead,
  sendLearnerReadDenied,
  TASK_REQUEST_CONTRIBUTE,
} from "../lib/learner-read-access.js";
import {
  decideTaskRequestRecipient,
  decideTaskRequestRecipients,
} from "../lib/task-request-eligibility.js";

// Typed envelopes for the api-client drift gate (check:openapi-coverage);
// passthrough payloads, same convention as routes/schemas.ts.
const LOOSE = { type: "object", additionalProperties: true } as const;
const ERROR = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;
const REQUEST_ENVELOPE = {
  type: "object",
  required: ["request"],
  additionalProperties: true,
  properties: { request: LOOSE, deduped: { type: "boolean" } },
} as const;
const LIST_ENVELOPE = {
  type: "object",
  required: ["requests"],
  additionalProperties: true,
  properties: { requests: { type: "array", items: LOOSE } },
} as const;
const ID_PARAMS = {
  type: "object",
  required: ["id"],
  additionalProperties: true,
  properties: { id: { type: "string" } },
} as const;

export const TASK_REQUEST_KINDS = ["observation_requested", "iep_input_requested"] as const;
export type TaskRequestKind = (typeof TASK_REQUEST_KINDS)[number];

function isUuid(s: unknown): s is string {
  return (
    typeof s === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
  );
}

export async function registerTaskRequestRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: any }).db;

  /**
   * Live requester-side authority to the learner (any team role), decided
   * canonically under the EXPLICIT write policy. A lookup failure is a
   * structured denial (`authorization_unavailable`), never an allow.
   */
  async function requesterDecision(claims: any, learnerId: string) {
    return authorizeLearnerRead(db, claims, learnerId, TASK_REQUEST_CONTRIBUTE);
  }

  /**
   * The RECEIVING authority each kind requires, for the addressed recipient
   * (only their user id is known at creation; the canonical decision keys on
   * the (user, learner) relationship facts, not on a role claim).
   */
  async function recipientDecision(kind: TaskRequestKind, recipientUserId: string, learner: any) {
    return decideTaskRequestRecipient(
      db,
      { sub: recipientUserId, tenantId: String(learner.tenantId), role: "" },
      kind,
      String(learner.id),
    );
  }

  app.post(
    "/api/family/task-requests",
    {
      schema: {
        tags: ["TaskRequests"],
        operationId: "createTaskRequest",
        summary: "Ask a team member for an observation or IEP input (durable request record)",
        body: LOOSE,
        response: { 200: REQUEST_ENVELOPE, 201: REQUEST_ENVELOPE, 400: ERROR, 403: ERROR, 404: ERROR },
      },
    },
    async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const body = (request.body ?? {}) as {
      kind?: string;
      learnerId?: string;
      recipientUserId?: string;
      note?: string;
      dueAt?: string;
      timezone?: string;
      clientRequestId?: string;
    };
    if (!TASK_REQUEST_KINDS.includes(body.kind as TaskRequestKind)) {
      return reply
        .code(400)
        .send({ error: `kind must be one of ${TASK_REQUEST_KINDS.join(", ")}` });
    }
    const kind = body.kind as TaskRequestKind;
    if (!isUuid(body.learnerId) || !isUuid(body.recipientUserId)) {
      return reply.code(400).send({ error: "learnerId and recipientUserId are required" });
    }
    const dueAt = body.dueAt ? new Date(body.dueAt) : null;
    if (dueAt && Number.isNaN(dueAt.getTime())) {
      return reply.code(400).send({ error: "dueAt must be an ISO timestamp" });
    }

    // The requester's authority is decided FIRST, on the supplied id, so a
    // principal without a live relationship gets the one uniform denial
    // whether or not the learner exists (audit A01 / C01 fix round 5, F3:
    // previously "404 Learner not found" preceded the 403 — an existence
    // clue to a same-tenant stranger).
    const requester = await requesterDecision(claims, body.learnerId);
    if (!requester.allow) return sendLearnerReadDenied(reply, requester);
    const [learner] = await db
      .select()
      .from(learners)
      .where(eq(learners.id, body.learnerId))
      .limit(1);
    // Out-of-tenant and unknown learners read identically. Platform staff
    // hold full authority, so a plain 404 discloses nothing to them; every
    // other requester gets the same body a missing relationship produces.
    if (!learner || String(learner.tenantId) !== String(claims.tenantId)) {
      if (requester.via === "platform_admin") return reply.code(404).send({ error: "Learner not found" });
      return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
    }
    const recipient = await recipientDecision(kind, body.recipientUserId, learner);
    if (!recipient.allow) {
      if (recipient.reason === "authorization_unavailable") return sendLearnerReadDenied(reply, recipient);
      return reply
        .code(400)
        .send({ error: "recipient does not hold the receiving role for this learner" });
    }

    // Idempotent create: a retried submit resolves to the existing request.
    if (body.clientRequestId) {
      const [existing] = await db
        .select()
        .from(roleTaskRequests)
        .where(
          and(
            eq(roleTaskRequests.requesterUserId, claims.sub),
            eq(roleTaskRequests.clientRequestId, body.clientRequestId),
          ),
        )
        .limit(1);
      if (existing) return reply.code(200).send({ request: existing, deduped: true });
    }

    const [created] = await db
      .insert(roleTaskRequests)
      .values({
        tenantId: learner.tenantId,
        kind,
        requesterUserId: claims.sub,
        recipientUserId: body.recipientUserId,
        learnerId: learner.id,
        note: body.note ? String(body.note).slice(0, 2000) : null,
        dueAt,
        timezone: body.timezone ? String(body.timezone).slice(0, 64) : null,
        clientRequestId: body.clientRequestId ?? null,
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "ROLE_TASK_REQUESTED",
      tenantId: String(learner.tenantId),
      learnerId: String(learner.id),
      resourceId: String(created.id),
      actor: { userId: claims.sub, role: claims.role },
      details: { kind, recipientUserId: body.recipientUserId },
    });
    return reply.code(201).send({ request: created, deduped: false });
  });

  /** Load a request; null (404 sent) when absent or out of tenant. */
  async function loadRequest(claims: any, reply: any, id: string) {
    if (!isUuid(id)) {
      reply.code(404).send({ error: "Request not found" });
      return null;
    }
    const [row] = await db
      .select()
      .from(roleTaskRequests)
      .where(eq(roleTaskRequests.id, id))
      .limit(1);
    if (!row || String(row.tenantId) !== String(claims.tenantId)) {
      reply.code(404).send({ error: "Request not found" });
      return null;
    }
    return row;
  }

  app.post<{ Params: { id: string } }>(
    "/api/family/task-requests/:id/withdraw",
    {
      schema: {
        tags: ["TaskRequests"],
        operationId: "withdrawTaskRequest",
        summary: "Requester withdraws an open request (idempotent)",
        params: ID_PARAMS,
        response: { 200: REQUEST_ENVELOPE, 403: ERROR, 404: ERROR, 409: ERROR },
      },
    },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const row = await loadRequest(claims, reply, request.params.id);
      if (!row) return;
      if (String(row.requesterUserId) !== claims.sub) {
        return reply.code(403).send({ error: "Only the requester may withdraw a request" });
      }
      if (row.status === "WITHDRAWN") return { request: row, deduped: true };
      if (row.status !== "REQUESTED") {
        return reply.code(409).send({ error: `Cannot withdraw a ${row.status} request` });
      }
      const now = new Date();
      const [updated] = await db
        .update(roleTaskRequests)
        .set({ status: "WITHDRAWN", withdrawnAt: now, updatedAt: now })
        .where(and(eq(roleTaskRequests.id, row.id), eq(roleTaskRequests.status, "REQUESTED")))
        .returning();
      if (!updated) return reply.code(409).send({ error: "Request changed concurrently" });
      return { request: updated, deduped: false };
    },
  );

  app.post<{ Params: { id: string }; Body: { evidence?: { kind?: string; id?: string } } }>(
    "/api/family/task-requests/:id/complete",
    {
      schema: {
        tags: ["TaskRequests"],
        operationId: "completeTaskRequest",
        summary:
          "Recipient completes a request with a linked real contribution (idempotent; clears the feed card)",
        params: ID_PARAMS,
        body: LOOSE,
        response: { 200: REQUEST_ENVELOPE, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR, 422: ERROR },
      },
    },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const row = await loadRequest(claims, reply, request.params.id);
      if (!row) return;
      if (String(row.recipientUserId) !== claims.sub) {
        return reply.code(403).send({ error: "Only the recipient may complete a request" });
      }
      // B12: the recipient id on the row is routing, not authority — the
      // CURRENT receiving authority to the learner is re-decided canonically
      // at completion (tombstones, expiry and permission rows included).
      const receiving = await decideTaskRequestRecipient(
        db,
        claims,
        row.kind as TaskRequestKind,
        String(row.learnerId),
      );
      if (!receiving.allow) return sendLearnerReadDenied(reply, receiving);

      if (row.status === "COMPLETED") {
        const previous = request.body?.evidence;
        if (row.kind === "observation_requested" && (previous?.kind !== "observation" ||
            !isUuid(previous.id) || previous.id !== row.completionEvidenceId || row.completionEvidenceKind !== "observation")) {
          return reply.code(409).send({ error: "observation_request_changed" });
        }
        return { request: row, deduped: true };
      }
      // B12: an OVERDUE (lazily EXPIRED) request is still answerable — a
      // late contribution is a contribution; dueAt is a deadline, not a
      // revocation. WITHDRAWN stays terminal.
      if (row.status !== "REQUESTED" && row.status !== "EXPIRED") {
        return reply.code(409).send({ error: `Cannot complete a ${row.status} request` });
      }

      if (row.kind === "iep_input_requested" && await isIepCanonicalCutoverEnabled(String(row.tenantId))) {
        // iep-svc checks the recipient and closes this exact request in the same
        // transaction as submission. A goal in an older store cannot close it.
        return reply.code(409).send({
          error: "canonical_contribution_required",
          detail: "Submit a provider contribution linked to this task to complete the request.",
          canonical: `/api/iep/learners/${row.learnerId}/provider-contributions`,
          taskRequestId: row.id,
        });
      }

      // B12: completion must reference the REAL domain contribution it
      // claims — a bare status flip cannot succeed.
      const evidence = (request.body ?? {}).evidence;
      if (!evidence || !isUuid(evidence.id)) {
        return reply.code(400).send({
          error: "completion_requires_evidence",
          detail:
            row.kind === "observation_requested"
              ? "Link the submitted observation: { evidence: { kind: 'observation', id } }"
              : "Link the submitted IEP contribution: { evidence: { kind: 'iep_goal', id } }",
        });
      }
      const requestedAt = new Date(row.createdAt);
      if (row.kind === "observation_requested") {
        if (evidence.kind !== "observation") {
          return reply.code(400).send({ error: "evidence.kind must be 'observation' for this request" });
        }
        const [obs] = await db
          .select()
          .from(caregiverObservations)
          .where(
            and(
              eq(caregiverObservations.id, evidence.id),
              eq(caregiverObservations.tenantId, row.tenantId),
              eq(caregiverObservations.learnerId, row.learnerId),
              eq(caregiverObservations.submittedBy, claims.sub),
              gte(caregiverObservations.createdAt, requestedAt),
            ),
          )
          .limit(1);
        if (!obs) {
          return reply.code(422).send({
            error: "evidence_not_found",
            detail:
              "No observation by you for this learner since the request was made matches that id",
          });
        }
      } else {
        if (evidence.kind !== "iep_goal") {
          return reply.code(400).send({ error: "evidence.kind must be 'iep_goal' for this request" });
        }
        // iep_goals carries no author column (schema limitation recorded in
        // the closure ledger) — the binding here is learner + recency; the
        // current-relationship check above supplies the actor authority.
        const [goal] = await db
          .select()
          .from(iepGoals)
          .where(
            and(
              eq(iepGoals.id, evidence.id),
              eq(iepGoals.learnerId, row.learnerId),
              gte(iepGoals.createdAt, requestedAt),
            ),
          )
          .limit(1);
        if (!goal) {
          return reply.code(422).send({
            error: "evidence_not_found",
            detail: "No IEP contribution for this learner since the request was made matches that id",
          });
        }
      }

      const now = new Date();
      const updated = await db.transaction(async (tx: typeof db) => {
        if (row.kind === "observation_requested") {
          // Old clients submit the note separately. Serialize claims on the
          // note so even two legacy requests cannot consume the same evidence.
          const [locked] = await tx.select({ id: caregiverObservations.id }).from(caregiverObservations)
            .where(eq(caregiverObservations.id, evidence.id!)).for("update");
          if (!locked) return undefined;
          const [other] = await tx.select({ id: roleTaskRequests.id }).from(roleTaskRequests).where(and(
            eq(roleTaskRequests.tenantId, row.tenantId), ne(roleTaskRequests.id, row.id),
            eq(roleTaskRequests.completionEvidenceKind, "observation"),
            eq(roleTaskRequests.completionEvidenceId, evidence.id!),
          )).limit(1);
          if (other) return undefined;
        }
        const [completed] = await tx.update(roleTaskRequests).set({
          status: "COMPLETED", completionEvidenceKind: evidence.kind,
          completionEvidenceId: evidence.id, completedAt: now, updatedAt: now,
        }).where(and(
          eq(roleTaskRequests.id, row.id),
          inArray(roleTaskRequests.status, ["REQUESTED", "EXPIRED"]),
          row.kind === "observation_requested" ? or(
            and(isNull(roleTaskRequests.completionEvidenceKind), isNull(roleTaskRequests.completionEvidenceId)),
            and(eq(roleTaskRequests.completionEvidenceKind, "observation"), eq(roleTaskRequests.completionEvidenceId, evidence.id!)),
          ) : undefined,
        )).returning();
        return completed;
      });
      if (!updated) return reply.code(409).send({ error: "Request changed concurrently" });
      await emitFamilyAudit({
        db,
        request,
        eventType: "ROLE_TASK_COMPLETED",
        tenantId: String(row.tenantId),
        learnerId: String(row.learnerId),
        resourceId: String(row.id),
        actor: { userId: claims.sub, role: claims.role },
        details: { kind: row.kind, evidenceKind: evidence.kind, evidenceId: evidence.id },
      });
      return { request: updated, deduped: false };
    },
  );

  /** The viewer's requests: what they were asked for, and what they asked. */
  app.get(
    "/api/family/task-requests",
    {
      schema: {
        tags: ["TaskRequests"],
        operationId: "listTaskRequests",
        summary: "The viewer's task requests — received by default, ?box=sent for asked",
        response: { 200: LIST_ENVELOPE, 403: ERROR },
      },
    },
    async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { box } = (request.query ?? {}) as { box?: string };
    const mine =
      box === "sent"
        ? eq(roleTaskRequests.requesterUserId, claims.sub)
        : eq(roleTaskRequests.recipientUserId, claims.sub);
    const rows = await db
      .select()
      .from(roleTaskRequests)
      .where(and(eq(roleTaskRequests.tenantId, claims.tenantId), mine))
      .orderBy(roleTaskRequests.createdAt)
      .limit(200);
    if (box === "sent") return { requests: rows };
    // B12: a received request (its private note included) is readable only
    // while the viewer CURRENTLY holds the receiving authority to the
    // learner — decided canonically, so a revoked / expired / zero-permission
    // relationship loses the cards immediately and a canonical-grant-only or
    // caseload relationship keeps them. A lookup failure closes the list.
    const eligibility = await decideTaskRequestRecipients(
      db,
      claims,
      rows.map((r: any) => ({ kind: String(r.kind), learnerId: String(r.learnerId) })),
    );
    if (!eligibility.ok) return sendLearnerReadDenied(reply, { allow: false, reason: eligibility.reason });
    return {
      requests: rows.filter((r: any) =>
        eligibility.eligible(r.kind as TaskRequestKind, String(r.learnerId)),
      ).map((r: any) => r.kind === "observation_requested" ? { ...r, supportsObservationReplay: true } : r),
    };
  });
}
