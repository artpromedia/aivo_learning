/**
 * Reports API (Sprint 10).
 *   GET    /api/reports                       catalog (scope-filtered)
 *   GET    /api/reports/:id/schema            params + columns
 *   POST   /api/reports/:id/run               { params, format } → { runId }
 *   GET    /api/reports/runs/:runId           status + result metadata
 *   GET    /api/reports/runs/:runId/download  streams the file
 *   GET    /api/reports/schedules             list schedules (scoped)
 *   POST   /api/reports/schedules             create schedule
 *   DELETE /api/reports/schedules/:id         delete schedule
 *
 * Reads are scope-filtered; runs enforce scope + tenant-access + per-tenant
 * daily quota (429 on exceedance) and are audited.
 */
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { catalogForScope, getReport, scopeAllows } from "../registry/index.js";
import { resolveCallerScope } from "../scope.js";
import { prepareRun, executeRun } from "../runners/engine.js";
import {
  getStore,
  incrementQuota,
  quotaUsage,
  scheduleId as newScheduleId,
  type ReportSchedule,
} from "../store.js";
import { FORMAT_META } from "../runners/formats.js";
import { emitReportAudit } from "../audit.js";
import { getArtifactStore } from "../artifact-store.js";
import type { ReportFormat } from "../registry/types.js";

function isVerifiedRecipient(email: string, allowedDomainsKnown: Set<string>): boolean {
  // Schedules may only target verified recipients within scope. We model
  // verification as membership in the known-recipient set (in production this
  // queries identity-svc for verified emails of users within scope).
  return allowedDomainsKnown.has(email.toLowerCase());
}

export interface ReportRouteDeps {
  /** Drizzle handle for learner-tenant ownership lookup on /api/reports/request. */
  db?: { select: (...args: never[]) => unknown };
}

