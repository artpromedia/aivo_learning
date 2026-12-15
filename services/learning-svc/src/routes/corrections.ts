/**
 * F1 — learning-error correction and content/scorer recall
 * (docs/product-success/feature-contracts.md#f1).
 *
 *   POST /api/learning/corrections/incidents                      open (idempotent on incidentKey)
 *   GET  /api/learning/corrections/incidents                      list (operator scope)
 *   GET  /api/learning/corrections/incidents/:id                  incident + latest impact + jobs
 *   POST /api/learning/corrections/incidents/:id/impact-preview   dry-run scan (never mutates evidence)
 *   POST /api/learning/corrections/incidents/:id/quarantine       block new serving, force revalidation
 *   POST /api/learning/corrections/incidents/:id/adjudications    attributed retract/correct/annotate/uphold
 *   POST /api/learning/corrections/incidents/:id/recompute        owner recompute job (batched, resumable)
 *   POST /api/learning/corrections/incidents/:id/reconcile        projections + owner supersede job
 *   POST /api/learning/corrections/incidents/:id/close            closure (jobs complete, review visible)
 *   POST /api/learning/corrections/incidents/:id/cancel
 *   GET  /api/learning/corrections/incidents/:id/receipts         per-record receipts (paged)
 *   GET  /api/learning/corrections/incidents/:id/explanation      authorized ADULT explanation for ONE learner
 *   GET  /api/learning/corrections/jobs/:jobId
 *   POST /api/learning/corrections/jobs/:jobId/run                run one pass now (operator / test)
 *   POST /api/learning/content/revalidate                         resumed / offline client revalidation
 *
 * Incident mutations, impact records, per-record receipts, and job reads
 * require a PLATFORM_ADMIN token (platform-authored content is recalled across
 * every tenant it reached), a district/school administrator for an incident in
 * its own tenant, or an authenticated, named automatic service job. Platform
 * readers holding `content.read` or `content.manage` (D18 Choice 5 / D22 O1)
 * may read incident summaries only (`GET /incidents`, `GET /incidents/:id`
 * without job details) and are refused with 403 on impact records, receipts,
 * jobs, and all mutations. An impersonated session is never an operator or
 * reader. A learner, parent, teacher or any other role is refused with 403 and
 * the refusal is audited. The explanation route is the only adult-facing read
 * and goes through requireLearnerAccess + the canonical relationship
 * resolver; it never names another learner.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  LEARNING_CORRECTION_INCIDENT_KINDS,
  evidenceAdjudications,
  learningCorrectionImpactRecords,
  learningCorrectionIncidents,
  learningCorrectionJobs,
  learningCorrectionReceipts,
  resolveLearnerAccess,
  type LearningCorrectionIncidentKind,
} from "@aivo/db";
import { hasPlatformCapability, isPlatformRole, matchesInternalServiceToken } from "@aivo/security";
import { emitLessonAudit } from "../lib/audit.js";
import { requireLearnerAccess } from "../lib/tenant.js";
import {
  CorrectionConflict,
  applyQuarantine,
  findIncidentByKey,
  getIncident,
  latestImpactReport,
  liftQuarantines,
  recordAdjudications,
  runImpactScan,
  transitionIncident,
  validateAffectedRef,
  type AdjudicationInput,
} from "../services/corrections/incidents.js";
import { createCorrectionJob, getJob, runCorrectionJobOnce, type JobDeps } from "../services/corrections/jobs.js";
import { revalidateContentVersions } from "../services/corrections/quarantine.js";

const INCIDENT_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{3,127}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROXY_SERVICES = new Set(["admin-svc", "learning-svc"]);

export interface CorrectionOperator {
  actorId: string;
  actorRole: string;
  /** null = platform-wide authority; a uuid = may only act inside this tenant. */
  tenantScope: string | null;
  authority: "platform_admin" | "tenant_admin" | "service" | "content_reader";
}

