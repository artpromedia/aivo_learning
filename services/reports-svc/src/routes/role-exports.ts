/**
 * Role-report PDF export (round 2 / D2).
 *
 *   POST /api/reports/role-exports                       create (Idempotency-Key)   202
 *   GET  /api/reports/role-exports/:jobId                job status + receipt ref   200
 *   POST /api/reports/role-exports/:jobId/download-link  short-lived signed link    200
 *   GET  /api/reports/role-exports/download?job=&token=  token-authorized bytes     200
 *
 * Decision (backend-decisions-2026-11-02.md, "Role-report PDF export"):
 * render in reports-svc, track the job with an export-job record and a
 * receipt. The job record IS a report_runs row (reportId `role.*`), so
 * reports-svc keeps one run mechanism; migration 0376 adds the export-job
 * columns.
 *
 * Who and what:
 *   - teacher_class (TEACHER) and therapist_caseload (THERAPIST): the
 *     caller's own roster / caseload. learner_reports (PARENT, CAREGIVER,
 *     TEACHER, THERAPIST): one learner, admitted up front by the canonical
 *     learner read policy (@aivo/db REPORTS_READ) — so a caregiver exports
 *     exactly when the parent's grant carries reports.
 *   - Every figure comes from the family-svc read the screen shows, fetched
 *     with the caller's own session (role-exports/family-source.ts). The KPI
 *     block of a class report is the `GET /api/family/teacher/report-kpis`
 *     answer, line for line; the PDF cannot carry a different number.
 *
 * Lifecycle: the create commits the job (`queued`) with its receipt and the
 * idempotency snapshot in one transaction, then renders inline while the
 * caller's session is in hand: `generating` → `ready` (artifact in object
 * storage, sha256 recorded) or `failed` (typed `errorClass`). The bearer is
 * never stored, so a job the process stopped rendering is reported as
 * `failed` / `render_interrupted` once it is stale, never left "queued"
 * forever. `expired` is derived once the artifact's retention passes.
 *
 * Download: like data-governance export downloads — the owner asks for a
 * signed link (32 random bytes, only the sha256 stored, 5 minutes); the link
 * itself is the credential for the byte download, which re-verifies the
 * artifact checksum and records the download.
 */
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import {
  authorizeLearnerRead,
  REPORTS_EXPORT,
  REPORTS_READ,
  reportRuns,
  runAdminOperation,
  toOperationReceiptWire,
  users,
  type AdminOpsDbLike,
} from "@aivo/db";
import { getRoleReport, roleReportByReportId, type RoleReportDefinition } from "../registry/role.reports.js";
import { encodeRoleReportPdf } from "../runners/formats.js";
import { putReportArtifact, readReportArtifact, sha256Hex } from "../lib/report-artifact-store.js";
import { FamilyReadClient, SourceDeniedError, SourceUnavailableError } from "../role-exports/family-source.js";
import { emitReportAudit } from "../audit.js";
import { reportsRouteLog } from "../lib/route-log.js";

type Db = any;
type RunRow = typeof reportRuns.$inferSelect;
type OperationReceipt = Parameters<typeof toOperationReceiptWire>[0];

export const ROLE_EXPORT_CONTRACT = "role-report-export.v1" as const;
export const ROLE_EXPORT_DOWNLOAD_PATH = "/api/reports/role-exports/download";
export const DOWNLOAD_LINK_TTL_MS = 5 * 60_000;
export const ARTIFACT_TTL_MS = 7 * 86_400_000;
/** A job still queued/generating after this long lost its renderer (the bearer is gone). */
export const RENDER_STALE_MS = 2 * 60_000;

