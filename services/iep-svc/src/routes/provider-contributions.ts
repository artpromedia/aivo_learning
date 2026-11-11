/**
 * Provider contributions (client contract request C1).
 *
 * A therapist or other provider asked for input on a learner's IEP writes a
 * CONTRIBUTION: their own record, in their own words, with the evidence they
 * cite. It is never plan content. It moves
 *
 *     draft ── submit ──▶ submitted ── decide ──▶ incorporated | declined
 *
 * and the last step is a person's: the case manager decides, and nothing is
 * copied into a goal on their behalf — "incorporated" records that they took
 * it into the plan through the ordinary authoring and review workflow.
 *
 * Contract:
 *   - create is idempotent on (contributor, `clientRequestId`): a retry
 *     returns the row its first attempt created — and refuses a retry that
 *     carries different content under the same id;
 *   - every later change presents `expectedVersion`; a mismatch is
 *     `409 stale_version` with the current row;
 *   - a contribution answering a task request (`taskRequestId`) is bound to
 *     it at create — the request must be THIS provider's, for THIS learner,
 *     of the IEP-input kind, and still answerable — and SUBMIT completes that
 *     request in the same transaction, citing the contribution as its
 *     evidence. The client makes no second call, and a request can never be
 *     completed without the contribution that answers it.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  roleTaskRequests,
  spedIepPlans,
  spedIepVersions,
  spedProviderContributions,
  SPED_PROVIDER_CONTRIBUTION_KINDS,
  type Database,
  type SpedProviderContributionRow,
} from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { inlineOperation } from "./schemas.js";

const uuid = { type: "string", minLength: 1 } as const;
const errorResponse = { type: "object", required: ["error"], additionalProperties: true, properties: { error: { type: "string" }, code: { type: "string" } } } as const;
const anyObject = { type: "object", additionalProperties: true } as const;
const security = [{ bearerAuth: [] }];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The evidence kind a completed task request cites for a provider contribution. */
export const TASK_EVIDENCE_KIND = "iep_contribution";
const TASK_REQUEST_KIND = "iep_input_requested";
/** A request past its due date is still answerable; a withdrawn or completed one is not. */
const ANSWERABLE_TASK_STATES = ["REQUESTED", "EXPIRED"];

