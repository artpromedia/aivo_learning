/**
 * Policy-checked export jobs for both admin surfaces (packet A6).
 *
 * Customer surface (tenant-pinned via the verified enterprise context):
 *   GET  /api/governance/org/exports                   → { jobs }
 *   POST /api/governance/org/exports                   → 201 { id }
 *   POST /api/governance/org/exports/estimate          → { rows }
 *   POST /api/governance/org/exports/:id/cancel        → { ok }
 *   POST /api/governance/org/exports/:id/retry         → { ok }
 *   POST /api/governance/org/exports/:id/download-sign → { url }
 *
 * Platform surface (same six routes at /api/governance/exports, tenant_id
 * NULL) plus the token-authenticated public download:
 *   GET  /api/governance/exports/download?job=..&token=..
 *
 * The policy matrix (@aivo/admin-contracts/export-policy) is re-derived
 * SERVER-side on every create/estimate — the client's copy of the matrix
 * explains, it never authorizes. Step-up is a VERIFIED `data:export` grant
 * (signature-checked JWT), never a client boolean. Generators emit only rows
 * that exist in @aivo/db; a dataset without an honest source fails the job
 * with error_class 'generator_unavailable' instead of inventing a file.
 */
import { createHash, randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { count, eq, and, inArray } from "drizzle-orm";
import {
  adminAuditLog,
  caseloadAssignments,
  exportJobs,
  learners,
  operationDisplayNames,
  runAdminOperation,
  tenants,
  users,
  writeAdminAudit,
} from "@aivo/db";
import {
  toOperationReceiptWire,
  type AdminOperationSummary,
  type OperationReceipt,
  type OperationReceiptWire,
} from "@aivo/admin-contracts";
import { emitAuditEvent } from "@aivo/audit-svc";
import { verifyJWT } from "@aivo/security";
import {
  EXPORT_POLICIES,
  exportPolicyFor,
  DOWNLOAD_LINK_TTL_MINUTES,
  type ExportDatasetId,
  type ExportJob,
  type ExportJobStatus,
  type ExportPolicy,
} from "@aivo/admin-contracts/export-policy";
import { actorOf, isPlatformAdmin, isDistrictAdmin, type Actor } from "./context.js";
import { hasVerifiedStepUp } from "../lib/step-up-internal.js";
import { putArtifact, readArtifact } from "../lib/export-storage.js";
import { hashToken, mintDownloadToken, tokenMatches } from "../services/export-artifact-store.js";
import {
  EXPORT_LIST_STATUSES,
  exportJobStore,
  type ExportJobRecord,
  type ExportListStatus,
} from "../services/export-job-store.js";

const LIST_DEFAULT_LIMIT = 100;
const LIST_MAX_LIMIT = 100;

function encodeExportCursor(r: ExportJobRecord): string {
  return Buffer.from(JSON.stringify({ t: new Date(r.createdAt).toISOString(), id: r.id }), "utf8").toString("base64url");
}

function decodeExportCursor(raw: string): { createdAt: Date; id: string } | null {
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { t?: unknown; id?: unknown };
    if (typeof v.t !== "string" || typeof v.id !== "string" || !v.id) return null;
    const at = new Date(v.t);
    return Number.isNaN(at.getTime()) ? null : { createdAt: at, id: v.id };
  } catch {
    return null;
  }
}
import { startExportWorker, type ExportWorkerHandle } from "../services/export-worker.js";
import { dataGovernanceRouteLog } from "../lib/route-log.js";

/** Artifacts expire 7 days after generation; re-request is the only path after. */
const ARTIFACT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// ── Role mapping ────────────────────────────────────────────────────────────

/**
 * Platform JWT role families → export-policy role names. The enterprise hook
 * mints `platform_admin` today; the security/finance/support families are
 * mapped so a token that carries them is honored the day the auth layer
 * passes them through. Anything else is refused.
 */
const PLATFORM_POLICY_ROLES: Record<string, string> = {
  PLATFORM_ADMIN: "super",
  SECURITY: "security",
  FINANCE: "finance",
  SUPPORT: "support",
};

export function platformPolicyRole(actorRole: string | null | undefined): string | null {
  if (!actorRole) return null;
  return PLATFORM_POLICY_ROLES[actorRole.toUpperCase()] ?? null;
}

/** Customer roles map onto the policy vocabulary directly. */
const CUSTOMER_EXPORT_ROLES = new Set(["district_admin", "school_admin", "sped_lead"]);