/** Server-owned operator gate. UI visibility is never authorization. */
export function resolveCorrectionOperator(request: FastifyRequest): CorrectionOperator | null {
  const auth = (request as FastifyRequest & { auth?: { sub?: string; role?: string; tenantId?: string; permissions?: string[]; impersonatedBy?: string; imp?: boolean } }).auth;
  const internalSvc = request.headers["x-internal-service"];
  const serviceToken = request.headers["x-service-token"];
  if (
    typeof internalSvc === "string" &&
    auth?.role === "service" && !request.headers["x-actor-id"] &&
    PROXY_SERVICES.has(internalSvc) &&
    typeof serviceToken === "string" &&
    matchesInternalServiceToken(serviceToken)
  ) {
    return {
      actorId: `service:${internalSvc}`,
      actorRole: "service",
      tenantScope: null,
      authority: "service",
    };
  }
  if (!auth?.sub || auth.role === "service") return null;
  // An impersonated session never operates on correction incidents: customer
  // attribution must never become a cross-tenant operator.
  if (auth.impersonatedBy || auth.imp === true) return null;
  // Platform authority (owner decision, F1 contract): a bad answer key in
  // platform-authored content is recalled and corrected across every tenant it
  // reached. Only the PLATFORM_ADMIN role holds it; a permission carried by any
  // other role (marketing's content:manage, a wildcard) never does.
  if (auth.role === "PLATFORM_ADMIN") {
    return { actorId: auth.sub, actorRole: "PLATFORM_ADMIN", tenantScope: null, authority: "platform_admin" };
  }
  if ((auth.role === "DISTRICT_ADMIN" || auth.role === "SCHOOL_ADMIN") && auth.tenantId) {
    return { actorId: auth.sub, actorRole: auth.role, tenantScope: auth.tenantId, authority: "tenant_admin" };
  }
  return null;
}

/** Read-only gate for platform correction incident views (D18 Choice 5: content:read or content:manage). */
export function resolveCorrectionReader(request: FastifyRequest): CorrectionOperator | null {
  const op = resolveCorrectionOperator(request);
  if (op) return op;
  const auth = (request as FastifyRequest & { auth?: { sub?: string; role?: string; tenantId?: string; permissions?: string[]; impersonatedBy?: string; imp?: boolean } }).auth;
  if (!auth?.sub || !auth.role || auth.role === "service") return null;
  if (auth.impersonatedBy || auth.imp === true) return null;
  if (hasPlatformCapability(auth, "content.read") || hasPlatformCapability(auth, "content.manage")) {
    return { actorId: auth.sub, actorRole: auth.role, tenantScope: null, authority: "content_reader" };
  }
  return null;
}

function refuse(reply: FastifyReply, status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return reply.code(status).send({ error: { code, message, retryable: false, ...extra } });
}

function incidentView(row: typeof learningCorrectionIncidents.$inferSelect) {
  return {
    id: row.id,
    incidentKey: row.incidentKey,
    tenantId: row.tenantId,
    kind: row.kind,
    status: row.status,
    version: row.version,
    affectedRef: row.affectedRef,
    servingWindow: { start: row.servingWindowStart.toISOString(), end: row.servingWindowEnd?.toISOString() ?? null },
    authoritativeRefs: row.authoritativeRefs,
    reason: row.reason,
    openedBy: row.openedBy,
    openedByRole: row.openedByRole,
    closedBy: row.closedBy,
    closedAt: row.closedAt?.toISOString() ?? null,
    closureReason: row.closureReason,
    adultExplanation: row.adultExplanation,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    source: { service: "learning-svc", contract: "product-success/f1@1" },
  };
}

export interface CorrectionRouteDeps extends JobDeps {}

