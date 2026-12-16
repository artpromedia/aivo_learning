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
 *
 * Persistence: every handler reads/writes rows through the injected
 * ReportsRepository (Postgres in production). Downloads read artifact bytes
 * back from object storage and verify the stored sha256 checksum before
 * streaming them through this authenticated handler (no public URL path;
 * @aws-sdk/s3-request-presigner is not a repo dependency — see
 * lib/report-artifact-store.ts).
 */
import type { FastifyInstance } from "fastify";
import { eq, sql } from "drizzle-orm";
import { learners } from "@aivo/db";
import { catalogForScope, getReport, scopeAllows } from "../registry/index.js";
import { resolveCallerScope } from "../scope.js";
import { prepareRun, executeRun } from "../runners/engine.js";
import { reportLocaleFromAcceptLanguage } from "../runners/pdf.js";
import {
  DAILY_QUOTA,
  quotaDay,
  scheduleId as newScheduleId,
  type ReportSchedule,
} from "../domain.js";
import type { ReportsRepository } from "../repository.js";
import { readReportArtifact, sha256Hex } from "../lib/report-artifact-store.js";
import { FORMAT_META } from "../runners/formats.js";
import { emitReportAudit } from "../audit.js";
import type { ReportFormat } from "../registry/types.js";

export interface ReportRouteDeps {
  /** Persistence for runs/schedules/cache/quota. */
  repo: ReportsRepository;
  /** Drizzle handle for learner-tenant ownership lookup on /api/reports/request. */
  db?: { select: (...args: never[]) => unknown; execute: (statement: ReturnType<typeof sql>) => Promise<unknown> };

}