function view(row: SpedProviderContributionRow) {
  return {
    id: row.id,
    learnerId: row.learnerId,
    planId: row.planId,
    versionId: row.versionId,
    taskRequestId: row.taskRequestId,
    contributorPersonId: row.contributorPersonId,
    contributorRelationship: row.contributorRelationship,
    kind: row.kind,
    body: row.body,
    evidenceRefs: row.evidenceRefs,
    state: row.state,
    version: row.version,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decisionNote: row.decisionNote,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const stale = (row: SpedProviderContributionRow) => ({ error: "This contribution changed since it was loaded.", code: "stale_version", contribution: view(row) });

export function registerProviderContributionRoutes(app: FastifyInstance, db: Database): void {
  /* --------------------------------- Create -------------------------------- */
  app.post(
    "/api/iep/learners/:learnerId/provider-contributions",
    {
      schema: {
        tags: ["ProviderContributions"],
        operationId: inlineOperation("createIepProviderContribution"),
        summary: "Provider: start a contribution (draft) — idempotent on clientRequestId; optionally bound to the task request it answers",
        security,
        params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuid } },
        body: {
          type: "object",
          required: ["clientRequestId", "kind", "body"],
          additionalProperties: false,
          properties: {
            clientRequestId: { type: "string", minLength: 1, maxLength: 100 },
            taskRequestId: uuid,
            versionId: uuid,
            kind: { type: "string", enum: [...SPED_PROVIDER_CONTRIBUTION_KINDS] },
            body: { type: "string", minLength: 1, maxLength: 8000 },
            evidenceRefs: { type: "array", maxItems: 50, items: { type: "string", minLength: 1, maxLength: 160 } },
          },
        },
        response: { 200: anyObject, 201: anyObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse, 422: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as { clientRequestId: string; taskRequestId?: string; versionId?: string; kind: string; body: string; evidenceRefs?: string[] };
      const access = await authorizeIepAction(req, reply, db, "provider_contribution.write", { learnerId });
      if (!access) return;
      if (!access.learner?.schoolId) return reply.status(403).send({ error: "You do not have access to this IEP action.", code: "IEP_CAPABILITY_REQUIRED" });
      const text = body.body.trim();
      if (!text) return reply.status(400).send({ error: "A contribution needs content.", code: "empty_contribution" });
      for (const id of [body.taskRequestId, body.versionId]) {
        if (id !== undefined && !UUID_RE.test(id)) return reply.status(400).send({ error: "taskRequestId and versionId must be ids.", code: "invalid_reference" });
      }
      const tenantId = access.learner.tenantId;

      // Idempotent create: the same key from the same person is the same contribution.
      const [existing] = await db
        .select()
        .from(spedProviderContributions)
        .where(and(eq(spedProviderContributions.tenantId, tenantId), eq(spedProviderContributions.contributorPersonId, claims.sub), eq(spedProviderContributions.clientRequestId, body.clientRequestId)));
      if (existing) {
        const sameRequest = existing.learnerId === learnerId && existing.kind === body.kind && existing.body === text && (existing.taskRequestId ?? null) === (body.taskRequestId ?? null);
        if (!sameRequest) return reply.status(409).send({ error: "clientRequestId was already used for a different contribution.", code: "client_request_conflict" });
        return reply.status(200).send({ contribution: view(existing), idempotent: true });
      }

      // The version it speaks to, when named, is this learner's.
      let planId: string | null = null;
      if (body.versionId) {
        const [version] = await db.select({ planId: spedIepVersions.planId }).from(spedIepVersions).where(and(eq(spedIepVersions.id, body.versionId), eq(spedIepVersions.tenantId, tenantId), eq(spedIepVersions.learnerId, learnerId)));
        if (!version) return reply.status(422).send({ error: "versionId is not a version of this learner's plan.", code: "version_not_found" });
        planId = version.planId;
      } else {
        const [plan] = await db.select({ id: spedIepPlans.id }).from(spedIepPlans).where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.learnerId, learnerId))).orderBy(desc(spedIepPlans.createdAt)).limit(1);
        planId = plan?.id ?? null;
      }

      // The task request it answers, when named, is this provider's own open request for this learner.
      if (body.taskRequestId) {
        const [task] = await db.select().from(roleTaskRequests).where(and(eq(roleTaskRequests.id, body.taskRequestId), eq(roleTaskRequests.tenantId, tenantId)));
        if (!task || String(task.learnerId) !== learnerId || String(task.recipientUserId) !== claims.sub || task.kind !== TASK_REQUEST_KIND) {
          return reply.status(422).send({ error: "taskRequestId is not an IEP input request addressed to you for this learner.", code: "task_request_not_found" });
        }
        if (!ANSWERABLE_TASK_STATES.includes(task.status)) {
          return reply.status(409).send({ error: `That request is ${String(task.status).toLowerCase()} and can no longer be answered.`, code: "task_request_closed", status: task.status });
        }
      }

      const inserted = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(spedProviderContributions)
          .values({
            tenantId,
            districtId: tenantId,
            schoolId: access.learner!.schoolId!,
            learnerId,
            planId,
            versionId: body.versionId,
            taskRequestId: body.taskRequestId,
            contributorPersonId: claims.sub,
            contributorRelationship: access.relationship ?? access.relationships[0] ?? "team_member",
            kind: body.kind,
            body: text,
            evidenceRefs: body.evidenceRefs ?? [],
            clientRequestId: body.clientRequestId,
          })
          .onConflictDoNothing({ target: [spedProviderContributions.tenantId, spedProviderContributions.contributorPersonId, spedProviderContributions.clientRequestId] })
          .returning();
        return row ?? null;
      });
      if (!inserted) {
        // Lost a race with an identical concurrent create: answer with the winner.
        const [winner] = await db.select().from(spedProviderContributions).where(and(eq(spedProviderContributions.tenantId, tenantId), eq(spedProviderContributions.contributorPersonId, claims.sub), eq(spedProviderContributions.clientRequestId, body.clientRequestId)));
        return reply.status(200).send({ contribution: view(winner!), idempotent: true });
      }
      await emitIepAudit({ db, request: req, eventType: "IEP_PROVIDER_CONTRIBUTION_CREATED", tenantId, learnerId, resourceId: inserted.id, resourceType: "sped_provider_contribution", details: { kind: inserted.kind, taskRequestId: inserted.taskRequestId, versionId: inserted.versionId } });
      return reply.status(201).send({ contribution: view(inserted), idempotent: false });
    },
  );

  /* ---------------------------------- List --------------------------------- */
  app.get(
    "/api/iep/learners/:learnerId/provider-contributions",
    {
      schema: {
        tags: ["ProviderContributions"],
        operationId: inlineOperation("listIepProviderContributions"),
        summary: "A provider's own contributions for the learner (the case manager sees every submitted one); filter by taskRequestId",
        security,
        params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuid } },
        querystring: { type: "object", additionalProperties: true, properties: { taskRequestId: { type: "string" } } },
        response: { 200: anyObject, 403: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const { taskRequestId } = (req.query as { taskRequestId?: string }) ?? {};
      reply.header("cache-control", "private, no-store");
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_provider_contribution_list", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const rows = await db
        .select()
        .from(spedProviderContributions)
        .where(and(eq(spedProviderContributions.tenantId, claims.tenantId ?? ""), eq(spedProviderContributions.learnerId, learnerId)))
        .orderBy(desc(spedProviderContributions.createdAt));
      const isCaseManager = access.relationships.includes("case_manager");
      const visible = rows.filter((r) => {
        if (taskRequestId && r.taskRequestId !== taskRequestId) return false;
        // A draft is its author's alone; the team sees what was handed to it.
        if (r.contributorPersonId === claims.sub) return true;
        return isCaseManager && r.state !== "draft";
      });
      return reply.send({ learnerId, contributions: visible.map(view), asOf: new Date().toISOString() });
    },
  );

  /* ------------------------------ Update a draft ---------------------------- */
  app.patch(
    "/api/iep/provider-contributions/:id",
    {
      schema: {
        tags: ["ProviderContributions"],
        operationId: inlineOperation("updateIepProviderContribution"),
        summary: "Provider: edit their own DRAFT contribution",
        security,
        params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuid } },
        body: {
          type: "object",
          required: ["expectedVersion"],
          additionalProperties: false,
          properties: { expectedVersion: { type: "integer", minimum: 1 }, body: { type: "string", minLength: 1, maxLength: 8000 }, kind: { type: "string", enum: [...SPED_PROVIDER_CONTRIBUTION_KINDS] }, evidenceRefs: { type: "array", maxItems: 50, items: { type: "string", minLength: 1, maxLength: 160 } } },
        },
        response: { 200: anyObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { expectedVersion: number; body?: string; kind?: string; evidenceRefs?: string[] };
      const [row] = await db.select().from(spedProviderContributions).where(and(eq(spedProviderContributions.id, id), eq(spedProviderContributions.tenantId, claims.tenantId ?? "")));
      // Someone else's contribution is not found, not forbidden.
      if (!row || row.contributorPersonId !== claims.sub) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "provider_contribution.write", { learnerId: row.learnerId });
      if (!access) return;
      if (body.body !== undefined && !body.body.trim()) return reply.status(400).send({ error: "A contribution needs content.", code: "empty_contribution" });
      if (row.state !== "draft") return reply.status(409).send({ error: `A ${row.state} contribution can no longer be edited.`, code: "illegal_transition", contribution: view(row) });
      const [updated] = await db
        .update(spedProviderContributions)
        .set({ ...(body.body !== undefined ? { body: body.body.trim() } : {}), ...(body.kind ? { kind: body.kind } : {}), ...(body.evidenceRefs ? { evidenceRefs: body.evidenceRefs } : {}), version: row.version + 1, updatedAt: new Date() })
        .where(and(eq(spedProviderContributions.id, id), eq(spedProviderContributions.version, body.expectedVersion), eq(spedProviderContributions.state, "draft")))
        .returning();
      if (!updated) {
        const [current] = await db.select().from(spedProviderContributions).where(eq(spedProviderContributions.id, id));
        return reply.status(409).send(stale(current!));
      }
      return reply.send({ contribution: view(updated) });
    },
  );

  /* --------------------------------- Submit -------------------------------- */
  app.post(
    "/api/iep/provider-contributions/:id/submit",
    {
      schema: {
        tags: ["ProviderContributions"],
        operationId: inlineOperation("submitIepProviderContribution"),
        summary: "Provider: hand the contribution to the team; completes the task request it answers in the same transaction",
        security,
        params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuid } },
        body: { type: "object", required: ["expectedVersion", "clientRequestId"], additionalProperties: false, properties: { expectedVersion: { type: "integer", minimum: 1 }, clientRequestId: { type: "string", minLength: 1, maxLength: 100 } } },
        response: { 200: anyObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { expectedVersion: number; clientRequestId: string };
      const [row] = await db.select().from(spedProviderContributions).where(and(eq(spedProviderContributions.id, id), eq(spedProviderContributions.tenantId, claims.tenantId ?? "")));
      if (!row || row.contributorPersonId !== claims.sub) return reply.status(404).send({ error: "Not found" });
      // Authority is re-decided at submit: a provider whose relationship to the learner ended cannot hand in.
      const access = await authorizeIepAction(req, reply, db, "provider_contribution.write", { learnerId: row.learnerId });
      if (!access) return;

      const outcome = await db.transaction(async (tx) => {
        const [held] = await tx.select().from(spedProviderContributions).where(eq(spedProviderContributions.id, id)).for("update");
        // The retry of a submit that landed.
        if (held!.state !== "draft" && held!.submitClientRequestId === body.clientRequestId) return { row: held!, idempotent: true, taskCompleted: false };
        if (held!.state !== "draft") return { refused: "illegal_transition" as const, row: held! };
        if (held!.version !== body.expectedVersion) return { refused: "stale_version" as const, row: held! };
        const now = new Date();
        const [submitted] = await tx
          .update(spedProviderContributions)
          .set({ state: "submitted", submittedAt: now, submitClientRequestId: body.clientRequestId, version: held!.version + 1, updatedAt: now })
          .where(eq(spedProviderContributions.id, id))
          .returning();
        let taskCompleted = false;
        if (held!.taskRequestId) {
          // Complete the originating request HERE, with this contribution as
          // its evidence — the same compare-and-set its owner (family-svc)
          // uses. A request withdrawn or completed meanwhile is left as it
          // is; the contribution is still submitted and still the team's.
          const done = await tx
            .update(roleTaskRequests)
            .set({ status: "COMPLETED", completionEvidenceKind: TASK_EVIDENCE_KIND, completionEvidenceId: id, completedAt: now, updatedAt: now })
            .where(and(eq(roleTaskRequests.id, held!.taskRequestId), eq(roleTaskRequests.tenantId, held!.tenantId), eq(roleTaskRequests.recipientUserId, claims.sub), inArray(roleTaskRequests.status, ANSWERABLE_TASK_STATES)))
            .returning({ id: roleTaskRequests.id });
          taskCompleted = done.length > 0;
        }
        await enqueueOutboxEvent(tx, { eventType: "iep.provider_contribution.submitted", tenantId: held!.tenantId, learnerId: held!.learnerId, correlationId: req.id, payload: { contributionId: id, planId: held!.planId, versionId: held!.versionId, kind: held!.kind, contributorId: claims.sub, taskRequestId: held!.taskRequestId, taskCompleted } });
        return { row: submitted!, idempotent: false, taskCompleted };
      });
      if ("refused" in outcome) {
        return outcome.refused === "stale_version"
          ? reply.status(409).send(stale(outcome.row))
          : reply.status(409).send({ error: `A ${outcome.row.state} contribution cannot be submitted again.`, code: "illegal_transition", contribution: view(outcome.row) });
      }
      if (!outcome.idempotent) {
        await emitIepAudit({ db, request: req, eventType: "IEP_PROVIDER_CONTRIBUTION_SUBMITTED", tenantId: row.tenantId, learnerId: row.learnerId, resourceId: id, resourceType: "sped_provider_contribution", details: { kind: row.kind, taskRequestId: row.taskRequestId, taskCompleted: outcome.taskCompleted } });
      }
      return reply.send({ contribution: view(outcome.row), idempotent: outcome.idempotent, taskRequest: row.taskRequestId ? { id: row.taskRequestId, completed: outcome.idempotent ? true : outcome.taskCompleted } : null });
    },
  );

  /* -------------------------------- Decision ------------------------------- */
  app.post(
    "/api/iep/provider-contributions/:id/decision",
    {
      schema: {
        tags: ["ProviderContributions"],
        operationId: inlineOperation("decideIepProviderContribution"),
        summary: "Case manager: record that a submitted contribution was incorporated (through normal authoring) or declined",
        security,
        params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuid } },
        body: { type: "object", required: ["expectedVersion", "decision"], additionalProperties: false, properties: { expectedVersion: { type: "integer", minimum: 1 }, decision: { type: "string", enum: ["incorporated", "declined"] }, note: { type: "string", maxLength: 2000 } } },
        response: { 200: anyObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { expectedVersion: number; decision: "incorporated" | "declined"; note?: string };
      const [row] = await db.select().from(spedProviderContributions).where(and(eq(spedProviderContributions.id, id), eq(spedProviderContributions.tenantId, claims.tenantId ?? "")));
      if (!row) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "provider_contribution.decide", { learnerId: row.learnerId, planId: row.planId ?? undefined });
      if (!access) return;
      if (body.decision === "declined" && !body.note?.trim()) return reply.status(400).send({ error: "Declining a contribution needs a note the provider can read.", code: "note_required" });
      if (row.state === "draft") return reply.status(404).send({ error: "Not found" }); // a draft is not the team's to see
      if (row.state !== "submitted") {
        return row.state === body.decision ? reply.send({ contribution: view(row), idempotent: true }) : reply.status(409).send({ error: `This contribution was already ${row.state}.`, code: "illegal_transition", contribution: view(row) });
      }
      const now = new Date();
      const [updated] = await db
        .update(spedProviderContributions)
        .set({ state: body.decision, decidedBy: claims.sub, decidedAt: now, decisionNote: body.note?.trim() || null, version: row.version + 1, updatedAt: now })
        .where(and(eq(spedProviderContributions.id, id), eq(spedProviderContributions.version, body.expectedVersion), eq(spedProviderContributions.state, "submitted")))
        .returning();
      if (!updated) {
        const [current] = await db.select().from(spedProviderContributions).where(eq(spedProviderContributions.id, id));
        return reply.status(409).send(stale(current!));
      }
      await emitIepAudit({ db, request: req, eventType: "IEP_PROVIDER_CONTRIBUTION_DECIDED", tenantId: row.tenantId, learnerId: row.learnerId, resourceId: id, resourceType: "sped_provider_contribution", details: { decision: body.decision } });
      return reply.send({ contribution: view(updated), idempotent: false });
    },
  );
}
