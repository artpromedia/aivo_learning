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
 *   - the REQUESTER must hold a live relationship to the learner (parent of
 *     record, ACCEPTED teacher link, or ACCEPTED therapist link);
 *   - the RECIPIENT must hold the receiving relationship for the kind;
 *   - withdraw is the requester's, complete is the recipient's.
 *
 * Lifecycle: REQUESTED → COMPLETED | WITHDRAWN | EXPIRED (expiry is derived
 * from dueAt at read time and persisted lazily). Creation is idempotent on
 * (requester, clientRequestId). The feed (lib/role-tasks.ts) reads REQUESTED
 * rows for the recipient, so authoritative completion clears the card.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, gte, inArray } from "drizzle-orm";
import {
  caregiverObservations,
  iepGoals,
  learnerCaregivers,
  learnerTeachers,
  learnerTherapists,
  learners,
  roleTaskRequests,
} from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  loadViewerLearnerRelationships,
  recipientEligibleForKind,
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

  /** Live requester-side relationship to the learner (any team role). */
  async function requesterHasAuthority(userId: string, learner: any): Promise<boolean> {
    if (String(learner.parentId ?? "") === userId) return true;
    const [teacher] = await db
      .select({ id: learnerTeachers.id })
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.learnerId, learner.id),
          eq(learnerTeachers.teacherUserId, userId),
          eq(learnerTeachers.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    if (teacher) return true;
    const [therapist] = await db
      .select({ id: learnerTherapists.id })
      .from(learnerTherapists)
      .where(
        and(
          eq(learnerTherapists.learnerId, learner.id),
          eq(learnerTherapists.therapistUserId, userId),
          eq(learnerTherapists.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    return Boolean(therapist);
  }

  /** The RECEIVING relationship each kind requires. */
  async function recipientHasRole(
    kind: TaskRequestKind,
    userId: string,
    learner: any,
  ): Promise<boolean> {
    if (kind === "observation_requested") {
      // An observation is a caregiver/parent contribution.
      if (String(learner.parentId ?? "") === userId) return true;
      const [caregiver] = await db
        .select({ id: learnerCaregivers.id })
        .from(learnerCaregivers)
        .where(
          and(
            eq(learnerCaregivers.learnerId, learner.id),
            eq(learnerCaregivers.caregiverUserId, userId),
            eq(learnerCaregivers.status, "ACCEPTED"),
          ),
        )
        .limit(1);
      return Boolean(caregiver);
    }
    // iep_input_requested: any live team member can be asked for input;
    // therapists are the primary audience (their feed carries the kind).
    return requesterHasAuthority(userId, learner);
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

    const [learner] = await db
      .select()
      .from(learners)
      .where(eq(learners.id, body.learnerId))
      .limit(1);
    // Out-of-tenant and unknown learners read identically: not found.
    if (!learner || String(learner.tenantId) !== String(claims.tenantId)) {
      return reply.code(404).send({ error: "Learner not found" });
    }
    if (!(await requesterHasAuthority(claims.sub, learner))) {
      return reply.code(403).send({ error: "You are not on this learner's team" });
    }
    if (!(await recipientHasRole(kind, body.recipientUserId, learner))) {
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
      if (row.status === "COMPLETED") return { request: row, deduped: true };
      // B12: an OVERDUE (lazily EXPIRED) request is still answerable — a
      // late contribution is a contribution; dueAt is a deadline, not a
      // revocation. WITHDRAWN stays terminal.
      if (row.status !== "REQUESTED" && row.status !== "EXPIRED") {
        return reply.code(409).send({ error: `Cannot complete a ${row.status} request` });
      }

      // B12: the recipient id on the row is routing, not authority — the
      // CURRENT relationship to the learner is rechecked at completion.
      const rel = await loadViewerLearnerRelationships(db, claims.sub, [String(row.learnerId)]);
      if (!recipientEligibleForKind(row.kind as TaskRequestKind, String(row.learnerId), rel)) {
        return reply
          .code(403)
          .send({ error: "You no longer hold the receiving role for this learner" });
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
      const [updated] = await db
        .update(roleTaskRequests)
        .set({
          status: "COMPLETED",
          completionEvidenceKind: evidence.kind,
          completionEvidenceId: evidence.id,
          completedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(roleTaskRequests.id, row.id),
            inArray(roleTaskRequests.status, ["REQUESTED", "EXPIRED"]),
          ),
        )
        .returning();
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
        response: { 200: LIST_ENVELOPE },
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
    // while the viewer CURRENTLY holds the receiving relationship to the
    // learner — a revoked caregiver/therapist loses the cards immediately.
    const rel = await loadViewerLearnerRelationships(
      db,
      claims.sub,
      rows.map((r: any) => String(r.learnerId)),
    );
    return {
      requests: rows.filter((r: any) =>
        recipientEligibleForKind(r.kind as TaskRequestKind, String(r.learnerId), rel),
      ),
    };
  });
}