export function registerReportRoutes(app: FastifyInstance, deps: ReportRouteDeps): void {
  const { repo } = deps;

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
    const usage = await repo.quotaUsage(caller.tenantId ?? null, quotaDay(), DAILY_QUOTA);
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
      repo,
      // F7: the reader's language (Accept-Language, forwarded by the web BFF).
      locale: reportLocaleFromAcceptLanguage(request.headers["accept-language"]),
    };

    const prepared = prepareRun(input);
    if (!prepared.ok) {
      return reply.code(prepared.status).send({ error: prepared.code, errors: prepared.errors });
    }

    // Charge quota only for a request that will actually run.
    const quota = await repo.incrementQuota(caller.tenantId ?? null, quotaDay(), DAILY_QUOTA);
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
    if (!deps.db) return reply.code(503).send({ error: "LEARNER_SCOPE_UNAVAILABLE" });
    if (caller.scope !== "platform") {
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
      repo,
      // F7: the reader's language (Accept-Language, forwarded by the web BFF).
      locale: reportLocaleFromAcceptLanguage(request.headers["accept-language"]),
    };

    const prepared = prepareRun(input);
    if (!prepared.ok) {
      return reply.code(prepared.status).send({ error: prepared.code, errors: prepared.errors });
    }

    // Charge quota only for a request that will actually run.
    const quota = await repo.incrementQuota(caller.tenantId ?? null, quotaDay(), DAILY_QUOTA);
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
        repo,
        locale: reportLocaleFromAcceptLanguage(request.headers["accept-language"]),
      };
      const prepared = prepareRun(input);
      if (!prepared.ok) continue;

      const quota = await repo.incrementQuota(tenantId, quotaDay(), DAILY_QUOTA);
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
    const run = await repo.getRun(request.params.runId);
    if (!run || run.reportId.startsWith("role.")) return reply.code(404).send({ error: "Run not found" });
    if (!canAccessRun(caller, run)) return reply.code(403).send({ error: "Forbidden" });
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
      downloadUrl: run.status === "succeeded" ? `/api/reports/runs/${run.id}/download` : null,
    };
  });

  // ── Download ──────────────────────────────────────────────────────────
  // Bytes are read back from object storage (or the local-fs dev/test
  // fallback), integrity-checked against the sha256 recorded at write time,
  // and streamed through this authenticated handler.
  app.get<{ Params: { runId: string } }>(
    "/api/reports/runs/:runId/download",
    async (request, reply) => {
      const caller = resolveCallerScope(request);
      const run = await repo.getRun(request.params.runId);
      if (!run || run.reportId.startsWith("role.")) return reply.code(404).send({ error: "Run not found" });
      if (!canAccessRun(caller, run)) return reply.code(403).send({ error: "Forbidden" });
      if (run.status !== "succeeded" || !run.artifactRef) {
        return reply.code(409).send({ error: "Run not ready" });
      }
      let buffer: Buffer;
      try {
        buffer = await readReportArtifact(run.artifactRef);
      } catch {
        return reply.code(500).send({ error: "ARTIFACT_UNAVAILABLE" });
      }
      if (!run.artifactChecksum || sha256Hex(buffer) !== run.artifactChecksum) {
        return reply.code(500).send({ error: "ARTIFACT_CHECKSUM_MISMATCH" });
      }
      emitReportAudit({
        action: "report.download",
        actorId: caller.actorId,
        tenantId: caller.tenantId ?? null,
        reportId: run.reportId,
        resourceId: run.id,
        details: { format: run.format },
      });
      reply
        .header("content-type", run.artifactContentType ?? "application/octet-stream")
        .header(
          "content-disposition",
          `attachment; filename="${run.reportId}-${run.id}.${run.artifactExtension ?? "bin"}"`,
        );
      return reply.send(buffer);
    },
  );

  // ── Schedules ─────────────────────────────────────────────────────────
  app.get("/api/reports/schedules", async (request, reply) => {
    const caller = resolveCallerScope(request);
    if (!caller.scope) return reply.code(403).send({ error: "No reporting scope" });
    const all = await repo.listSchedules();
    const schedules = all.filter(
      (s) => caller.actorId && s.createdBy === caller.actorId && s.tenantId === caller.tenantId,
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

    if (!deps.db || !caller.actorId || !caller.tenantId) {
      return reply.code(503).send({ error: "RECIPIENT_AUTHORITY_UNAVAILABLE" });
    }
    if (!Array.isArray(body.recipients) || body.recipients.length > 64 ||
        body.recipients.some(r => typeof r !== "string" || r.length > 254 || !r.trim())) {
      return reply.code(422).send({ error: "INVALID_RECIPIENTS" });
    }
    const recipients = [...new Set(body.recipients.map(r => r.trim().toLowerCase()))];
    // Resolve verified addresses inside the sender's *current workspace*. A role from
    // another membership or a recipient supplied in a request header has no authority.
    const result = await deps.db.execute(sql`
      SELECT DISTINCT lower(u.email) AS email
        FROM users u JOIN users sender ON sender.id = ${caller.actorId}::uuid
        LEFT JOIN tenant_memberships m ON m.user_id = u.id AND m.tenant_id = ${caller.tenantId}::uuid
       WHERE lower(u.email) IN (${sql.join(recipients.map(r => sql`${r}`), sql`, `)})
         AND u.deactivated_at IS NULL AND u.email_verified IS TRUE
         AND lower(CASE WHEN u.tenant_id = ${caller.tenantId}::uuid THEN u.role::text
                        WHEN m.status = 'active' THEN m.role ELSE NULL END) = ${caller.role}
         AND (${caller.scope} <> 'school' OR
           (sender.school_id IS NOT NULL AND sender.school_id = u.school_id))
    `) as { rows?: {email:string}[] } | {email:string}[];
    const verified = new Set((Array.isArray(result) ? result : result.rows ?? []).map(r => r.email));
    if (!recipients.every(r => verified.has(r))) {
      return reply.code(422).send({ error: "UNVERIFIED_RECIPIENTS" });
    }

    const schedule: ReportSchedule = {
      id: newScheduleId(),
      reportId: def.id,
      tenantId: caller.tenantId ?? null,
      params: prepared.params,
      cron: body.cron,
      recipients,
      format: prepared.format,
      createdBy: caller.actorId ?? "unknown",
      createdAt: new Date().toISOString(),
      lastRunAt: null,
    };
    await repo.upsertSchedule(schedule);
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
    const schedule = await repo.getSchedule(request.params.id);
    if (!schedule) return reply.code(404).send({ error: "Schedule not found" });
    if (!caller.scope || !caller.actorId || schedule.createdBy !== caller.actorId ||
        schedule.tenantId !== caller.tenantId) {
      return reply.code(403).send({ error: "Forbidden" });
    }
    await repo.deleteSchedule(schedule.id);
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
  run: { tenantId: string | null; requestedBy: string; reportId: string },
): boolean {
  if (!caller.scope || !caller.actorId || run.reportId.startsWith("role.")) return false;
  const def = getReport(run.reportId);
  if (!def || !scopeAllows(caller.scope, def.scopes)) return false;
  if (caller.scope === "platform") return true;
  return !!run.tenantId && caller.allowedTenantIds.includes(run.tenantId);
}