export function registerReportRoutes(app: FastifyInstance, deps: ReportRouteDeps = {}): void {
  const store = getStore();

  // ── Catalog ───────────────────────────────────────────────────────────
  app.get("/api/reports", async (request, reply) => {
    const caller = resolveCallerScope(request);
    if (!caller.scope) return reply.code(403).send({ error: "No reporting scope" });
    const reports = catalogForScope(caller.scope).map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      category: r.category,
      scopes: r.scopes,
      defaultFormat: r.defaultFormat,
      owner: r.owner,
      lastReviewed: r.lastReviewed,
    }));
    const usage = quotaUsage(store, caller.tenantId ?? null);
    return { reports, quota: usage, scope: caller.scope };
  });

  // ── Schema ────────────────────────────────────────────────────────────
  app.get<{ Params: { id: string } }>("/api/reports/:id/schema", async (request, reply) => {
    const caller = resolveCallerScope(request);
    const def = getReport(request.params.id);
    if (!def) return reply.code(404).send({ error: "Report not found" });
    if (!caller.scope || !scopeAllows(caller.scope, def.scopes)) {
      // Hidden from catalog → 404 to avoid leaking existence to lower scopes.
      return reply.code(404).send({ error: "Report not found" });
    }
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      params: def.params,
      columns: def.columns,
      defaultFormat: def.defaultFormat,
      formats: Object.keys(FORMAT_META),
      allowedTenantIds: caller.allowedTenantIds,
    };
  });

  // ── Run ───────────────────────────────────────────────────────────────
  app.post<{
    Params: { id: string };
    Body: { params?: Record<string, unknown>; format?: ReportFormat };
  }>("/api/reports/:id/run", async (request, reply) => {
    const caller = resolveCallerScope(request);
    if (!caller.scope) return reply.code(403).send({ error: "No reporting scope" });
    const def = getReport(request.params.id);
    if (!def) return reply.code(404).send({ error: "Report not found" });

    const body = request.body ?? {};
    const input = {
      def,
      rawParams: body.params ?? {},
      format: body.format,
      tenantId: caller.tenantId ?? null,
      allowedTenantIds: caller.allowedTenantIds,
      callerScope: caller.scope,
      requestedBy: caller.actorId ?? "unknown",
    };

    const prepared = prepareRun(input);
    if (!prepared.ok) {
      return reply.code(prepared.status).send({ error: prepared.code, errors: prepared.errors });
    }

    // Charge quota only for a request that will actually run.
    const quota = incrementQuota(store, caller.tenantId ?? null);
    if (!quota.ok) {
      return reply
        .code(429)
        .send({ error: "QUOTA_EXCEEDED", limit: quota.limit, used: quota.count });
    }

    const run = await executeRun(input, prepared);

    emitReportAudit({
      action: "report.run",
      actorId: caller.actorId,
      tenantId: caller.tenantId ?? null,
      reportId: def.id,
      resourceId: run.id,
      details: { params: prepared.params, format: prepared.format, cached: run.cached },
    });

    if (run.status === "failed") {
      return reply.code(500).send({ runId: run.id, status: run.status, error: run.error });
    }
    return reply.code(202).send({ runId: run.id, status: run.status, cached: run.cached });
  });

  // ── Request a report for a learner by type ──────────────────────────────
  // Web `requestReport(learnerId, type)`. `type` selects the report definition
  // (by id); `learnerId` is forwarded as a resolver param (the engine keeps
  // only params the definition declares, so it is a no-op for reports that do
  // not consume it). Mirrors POST /:id/run: validate + authorize + charge quota
  // + execute + audit, then report the recorded run.
  app.post<{
    Body: { learnerId?: string; type?: string };
  }>("/api/reports/request", async (request, reply) => {
    const caller = resolveCallerScope(request);
    if (!caller.scope) return reply.code(403).send({ error: "No reporting scope" });

    const body = request.body ?? {};
    if (!body.learnerId || !body.type) {
      return reply.code(400).send({ error: "learnerId and type are required" });
    }
    const def = getReport(body.type);
    if (!def) return reply.code(404).send({ error: "Report not found" });

    // Cross-scope guard: the learner the report targets must belong to a
    // tenant in caller.allowedTenantIds (platform admins span everything).
    // Without this a district admin could request a learner-scoped report
    // for a learner in another district by passing the id in the body.
    if (deps.db && caller.scope !== "platform") {
      const [learner] = (await (deps.db as any)
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, body.learnerId))) as Array<{ tenantId: string }>;
      if (!learner) {
        return reply.code(404).send({ error: "Learner not found" });
      }
      if (!caller.allowedTenantIds.includes(learner.tenantId)) {
        return reply.code(403).send({ error: "Learner outside caller scope" });
      }
    }

    const input = {
      def,
      rawParams: { learnerId: body.learnerId } as Record<string, unknown>,
      tenantId: caller.tenantId ?? null,
      allowedTenantIds: caller.allowedTenantIds,
      callerScope: caller.scope,
      requestedBy: caller.actorId ?? "unknown",
    };

    const prepared = prepareRun(input);
    if (!prepared.ok) {
      return reply.code(prepared.status).send({ error: prepared.code, errors: prepared.errors });
    }

    // Charge quota only for a request that will actually run.
    const quota = incrementQuota(store, caller.tenantId ?? null);
    if (!quota.ok) {
      return reply
        .code(429)
        .send({ error: "QUOTA_EXCEEDED", limit: quota.limit, used: quota.count });
    }

    const run = await executeRun(input, prepared);

    emitReportAudit({
      action: "report.run",
      actorId: caller.actorId,
      tenantId: caller.tenantId ?? null,
      reportId: def.id,
      resourceId: run.id,
      details: { learnerId: body.learnerId, type: body.type, format: prepared.format },
    });

    if (run.status === "failed") {
      return reply.code(500).send({ requested: false, runId: run.id, error: run.error });
    }
    return reply.code(202).send({ requested: true, runId: run.id });
  });

  // ── Batch run across a tenant's report definitions ──────────────────────
  // Web `runReports(tenantId)`. Triggers a run of every report the caller's
  // scope may execute, scoped to the requested tenant. Mirrors the per-report
  // run logic; reports that fail validation/authorization or hit quota are
  // skipped so a single bad definition does not abort the batch.
  app.post<{
    Body: { tenantId?: string };
  }>("/api/reports/run-all", async (request, reply) => {
    const caller = resolveCallerScope(request);
    if (!caller.scope) return reply.code(403).send({ error: "No reporting scope" });

    const body = request.body ?? {};
    const tenantId = body.tenantId ?? caller.tenantId ?? null;
    // A caller may only batch-run for a tenant within their allow-list
    // (platform admins span every tenant and pass this check implicitly).
    if (tenantId && caller.scope !== "platform" && !caller.allowedTenantIds.includes(tenantId)) {
      return reply.code(403).send({ error: "TENANT_FORBIDDEN" });
    }

    const defs = catalogForScope(caller.scope);
    let count = 0;
    for (const def of defs) {
      const input = {
        def,
        rawParams: {} as Record<string, unknown>,
        tenantId,
        allowedTenantIds: caller.allowedTenantIds,
        callerScope: caller.scope,
        requestedBy: caller.actorId ?? "unknown",
      };
      const prepared = prepareRun(input);
      if (!prepared.ok) continue;

      const quota = incrementQuota(store, tenantId);
      if (!quota.ok) break; // tenant daily quota exhausted — stop the batch.

      const run = await executeRun(input, prepared);
      emitReportAudit({
        action: "report.run",
        actorId: caller.actorId,
        tenantId,
        reportId: def.id,
        resourceId: run.id,
        details: { batch: true, format: prepared.format },
      });
      count += 1;
    }

    return reply.code(202).send({ started: true, count });
  });

  // ── Run status ──────────────────────────────────────────────────────────
  app.get<{ Params: { runId: string } }>("/api/reports/runs/:runId", async (request, reply) => {
    const caller = resolveCallerScope(request);
    const run = store.runs.get(request.params.runId);
    if (!run) return reply.code(404).send({ error: "Run not found" });
    if (!canAccessRun(caller, run)) return reply.code(403).send({ error: "Forbidden" });
    // downloadUrl keeps pointing at the local authorizing route (contract
    // unchanged for clients); that route now answers with a short-lived
    // presigned object-storage URL. Null when the artifact is unavailable
    // (e.g. a legacy run whose bytes predate object storage).
    const downloadable =
      run.status === "succeeded" &&
      run.artifact !== undefined &&
      !run.artifact.unavailableReason &&
      Boolean(run.artifact.objectKey || run.resultBuffer);
    return {
      runId: run.id,
      reportId: run.reportId,
      status: run.status,
      format: run.format,
      rowCount: run.rowCount,
      cached: run.cached,
      error: run.error,
      lineage: run.lineage,
      createdAt: run.createdAt,
      completedAt: run.completedAt,
      downloadUrl: downloadable ? `/api/reports/runs/${run.id}/download` : null,
    };
  });

  // ── Download ──────────────────────────────────────────────────────────
  // Authorization (scope/tenant checks above) and audit stay on this route;
  // the artifact itself is served by object storage via a short-lived
  // presigned URL returned as a 302 (browsers and fetch() follow it, so
  // clients doing a plain GET of downloadUrl still receive the bytes). The
  // JSON body carries {url, expiresAt} for API clients that inspect it.
  app.get<{ Params: { runId: string } }>(
    "/api/reports/runs/:runId/download",
    async (request, reply) => {
      const caller = resolveCallerScope(request);
      const run = store.runs.get(request.params.runId);
      if (!run) return reply.code(404).send({ error: "Run not found" });
      if (!canAccessRun(caller, run)) return reply.code(403).send({ error: "Forbidden" });
      if (run.status !== "succeeded" || !run.artifact) {
        return reply.code(409).send({ error: "Run not ready" });
      }
      const artifact = run.artifact;
      const artifactStore = getArtifactStore();
      const filename = `${run.reportId}-${run.id}.${artifact.extension}`;

      if (artifact.objectKey && artifactStore && !artifact.unavailableReason) {
        emitReportAudit({
          action: "report.download",
          actorId: caller.actorId,
          tenantId: caller.tenantId ?? null,
          reportId: run.reportId,
          resourceId: run.id,
          details: { format: run.format, delivery: "presigned_url", objectKey: artifact.objectKey },
        });
        const { url, expiresAt } = await artifactStore.presignDownload(artifact.objectKey, {
          filename,
        });
        return reply
          .code(302)
          .header("location", url)
          .header("cache-control", "no-store")
          .send({ url, expiresAt });
      }

      if (run.resultBuffer) {
        // Dev-only in-memory fallback (no artifact store configured outside
        // production/staging — see the boot guard in server.ts).
        emitReportAudit({
          action: "report.download",
          actorId: caller.actorId,
          tenantId: caller.tenantId ?? null,
          reportId: run.reportId,
          resourceId: run.id,
          details: { format: run.format, delivery: "inline" },
        });
        reply
          .header("content-type", artifact.contentType)
          .header("content-disposition", `attachment; filename="${filename}"`);
        return reply.send(run.resultBuffer);
      }

      // Honest 410: the run succeeded once, but its bytes cannot be served
      // (legacy pre-object-storage run, or a dev in-memory artifact lost to a
      // restart). Never fabricate a body.
      return reply.code(410).send({
        error: "ARTIFACT_UNAVAILABLE",
        detail:
          artifact.unavailableReason ??
          (artifact.objectKey
            ? "Run artifact lives in object storage but no artifact store is configured on this instance."
            : "Run artifact bytes are no longer available on this instance; re-run the report."),
      });
    },
  );

  // ── Schedules ─────────────────────────────────────────────────────────
  app.get("/api/reports/schedules", async (request, reply) => {
    const caller = resolveCallerScope(request);
    if (!caller.scope) return reply.code(403).send({ error: "No reporting scope" });
    const schedules = [...store.schedules.values()].filter(
      (s) => caller.scope === "platform" || s.tenantId === caller.tenantId,
    );
    return { schedules };
  });

  app.post<{
    Body: {
      reportId?: string;
      params?: Record<string, unknown>;
      cron?: string;
      recipients?: string[];
      format?: ReportFormat;
    };
  }>("/api/reports/schedules", async (request, reply) => {
    const caller = resolveCallerScope(request);
    if (!caller.scope) return reply.code(403).send({ error: "No reporting scope" });
    const body = request.body ?? {};
    if (!body.reportId || !body.cron || !body.recipients?.length) {
      return reply.code(400).send({ error: "reportId, cron, recipients are required" });
    }
    const def = getReport(body.reportId);
    if (!def) return reply.code(404).send({ error: "Report not found" });

    // Scope + tenant-access validation reuses the run preparation logic.
    const prepared = prepareRun({
      def,
      rawParams: body.params ?? {},
      format: body.format,
      tenantId: caller.tenantId ?? null,
      allowedTenantIds: caller.allowedTenantIds,
      callerScope: caller.scope,
      requestedBy: caller.actorId ?? "unknown",
    });
    if (!prepared.ok) {
      return reply.code(prepared.status).send({ error: prepared.code, errors: prepared.errors });
    }

    // Recipients must be verified within scope.
    const verified = new Set(
      (request.headers["x-verified-recipients"]
        ? String(request.headers["x-verified-recipients"]).split(",")
        : caller.allowedTenantIds.flatMap((t) => [`admin@${t}.example`])
      ).map((e) => e.trim().toLowerCase()),
    );
    const invalid = body.recipients.filter((r) => !isVerifiedRecipient(r, verified));
    if (invalid.length) {
      return reply.code(400).send({ error: "UNVERIFIED_RECIPIENTS", recipients: invalid });
    }

    const schedule: ReportSchedule = {
      id: newScheduleId(),
      reportId: def.id,
      tenantId: caller.tenantId ?? null,
      params: prepared.params,
      cron: body.cron,
      recipients: body.recipients,
      format: prepared.format,
      createdBy: caller.actorId ?? "unknown",
      createdAt: new Date().toISOString(),
      lastRunAt: null,
    };
    store.schedules.set(schedule.id, schedule);
    emitReportAudit({
      action: "report.schedule.created",
      actorId: caller.actorId,
      tenantId: caller.tenantId ?? null,
      reportId: def.id,
      resourceId: schedule.id,
      details: { cron: body.cron, recipients: body.recipients.length, format: prepared.format },
    });
    return reply.code(201).send({ schedule });
  });

  app.delete<{ Params: { id: string } }>("/api/reports/schedules/:id", async (request, reply) => {
    const caller = resolveCallerScope(request);
    const schedule = store.schedules.get(request.params.id);
    if (!schedule) return reply.code(404).send({ error: "Schedule not found" });
    if (caller.scope !== "platform" && schedule.tenantId !== caller.tenantId) {
      return reply.code(403).send({ error: "Forbidden" });
    }
    store.schedules.delete(schedule.id);
    emitReportAudit({
      action: "report.schedule.deleted",
      actorId: caller.actorId,
      tenantId: caller.tenantId ?? null,
      reportId: schedule.reportId,
      resourceId: schedule.id,
    });
    return { deleted: true };
  });
}

function canAccessRun(
  caller: ReturnType<typeof resolveCallerScope>,
  run: { tenantId: string | null; requestedBy: string },
): boolean {
  if (caller.scope === "platform") return true;
  if (run.tenantId && caller.allowedTenantIds.includes(run.tenantId)) return true;
  return run.requestedBy === caller.actorId;
}