export type RoleExportStatus = "queued" | "generating" | "ready" | "failed" | "expired";
const RETRYABLE_CLASSES = new Set(["source_unavailable", "storage_unavailable", "render_interrupted"]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export interface RoleExportDeps {
  db: Db | null | undefined;
  family?: FamilyReadClient;
  now?: () => Date;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}
const digestOf = (v: unknown) => createHash("sha256").update(canonical(v)).digest("hex");
const iso = (d: Date | string | null | undefined) => (d == null ? null : new Date(d).toISOString());

/** The status a client sees, derived from the stored run and the clock. */
export function exportStatus(row: Pick<RunRow, "status" | "createdAt" | "artifactExpiresAt" | "errorClass">, now: Date): {
  status: RoleExportStatus;
  errorClass: string | null;
} {
  if (row.status === "failed") return { status: "failed", errorClass: row.errorClass ?? "render_failed" };
  if (row.status === "succeeded") {
    const expired = row.artifactExpiresAt && new Date(row.artifactExpiresAt).getTime() <= now.getTime();
    return { status: expired ? "expired" : "ready", errorClass: null };
  }
  if (now.getTime() - new Date(row.createdAt).getTime() > RENDER_STALE_MS) {
    return { status: "failed", errorClass: "render_interrupted" };
  }
  return { status: row.status === "running" ? "generating" : "queued", errorClass: null };
}

export function jobWire(row: RunRow, now: Date) {
  const def = roleReportByReportId(row.reportId);
  const { status, errorClass } = exportStatus(row, now);
  const lineage = (row.lineage ?? null) as { sources?: unknown[] } | null;
  return {
    contract: ROLE_EXPORT_CONTRACT,
    id: row.id,
    kind: def?.kind ?? null,
    title: def?.title ?? null,
    format: "pdf" as const,
    status,
    learnerId: row.learnerId ?? null,
    requestedAt: iso(row.createdAt),
    completedAt: status === "ready" || status === "expired" || row.status === "failed" ? iso(row.completedAt) : null,
    expiresAt: iso(row.artifactExpiresAt),
    checksum: status === "ready" ? row.artifactChecksum ?? null : null,
    errorClass,
    retryable: errorClass ? RETRYABLE_CLASSES.has(errorClass) : false,
    sources: Array.isArray(lineage?.sources) ? lineage!.sources : [],
    downloads: { count: row.downloadCount ?? 0, lastAt: iso(row.lastDownloadedAt) },
    statusPath: `/api/reports/role-exports/${row.id}`,
    downloadLinkPath: status === "ready" ? `/api/reports/role-exports/${row.id}/download-link` : null,
  };
}

interface Caller {
  actorId: string;
  tenantId: string;
  role: string;
  bearer: string;
}

function readBearer(request: FastifyRequest): string | null {
  const h = request.headers.authorization;
  return typeof h === "string" && h.startsWith("Bearer ") && h.length > 7 ? h.slice(7) : null;
}

/** The verified human principal, or a typed refusal already sent. */
function resolveCaller(request: FastifyRequest, reply: FastifyReply): Caller | null {
  const ctx = request.enterpriseContext;
  const bearer = readBearer(request);
  if (!ctx?.actorId || !ctx.actorRole || ctx.actorRole === "service" || !bearer) {
    // Role reports are built from the caller's own family-svc reads, so they
    // need the caller's own session — a service credential or the dev
    // x-actor headers cannot stand in for one.
    reply.code(401).send({ error: "unauthenticated", code: "user_session_required" });
    return null;
  }
  const tenantId = ctx.tenant?.tenantId;
  if (!isUuid(ctx.actorId) || !isUuid(tenantId)) {
    reply.code(403).send({ error: "forbidden", code: "role_export_principal_unsupported" });
    return null;
  }
  return { actorId: ctx.actorId, tenantId, role: String(ctx.actorRole).toUpperCase(), bearer };
}

const notFound = (reply: FastifyReply) => reply.code(404).send({ error: "not_found", code: "export_not_found" });
const unavailable = (reply: FastifyReply, code = "temporarily_unavailable") =>
  reply.code(503).send({ error: "temporarily_unavailable", code, retryable: true });

async function loadOwnedJob(db: Db, caller: Caller, jobId: string): Promise<RunRow | null> {
  if (typeof jobId !== "string" || jobId.length > 64) return null;
  const [row] = await db.select().from(reportRuns).where(eq(reportRuns.id, jobId)).limit(1);
  if (!row || !String(row.reportId).startsWith("role.")) return null;
  const def = roleReportByReportId(row.reportId);
  if (!def || !def.roles.includes(caller.role) || row.requestedByRole !== caller.role ||
      def.learnerScoped !== isUuid(row.learnerId) ||
      row.requestedBy !== caller.actorId || row.tenantId !== caller.tenantId) return null;
  return row as RunRow;
}

async function displayNameOf(db: Db, userId: string): Promise<string | null> {
  try {
    const [row] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
    const name = typeof row?.name === "string" && row.name.trim() ? row.name.trim() : null;
    return name ?? (typeof row?.email === "string" && row.email ? row.email : null);
  } catch {
    return null;
  }
}

/**
 * Render one claimed job with the caller's session: read → lay out → encode →
 * store → mark ready. Any failure marks the job failed with a typed class.
 * Exported for tests.
 */
export async function renderRoleExport(
  db: Db,
  family: FamilyReadClient,
  def: RoleReportDefinition,
  job: RunRow,
  caller: Caller,
  now: () => Date,
): Promise<RunRow> {
  const [claimed] = await db
    .update(reportRuns)
    .set({ status: "running", version: sql`${reportRuns.version} + 1` })
    .where(and(eq(reportRuns.id, job.id), eq(reportRuns.status, "queued")))
    .returning();
  if (!claimed) return job;
  const fail = async (errorClass: string, message: string) => {
    const [failed] = await db
      .update(reportRuns)
      .set({ status: "failed", errorClass, error: message.slice(0, 500), completedAt: now(), version: sql`${reportRuns.version} + 1` })
      .where(eq(reportRuns.id, job.id))
      .returning();
    return failed as RunRow;
  };
  const learnerId = (job.learnerId as string | null) ?? null;
  const reads: Record<string, { data: unknown; fetchedAt: string; path: string }> = {};
  try {
    for (const source of def.sources) {
      const path = source.path(learnerId);
      const out = await family.read(path, caller.bearer, source.validate);
      reads[source.key] = { ...out, path };
    }
  } catch (err) {
    if (err instanceof SourceDeniedError) return fail("source_denied", err.message);
    if (err instanceof SourceUnavailableError) return fail("source_unavailable", err.message);
    return fail("source_unavailable", (err as Error)?.message ?? "source read failed");
  }
  const generatedAt = now().toISOString();
  let encoded: ReturnType<typeof encodeRoleReportPdf>;
  try {
    encoded = encodeRoleReportPdf({
      title: def.title,
      createdAt: generatedAt,
      lines: def.layout({ def, role: caller.role, learnerId, generatedAt, reads }),
    });
  } catch (err) {
    return fail("render_failed", (err as Error)?.message ?? "render failed");
  }
  let stored: { storageRef: string; checksum: string };
  try {
    stored = await putReportArtifact(`${def.reportId}/${job.id}.pdf`, encoded.buffer, encoded.contentType);
  } catch (err) {
    return fail("storage_unavailable", (err as Error)?.message ?? "artifact storage failed");
  }
  const rowCount = Object.values(reads).reduce((n, r) => n + (Array.isArray(r.data) ? r.data.length : 0), 0);
  const [ready] = await db
    .update(reportRuns)
    .set({
      status: "succeeded",
      rowCount,
      lineage: {
        reportId: def.reportId,
        reportVersion: "role-report.v2",
        projectionDigest: digestOf(Object.fromEntries(Object.entries(reads).map(([key, value])=>[key,value.data]))),
        params: { kind: def.kind, learnerId },
        sources: def.sources.map((s) => ({
          service: s.service,
          query: `GET ${reads[s.key].path}`,
          queryVersion: "v1",
          readAt: reads[s.key].fetchedAt,
        })),
        capturedAt: generatedAt,
        pages: encoded.pages,
        replacedChars: encoded.replacedChars,
      },
      completedAt: now(),
      artifactRef: stored.storageRef,
      artifactChecksum: stored.checksum,
      artifactContentType: encoded.contentType,
      artifactExtension: encoded.extension,
      artifactExpiresAt: new Date(now().getTime() + ARTIFACT_TTL_MS),
      version: sql`${reportRuns.version} + 1`,
    })
    .where(eq(reportRuns.id, job.id))
    .returning();
  return ready as RunRow;
}

function tokenMatches(presented: string, storedHash: string | null): boolean {
  if (!storedHash || !/^[0-9a-f]{64}$/.test(presented)) return false;
  const a = Buffer.from(createHash("sha256").update(presented).digest("hex"), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function registerRoleExportRoutes(app: FastifyInstance, deps: RoleExportDeps): void {
  const now = deps.now ?? (() => new Date());
  const family = deps.family ?? new FamilyReadClient();

  // ── Create ───────────────────────────────────────────────────────────────
  app.post("/api/reports/role-exports", async (request, reply) => {
    const caller = resolveCaller(request, reply);
    if (!caller) return;
    const db = deps.db;
    if (!db) return unavailable(reply, "export_store_unavailable");

    const body = (request.body ?? {}) as { kind?: unknown; learnerId?: unknown };
    const def = getRoleReport(body.kind);
    if (!def) {
      return reply.code(422).send({ error: "validation", code: "invalid_kind", allowed: ["teacher_class", "therapist_caseload", "learner_reports"] });
    }
    let learnerId: string | null = null;
    if (def.learnerScoped) {
      if (!isUuid(body.learnerId)) return reply.code(422).send({ error: "validation", code: "learner_id_required" });
      learnerId = body.learnerId.toLowerCase();
    } else if (body.learnerId !== undefined && body.learnerId !== null) {
      return reply.code(422).send({ error: "validation", code: "learner_id_not_applicable" });
    }
    if (!def.roles.includes(caller.role)) {
      return reply.code(403).send({ error: "forbidden", code: "role_report_kind_forbidden", allowedRoles: def.roles });
    }
    const rawKey = request.headers["idempotency-key"];
    const key = typeof rawKey === "string" ? rawKey.trim() : "";
    if (!key) return reply.code(400).send({ error: "idempotency_key_required", code: "idempotency_key_required" });
    if (key.length > 255) return reply.code(400).send({ error: "invalid_idempotency_key", code: "invalid_idempotency_key" });

    if (learnerId) {
      // PR-05: exporting a durable report requires REPORTS_EXPORT
      // (`caregiver.reports.download` for caregivers, not mere `reports.view`).
      const decision = await authorizeLearnerRead(
        db,
        { sub: caller.actorId, tenantId: caller.tenantId, role: caller.role },
        learnerId,
        REPORTS_EXPORT,
      );
      if (!decision.allow) {
        if (decision.reason === "authorization_unavailable") return unavailable(reply);
        return reply.code(403).send({ error: "Access denied", code: decision.reason });
      }
    }

    const facts = { kind: def.kind, learnerId };
    const requestDigest = digestOf(facts);
    const operationId = randomUUID();
    const jobId = `run_${randomUUID()}`;
    const createdAt = now();
    let out;
    try {
      const name = await displayNameOf(db, caller.actorId);
      out = await runAdminOperation<RunRow>(db as AdminOpsDbLike, {
        operationId,
        actor: { id: caller.actorId, role: caller.role, name },
        tenantId: caller.tenantId,
        capability: "report.role_export.create",
        resourceType: "report_export",
        resourceIdOf: (r) => r.id,
        sourceService: "reports-svc",
        requestedAt: createdAt,
        mutate: async (tx) => {
          const [row] = await (tx as any)
            .insert(reportRuns)
            .values({
              id: jobId,
              reportId: def.reportId,
              tenantId: caller.tenantId,
              format: "pdf",
              params: facts,
              status: "queued",
              cacheKey: digestOf({ jobId }),
              cached: false,
              requestedBy: caller.actorId,
              requestedByRole: caller.role.slice(0, 32),
              learnerId,
              operationId,
              createdAt,
              version: 1,
            })
            .returning();
          return row as RunRow;
        },
        audit: (row) => ({ action: "report.role_export.created", details: { jobId: row.id, kind: def.kind, learnerId } }),
        receipt: () => ({ actionLabel: "Role report export requested" }),
        idempotency: {
          route: `POST /api/reports/role-exports|actor:${caller.actorId}`,
          key,
          response: (row, _op, receipt) => ({
            status: 202,
            body: {
              requestDigest,
              response: {
                job: jobWire(row, createdAt),
                receipt: toOperationReceiptWire(receipt as OperationReceipt, {
                  actorDisplayName: (receipt as OperationReceipt).actor?.name ?? null,
                  receiptPath: `/api/reports/role-exports/${row.id}`,
                }),
              },
            },
          }),
        },
      });
    } catch (err) {
      reportsRouteLog.logger.error({ err }, "role export create unavailable");
      return unavailable(reply);
    }
    const snapshot = out.body as { requestDigest?: string; response?: unknown } | undefined;
    if (!snapshot) return unavailable(reply);
    if (snapshot.requestDigest !== requestDigest) {
      return reply.code(409).send({
        error: "idempotency_key_reused",
        code: "idempotency_key_reused",
        retryable: false,
        detail: "this Idempotency-Key was already used for a different export; nothing was written",
      });
    }
    if (out.replayed) {
      reply.header("idempotent-replay", "true");
      return reply.code(202).send(snapshot.response);
    }
    emitReportAudit({
      action: "report.run",
      actorId: caller.actorId,
      tenantId: caller.tenantId,
      reportId: def.reportId,
      resourceId: jobId,
      details: { kind: def.kind, learnerId, format: "pdf" },
    });
    // Render while the caller's session is in hand. The response is the
    // acceptance snapshot (status `queued`), identical on replay; the job
    // read carries the outcome.
    try {
      await renderRoleExport(db, family, def, out.result, caller, now);
    } catch (err) {
      reportsRouteLog.logger.error({ err }, "role export render could not be recorded");
    }
    return reply.code(202).send(snapshot.response);
  });

  // ── Status ───────────────────────────────────────────────────────────────
  app.get<{ Params: { jobId: string } }>("/api/reports/role-exports/:jobId", async (request, reply) => {
    const caller = resolveCaller(request, reply);
    if (!caller) return;
    if (!deps.db) return unavailable(reply, "export_store_unavailable");
    reply.header("cache-control", "private, no-store");
    try {
      const row = await loadOwnedJob(deps.db, caller, request.params.jobId);
      if (!row) return notFound(reply);
      if (row.learnerId) {
        const decision = await authorizeLearnerRead(
          deps.db,
          { sub: caller.actorId, tenantId: caller.tenantId, role: caller.role },
          row.learnerId,
          REPORTS_EXPORT,
        );
        if (!decision.allow) {
          if (decision.reason === "authorization_unavailable") return unavailable(reply);
          return reply.code(403).send({ error: "Access denied", code: decision.reason });
        }
      }
      return { job: jobWire(row, now()), readAt: now().toISOString() };
    } catch (err) {
      reportsRouteLog.logger.error({ err }, "role export read unavailable");
      return unavailable(reply);
    }
  });

  // ── Signed download link ─────────────────────────────────────────────────
  app.post<{ Params: { jobId: string } }>("/api/reports/role-exports/:jobId/download-link", async (request, reply) => {
    const caller = resolveCaller(request, reply);
    if (!caller) return;
    if (!deps.db) return unavailable(reply, "export_store_unavailable");
    try {
      const row = await loadOwnedJob(deps.db, caller, request.params.jobId);
      if (!row) return notFound(reply);
      if (row.learnerId) {
        // PR-05: recheck current learner export authority before issuing a fresh link.
        const decision = await authorizeLearnerRead(
          deps.db,
          { sub: caller.actorId, tenantId: caller.tenantId, role: caller.role },
          row.learnerId,
          REPORTS_EXPORT,
        );
        if (!decision.allow) {
          if (decision.reason === "authorization_unavailable") return unavailable(reply);
          return reply.code(403).send({ error: "Access denied", code: decision.reason });
        }
      }
      const { status } = exportStatus(row, now());
      if (status === "expired") return reply.code(410).send({ error: "gone", code: "export_expired" });
      if (status !== "ready" || !row.artifactRef) {
        return reply.code(409).send({ error: "conflict", code: status === "failed" ? "export_failed" : "export_not_ready", status });
      }
      const token = randomBytes(32).toString("hex");
      const expiresAt = new Date(now().getTime() + DOWNLOAD_LINK_TTL_MS);
      await deps.db
        .update(reportRuns)
        .set({ downloadTokenHash: createHash("sha256").update(token).digest("hex"), downloadExpiresAt: expiresAt })
        .where(eq(reportRuns.id, row.id));
      emitReportAudit({
        action: "report.download",
        actorId: caller.actorId,
        tenantId: caller.tenantId,
        reportId: row.reportId,
        resourceId: row.id,
        details: { event: "download_link_issued", expiresAt: expiresAt.toISOString() },
      });
      return {
        url: `${row.learnerId ? ROLE_EXPORT_DOWNLOAD_PATH : "/api/reports/role-exports/session-download"}?job=${encodeURIComponent(row.id)}&token=${token}`,
        expiresAt: expiresAt.toISOString(),
      };
    } catch (err) {
      reportsRouteLog.logger.error({ err }, "role export link unavailable");
      return unavailable(reply);
    }
  });

  // ── Token-authorized download (auth-exempt: the link is the credential) ──
  const deliver = async (request: FastifyRequest<{ Querystring: { job?: string; token?: string } }>, reply:FastifyReply) => {
    const { job, token } = request.query ?? {};
    if (typeof job !== "string" || typeof token !== "string" || !job || !token) {
      return reply.code(400).send({ error: "validation", code: "job_and_token_required" });
    }
    if (!deps.db) return unavailable(reply, "export_store_unavailable");
    let row: RunRow | undefined;
    try {
      [row] = await deps.db.select().from(reportRuns).where(eq(reportRuns.id, job)).limit(1);
    } catch {
      return unavailable(reply);
    }
    if (!row || !String(row.reportId).startsWith("role.") || !tokenMatches(token, row.downloadTokenHash ?? null)) {
      return reply.code(403).send({ error: "forbidden", code: "invalid_download_token" });
    }
    if (!row.downloadExpiresAt || new Date(row.downloadExpiresAt).getTime() <= now().getTime()) {
      return reply.code(403).send({ error: "forbidden", code: "download_link_expired" });
    }
    const definition = roleReportByReportId(row.reportId);
    if (!definition || !row.requestedBy || !row.tenantId || !row.requestedByRole ||
        !definition.roles.includes(row.requestedByRole) || definition.learnerScoped !== isUuid(row.learnerId)) {
      return reply.code(403).send({error:"forbidden",code:"export_authority_unverified"});
    }
    const liveIdentity = await deps.db.execute(sql`
      SELECT u.id FROM users u LEFT JOIN tenant_memberships m
        ON m.user_id=u.id AND m.tenant_id=${row.tenantId}::uuid
      WHERE u.id=${row.requestedBy}::uuid AND u.deactivated_at IS NULL
        AND upper(CASE WHEN u.tenant_id=${row.tenantId}::uuid THEN u.role::text
                       WHEN m.status='active' THEN m.role ELSE NULL END)=${row.requestedByRole}
    `);
    if (!(Array.isArray(liveIdentity) ? liveIdentity : liveIdentity?.rows)?.length) {
      return reply.code(403).send({error:"forbidden",code:"export_authority_changed"});
    }
    if (!definition.learnerScoped) {
      // Re-read the SAME family-svc projection via the recipient's credential. Only
      // already-rendered values which are all still in their current view may leave.
      // Legacy artifacts have no digest and must be regenerated.
      const recipient=resolveCaller(request,reply);
      if(!recipient) return;
      if(recipient.actorId!==row.requestedBy || recipient.tenantId!==row.tenantId || recipient.role!==row.requestedByRole)
        return reply.code(403).send({error:"forbidden",code:"wrong_recipient"});
      const bearer=recipient.bearer;
      const prior=(row.lineage as {projectionDigest?:string}|null)?.projectionDigest;
      if(!bearer || !prior) return reply.code(403).send({error:"forbidden",code:"current_recipient_session_required"});
      try {
        const present:Record<string, unknown>={};
        for(const source of definition.sources){
          const response=await family.read(source.path(null), bearer, source.validate);
          present[source.key]=response.data;
        }
        if(digestOf(present)!==prior) return reply.code(410).send({error:"gone",code:"projection_changed"});
      } catch { return reply.code(403).send({error:"forbidden",code:"projection_unverified"}); }
    }
    if (row.learnerId) {
      // PR-05: reverify that the requester's learner export authority has not been revoked
      // since the download link was issued.
      const decision = await authorizeLearnerRead(
        deps.db,
        {
          sub: row.requestedBy,
          tenantId: row.tenantId,
          role: row.requestedByRole,
        },
        row.learnerId,
        REPORTS_EXPORT,
      );
      if (!decision.allow) {
        if (decision.reason === "authorization_unavailable") return unavailable(reply);
        return reply.code(403).send({ error: "Access denied", code: decision.reason });
      }
    }
    const { status } = exportStatus(row, now());
    if (status === "expired") return reply.code(410).send({ error: "gone", code: "export_expired" });
    if (status !== "ready" || !row.artifactRef) return reply.code(409).send({ error: "conflict", code: "export_not_ready", status });
    let bytes: Buffer;
    try {
      bytes = await readReportArtifact(row.artifactRef);
    } catch {
      return unavailable(reply, "artifact_unavailable");
    }
    if (!row.artifactChecksum || sha256Hex(bytes) !== row.artifactChecksum) {
      return reply.code(500).send({ error: "integrity", code: "artifact_checksum_mismatch" });
    }
    try {
      await deps.db
        .update(reportRuns)
        .set({ downloadCount: sql`${reportRuns.downloadCount} + 1`, lastDownloadedAt: now() })
        .where(eq(reportRuns.id, row.id));
    } catch {
      return unavailable(reply);
    }
    emitReportAudit({
      action: "report.download",
      actorId: row.requestedBy,
      tenantId: row.tenantId,
      reportId: row.reportId,
      resourceId: row.id,
      details: { event: "downloaded", checksum: row.artifactChecksum },
    });
    const def = roleReportByReportId(row.reportId);
    const slug = (def?.title ?? "role-report").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    reply
      .header("content-type", row.artifactContentType ?? "application/pdf")
      .header("content-disposition", `attachment; filename="${slug}-${row.id}.pdf"`)
      .header("cache-control", "private, no-store");
    return reply.send(bytes);
  };
  app.get(ROLE_EXPORT_DOWNLOAD_PATH, deliver);
  app.get("/api/reports/role-exports/session-download", deliver);
}