export function registerCorrectionRoutes(app: FastifyInstance, db: any, deps: CorrectionRouteDeps = {}) {
  /** Load + scope check; sends the refusal itself. */
  async function loadScoped(request: FastifyRequest, reply: FastifyReply, id: string, allowReadOnly = false) {
    const operator = allowReadOnly ? resolveCorrectionReader(request) : resolveCorrectionOperator(request);
    if (!operator) {
      await emitLessonAudit({ db, request, eventType: "CORRECTION_EXECUTION_REFUSED", tenantId: "", learnerId: "", details: { incidentId: id } });
      refuse(reply, 403, "forbidden", "correction incidents require content authority");
      return null;
    }
    if (!UUID_RE.test(id)) {
      refuse(reply, 404, "incident_not_found", "incident not found");
      return null;
    }
    const incident = await getIncident(db, id);
    if (!incident) {
      refuse(reply, 404, "incident_not_found", "incident not found");
      return null;
    }
    if (operator.tenantScope && incident.tenantId !== operator.tenantScope) {
      // Tenant admins never learn whether another tenant's incident exists.
      await emitLessonAudit({ db, request, eventType: "CORRECTION_EXECUTION_REFUSED", tenantId: operator.tenantScope, learnerId: "", details: { incidentId: id, reason: "tenant_scope" } });
      refuse(reply, 404, "incident_not_found", "incident not found");
      return null;
    }
    return { operator, incident };
  }

  function expectedVersion(body: Record<string, unknown>, reply: FastifyReply): number | null {
    const v = body.expectedVersion;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1) {
      refuse(reply, 400, "invalid-request", "expectedVersion (integer ≥ 1) is required for every incident mutation");
      return null;
    }
    return v;
  }

  function conflict(reply: FastifyReply, err: unknown) {
    if (err instanceof CorrectionConflict) {
      return reply.code(err.httpStatus).send({ error: { code: err.code, message: err.message, retryable: false } });
    }
    throw err;
  }

  app.post("/api/learning/corrections/incidents", async (request, reply) => {
    const operator = resolveCorrectionOperator(request);
    if (!operator) {
      await emitLessonAudit({ db, request, eventType: "CORRECTION_EXECUTION_REFUSED", tenantId: "", learnerId: "", details: { route: "open" } });
      return refuse(reply, 403, "forbidden", "correction incidents require content authority");
    }
    const body = (request.body ?? {}) as Record<string, unknown>;
    const incidentKey = String(body.incidentKey ?? "");
    const kind = String(body.kind ?? "") as LearningCorrectionIncidentKind;
    const problems: string[] = [];
    if (!INCIDENT_KEY_RE.test(incidentKey)) problems.push("incidentKey (4-128 chars, [A-Za-z0-9._:-])");
    if (!(LEARNING_CORRECTION_INCIDENT_KINDS as readonly string[]).includes(kind)) problems.push(`kind (one of ${LEARNING_CORRECTION_INCIDENT_KINDS.join(", ")})`);
    const refProblem = kind && (LEARNING_CORRECTION_INCIDENT_KINDS as readonly string[]).includes(kind) ? validateAffectedRef(kind, body.affectedRef) : null;
    if (refProblem) problems.push(refProblem);
    const start = typeof body.servingWindowStart === "string" ? new Date(body.servingWindowStart) : null;
    const end = typeof body.servingWindowEnd === "string" ? new Date(body.servingWindowEnd) : null;
    if (!start || Number.isNaN(start.getTime())) problems.push("servingWindowStart (ISO date)");
    if (end && Number.isNaN(end.getTime())) problems.push("servingWindowEnd (ISO date)");
    if (start && end && end < start) problems.push("servingWindowEnd must not precede servingWindowStart");
    if (typeof body.reason !== "string" || !body.reason.trim()) problems.push("reason");
    const tenantId = typeof body.tenantId === "string" && body.tenantId ? body.tenantId : null;
    if (tenantId && !UUID_RE.test(tenantId)) problems.push("tenantId (uuid)");
    if (operator.tenantScope && tenantId !== operator.tenantScope) problems.push("tenantId must equal the operator's tenant");
    if (problems.length) return refuse(reply, 400, "invalid-request", `missing or invalid: ${problems.join("; ")}`, { fields: problems });

    const existing = await findIncidentByKey(db, incidentKey);
    if (existing) {
      if (operator.tenantScope && existing.tenantId !== operator.tenantScope) return refuse(reply, 404, "incident_not_found", "incident not found");
      return reply.code(200).send({ replayed: true, incident: incidentView(existing) });
    }
    const [row] = await db
      .insert(learningCorrectionIncidents)
      .values({
        incidentKey,
        tenantId,
        kind,
        status: "identified",
        affectedRef: body.affectedRef as Record<string, unknown>,
        servingWindowStart: start,
        servingWindowEnd: end,
        authoritativeRefs: (body.authoritativeRefs as Record<string, unknown>) ?? {},
        reason: String(body.reason).trim(),
        openedBy: operator.actorId,
        openedByRole: operator.actorRole,
        adultExplanation: typeof body.adultExplanation === "string" ? body.adultExplanation : null,
      })
      .onConflictDoNothing()
      .returning();
    const incident = row ?? (await findIncidentByKey(db, incidentKey));
    await emitLessonAudit({ db, request, eventType: "CORRECTION_INCIDENT_OPENED", tenantId: tenantId ?? "", learnerId: "", details: { incidentId: incident.id, incidentKey, kind, affectedRef: body.affectedRef } });
    return reply.code(row ? 201 : 200).send({ replayed: !row, incident: incidentView(incident) });
  });

  app.get("/api/learning/corrections/incidents", async (request, reply) => {
    const operator = resolveCorrectionReader(request);
    if (!operator) return refuse(reply, 403, "forbidden", "correction incidents require content authority");
    const rows = await db
      .select()
      .from(learningCorrectionIncidents)
      .where(operator.tenantScope ? eq(learningCorrectionIncidents.tenantId, operator.tenantScope) : sql`true`)
      .orderBy(desc(learningCorrectionIncidents.createdAt))
      .limit(100);
    return { incidents: rows.map(incidentView), asOf: new Date().toISOString() };
  });

  app.get<{ Params: { id: string } }>("/api/learning/corrections/incidents/:id", async (request, reply) => {
    const scoped = await loadScoped(request, reply, request.params.id, true);
    if (!scoped) return;
    const report = await latestImpactReport(db, scoped.incident.id);
    const jobs =
      scoped.operator.authority === "content_reader"
        ? []
        : await db.select().from(learningCorrectionJobs).where(eq(learningCorrectionJobs.incidentId, scoped.incident.id)).orderBy(desc(learningCorrectionJobs.createdAt));
    const [adj] = await db
      .select({ total: sql<number>`count(*)::int`, delivered: sql<number>`count(${evidenceAdjudications.deliveredAt})::int` })
      .from(evidenceAdjudications)
      .where(eq(evidenceAdjudications.incidentId, scoped.incident.id));
    return {
      incident: incidentView(scoped.incident),
      impact: report
        ? { reportId: report.id, runNo: report.runNo, coverage: report.coverage, counts: report.counts, scope: report.scope, asOf: report.asOf.toISOString() }
        : null,
      adjudications: { total: Number(adj?.total ?? 0), delivered: Number(adj?.delivered ?? 0) },
      jobs: jobs.map(jobView),
    };
  });

  app.post<{ Params: { id: string } }>("/api/learning/corrections/incidents/:id/impact-preview", async (request, reply) => {
    const scoped = await loadScoped(request, reply, request.params.id);
    if (!scoped) return;
    const body = (request.body ?? {}) as Record<string, unknown>;
    const version = expectedVersion(body, reply);
    if (version === null) return;
    if (scoped.incident.status === "closed" || scoped.incident.status === "cancelled") return refuse(reply, 409, "INCIDENT_CLOSED", "incident is terminal");
    const scanCap = typeof body.scanCap === "number" && body.scanCap > 0 ? Math.min(body.scanCap, 50_000) : undefined;
    try {
      const result = await runImpactScan(db, scoped.incident, { scanCap });
      const to = scoped.incident.status === "identified" || scoped.incident.status === "impact_previewed" ? "impact_previewed" : scoped.incident.status;
      const updated = await transitionIncident(db, { id: scoped.incident.id, expectedVersion: version, to: to as never });
      await emitLessonAudit({ db, request, eventType: "CORRECTION_IMPACT_PREVIEWED", tenantId: scoped.incident.tenantId ?? "", learnerId: "", details: { incidentId: scoped.incident.id, reportId: result.reportId, runNo: result.runNo, coverage: result.coverage, counts: result.counts } });
      return { dryRun: true, incident: incidentView(updated), impact: result };
    } catch (err) {
      return conflict(reply, err);
    }
  });

  app.get<{ Params: { id: string }; Querystring: { classification?: string; limit?: string; offset?: string } }>(
    "/api/learning/corrections/incidents/:id/impact-records",
    async (request, reply) => {
      const scoped = await loadScoped(request, reply, request.params.id);
      if (!scoped) return;
      const report = await latestImpactReport(db, scoped.incident.id);
      if (!report) return { records: [], total: 0, coverage: null };
      const limit = Math.min(500, Math.max(1, Number(request.query.limit ?? 100)));
      const offset = Math.max(0, Number(request.query.offset ?? 0));
      const where = and(
        eq(learningCorrectionImpactRecords.reportId, report.id),
        ...(request.query.classification ? [eq(learningCorrectionImpactRecords.classification, request.query.classification)] : []),
      );
      const rows = await db.select().from(learningCorrectionImpactRecords).where(where).orderBy(learningCorrectionImpactRecords.recordKind, learningCorrectionImpactRecords.recordId).limit(limit).offset(offset);
      const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(learningCorrectionImpactRecords).where(where);
      return { reportId: report.id, coverage: report.coverage, total: Number(total ?? 0), records: rows };
    },
  );

  app.post<{ Params: { id: string } }>("/api/learning/corrections/incidents/:id/quarantine", async (request, reply) => {
    const scoped = await loadScoped(request, reply, request.params.id);
    if (!scoped) return;
    const body = (request.body ?? {}) as Record<string, unknown>;
    const version = expectedVersion(body, reply);
    if (version === null) return;
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : scoped.incident.reason;
    try {
      const updated = await transitionIncident(db, { id: scoped.incident.id, expectedVersion: version, to: "quarantined" });
      const created = await applyQuarantine(db, updated, {
        createdBy: scoped.operator.actorId,
        reason,
        replacementRef: (body.replacementRef as Record<string, unknown> | undefined) ?? null,
        savedWorkPolicy: typeof body.savedWorkPolicy === "string" ? body.savedWorkPolicy : undefined,
      });
      await emitLessonAudit({ db, request, eventType: "CORRECTION_QUARANTINE_APPLIED", tenantId: updated.tenantId ?? "", learnerId: "", details: { incidentId: updated.id, scopes: created.map((q) => ({ kind: q.scopeKind, value: q.scopeValue })) } });
      return { incident: incidentView(updated), quarantines: created.map((q) => ({ id: q.id, scopeKind: q.scopeKind, scopeValue: q.scopeValue, status: q.status, savedWorkPolicy: q.savedWorkPolicy, replacementRef: q.replacementRef })) };
    } catch (err) {
      return conflict(reply, err);
    }
  });

  app.post<{ Params: { id: string } }>("/api/learning/corrections/incidents/:id/adjudications", async (request, reply) => {
    const scoped = await loadScoped(request, reply, request.params.id);
    if (!scoped) return;
    const body = (request.body ?? {}) as Record<string, unknown>;
    const version = expectedVersion(body, reply);
    if (version === null) return;
    const items = Array.isArray(body.adjudications) ? (body.adjudications as Array<Record<string, unknown>>) : [];
    if (items.length === 0 || items.length > 1000) return refuse(reply, 400, "invalid-request", "adjudications[] (1-1000) required");
    const refs = (scoped.incident.authoritativeRefs ?? {}) as Record<string, unknown>;
    if (Object.keys(refs).length === 0 && !(body.authoritativeRefs && typeof body.authoritativeRefs === "object")) {
      return refuse(reply, 409, "AUTHORITATIVE_REFS_REQUIRED", "record the authoritative correction references before adjudicating evidence");
    }
    const inputs: AdjudicationInput[] = [];
    for (const [i, a] of items.entries()) {
      const learnerId = String(a.learnerId ?? "");
      const evidenceKind = String(a.evidenceKind ?? "");
      const evidenceRef = String(a.evidenceRef ?? "");
      const adjudication = String(a.adjudication ?? "");
      const reason = typeof a.reason === "string" ? a.reason.trim() : "";
      if (!UUID_RE.test(learnerId)) return refuse(reply, 400, "invalid-request", `adjudications[${i}].learnerId`);
      if (!["mastery_observation", "intake_batch", "lesson_session_item"].includes(evidenceKind)) return refuse(reply, 400, "invalid-request", `adjudications[${i}].evidenceKind`);
      if (!evidenceRef) return refuse(reply, 400, "invalid-request", `adjudications[${i}].evidenceRef`);
      if (!["retract", "correct", "annotate", "uphold"].includes(adjudication)) return refuse(reply, 400, "invalid-request", `adjudications[${i}].adjudication`);
      if (!reason) return refuse(reply, 400, "invalid-request", `adjudications[${i}].reason`);
      if (scoped.operator.tenantScope && typeof a.tenantId === "string" && a.tenantId !== scoped.operator.tenantScope) return refuse(reply, 403, "forbidden", "cross-tenant adjudication");
      const corrected = a.corrected && typeof a.corrected === "object" ? (a.corrected as { correct?: boolean | null }) : null;
      inputs.push({
        learnerId,
        tenantId: typeof a.tenantId === "string" ? a.tenantId : scoped.incident.tenantId,
        evidenceKind: evidenceKind as AdjudicationInput["evidenceKind"],
        evidenceRef,
        adjudication: adjudication as AdjudicationInput["adjudication"],
        original: (a.original as Record<string, unknown>) ?? {},
        corrected: adjudication === "correct" ? { correct: typeof corrected?.correct === "boolean" ? corrected.correct : null } : null,
        reason,
      });
    }
    try {
      const patch = body.authoritativeRefs && typeof body.authoritativeRefs === "object" ? { authoritativeRefs: { ...refs, ...(body.authoritativeRefs as Record<string, unknown>) } } : {};
      const updated = await transitionIncident(db, { id: scoped.incident.id, expectedVersion: version, to: "correcting", patch });
      const result = await recordAdjudications(db, updated, { actorId: scoped.operator.actorId, actorRole: scoped.operator.actorRole, authority: scoped.operator.authority }, inputs);
      await emitLessonAudit({ db, request, eventType: "CORRECTION_ADJUDICATIONS_RECORDED", tenantId: updated.tenantId ?? "", learnerId: "", details: { incidentId: updated.id, ...result } });
      return { incident: incidentView(updated), ...result };
    } catch (err) {
      return conflict(reply, err);
    }
  });

  for (const kind of ["recompute", "reconcile"] as const) {
    app.post<{ Params: { id: string } }>(`/api/learning/corrections/incidents/:id/${kind}`, async (request, reply) => {
      const scoped = await loadScoped(request, reply, request.params.id);
      if (!scoped) return;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const version = expectedVersion(body, reply);
      if (version === null) return;
      try {
        if (kind === "recompute") {
          const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(evidenceAdjudications).where(eq(evidenceAdjudications.incidentId, scoped.incident.id));
          if (Number(n ?? 0) === 0) throw new CorrectionConflict("REVIEW_PENDING", "no adjudications recorded; nothing to recompute");
        } else {
          const [{ n }] = await db
            .select({ n: sql<number>`count(*)::int` })
            .from(learningCorrectionJobs)
            .where(and(eq(learningCorrectionJobs.incidentId, scoped.incident.id), eq(learningCorrectionJobs.kind, "recompute"), eq(learningCorrectionJobs.status, "completed")));
          if (Number(n ?? 0) === 0) throw new CorrectionConflict("JOBS_INCOMPLETE", "recompute must complete before reconciliation");
        }
        const updated = await transitionIncident(db, { id: scoped.incident.id, expectedVersion: version, to: kind === "recompute" ? "recomputing" : "reconciling" });
        const job = await createCorrectionJob(db, { incidentId: updated.id, kind, requestedBy: scoped.operator.actorId, batchSize: typeof body.batchSize === "number" ? Math.max(1, Math.min(500, body.batchSize)) : undefined });
        await emitLessonAudit({ db, request, eventType: "CORRECTION_JOB_REQUESTED", tenantId: updated.tenantId ?? "", learnerId: "", details: { incidentId: updated.id, jobId: job.id, kind } });
        const runNow = body.runNow !== false;
        const outcome = runNow ? await runCorrectionJobOnce(db, job.id, deps) : null;
        const fresh = (await getJob(db, job.id)) ?? job;
        return reply.code(202).send({ incident: incidentView(updated), job: jobView(fresh), ...(outcome ? { pass: outcome } : {}) });
      } catch (err) {
        return conflict(reply, err);
      }
    });
  }

  app.post<{ Params: { id: string } }>("/api/learning/corrections/incidents/:id/close", async (request, reply) => {
    const scoped = await loadScoped(request, reply, request.params.id);
    if (!scoped) return;
    const body = (request.body ?? {}) as Record<string, unknown>;
    const version = expectedVersion(body, reply);
    if (version === null) return;
    const closureReason = typeof body.closureReason === "string" ? body.closureReason.trim() : "";
    if (!closureReason) return refuse(reply, 400, "invalid-request", "closureReason required");
    try {
      const jobs = await db.select().from(learningCorrectionJobs).where(eq(learningCorrectionJobs.incidentId, scoped.incident.id));
      const open = jobs.filter((j: { status: string }) => j.status !== "completed");
      if (open.length) throw new CorrectionConflict("JOBS_INCOMPLETE", `${open.length} job(s) not completed: ${open.map((j: { kind: string; status: string }) => `${j.kind}=${j.status}`).join(", ")}`);
      const [{ review }] = await db
        .select({ review: sql<number>`count(*)::int` })
        .from(learningCorrectionReceipts)
        .where(and(eq(learningCorrectionReceipts.incidentId, scoped.incident.id), eq(learningCorrectionReceipts.outcome, "review_required")));
      const acknowledged = body.acknowledgeReviewRequired === true;
      if (Number(review ?? 0) > 0 && !acknowledged) {
        throw new CorrectionConflict("REVIEW_PENDING", `${review} record(s) need human review; set acknowledgeReviewRequired=true to close with them routed`);
      }
      const lifted = body.liftQuarantine === false ? 0 : await liftQuarantines(db, scoped.incident.id, scoped.operator.actorId);
      const updated = await transitionIncident(db, {
        id: scoped.incident.id,
        expectedVersion: version,
        to: "closed",
        patch: { closedBy: scoped.operator.actorId, closedAt: new Date(), closureReason },
      });
      if (lifted) await emitLessonAudit({ db, request, eventType: "CORRECTION_QUARANTINE_LIFTED", tenantId: updated.tenantId ?? "", learnerId: "", details: { incidentId: updated.id, lifted } });
      await emitLessonAudit({ db, request, eventType: "CORRECTION_INCIDENT_CLOSED", tenantId: updated.tenantId ?? "", learnerId: "", details: { incidentId: updated.id, closureReason, reviewRequired: Number(review ?? 0), acknowledged } });
      return { incident: incidentView(updated), quarantinesLifted: lifted, reviewRequired: Number(review ?? 0) };
    } catch (err) {
      return conflict(reply, err);
    }
  });

  app.post<{ Params: { id: string } }>("/api/learning/corrections/incidents/:id/cancel", async (request, reply) => {
    const scoped = await loadScoped(request, reply, request.params.id);
    if (!scoped) return;
    const body = (request.body ?? {}) as Record<string, unknown>;
    const version = expectedVersion(body, reply);
    if (version === null) return;
    try {
      const lifted = await liftQuarantines(db, scoped.incident.id, scoped.operator.actorId);
      const updated = await transitionIncident(db, { id: scoped.incident.id, expectedVersion: version, to: "cancelled", patch: { closureReason: typeof body.reason === "string" ? body.reason : "cancelled" } });
      await emitLessonAudit({ db, request, eventType: "CORRECTION_INCIDENT_CANCELLED", tenantId: updated.tenantId ?? "", learnerId: "", details: { incidentId: updated.id, lifted } });
      return { incident: incidentView(updated), quarantinesLifted: lifted };
    } catch (err) {
      return conflict(reply, err);
    }
  });

  app.get<{ Params: { id: string }; Querystring: { outcome?: string; limit?: string; offset?: string } }>(
    "/api/learning/corrections/incidents/:id/receipts",
    async (request, reply) => {
      const scoped = await loadScoped(request, reply, request.params.id);
      if (!scoped) return;
      const limit = Math.min(500, Math.max(1, Number(request.query.limit ?? 100)));
      const offset = Math.max(0, Number(request.query.offset ?? 0));
      const where = and(
        eq(learningCorrectionReceipts.incidentId, scoped.incident.id),
        ...(request.query.outcome ? [eq(learningCorrectionReceipts.outcome, request.query.outcome)] : []),
      );
      const rows = await db.select().from(learningCorrectionReceipts).where(where).orderBy(learningCorrectionReceipts.createdAt).limit(limit).offset(offset);
      const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(learningCorrectionReceipts).where(where);
      return { total: Number(total ?? 0), receipts: rows };
    },
  );

  /** Authorized ADULT explanation for ONE learner: never names other learners, never blames the child. */
  app.get<{ Params: { id: string }; Querystring: { learnerId?: string } }>(
    "/api/learning/corrections/incidents/:id/explanation",
    async (request, reply) => {
      const learnerId = String(request.query.learnerId ?? "");
      if (!UUID_RE.test(learnerId) || !UUID_RE.test(request.params.id)) return refuse(reply, 400, "invalid-request", "learnerId and incident id must be uuids");
      const caller = (request as FastifyRequest & { auth?: { role?: string; impersonatedBy?: string; imp?: boolean } }).auth;
      if (!caller?.role || caller.impersonatedBy || caller.imp === true || isPlatformRole(caller.role)) {
        return refuse(reply, 403, "forbidden", "an authorized adult relationship is required");
      }
      const access = await requireLearnerAccess(request, reply, db, learnerId);
      if (!access) return;
      const auth = (request as FastifyRequest & { auth?: { sub?: string; role?: string; tenantId?: string } }).auth;
      if (auth?.role && auth.role !== "service") {
        if (auth.role === "LEARNER") return refuse(reply, 403, "forbidden", "explanations are for authorized adults");
        const decision = await resolveLearnerAccess(db, { actorId: auth.sub ?? "", actorRole: auth.role.toLowerCase(), actorTenantId: auth.tenantId, learnerId });
        if (!decision.allow) return refuse(reply, 403, "forbidden", "no active relationship with this learner");
      }
      const incident = await getIncident(db, request.params.id);
      if (!incident) return refuse(reply, 404, "incident_not_found", "incident not found");
      const receipts = await db
        .select({ recordKind: learningCorrectionReceipts.recordKind, outcome: learningCorrectionReceipts.outcome, detail: learningCorrectionReceipts.detail })
        .from(learningCorrectionReceipts)
        .where(and(eq(learningCorrectionReceipts.incidentId, incident.id), eq(learningCorrectionReceipts.learnerId, learnerId)));
      const [{ adjudicated }] = await db
        .select({ adjudicated: sql<number>`count(*)::int` })
        .from(evidenceAdjudications)
        .where(and(eq(evidenceAdjudications.incidentId, incident.id), eq(evidenceAdjudications.learnerId, learnerId)));
      const affected = Number(adjudicated ?? 0) > 0 || receipts.length > 0;
      const skills = receipts.filter((r: { recordKind: string }) => r.recordKind === "learner_skill_mastery");
      return {
        incidentId: incident.id,
        learnerId,
        affected,
        status: incident.status,
        summary: affected
          ? incident.adultExplanation ??
            "We found and fixed a problem with how one learning activity was scored. Your learner did nothing wrong. Their learning estimate has been recalculated from their real work; any item we could not re-score is marked for a human review."
          : "This learner's work was not affected by this correction.",
        skills: skills.map((s: { outcome: string; detail: Record<string, unknown> }) => ({ outcome: s.outcome, before: s.detail?.before ?? null, after: s.detail?.after ?? null })),
        humanReviewPending: receipts.some((r: { outcome: string }) => r.outcome === "review_required"),
        asOf: new Date().toISOString(),
      };
    },
  );

  app.get<{ Params: { jobId: string } }>("/api/learning/corrections/jobs/:jobId", async (request, reply) => {
    const operator = resolveCorrectionOperator(request);
    if (!operator) return refuse(reply, 403, "forbidden", "correction jobs require content authority");
    if (!UUID_RE.test(request.params.jobId)) return refuse(reply, 404, "job_not_found", "job not found");
    const job = await getJob(db, request.params.jobId);
    if (!job) return refuse(reply, 404, "job_not_found", "job not found");
    const incident = await getIncident(db, job.incidentId);
    if (operator.tenantScope && incident?.tenantId !== operator.tenantScope) return refuse(reply, 404, "job_not_found", "job not found");
    return { job: jobView(job) };
  });

  app.post<{ Params: { jobId: string } }>("/api/learning/corrections/jobs/:jobId/run", async (request, reply) => {
    const operator = resolveCorrectionOperator(request);
    if (!operator) return refuse(reply, 403, "forbidden", "correction jobs require content authority");
    if (!UUID_RE.test(request.params.jobId)) return refuse(reply, 404, "job_not_found", "job not found");
    const job = await getJob(db, request.params.jobId);
    if (!job) return refuse(reply, 404, "job_not_found", "job not found");
    const incident = await getIncident(db, job.incidentId);
    if (operator.tenantScope && incident?.tenantId !== operator.tenantScope) return refuse(reply, 404, "job_not_found", "job not found");
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (body.replayDeadLetter === true && job.status === "dead_letter") {
      await db.update(learningCorrectionJobs).set({ status: "pending", attempts: 0, lastError: null, updatedAt: new Date() }).where(eq(learningCorrectionJobs.id, job.id));
    }
    const pass = await runCorrectionJobOnce(db, job.id, deps);
    const fresh = (await getJob(db, job.id)) ?? job;
    return { pass, job: jobView(fresh) };
  });

  /** Resumed / offline clients: revalidate served content versions before submitting accepted scoring evidence. */
  app.post("/api/learning/content/revalidate", async (request, reply) => {
    const body = (request.body ?? {}) as { contentVersions?: unknown };
    const versions = Array.isArray(body.contentVersions) ? body.contentVersions.filter((v): v is string => typeof v === "string") : null;
    if (!versions || versions.length === 0 || versions.length > 200) return refuse(reply, 400, "invalid-request", "contentVersions[] (1-200) required");
    return revalidateContentVersions(db, versions);
  });
}

function jobView(job: typeof learningCorrectionJobs.$inferSelect) {
  return {
    id: job.id,
    incidentId: job.incidentId,
    kind: job.kind,
    runNo: job.runNo,
    status: job.status,
    batchSize: job.batchSize,
    checkpoint: job.checkpoint,
    totals: job.totals,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
    lastError: job.lastError,
    leaseOwner: job.leaseOwner,
    leaseExpiresAt: job.leaseExpiresAt?.toISOString() ?? null,
    startedAt: job.startedAt?.toISOString() ?? null,
    completedAt: job.completedAt?.toISOString() ?? null,
    updatedAt: job.updatedAt.toISOString(),
  };
}