// ── CSV + field selection (pure — unit-tested without a db) ─────────────────

export function toCsv(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}

/**
 * Requested keys ∩ honestly-producible keys, minus policy-removed fields.
 * An empty intersection falls back to every allowed key — the job never
 * silently widens past the honest column set and never narrows to nothing.
 */
export function selectExportFields(
  requested: readonly string[],
  available: readonly string[],
  removed: readonly string[],
): string[] {
  const allowed = available.filter((k) => !removed.includes(k));
  const picked = requested.filter((k) => allowed.includes(k));
  return picked.length > 0 ? picked : allowed;
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

// ── Dataset generators (real @aivo/db rows only) ────────────────────────────

class GeneratorUnavailableError extends Error {}

interface TableDataset {
  table: unknown;
  where: (tenantId: string | null) => unknown;
  columns: Record<string, (row: any) => unknown>;
  /** Optional second read that decorates rows with joined facts (never invents). */
  enrich?: (db: any, tenantId: string | null, rows: any[]) => Promise<void>;
}

const STAFF_ROLES = [
  "TEACHER",
  "SCHOOL_ADMIN",
  "SPED_LEAD",
  "DISTRICT_ADMIN",
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
];
const PLATFORM_OPERATOR_ROLES = [
  "PLATFORM_ADMIN",
  "SALES",
  "MARKETING",
  "CUSTOMER_CARE",
  "SUPPORT",
  "FINANCE",
  "DEVOPS",
  "ENGINEERING",
];

const LEARNER_COLUMNS: TableDataset["columns"] = {
  name: (r) => r.name,
  school: (r) => r.schoolId,
  grade: (r) => r.gradeLevel,
  status: (r) => r.schoolingMode,
  enrollment: (r) => r.createdAt,
};

const AUDIT_COLUMNS: TableDataset["columns"] = {
  actor: (r) => r.actorEmail,
  action: (r) => r.action,
  resource: (r) => (r.resourceId ? `${r.resourceType}:${r.resourceId}` : r.resourceType),
  timestamp: (r) => r.createdAt,
};

/**
 * Datasets with an honest @aivo/db source. Anything absent here fails its
 * job with 'generator_unavailable' (platform.learners, platform.financial,
 * org.compliance, platform.compliance have no table this service may
 * truthfully export today). Column keys mirror the wizards' field keys;
 * requested keys with no honest column (e.g. sped reviewDue/team/consent)
 * are simply not producible and are never fabricated.
 */
const TABLE_DATASETS: Partial<Record<ExportDatasetId, TableDataset>> = {
  "org.learners": {
    table: learners,
    where: (t) => eq(learners.tenantId, t as string),
    columns: LEARNER_COLUMNS,
  },
  "school.reports": {
    table: learners,
    where: (t) => eq(learners.tenantId, t as string),
    columns: LEARNER_COLUMNS,
  },
  "sped.caseload": {
    table: learners,
    where: (t) => eq(learners.tenantId, t as string),
    columns: {
      learner: (r) => r.name,
      grade: (r) => r.gradeLevel,
      school: (r) => r.schoolId,
      // learners.review_date — the same field the SPED review queue reads.
      reviewDue: (r) => r.reviewDate,
      // Active caseload therapists, joined below. Consent stays absent:
      // consent_records.child_id references users, and no honest learner
      // resolution exists in this service — absent beats invented.
      team: (r) => r.__team ?? "",
    },
    enrich: async (db, tenantId, rows) => {
      const assignments = (await db
        .select({
          learnerId: caseloadAssignments.learnerId,
          therapist: users.name,
        })
        .from(caseloadAssignments)
        .innerJoin(users, eq(caseloadAssignments.therapistUserId, users.id))
        .where(
          and(
            eq(caseloadAssignments.tenantId, tenantId as string),
            eq(caseloadAssignments.status, "active"),
          ),
        )) as { learnerId: string; therapist: string | null }[];
      const teamByLearner = new Map<string, string[]>();
      for (const a of assignments) {
        if (!a.therapist) continue;
        const list = teamByLearner.get(a.learnerId) ?? [];
        list.push(a.therapist);
        teamByLearner.set(a.learnerId, list);
      }
      for (const row of rows) {
        row.__team = (teamByLearner.get(row.id) ?? []).join("; ");
      }
    },
  },
  "org.staff": {
    table: users,
    where: (t) => and(eq(users.tenantId, t as string), inArray(users.role, STAFF_ROLES as any)),
    columns: {
      name: (r) => r.name,
      email: (r) => r.email,
      role: (r) => r.role,
      school: (r) => r.schoolId,
      lastActive: (r) => r.lastLoginAt,
    },
  },
  "org.audit": {
    table: adminAuditLog,
    where: (t) => eq(adminAuditLog.tenantId, t as string),
    columns: AUDIT_COLUMNS,
  },
  "platform.tenants": {
    table: tenants,
    where: () => undefined,
    columns: {
      name: (r) => r.name,
      orgKind: (r) => r.type,
      plan: (r) => r.licensingTier,
      seats: (r) => r.seatLimit,
      status: (r) => r.status,
      created: (r) => r.createdAt,
    },
  },
  "platform.operators": {
    table: users,
    where: () => inArray(users.role, PLATFORM_OPERATOR_ROLES as any),
    columns: {
      name: (r) => r.name,
      email: (r) => r.email,
      role: (r) => r.role,
      lastActive: (r) => r.lastLoginAt,
      mfa: (r) => (r.mfaEnabled ? "enabled" : "disabled"),
    },
  },
  "platform.audit": {
    table: adminAuditLog,
    where: () => undefined,
    columns: { ...AUDIT_COLUMNS, tenant: (r) => r.tenantId },
  },
};

async function countDatasetRows(
  db: any,
  dataset: ExportDatasetId,
  tenantId: string | null,
): Promise<number> {
  const spec = TABLE_DATASETS[dataset];
  if (!spec || !db) throw new GeneratorUnavailableError(`no honest source for ${dataset}`);
  const rows = await db.select({ n: count() }).from(spec.table).where(spec.where(tenantId));
  return Number(rows?.[0]?.n ?? 0);
}

async function runGeneration(db: any, jobId: string): Promise<void> {
  const job = await exportJobStore.getById(jobId);
  // The worker's claim has already moved the row queued → generating; a job
  // cancelled between claim and load shows as cancelled here and is skipped.
  if (!job || (job.status !== "queued" && job.status !== "generating")) return;
  await exportJobStore.update(jobId, { status: "generating" });
  try {
    const spec = TABLE_DATASETS[job.dataset as ExportDatasetId];
    if (!spec || !db) {
      throw new GeneratorUnavailableError(`no honest source for ${job.dataset}`);
    }
    const policy = exportPolicyFor(job.dataset as ExportDatasetId);
    const keys = selectExportFields(
      job.fields,
      Object.keys(spec.columns),
      policy.removedFields.map((f) => f.field),
    );
    const rows = (await db.select().from(spec.table).where(spec.where(job.tenantId))) as any[];
    if (spec.enrich) await spec.enrich(db, job.tenantId, rows);
    const body = Buffer.from(
      toCsv(keys, rows.map((r) => keys.map((k) => cell(spec.columns[k](r))))),
      "utf8",
    );
    const checksum = createHash("sha256").update(body).digest("hex");
    const stored = await putArtifact(`export-jobs/${jobId}.csv`, body);
    // A cancel that landed mid-generation wins — never resurrect the job.
    const current = await exportJobStore.getById(jobId);
    if (!current || current.status !== "generating") return;
    await exportJobStore.update(jobId, {
      status: "ready",
      rowCount: rows.length,
      sizeBytes: stored.sizeBytes,
      checksum,
      storageRef: stored.storageRef,
      errorClass: null,
      expiresAt: new Date(Date.now() + ARTIFACT_TTL_MS),
      completedAt: new Date(),
    });
    void emitAuditEvent({
      actorRole: "system",
      tenantId: job.tenantId ?? undefined,
      action: "export_job_completed",
      resourceType: "export_job",
      resourceId: jobId,
      metadata: { dataset: job.dataset, rowCount: rows.length, checksum },
    });
  } catch (error) {
    const current = await exportJobStore.getById(jobId);
    if (!current || current.status !== "generating") return;
    const errorClass =
      error instanceof GeneratorUnavailableError ? "generator_unavailable" : "generation_error";
    await exportJobStore.update(jobId, {
      status: "failed",
      errorClass,
      completedAt: new Date(),
    });
    void emitAuditEvent({
      actorRole: "system",
      tenantId: job.tenantId ?? undefined,
      action: "export_job_failed",
      resourceType: "export_job",
      resourceId: jobId,
      metadata: { dataset: job.dataset, errorClass },
    });
  }
}

// ── Wire serialization ──────────────────────────────────────────────────────

export function jobToWire(job: ExportJobRecord): ExportJob {
  const expired =
    job.status === "ready" &&
    job.expiresAt !== null &&
    new Date(job.expiresAt).getTime() < Date.now();
  const status: ExportJobStatus = expired
    ? "expired"
    : job.status === "awaiting_review"
      ? "awaiting-review"
      : job.status;
  return {
    id: job.id,
    dataset: job.dataset as ExportDatasetId,
    status,
    requestedBy: job.requestedBy,
    requestedAt: new Date(job.createdAt).toISOString(),
    scopeSummary: job.scopeSummary,
    reason: job.reason,
    reference: job.reference,
    rowCount: job.rowCount,
    sizeBytes: job.sizeBytes,
    checksum: job.checksum,
    expiresAt: job.expiresAt ? new Date(job.expiresAt).toISOString() : null,
    errorClass: job.errorClass,
    auditRef: job.auditRef,
    downloads: job.downloads.filter((d) => !d.pending).map((d) => ({ at: d.at, by: d.by })),
  };
}

// ── Guards ──────────────────────────────────────────────────────────────────

interface ExporterContext {
  actor: Actor;
  /** Role name in the export-policy vocabulary. */
  policyRole: string;
  /** Pinned tenant on the customer surface; null on platform. */
  tenantId: string | null;
}

function requireCustomerExporter(
  request: FastifyRequest,
  reply: FastifyReply,
): ExporterContext | null {
  const a = actorOf(request);
  if (!a.actorId || !a.actorRole || !CUSTOMER_EXPORT_ROLES.has(a.actorRole)) {
    reply.code(403).send({ error: "district_admin, school_admin or sped_lead required", code: "export_role_required" });
    return null;
  }
  if (!a.tenantId) {
    reply.code(403).send({ error: "tenant scope required", code: "tenant_scope_required" });
    return null;
  }
  return { actor: a, policyRole: a.actorRole, tenantId: a.tenantId };
}

function requirePlatformExporter(
  request: FastifyRequest,
  reply: FastifyReply,
): ExporterContext | null {
  const a = actorOf(request);
  const policyRole = platformPolicyRole(a.actorRole);
  if (!a.actorId || (!isPlatformAdmin(a) && !policyRole)) {
    reply.code(403).send({ error: "platform_admin required", code: "platform_role_required" });
    return null;
  }
  return { actor: a, policyRole: policyRole ?? "super", tenantId: null };
}

function policyForRequest(
  dataset: unknown,
  surface: "platform" | "customer",
  policyRole: string,
  reply: FastifyReply,
): ExportPolicy | null {
  if (typeof dataset !== "string" || !EXPORT_POLICIES.some((p) => p.dataset === dataset)) {
    reply.code(400).send({ error: "unknown dataset", code: "unknown_dataset" });
    return null;
  }
  const policy = exportPolicyFor(dataset as ExportDatasetId);
  if (policy.surface !== surface || !policy.roles.includes(policyRole)) {
    reply.code(403).send({ error: "dataset not permitted for role", code: "dataset_not_permitted" });
    return null;
  }
  return policy;
}

// Fail-closed step-up for `data:export` — shared verify-internal delegation
// (round 9; extracted to lib/step-up-internal in round 10 so DSAR erasure
// rides the same jti-consuming, sub+sid+stepUpCtx-binding gate).

/** Tenant display name for scope_summary; the pinned id when unresolvable. */
async function tenantScopeSummary(db: any, tenantId: string): Promise<string> {
  if (db) {
    try {
      const [row] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
      if (row?.name) return String(row.name);
    } catch {
      /* fall through — the id is still an honest scope statement */
    }
  }
  return tenantId;
}

/** The client's Idempotency-Key header, bounded to the column width. */
function idempotencyKeyOf(request: FastifyRequest): string | null {
  const raw = request.headers["idempotency-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (typeof key !== "string") return null;
  const trimmed = key.trim();
  return trimmed.length > 0 && trimmed.length <= 255 ? trimmed : null;
}

interface CreateBody {
  dataset?: unknown;
  fields?: unknown;
  filters?: unknown;
  reason?: unknown;
  reference?: unknown;
}

// ── Route registration ──────────────────────────────────────────────────────

export function registerExportJobRoutes(app: FastifyInstance, db?: any): void {
  // The durable queue's consumer: claims queued rows and generates. Routes
  // wake it after every enqueue so tests and interactive use stay snappy;
  // the poll interval only matters for crash recovery and cross-replica work.
  const worker = startExportWorker((jobId) => runGeneration(db, jobId));
  app.addHook("onClose", async () => {
    await worker.stop();
  });
  registerSurface(app, db, {
    base: "/api/governance/org/exports",
    surface: "customer",
    guard: requireCustomerExporter,
    worker,
  });
  registerSurface(app, db, {
    base: "/api/governance/exports",
    surface: "platform",
    guard: requirePlatformExporter,
    worker,
  });

  // ── Token-authorized download (auth-exempt via skipPaths) ─────────────────
  app.get<{ Querystring: { job?: string; token?: string } }>(
    "/api/governance/exports/download",
    async (request, reply) => {
      const { job, token } = request.query;
      if (!job || !token) return reply.code(400).send({ error: "job and token are required" });
      const record = await exportJobStore.getById(job);
      if (!record || !tokenMatches(token, record.downloadTokenHash)) {
        return reply.code(403).send({ error: "invalid download token" });
      }
      if (record.status !== "ready" || !record.storageRef) {
        return reply.code(410).send({ error: `job is ${record.status}` });
      }
      if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) {
        return reply.code(410).send({ error: "artifact expired — re-request the export" });
      }
      if (
        !record.downloadExpiresAt ||
        new Date(record.downloadExpiresAt).getTime() < Date.now()
      ) {
        return reply.code(403).send({ error: "download link expired — sign a new one" });
      }
      let body: Buffer;
      try {
        body = await readArtifact(record.storageRef);
      } catch {
        return reply.code(502).send({ error: "artifact storage unavailable" });
      }
      // The append names the requester recorded on the sign call.
      const signer = record.downloads.find((d) => d.pending)?.by ?? record.requestedBy;
      await exportJobStore.update(record.id, {
        downloads: [...record.downloads, { at: new Date().toISOString(), by: signer }],
      });
      void emitAuditEvent({
        actorId: signer,
        actorRole: "system",
        tenantId: record.tenantId ?? undefined,
        action: "export_downloaded",
        resourceType: "export_job",
        resourceId: record.id,
        metadata: { dataset: record.dataset, checksum: record.checksum },
      });
      reply.header("content-type", "text/csv; charset=utf-8");
      reply.header(
        "content-disposition",
        `attachment; filename="${record.dataset.replace(/[^a-z0-9.]/gi, "-")}-${record.id}.csv"`,
      );
      return reply.send(body);
    },
  );
}

function registerSurface(
  app: FastifyInstance,
  db: any,
  opts: {
    base: string;
    surface: "platform" | "customer";
    guard: (request: FastifyRequest, reply: FastifyReply) => ExporterContext | null;
    worker: ExportWorkerHandle;
  },
): void {
  const { base, surface, guard, worker } = opts;

  /** Scope + permission check for per-job actions. Missing/out-of-scope ⇒ 404. */
  async function loadScopedJob(
    ctx: ExporterContext,
    id: string,
    reply: FastifyReply,
  ): Promise<ExportJobRecord | null> {
    const job = await exportJobStore.getById(id);
    if (!job || job.surface !== surface) {
      reply.code(404).send({ error: "export job not found" });
      return null;
    }
    if (surface === "customer") {
      if (job.tenantId !== ctx.tenantId) {
        reply.code(404).send({ error: "export job not found" });
        return null;
      }
      // A district admin manages the whole tenant queue; school-scoped roles
      // act only on jobs they could request themselves or requested.
      const permitted =
        isDistrictAdmin(ctx.actor) ||
        job.requestedBy === ctx.actor.actorId ||
        exportPolicyFor(job.dataset as ExportDatasetId).roles.includes(ctx.policyRole);
      if (!permitted) {
        reply.code(403).send({ error: "dataset not permitted for role" });
        return null;
      }
    }
    return job;
  }

  /**
   * Export list (addendum C6, additive): newest first, keyset `cursor`,
   * `limit` 1–100 (default 100, the previous fixed page), `status` (one or a
   * comma list of WIRE statuses — "expired" includes a ready job past its
   * expiry, exactly as `jobToWire` presents it) and `dataset`. Adds
   * `nextCursor` and `readAt`; `jobs` is unchanged. A store failure is 503,
   * never an empty queue.
   */
  app.get<{ Querystring: { cursor?: string; limit?: string; status?: string; dataset?: string } }>(
    base,
    async (request, reply) => {
      const ctx = guard(request, reply);
      if (!ctx) return;
      const q = request.query ?? {};
      const invalid = (code: string, extra: Record<string, unknown> = {}) =>
        reply.code(422).send({ error: "validation", code, ...extra });

      let limit = LIST_DEFAULT_LIMIT;
      if (q.limit !== undefined && q.limit !== "") {
        const n = Number(q.limit);
        if (!Number.isInteger(n) || n < 1 || n > LIST_MAX_LIMIT) return invalid("invalid_limit", { max: LIST_MAX_LIMIT });
        limit = n;
      }
      let after: { createdAt: Date; id: string } | null = null;
      if (q.cursor) {
        after = decodeExportCursor(q.cursor);
        if (!after) return invalid("invalid_cursor");
      }
      let statuses: ExportListStatus[] | undefined;
      if (q.status) {
        const parts = q.status.split(",").map((v) => v.trim()).filter(Boolean);
        const bad = parts.filter((v) => !(EXPORT_LIST_STATUSES as readonly string[]).includes(v));
        if (parts.length === 0 || bad.length > 0) {
          return invalid("invalid_status", { allowed: EXPORT_LIST_STATUSES });
        }
        statuses = parts as ExportListStatus[];
      }
      let dataset: string | undefined;
      if (q.dataset) {
        if (!/^[a-z0-9_.-]{1,64}$/i.test(q.dataset)) return invalid("invalid_dataset");
        dataset = q.dataset;
      }

      let rows: ExportJobRecord[];
      try {
        rows = await exportJobStore.list({
          surface,
          ...(surface === "customer" ? { tenantId: ctx.tenantId } : {}),
          limit: limit + 1,
          statuses,
          dataset,
          after,
        });
      } catch (err) {
        dataGovernanceRouteLog.logger.error({ err }, "export list read failed");
        return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
      }
      const page = rows.slice(0, limit);
      return {
        jobs: page.map(jobToWire),
        nextCursor: rows.length > limit && page.length > 0 ? encodeExportCursor(page[page.length - 1]) : null,
        filters: { status: statuses ?? null, dataset: dataset ?? null },
        readAt: new Date().toISOString(),
      };
    },
  );

  app.post<{ Body: CreateBody }>(base, async (request, reply) => {
    const ctx = guard(request, reply);
    if (!ctx) return;
    const body = request.body ?? {};
    const policy = policyForRequest(body.dataset, surface, ctx.policyRole, reply);
    if (!policy) return;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 5) {
      return reply.code(400).send({ error: "reason of at least 5 characters is required", code: "reason_required" });
    }
    const reference =
      typeof body.reference === "string" && body.reference.trim().length > 0
        ? body.reference.trim()
        : null;
    if (policy.requiresReference !== "none" && !reference) {
      return reply
        .code(400)
        .send({ error: `a ${policy.requiresReference} reference is required for this dataset` });
    }
    if (policy.requiresStepUp && !(await hasVerifiedStepUp(request, "data:export"))) {
      // Refused before any write, so no Idempotency-Key is consumed.
      return reply.code(401).send({
        error: "step_up_required",
        code: "step_up_required",
        scope: "data:export",
        operation: "data.export",
      });
    }
    const fields = Array.isArray(body.fields)
      ? body.fields.filter((f): f is string => typeof f === "string")
      : [];
    const filters = typeof body.filters === "string" ? body.filters : "";

    // Over the review threshold the job is held, not generated. An estimate
    // whose source is down is NOT evidence of being under the threshold
    // (PD-04): refuse before any write with a retriable 503 rather than
    // generating unreviewed. A dataset with no honest row source fails in
    // generation as before.
    let flagged = false;
    if (policy.reviewThreshold !== null) {
      try {
        flagged =
          (await countDatasetRows(db, policy.dataset, ctx.tenantId)) > policy.reviewThreshold;
      } catch (error) {
        if (!(error instanceof GeneratorUnavailableError)) {
          return reply.code(503).send({ error: "estimate temporarily unavailable", code: "estimate_unavailable" });
        }
      }
    }

    const scopeSummary =
      surface === "customer"
        ? await tenantScopeSummary(db, ctx.tenantId as string)
        : "Platform · all tenants";
    const input = {
      surface,
      dataset: policy.dataset,
      tenantId: ctx.tenantId,
      requestedBy: ctx.actor.actorId as string,
      requestedByRole: ctx.actor.actorRole as string,
      scopeSummary,
      fields,
      filters,
      reason,
      reference,
      status: (flagged ? "awaiting_review" : "queued") as ExportJobRecord["status"],
      policyFlagged: flagged,
    };

    // Redesign addendum C2: with the durable store, the job row, the
    // hash-chained admin_audit_log append (whose id lands in
    // export_jobs.audit_ref) and the operation receipt commit in ONE
    // transaction — an audit failure means no job exists and the request
    // answers 503. The in-memory store (dev/tests only; production refuses
    // to boot without DATABASE_URL) has no audit sink to share a
    // transaction with, so its receipt says auditStatus "pending".
    const actor = {
      id: ctx.actor.actorId as string,
      role: (ctx.actor.authRole ?? ctx.actor.actorRole ?? "unknown") as string,
      name: null,
      email: null,
    };
    let job: ExportJobRecord;
    let operation: AdminOperationSummary | null = null;
    let receipt: OperationReceiptWire;
    if (exportJobStore.isDurable() && typeof db?.transaction === "function") {
      const idemKey = idempotencyKeyOf(request);
      const names = await operationDisplayNames(db, actor, null);
      const bodyOf = (
        created: ExportJobRecord,
        op: AdminOperationSummary,
        stored: OperationReceipt,
      ) => ({
        id: created.id,
        operation: op,
        receipt: toOperationReceiptWire(stored, {
          actorDisplayName: names.actor,
          receiptPath: op.receiptPath,
        }),
      });
      let out;
      try {
        out = await runAdminOperation<ExportJobRecord>(db, {
          actor,
          tenantId: ctx.tenantId,
          capability: "governance.export.create",
          resourceType: "export_job",
          resourceIdOf: (created) => created.id,
          sourceService: "data-governance-svc",
          reason,
          reference,
          receiptPath: (id) =>
            surface === "customer" ? `/admin/receipts/${id}` : `/api/admin-svc/platform/receipts/${id}`,
          mutate: (tx) => exportJobStore.createWith(tx, input),
          audit: (created) => ({
            action: "export_job_requested",
            details: {
              surface,
              dataset: policy.dataset,
              reason,
              reference,
              policyFlagged: flagged,
              fieldCount: fields.length,
            },
            // The audit row and the job's audit_ref commit together.
            write: async (tx, event) => {
              const row = await writeAdminAudit(tx, event);
              await (tx as any)
                .update(exportJobs)
                .set({ auditRef: row.id })
                .where(eq(exportJobs.id, created.id));
              return row;
            },
          }),
          receipt: (created) => ({
            actionLabel: "Request export",
            resourceName: policy.dataset,
            jobId: created.id,
          }),
          idempotency: {
            route: `governance.exports.create:${surface}`,
            key: idemKey,
            // Actor-scoped: one operator's key never replays another's job.
            scope: `${ctx.tenantId ?? "platform"}:${actor.id}`,
            response: (created, op, stored) => ({ status: 201, body: bodyOf(created, op, stored) }),
          },
        });
      } catch (error) {
        dataGovernanceRouteLog.logger.error({ err: error }, "export job create failed");
        return reply.code(503).send({
          error: "temporarily_unavailable",
          code: "temporarily_unavailable",
          retryable: true,
          persisted: false,
        });
      }
      if (out.replayed) {
        const replay = out.body as { operation?: object };
        return reply.code(out.status).send(
          replay && replay.operation
            ? { ...replay, operation: { ...replay.operation, replayed: true } }
            : replay,
        );
      }
      job = { ...out.result, auditRef: out.receipt.auditRef };
      operation = out.operation;
      receipt = bodyOf(job, out.operation, out.receipt).receipt;
    } else {
      job = await exportJobStore.create(input);
      receipt = {
        operationId: randomUUID(),
        actionKey: "governance.export.create",
        actor: { id: actor.id, displayName: null },
        impersonator: null,
        at: new Date().toISOString(),
        result: "ok",
        auditStatus: "pending",
        auditRef: null,
        reason,
        reference,
        deliveryStatus: "none",
        resource: { type: "export_job", id: String((job as { id?: unknown }).id ?? "") },
        scope: {},
        receiptPath: null,
      };
    }
    void emitAuditEvent({
      actorId: ctx.actor.actorId ?? undefined,
      actorRole: ctx.actor.actorRole ?? "system",
      tenantId: ctx.tenantId ?? undefined,
      action: "export_job_requested",
      resourceType: "export_job",
      resourceId: job.id,
      reason,
      metadata: { dataset: policy.dataset, reference, policyFlagged: flagged },
    });
    if (job.status === "queued") {
      worker.wake();
    }
    // `id` is unchanged; `operation` (null without a durable store) and
    // `receipt` are additive.
    return reply.code(201).send({ id: job.id, operation, receipt });
  });

  app.post<{ Body: CreateBody }>(`${base}/estimate`, async (request, reply) => {
    const ctx = guard(request, reply);
    if (!ctx) return;
    const policy = policyForRequest(request.body?.dataset, surface, ctx.policyRole, reply);
    if (!policy) return;
    try {
      return { rows: await countDatasetRows(db, policy.dataset, ctx.tenantId) };
    } catch (error) {
      if (error instanceof GeneratorUnavailableError) {
        // Deterministic: this dataset has no honest row source, same class a
        // submitted job would fail with. Never invent a number.
        return reply.code(422).send({ error: "generator_unavailable" });
      }
      // The count query itself failed (DB unreachable / transient): the
      // estimate is implemented but its source is down right now.
      return reply.code(503).send({ error: "estimate temporarily unavailable" });
    }
  });

  app.post<{ Params: { id: string } }>(`${base}/:id/cancel`, async (request, reply) => {
    const ctx = guard(request, reply);
    if (!ctx) return;
    const job = await loadScopedJob(ctx, request.params.id, reply);
    if (!job) return;
    if (job.status !== "queued" && job.status !== "generating") {
      return reply.code(400).send({ error: "only queued or generating jobs can be cancelled" });
    }
    await exportJobStore.update(job.id, { status: "cancelled", completedAt: new Date() });
    void emitAuditEvent({
      actorId: ctx.actor.actorId ?? undefined,
      actorRole: ctx.actor.actorRole ?? "system",
      tenantId: job.tenantId ?? undefined,
      action: "export_job_cancelled",
      resourceType: "export_job",
      resourceId: job.id,
      metadata: { dataset: job.dataset },
    });
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>(`${base}/:id/retry`, async (request, reply) => {
    const ctx = guard(request, reply);
    if (!ctx) return;
    const job = await loadScopedJob(ctx, request.params.id, reply);
    if (!job) return;
    if (job.status !== "failed") {
      return reply.code(400).send({ error: "only failed jobs can be retried" });
    }
    await exportJobStore.update(job.id, {
      status: "queued",
      errorClass: null,
      completedAt: null,
    });
    void emitAuditEvent({
      actorId: ctx.actor.actorId ?? undefined,
      actorRole: ctx.actor.actorRole ?? "system",
      tenantId: job.tenantId ?? undefined,
      action: "export_job_retried",
      resourceType: "export_job",
      resourceId: job.id,
      metadata: { dataset: job.dataset },
    });
    worker.wake();
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>(`${base}/:id/download-sign`, async (request, reply) => {
    const ctx = guard(request, reply);
    if (!ctx) return;
    const job = await loadScopedJob(ctx, request.params.id, reply);
    if (!job) return;
    if (job.status !== "ready" || !job.storageRef) {
      return reply.code(400).send({ error: "job is not ready for download" });
    }
    if (job.expiresAt && new Date(job.expiresAt).getTime() < Date.now()) {
      return reply.code(410).send({ error: "artifact expired — re-request the export" });
    }
    const token = mintDownloadToken();
    const expiresAt = new Date(Date.now() + DOWNLOAD_LINK_TTL_MINUTES * 60_000);
    // The signer rides the downloads jsonb as a pending entry so every later
    // download append can name them, restarts included; pending entries are
    // stripped from the wire shape.
    await exportJobStore.update(job.id, {
      downloadTokenHash: hashToken(token),
      downloadExpiresAt: expiresAt,
      downloads: [
        ...job.downloads.filter((d) => !d.pending),
        { at: new Date().toISOString(), by: ctx.actor.actorId as string, pending: true },
      ],
    });
    void emitAuditEvent({
      actorId: ctx.actor.actorId ?? undefined,
      actorRole: ctx.actor.actorRole ?? "system",
      tenantId: job.tenantId ?? undefined,
      action: "export_download_link_issued",
      resourceType: "export_job",
      resourceId: job.id,
      metadata: { dataset: job.dataset, expiresAt: expiresAt.toISOString() },
    });
    return {
      url: `/api/governance/exports/download?job=${encodeURIComponent(job.id)}&token=${token}`,
    };
  });
}
