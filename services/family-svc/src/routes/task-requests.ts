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
import { and, eq } from "drizzle-orm";
import {
  learnerCaregivers,
  learnerTeachers,
  learnerTherapists,
  learners,
  roleTaskRequests,
} from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";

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

  app.post<{ Params: { id: string } }>(
    "/api/family/task-requests/:id/complete",
    {
      schema: {
        tags: ["TaskRequests"],
        operationId: "completeTaskRequest",
        summary: "Recipient completes a request (idempotent; clears the feed card)",
        params: ID_PARAMS,
        response: { 200: REQUEST_ENVELOPE, 403: ERROR, 404: ERROR, 409: ERROR },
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
      if (row.status !== "REQUESTED") {
        return reply.code(409).send({ error: `Cannot complete a ${row.status} request` });
      }
      const now = new Date();
      const [updated] = await db
        .update(roleTaskRequests)
        .set({ status: "COMPLETED", completedAt: now, updatedAt: now })
        .where(and(eq(roleTaskRequests.id, row.id), eq(roleTaskRequests.status, "REQUESTED")))
        .returning();
      if (!updated) return reply.code(409).send({ error: "Request changed concurrently" });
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
    return { requests: rows };
  });
}
