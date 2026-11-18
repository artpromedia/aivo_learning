/**
 * Planning Assistant routes (WS5) — role-separated session lifecycles for
 * the two workflows.
 *
 * Teacher (teacher_syllabus):
 *   POST /api/teacher/curriculum/assistant/sessions
 *   GET  /api/teacher/curriculum/assistant/sessions/:sessionId
 *   POST /api/teacher/curriculum/assistant/sessions/:sessionId/turns
 *   POST /api/teacher/curriculum/assistant/sessions/:sessionId/source
 *   POST /api/teacher/curriculum/assistant/sessions/:sessionId/proposals/:proposalId/apply
 *   POST /api/teacher/curriculum/assistant/sessions/:sessionId/cancel
 *
 * Parent (parent_holiday_learning):
 *   POST /api/family/learners/:learnerId/holiday-assistant/sessions
 *   GET  /api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId
 *   POST /api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId/turns
 *   POST /api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId/proposals/:proposalId/apply
 *   POST /api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId/cancel
 *
 * Tenant comes from authenticated claims ONLY; the session row pins every
 * scoped resource at creation. Flags gate server-side: platform master
 * (planningAssistant) AND the per-workflow flag, both kill-switch aware —
 * 409 feature_disabled keeps every client honest at once. Approval,
 * activation, and publication live on their EXISTING routes — nothing
 * here can perform them.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  curriculumDocuments,
  curriculumParseJobs,
  curriculumRequests,
  curriculumVersions,
  holidayLearningPlans,
  learners,
  planningAssistantApprovals,
  planningAssistantProposals,
  planningAssistantSessions,
  planningAssistantToolRuns,
  planningAssistantTurns,
} from "@aivo/db";
import { resolveFamilyTenantFlags } from "../lib/tenant-flags.js";
import { authenticateRequest, isUuid } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  MAX_TOOL_ROUNDTRIPS,
  SESSION_TOKEN_LIMIT,
  SESSION_TTL_HOURS,
  runAssistantTurn,
} from "../lib/planning-assistant/orchestrator.js";
import {
  type PlanningSessionRow,
  digestOf,
  selfInject,
} from "../lib/planning-assistant/tool-registry.js";
import {
  recordAssistantProposalDecision,
  recordAssistantSessionEvent,
  recordAssistantTurn,
} from "../lib/planning-assistant/metrics.js";
import { sanitizeSourceExcerpt } from "../lib/planning-assistant/source-sanitizer.js";
import {
  educationContextSummaryLine,
  resolveEducationContext,
} from "../lib/education-context.js";
import { errorResponse, passthroughObject } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

const OPEN_STATUSES = [
  "CREATED",
  "COLLECTING_CONTEXT",
  "PROCESSING_SOURCE",
  "NEEDS_INPUT",
  "TOOL_RUNNING",
  "PROPOSAL_READY",
  "VALIDATING",
  "READY_FOR_REVIEW",
  "READY_FOR_APPROVAL",
] as const;

function assistantSchema(operationId: string, summary: string, opts: Record<string, unknown> = {}) {
  return {
    tags: ["PlanningAssistant"],
    operationId,
    summary,
    response: {
      200: passthroughObject,
      201: passthroughObject,
      400: errorResponse,
      401: errorResponse,
      403: errorResponse,
      404: errorResponse,
      409: passthroughObject,
      422: errorResponse,
      503: errorResponse,
    },
    ...opts,
  };
}

function forwardedAuthHeaders(request: FastifyRequest): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ["authorization", "cookie", "x-aivo-user", "x-aivo-active-role"]) {
    const v = request.headers[key];
    if (typeof v === "string") out[key] = v;
  }
  return out;
}

function toSessionRow(row: any): PlanningSessionRow {
  return {
    id: row.id,
    tenantId: row.tenantId ?? null,
    actorUserId: row.actorUserId,
    actorRole: row.actorRole,
    workflow: row.workflow,
    learnerId: row.learnerId ?? null,
    classroomId: row.classroomId ?? null,
    curriculumRequestId: row.curriculumRequestId ?? null,
    curriculumDocumentId: row.curriculumDocumentId ?? null,
    curriculumVersionId: row.curriculumVersionId ?? null,
    holidayPlanId: row.holidayPlanId ?? null,
    status: row.status,
    contextSnapshot: (row.contextSnapshot as Record<string, unknown>) ?? {},
    sessionVersion: row.sessionVersion,
  };
}

function sessionWire(row: any, extra: Record<string, unknown> = {}) {
  const snap = (row.contextSnapshot as Record<string, unknown>) ?? {};
  return {
    id: row.id,
    workflow: row.workflow,
    status: row.status,
    sessionVersion: row.sessionVersion,
    learnerId: row.learnerId ?? null,
    curriculumDocumentId: row.curriculumDocumentId ?? null,
    curriculumVersionId: row.curriculumVersionId ?? null,
    holidayPlanId: row.holidayPlanId ?? null,
    lastModelServingMode: row.lastModelServingMode ?? null,
    lastModelServing: (snap.lastModelServing as Record<string, unknown>) ?? null,
    lastErrorCode: row.lastErrorCode ?? null,
    expiresAt: row.expiresAt ? new Date(row.expiresAt).toISOString() : null,
    createdAt: new Date(row.createdAt).toISOString(),
    // Pinned education context (mode + fact states) so clients render the
    // confirmed summary — and a link to the assessment/context editor when
    // incomplete — instead of the assistant improvising questions.
    educationContext:
      (snap.educationContext as Record<string, unknown>) ?? null,
    ...extra,
  };
}

export function registerPlanningAssistantRoutes(app: FastifyInstance): void {
  const db = (app as any).db;
  const deps = { app, db, log: familyRouteLog.logger };

  /**
   * Server-side flag gate resolved AFTER authenticating the teacher or parent
   * learner scope: platform master (`planningAssistant`) AND the workflow's
   * own flag(s), all tenant-override and kill-switch aware.
   */
  async function gate(
    reply: FastifyReply,
    workflow: "teacher_syllabus" | "parent_holiday_learning",
    tenantId: string | null | undefined,
  ): Promise<boolean> {
    const flags = await resolveFamilyTenantFlags(db, tenantId);
    if (!flags.planningAssistant) {
      reply.code(409).send({
        error: "feature_disabled",
        feature: "planningAssistant",
      });
      return false;
    }
    if (workflow === "teacher_syllabus" && !flags.syllabusAssistant) {
      reply.code(409).send({
        error: "feature_disabled",
        feature: "syllabusAssistant",
      });
      return false;
    }
    if (workflow === "parent_holiday_learning") {
      if (!flags.holidayPlans) {
        reply.code(409).send({
          error: "feature_disabled",
          feature: "holidayPlans",
        });
        return false;
      }
      if (!flags.holidayLearningAssistant) {
        reply.code(409).send({
          error: "feature_disabled",
          feature: "holidayLearningAssistant",
        });
        return false;
      }
    }
    return true;
  }

  const requireTeacher = async (request: FastifyRequest, reply: FastifyReply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    if (claims.role !== "TEACHER") {
      reply.code(403).send({ error: "Teacher role required" });
      return null;
    }
    return claims;
  };

  const requireParentOfLearner = async (
    request: FastifyRequest,
    reply: FastifyReply,
    learnerId: string,
  ) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    if (claims.role !== "PARENT") {
      reply.code(403).send({ error: "Parent role required", code: "parent_owner_required" });
      return null;
    }
    if (!isUuid(learnerId)) {
      reply.code(400).send({ error: "Invalid learner id" });
      return null;
    }
    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
    // 404 on both absent and foreign — existence never leaks cross-family.
    if (!learner || learner.parentId !== claims.sub) {
      reply.code(404).send({ error: "Learner not found" });
      return null;
    }
    return { claims, learner };
  };

  /** Load a session, enforcing OWNERSHIP + workflow. 404 on foreign. */
  async function loadOwnSession(
    sessionId: string,
    actorUserId: string,
    workflow: string,
  ): Promise<any | null> {
    if (!isUuid(sessionId)) return null;
    const [row] = await db
      .select()
      .from(planningAssistantSessions)
      .where(eq(planningAssistantSessions.id, sessionId));
    if (!row || row.actorUserId !== actorUserId || row.workflow !== workflow) return null;
    return row;
  }

  function sessionOpen(row: any, reply: FastifyReply): boolean {
    if (!(OPEN_STATUSES as readonly string[]).includes(row.status)) {
      reply.code(409).send({ error: `Session is ${row.status}`, code: "session_closed" });
      return false;
    }
    if (row.expiresAt && new Date(row.expiresAt).getTime() < Date.now()) {
      reply.code(409).send({ error: "Session expired", code: "session_expired" });
      return false;
    }
    return true;
  }

  async function listVisibleTurns(sessionRow: any) {
    const bySeq = ((sessionRow.contextSnapshot as Record<string, unknown>)?.turnServingBySeq ??
      {}) as Record<string, Record<string, unknown>>;
    const turns = await db
      .select()
      .from(planningAssistantTurns)
      .where(eq(planningAssistantTurns.sessionId, sessionRow.id))
      .orderBy(planningAssistantTurns.seq);
    return turns.map((t: any) => ({
      seq: t.seq,
      actorType: t.actorType,
      visibleContent: t.visibleContent,
      structuredAction: t.structuredAction,
      stateAfter: t.stateAfter,
      serving: t.actorType === "assistant" ? (bySeq[String(t.seq)] ?? null) : null,
      createdAt: new Date(t.createdAt).toISOString(),
    }));
  }

  async function runTurnRoute(
    request: FastifyRequest,
    reply: FastifyReply,
    sessionRowRaw: any,
  ) {
    const body = (request.body ?? {}) as {
      message?: unknown;
      clientEventId?: unknown;
      locale?: unknown;
    };
    const message =
      typeof body.message === "string" && body.message.trim()
        ? body.message.trim().slice(0, 4_000)
        : null;
    const clientEventId =
      typeof body.clientEventId === "string" && body.clientEventId.trim()
        ? body.clientEventId.trim().slice(0, 80)
        : null;
    const outcome = await runAssistantTurn(deps, {
      session: toSessionRow(sessionRowRaw),
      userMessage: message,
      clientEventId,
      locale: typeof body.locale === "string" ? body.locale.slice(0, 16) : null,
      authHeaders: forwardedAuthHeaders(request),
    });
    await emitFamilyAudit({
      db,
      request,
      eventType:
        outcome.kind === "action"
          ? "PLANNING_ASSISTANT_TURN_COMPLETED"
          : "PLANNING_ASSISTANT_FALLBACK",
      tenantId: sessionRowRaw.tenantId ?? null,
      learnerId: sessionRowRaw.learnerId ?? "",
      resourceId: sessionRowRaw.id,
      details: {
        workflow: sessionRowRaw.workflow,
        kind: outcome.kind,
        actionKind: (outcome.action as any)?.kind ?? null,
        fallbackReason: outcome.fallbackReason,
        toolRuns: outcome.toolRuns,
        state: outcome.state,
        replayed: outcome.replayed,
        servingMode: outcome.servingMode,
        servingModel: outcome.servingModel,
        servingReceiptId: outcome.servingReceiptId,
      },
      actor: { userId: sessionRowRaw.actorUserId, role: sessionRowRaw.actorRole },
    });
    recordAssistantTurn(sessionRowRaw.workflow, outcome.kind, outcome.fallbackReason, outcome.replayed);
    if (outcome.kind === "fallback" && outcome.fallbackReason === "MODEL_UNAVAILABLE") {
      // Typed degradation: session + drafts persist; manual path continues.
      return reply.code(503).send({
        error: "MODEL_UNAVAILABLE",
        code: "MODEL_UNAVAILABLE",
        state: outcome.state,
        sessionVersion: outcome.sessionVersion,
        manualPathAvailable: true,
        retryable: true,
      });
    }
    return outcome;
  }

  // Server-resolved availability (kill-switch and tenant-override aware) so
  // native/web clients hide entries honestly — never trusting client headers.
  app.get(
    "/api/family/planning-assistant/availability",
    { schema: assistantSchema("getPlanningAssistantAvailability", "GET /api/family/planning-assistant/availability") },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const query = (request.query ?? {}) as { learnerId?: unknown };
      const rawLearnerId =
        typeof query.learnerId === "string" && query.learnerId.trim()
          ? query.learnerId.trim()
          : null;

      let parentTenantId: string | null | undefined = claims.tenantId;
      if (rawLearnerId) {
        if (!isUuid(rawLearnerId)) {
          return reply.code(400).send({ error: "Invalid learner id" });
        }
        const [learner] = await db
          .select()
          .from(learners)
          .where(eq(learners.id, rawLearnerId));
        if (!learner || learner.parentId !== claims.sub) {
          return reply.code(404).send({ error: "Learner not found" });
        }
        parentTenantId = learner.tenantId ?? claims.tenantId;
      }

      const teacherFlags = await resolveFamilyTenantFlags(db, claims.tenantId);
      const parentFlags =
        parentTenantId === claims.tenantId
          ? teacherFlags
          : await resolveFamilyTenantFlags(db, parentTenantId);

      return {
        teacherWorkflow: Boolean(
          teacherFlags.planningAssistant && teacherFlags.syllabusAssistant,
        ),
        parentWorkflow: Boolean(
          parentFlags.planningAssistant &&
            parentFlags.holidayLearningAssistant &&
            parentFlags.holidayPlans,
        ),
        // The reason code rides only on the learner-scoped form. The unscoped
        // call keeps its two-key shape, which planning-assistant-ops pins.
        ...(rawLearnerId && !parentFlags.planningAssistant
          ? { feature: "planningAssistant" }
          : {}),
      };
    },
  );

  // ═══════════════════════════ TEACHER ═══════════════════════════

  app.post(
    "/api/teacher/curriculum/assistant/sessions",
    { schema: assistantSchema("createTeacherAssistantSession", "POST /api/teacher/curriculum/assistant/sessions", { body: passthroughObject }) },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      if (!(await gate(reply, "teacher_syllabus", claims.tenantId))) return;
      const body = (request.body ?? {}) as {
        curriculumRequestId?: unknown;
        curriculumVersionId?: unknown;
        classroomId?: unknown;
        locale?: unknown;
      };

      // Optional pins are verified as the TEACHER'S OWN before they enter
      // the session row — never trusted from the client as-is.
      let requestId: string | null = null;
      let learnerId: string | null = null;
      if (typeof body.curriculumRequestId === "string" && body.curriculumRequestId) {
        if (!isUuid(body.curriculumRequestId)) {
          return reply.code(400).send({ error: "Invalid curriculumRequestId" });
        }
        const [reqRow] = await db
          .select()
          .from(curriculumRequests)
          .where(eq(curriculumRequests.id, body.curriculumRequestId));
        if (!reqRow || reqRow.teacherUserId !== claims.sub) {
          return reply.code(403).send({ error: "Not your curriculum request" });
        }
        requestId = reqRow.id;
        learnerId = reqRow.learnerId ?? null;
      }
      let versionId: string | null = null;
      if (typeof body.curriculumVersionId === "string" && body.curriculumVersionId) {
        if (!isUuid(body.curriculumVersionId)) {
          return reply.code(400).send({ error: "Invalid curriculumVersionId" });
        }
        const [v] = await db
          .select()
          .from(curriculumVersions)
          .where(eq(curriculumVersions.id, body.curriculumVersionId));
        if (!v || v.createdBy !== claims.sub) {
          return reply.code(403).send({ error: "Not your curriculum version" });
        }
        versionId = v.id;
      }
      const classroomId =
        typeof body.classroomId === "string" && isUuid(body.classroomId)
          ? body.classroomId
          : null;

      // When the session is learner-linked (via the parent's curriculum
      // request), the CONFIRMED education context rides along — the
      // assistant never re-asks foundational questions.
      const eduCtx = learnerId ? await resolveEducationContext(db, learnerId, new Date()) : null;
      const [session] = await db
        .insert(planningAssistantSessions)
        .values({
          tenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
          actorUserId: claims.sub,
          actorRole: "TEACHER",
          workflow: "teacher_syllabus",
          learnerId,
          classroomId,
          curriculumRequestId: requestId,
          curriculumVersionId: versionId,
          status: "CREATED",
          locale: typeof body.locale === "string" ? body.locale.slice(0, 16) : null,
          tokenLimit: SESSION_TOKEN_LIMIT,
          contextSnapshot: eduCtx
            ? {
                educationContext: {
                  schoolingMode: eduCtx.schoolingMode,
                  complete: eduCtx.complete,
                  missing: eduCtx.missing,
                  facts: eduCtx.facts,
                  summaryLine: educationContextSummaryLine(eduCtx),
                },
              }
            : {},
          expiresAt: new Date(Date.now() + SESSION_TTL_HOURS * 3_600_000),
        })
        .returning();
      await emitFamilyAudit({
        db,
        request,
        eventType: "PLANNING_ASSISTANT_SESSION_STARTED",
        tenantId: session.tenantId ?? null,
        learnerId: learnerId ?? "",
        resourceId: session.id,
        details: { workflow: "teacher_syllabus", requestId, versionId },
        actor: { userId: claims.sub, role: claims.role },
      });
      recordAssistantSessionEvent("teacher_syllabus", "started");
      return reply.code(201).send(sessionWire(session));
    },
  );

  app.get(
    "/api/teacher/curriculum/assistant/sessions/:sessionId",
    { schema: assistantSchema("getTeacherAssistantSession", "GET /api/teacher/curriculum/assistant/sessions/:sessionId") },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      if (!(await gate(reply, "teacher_syllabus", claims.tenantId))) return;
      const { sessionId } = request.params as { sessionId: string };
      const session = await loadOwnSession(sessionId, claims.sub, "teacher_syllabus");
      if (!session) return reply.code(404).send({ error: "Session not found" });
      const proposals = await db
        .select()
        .from(planningAssistantProposals)
        .where(eq(planningAssistantProposals.sessionId, session.id))
        .orderBy(desc(planningAssistantProposals.createdAt));
      // Workbench panels (WS13 Slice 2): the latest SUCCEEDED redacted
      // outputs of the read tools the workbench renders — server receipts,
      // never client recomputation.
      const workbenchRuns = await db
        .select()
        .from(planningAssistantToolRuns)
        .where(
          and(
            eq(planningAssistantToolRuns.sessionId, session.id),
            eq(planningAssistantToolRuns.status, "succeeded"),
            inArray(planningAssistantToolRuns.toolName, [
              "simulate_curriculum_pacing",
              "compare_curriculum_versions",
            ]),
          ),
        )
        .orderBy(desc(planningAssistantToolRuns.startedAt));
      const workbench: Record<string, unknown> = {};
      for (const run of workbenchRuns) {
        if (!(run.toolName in workbench)) workbench[run.toolName] = run.redactedOutput;
      }
      return sessionWire(session, {
        turns: await listVisibleTurns(session),
        proposals: proposals.map((p: any) => ({
          id: p.id,
          proposalType: p.proposalType,
          status: p.status,
          diff: p.diff,
          serving:
            ((p.validation as Record<string, unknown> | null)?.serving as Record<
              string,
              unknown
            >) ?? null,
          createdAt: new Date(p.createdAt).toISOString(),
        })),
        workbench,
      });
    },
  );

  /** Source evidence for the workbench: the SANITIZED excerpt (the only
   *  form source text ever takes toward a model) + pipeline state. */
  app.get(
    "/api/teacher/curriculum/assistant/sessions/:sessionId/source",
    { schema: assistantSchema("getTeacherAssistantSource", "GET /api/teacher/curriculum/assistant/sessions/:sessionId/source") },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      if (!(await gate(reply, "teacher_syllabus", claims.tenantId))) return;
      const { sessionId } = request.params as { sessionId: string };
      const session = await loadOwnSession(sessionId, claims.sub, "teacher_syllabus");
      if (!session) return reply.code(404).send({ error: "Session not found" });
      if (!session.curriculumDocumentId) return { document: null };
      const [doc] = await db
        .select()
        .from(curriculumDocuments)
        .where(eq(curriculumDocuments.id, session.curriculumDocumentId));
      if (!doc || doc.uploadedBy !== claims.sub) return { document: null };
      const [job] = await db
        .select()
        .from(curriculumParseJobs)
        .where(eq(curriculumParseJobs.documentId, doc.id))
        .orderBy(desc(curriculumParseJobs.createdAt))
        .limit(1);
      const sanitized = doc.extractedText
        ? sanitizeSourceExcerpt(String(doc.extractedText))
        : null;
      return {
        document: {
          id: doc.id,
          fileName: doc.originalFileName,
          malwareScanStatus: doc.malwareScanStatus,
          extractionStatus: doc.extractionStatus ?? "pending",
          parseStatus: job?.status ?? "none",
        },
        sourceExcerpt: sanitized ? sanitized.delimited.slice(0, 12_000) : null,
        injectionSignalsDetected: sanitized ? sanitized.injectionSignals.length : 0,
        truncated: sanitized?.truncated ?? false,
      };
    },
  );

  app.post(
    "/api/teacher/curriculum/assistant/sessions/:sessionId/turns",
    { schema: assistantSchema("teacherAssistantTurn", "POST /api/teacher/curriculum/assistant/sessions/:sessionId/turns", { body: passthroughObject }) },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      if (!(await gate(reply, "teacher_syllabus", claims.tenantId))) return;
      const { sessionId } = request.params as { sessionId: string };
      const session = await loadOwnSession(sessionId, claims.sub, "teacher_syllabus");
      if (!session) return reply.code(404).send({ error: "Session not found" });
      if (!sessionOpen(session, reply)) return;
      return runTurnRoute(request, reply, session);
    },
  );

  /** Attach an uploaded/pasted source document to the session (the upload
   *  itself rides the EXISTING intake route; this pins its id). */
  app.post(
    "/api/teacher/curriculum/assistant/sessions/:sessionId/source",
    { schema: assistantSchema("teacherAssistantSource", "POST /api/teacher/curriculum/assistant/sessions/:sessionId/source", { body: passthroughObject }) },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      if (!(await gate(reply, "teacher_syllabus", claims.tenantId))) return;
      const { sessionId } = request.params as { sessionId: string };
      const session = await loadOwnSession(sessionId, claims.sub, "teacher_syllabus");
      if (!session) return reply.code(404).send({ error: "Session not found" });
      if (!sessionOpen(session, reply)) return;
      const body = (request.body ?? {}) as { documentId?: unknown };
      if (typeof body.documentId !== "string" || !isUuid(body.documentId)) {
        return reply.code(400).send({ error: "documentId is required" });
      }
      // Ownership check via the teacher's own documents list route.
      const docs = await selfInject(
        {
          app,
          db,
          session: toSessionRow(session),
          authHeaders: forwardedAuthHeaders(request),
          snapshotPatch: {},
          log: familyRouteLog.logger,
        },
        "GET",
        "/api/teacher/curriculum/documents",
      );
      const owned = Array.isArray(docs.body?.documents)
        ? docs.body.documents.some((d: any) => d.id === body.documentId)
        : false;
      if (!owned) return reply.code(403).send({ error: "Not your document" });
      await db
        .update(planningAssistantSessions)
        .set({
          curriculumDocumentId: body.documentId,
          status: "PROCESSING_SOURCE",
          updatedAt: new Date(),
        })
        .where(eq(planningAssistantSessions.id, session.id));
      return { ok: true, status: "PROCESSING_SOURCE" };
    },
  );

  app.post(
    "/api/teacher/curriculum/assistant/sessions/:sessionId/proposals/:proposalId/apply",
    { schema: assistantSchema("teacherAssistantApplyProposal", "POST /api/teacher/curriculum/assistant/sessions/:sessionId/proposals/:proposalId/apply", { body: passthroughObject }) },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      if (!(await gate(reply, "teacher_syllabus", claims.tenantId))) return;
      const { sessionId, proposalId } = request.params as {
        sessionId: string;
        proposalId: string;
      };
      const session = await loadOwnSession(sessionId, claims.sub, "teacher_syllabus");
      if (!session) return reply.code(404).send({ error: "Session not found" });
      if (!isUuid(proposalId)) return reply.code(400).send({ error: "Invalid proposal id" });
      const [proposal] = await db
        .select()
        .from(planningAssistantProposals)
        .where(
          and(
            eq(planningAssistantProposals.id, proposalId),
            eq(planningAssistantProposals.sessionId, session.id),
          ),
        );
      if (!proposal) return reply.code(404).send({ error: "Proposal not found" });
      if (proposal.status !== "DRAFT") {
        return reply.code(409).send({
          error: `Proposal is ${proposal.status}`,
          code: "proposal_not_draft",
        });
      }
      const payload = (proposal.payload ?? {}) as Record<string, unknown>;

      // Staleness: the draft must not have changed since the proposal was
      // built — apply refuses with the current diff, never overwrites.
      const versionId = proposal.targetResourceId as string | null;
      if (!versionId) return reply.code(409).send({ error: "Proposal has no target" });
      const [version] = await db
        .select()
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, versionId));
      if (!version) return reply.code(404).send({ error: "Draft version not found" });
      const proposedAgainst = String(payload.versionUpdatedAt ?? "");
      if (
        proposedAgainst &&
        new Date(version.updatedAt).toISOString() !== new Date(proposedAgainst).toISOString()
      ) {
        recordAssistantProposalDecision("teacher_syllabus", "stale");
        return reply.code(409).send({
          error: "The draft changed since this proposal was created — review the current draft and ask the assistant to revise again",
          code: "stale_proposal",
          diff: proposal.diff,
        });
      }

      // Apply through the ReviewEditor's own save route (auth, editability,
      // pending-standards stamping, audit all rerun).
      const res = await selfInject(
        {
          app,
          db,
          session: toSessionRow(session),
          authHeaders: forwardedAuthHeaders(request),
          snapshotPatch: {},
          log: familyRouteLog.logger,
        },
        "PUT",
        `/api/teacher/curriculum/versions/${versionId}/units`,
        { units: payload.units },
      );
      if (res.status !== 200) {
        return reply
          .code(res.status === 409 ? 409 : 422)
          .send({ error: res.body?.error ?? "apply failed", code: "apply_rejected" });
      }
      const proposalHash = digestOf(payload);
      await db
        .update(planningAssistantProposals)
        .set({ status: "APPLIED", appliedAt: new Date(), appliedBy: claims.sub, updatedAt: new Date() })
        .where(eq(planningAssistantProposals.id, proposalId));
      await db.insert(planningAssistantApprovals).values({
        sessionId: session.id,
        proposalId,
        actionType: "curriculum_units_revision",
        actorId: claims.sub,
        actorRole: claims.role,
        decision: "applied",
        proposalHash,
      });
      await db
        .update(planningAssistantSessions)
        .set({ status: "APPLIED", updatedAt: new Date() })
        .where(eq(planningAssistantSessions.id, session.id));
      await emitFamilyAudit({
        db,
        request,
        eventType: "PLANNING_ASSISTANT_PROPOSAL_APPLIED",
        tenantId: session.tenantId ?? null,
        learnerId: session.learnerId ?? "",
        resourceId: proposalId,
        details: { versionId, diff: proposal.diff, proposalHash },
        actor: { userId: claims.sub, role: claims.role },
      });
      recordAssistantProposalDecision("teacher_syllabus", "applied");
      return {
        applied: true,
        proposalId,
        versionId,
        diff: proposal.diff,
        receipt: { appliedAt: new Date().toISOString(), proposalHash },
      };
    },
  );

  app.post(
    "/api/teacher/curriculum/assistant/sessions/:sessionId/cancel",
    { schema: assistantSchema("teacherAssistantCancel", "POST /api/teacher/curriculum/assistant/sessions/:sessionId/cancel") },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      if (!(await gate(reply, "teacher_syllabus", claims.tenantId))) return;
      const { sessionId } = request.params as { sessionId: string };
      const session = await loadOwnSession(sessionId, claims.sub, "teacher_syllabus");
      if (!session) return reply.code(404).send({ error: "Session not found" });
      await db
        .update(planningAssistantSessions)
        .set({ status: "CANCELLED", closedAt: new Date(), updatedAt: new Date() })
        .where(eq(planningAssistantSessions.id, session.id));
      await emitFamilyAudit({
        db,
        request,
        eventType: "PLANNING_ASSISTANT_SESSION_CANCELLED",
        tenantId: session.tenantId ?? null,
        learnerId: session.learnerId ?? "",
        resourceId: session.id,
        details: { workflow: session.workflow, priorStatus: session.status },
        actor: { userId: claims.sub, role: claims.role },
      });
      recordAssistantSessionEvent(session.workflow, "cancelled");
      return { cancelled: true };
    },
  );

  // ═══════════════════════════ PARENT ═══════════════════════════

  app.post(
    "/api/family/learners/:learnerId/holiday-assistant/sessions",
    { schema: assistantSchema("createParentAssistantSession", "POST /api/family/learners/:learnerId/holiday-assistant/sessions", { body: passthroughObject }) },
    async (request, reply) => {
      const { learnerId } = request.params as { learnerId: string };
      const ctx = await requireParentOfLearner(request, reply, learnerId);
      if (!ctx) return;
      if (!(await gate(reply, "parent_holiday_learning", ctx.learner.tenantId ?? ctx.claims.tenantId))) {
        return;
      }
      const body = (request.body ?? {}) as { locale?: unknown };
      // Pin an existing live plan so the assistant revises rather than
      // duplicating.
      const [livePlan] = await db
        .select({ id: holidayLearningPlans.id })
        .from(holidayLearningPlans)
        .where(eq(holidayLearningPlans.learnerId, learnerId))
        .orderBy(desc(holidayLearningPlans.createdAt))
        .limit(1);
      // CONFIRMED education context is pinned at session start — the
      // assistant uses it without re-asking; incomplete context renders a
      // link to the assessment/context editor, never an improvised question.
      const eduCtx = await resolveEducationContext(db, learnerId, new Date());
      const [session] = await db
        .insert(planningAssistantSessions)
        .values({
          tenantId: ctx.learner.tenantId ?? null,
          actorUserId: ctx.claims.sub,
          actorRole: "PARENT",
          workflow: "parent_holiday_learning",
          learnerId,
          holidayPlanId: livePlan?.id ?? null,
          status: "CREATED",
          locale: typeof body.locale === "string" ? body.locale.slice(0, 16) : null,
          tokenLimit: SESSION_TOKEN_LIMIT,
          // The learner's verified grade seeds workload policy — from the
          // learner ROW, never the client or the model.
          contextSnapshot: {
            gradeLevel: ctx.learner.gradeLevel ?? null,
            ...(eduCtx
              ? {
                  educationContext: {
                    schoolingMode: eduCtx.schoolingMode,
                    complete: eduCtx.complete,
                    missing: eduCtx.missing,
                    facts: eduCtx.facts,
                    summaryLine: educationContextSummaryLine(eduCtx),
                  },
                }
              : {}),
          },
          expiresAt: new Date(Date.now() + SESSION_TTL_HOURS * 3_600_000),
        })
        .returning();
      await emitFamilyAudit({
        db,
        request,
        eventType: "PLANNING_ASSISTANT_SESSION_STARTED",
        tenantId: session.tenantId ?? null,
        learnerId,
        resourceId: session.id,
        details: { workflow: "parent_holiday_learning" },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      recordAssistantSessionEvent("parent_holiday_learning", "started");
      return reply.code(201).send(sessionWire(session));
    },
  );

  app.get(
    "/api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId",
    { schema: assistantSchema("getParentAssistantSession", "GET /api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId") },
    async (request, reply) => {
      const { learnerId, sessionId } = request.params as {
        learnerId: string;
        sessionId: string;
      };
      const ctx = await requireParentOfLearner(request, reply, learnerId);
      if (!ctx) return;
      if (!(await gate(reply, "parent_holiday_learning", ctx.learner.tenantId ?? ctx.claims.tenantId))) {
        return;
      }
      const session = await loadOwnSession(sessionId, ctx.claims.sub, "parent_holiday_learning");
      if (!session || session.learnerId !== learnerId) {
        return reply.code(404).send({ error: "Session not found" });
      }
      const proposals = await db
        .select()
        .from(planningAssistantProposals)
        .where(eq(planningAssistantProposals.sessionId, session.id))
        .orderBy(desc(planningAssistantProposals.createdAt));
      return sessionWire(session, {
        turns: await listVisibleTurns(session),
        proposals: proposals.map((p: any) => ({
          id: p.id,
          proposalType: p.proposalType,
          status: p.status,
          diff: p.diff,
          serving:
            ((p.validation as Record<string, unknown> | null)?.serving as Record<
              string,
              unknown
            >) ?? null,
          createdAt: new Date(p.createdAt).toISOString(),
        })),
      });
    },
  );

  app.post(
    "/api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId/turns",
    { schema: assistantSchema("parentAssistantTurn", "POST /api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId/turns", { body: passthroughObject }) },
    async (request, reply) => {
      const { learnerId, sessionId } = request.params as {
        learnerId: string;
        sessionId: string;
      };
      const ctx = await requireParentOfLearner(request, reply, learnerId);
      if (!ctx) return;
      if (!(await gate(reply, "parent_holiday_learning", ctx.learner.tenantId ?? ctx.claims.tenantId))) {
        return;
      }
      const session = await loadOwnSession(sessionId, ctx.claims.sub, "parent_holiday_learning");
      if (!session || session.learnerId !== learnerId) {
        return reply.code(404).send({ error: "Session not found" });
      }
      if (!sessionOpen(session, reply)) return;
      return runTurnRoute(request, reply, session);
    },
  );

  app.post(
    "/api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId/proposals/:proposalId/apply",
    { schema: assistantSchema("parentAssistantApplyProposal", "POST /api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId/proposals/:proposalId/apply", { body: passthroughObject }) },
    async (request, reply) => {
      const { learnerId, sessionId, proposalId } = request.params as {
        learnerId: string;
        sessionId: string;
        proposalId: string;
      };
      const ctx = await requireParentOfLearner(request, reply, learnerId);
      if (!ctx) return;
      if (!(await gate(reply, "parent_holiday_learning", ctx.learner.tenantId ?? ctx.claims.tenantId))) {
        return;
      }
      const session = await loadOwnSession(sessionId, ctx.claims.sub, "parent_holiday_learning");
      if (!session || session.learnerId !== learnerId) {
        return reply.code(404).send({ error: "Session not found" });
      }
      if (!isUuid(proposalId)) return reply.code(400).send({ error: "Invalid proposal id" });
      const [proposal] = await db
        .select()
        .from(planningAssistantProposals)
        .where(
          and(
            eq(planningAssistantProposals.id, proposalId),
            eq(planningAssistantProposals.sessionId, session.id),
          ),
        );
      if (!proposal) return reply.code(404).send({ error: "Proposal not found" });
      if (proposal.status !== "DRAFT") {
        return reply.code(409).send({ error: `Proposal is ${proposal.status}`, code: "proposal_not_draft" });
      }
      const planId = proposal.targetResourceId as string | null;
      if (!planId) return reply.code(409).send({ error: "Proposal has no target plan" });
      const [plan] = await db
        .select()
        .from(holidayLearningPlans)
        .where(
          and(eq(holidayLearningPlans.id, planId), eq(holidayLearningPlans.learnerId, learnerId)),
        );
      if (!plan) return reply.code(404).send({ error: "Plan not found" });
      if (plan.planVersion !== proposal.targetResourceVersion) {
        recordAssistantProposalDecision("parent_holiday_learning", "stale");
        return reply.code(409).send({
          error: "The plan changed since this proposal was created — ask the assistant to rebuild it",
          code: "stale_proposal",
          currentVersion: plan.planVersion,
        });
      }
      if (plan.status !== "DRAFT") {
        return reply.code(409).send({ error: `A ${plan.status} plan is revised via replan`, code: "not_draft" });
      }

      // The proposal's typed changes replay through the SAME tool
      // transforms the conversation used — the manual plane validates.
      const { getTool } = await import("../lib/planning-assistant/tool-registry.js");
      const toolCtx = {
        app,
        db,
        session: toSessionRow(session),
        authHeaders: forwardedAuthHeaders(request),
        snapshotPatch: {},
        log: familyRouteLog.logger,
      };
      const changes = Array.isArray((proposal.payload as any)?.changes)
        ? ((proposal.payload as any).changes as Array<Record<string, unknown>>)
        : [];
      const results: Array<Record<string, unknown>> = [];
      for (const change of changes) {
        const kind = String(change.kind ?? "");
        const toolName =
          kind === "move"
            ? "move_holiday_plan_item"
            : kind === "remove_optional"
              ? "remove_optional_holiday_plan_item"
              : kind === "rest_day"
                ? "add_rest_day"
                : kind === "reduce_minutes"
                  ? "reduce_holiday_plan_minutes"
                  : null;
        if (!toolName) {
          results.push({ kind, error: "unsupported_change" });
          continue;
        }
        const tool = getTool(toolName)!;
        const reduceArgs: Record<string, unknown> = { minutes: change.minutes };
        if (change.itemId !== undefined) reduceArgs.itemId = change.itemId;
        if (change.date !== undefined) reduceArgs.date = change.date;
        const args =
          kind === "move"
            ? { itemId: change.itemId, toDate: change.toDate }
            : kind === "remove_optional"
              ? { itemId: change.itemId }
              : kind === "rest_day"
                ? { date: change.date }
                : reduceArgs;
        const validated = tool.validateArgs(args as Record<string, unknown>);
        if (!validated.ok) {
          results.push({ kind, error: validated.error });
          continue;
        }
        const result = await tool.handler(toolCtx as any, validated.args);
        results.push({ kind, ...result });
        // Reload version between chained changes.
        const [fresh] = await db
          .select({ planVersion: holidayLearningPlans.planVersion })
          .from(holidayLearningPlans)
          .where(eq(holidayLearningPlans.id, planId));
        (toolCtx.session as any).holidayPlanId = planId;
        if (fresh) plan.planVersion = fresh.planVersion;
      }

      const failed = results.filter((r) => r.error);
      const proposalHash = digestOf(proposal.payload);
      const priorValidation =
        proposal.validation && typeof proposal.validation === "object"
          ? (proposal.validation as Record<string, unknown>)
          : {};
      await db
        .update(planningAssistantProposals)
        .set({
          status: failed.length === changes.length ? "REJECTED" : "APPLIED",
          appliedAt: new Date(),
          appliedBy: ctx.claims.sub,
          validation: { ...priorValidation, results },
          updatedAt: new Date(),
        })
        .where(eq(planningAssistantProposals.id, proposalId));
      await db.insert(planningAssistantApprovals).values({
        sessionId: session.id,
        proposalId,
        actionType: "holiday_plan_revision",
        actorId: ctx.claims.sub,
        actorRole: ctx.claims.role,
        decision: failed.length === changes.length ? "rejected" : "applied",
        proposalHash,
      });
      await emitFamilyAudit({
        db,
        request,
        eventType: "PLANNING_ASSISTANT_PROPOSAL_APPLIED",
        tenantId: session.tenantId ?? null,
        learnerId,
        resourceId: proposalId,
        details: { planId, applied: changes.length - failed.length, failed: failed.length },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      recordAssistantProposalDecision(
        "parent_holiday_learning",
        failed.length === changes.length ? "rejected" : "applied",
      );
      return {
        applied: changes.length - failed.length,
        failed,
        planVersion: plan.planVersion,
        receipt: { appliedAt: new Date().toISOString(), proposalHash },
      };
    },
  );

  app.post(
    "/api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId/cancel",
    { schema: assistantSchema("parentAssistantCancel", "POST /api/family/learners/:learnerId/holiday-assistant/sessions/:sessionId/cancel") },
    async (request, reply) => {
      const { learnerId, sessionId } = request.params as {
        learnerId: string;
        sessionId: string;
      };
      const ctx = await requireParentOfLearner(request, reply, learnerId);
      if (!ctx) return;
      if (!(await gate(reply, "parent_holiday_learning", ctx.learner.tenantId ?? ctx.claims.tenantId))) {
        return;
      }
      const session = await loadOwnSession(sessionId, ctx.claims.sub, "parent_holiday_learning");
      if (!session || session.learnerId !== learnerId) {
        return reply.code(404).send({ error: "Session not found" });
      }
      await db
        .update(planningAssistantSessions)
        .set({ status: "CANCELLED", closedAt: new Date(), updatedAt: new Date() })
        .where(eq(planningAssistantSessions.id, session.id));
      await emitFamilyAudit({
        db,
        request,
        eventType: "PLANNING_ASSISTANT_SESSION_CANCELLED",
        tenantId: session.tenantId ?? null,
        learnerId,
        resourceId: session.id,
        details: { workflow: session.workflow, priorStatus: session.status },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      recordAssistantSessionEvent(session.workflow, "cancelled");
      return { cancelled: true };
    },
  );

  // Referenced for completeness: the roundtrip cap is orchestrator-owned.
  void MAX_TOOL_ROUNDTRIPS;
}
