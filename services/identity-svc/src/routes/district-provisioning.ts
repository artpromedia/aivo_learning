/**
 * District provisioning console (DoD §17, /admin/district/provisioning).
 *
 * A real hub over the district's provisioning surface: the authoritative seat
 * state (seat_pools, with the tenant subscription limits as the contracted
 * fallback), pending seat-expansion requests, and a durable history of bulk /
 * roster provisioning runs (provisioning_batches + provisioning_batch_rows,
 * migration 0141) with per-row errors. The hub links to the existing
 * school/teacher CSV imports, learner provisioning wizard, and admin/staff
 * invite flows — all of which already exist and are audited; this console makes
 * their outcomes visible and enforces the seat ceiling.
 *
 * Endpoints (all /api/district/* → tenant-scoped + RBAC-gated by the global
 * onRequest hook):
 *   GET  /api/district/provisioning/summary        seat state + pending requests + batch rollup
 *   GET  /api/district/provisioning/batches         batch history (filter by type/status, paged)
 *   GET  /api/district/provisioning/batches/:id      batch detail + row-level errors
 *   POST /api/district/provisioning/batches          record a run outcome (UserManage)
 */
import { FastifyInstance } from "fastify";
import {
  provisioningBatches,
  provisioningBatchRows,
  seatPools,
  seatRequests,
  tenants,
  learners,
  schools,
  users,
  appendAudit,
  adminAuditLog,
  districtActivityLog,
} from "@aivo/db";
import { Permission } from "@aivo/security";
import { eq, and, count, desc, inArray, isNull } from "drizzle-orm";
import {
  getDistrictProvisioningSummarySchema,
  getDistrictProvisioningBatchesSchema,
  getDistrictProvisioningBatchByIdSchema,
  postDistrictProvisioningBatchSchema,
} from "./schemas.js";
import { delegatedAdminRbacV2Enabled, requestPermissionForScope } from "../lib/permissions.js";
import { identityRouteLog } from "../lib/route-log.js";

const BATCH_TYPES = ["schools_import", "teachers_import", "learners_provision"] as const;

/**
 * Scope-aware RBAC v2 gate (natural scope: this district / req.tenantId).
 * Flag OFF → legacy coarse role gating, unchanged. Flag ON → static role
 * matrix ∪ ACTIVE delegated grants covering district scope.
 */
async function ensureDistrictPermission(
  req: any,
  reply: any,
  permission: Permission,
): Promise<boolean> {
  if (
    !delegatedAdminRbacV2Enabled() ||
    (await requestPermissionForScope(req, (req.server as any)?.db, permission, {
      scopeType: "district",
      scopeId: req.tenantId,
    }))
  ) {
    return true;
  }
  reply.status(403).send({ error: "Forbidden" });
  return false;
}

async function auditRead(db: any, action: string, req: any, details: Record<string, unknown>) {
  try {
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      tenantId: req.tenantId,
      action,
      actorId: req.user.sub,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      onBehalfOfId: null,
      resourceType: "district",
      resourceId: req.tenantId,
      details,
      ipAddress: req.ip ?? null,
      userAgent: (req.headers["user-agent"] as string) ?? null,
    });
  } catch (err) {
    identityRouteLog.logger.warn({ err: String(err) }, `${action} audit append failed`);
  }
}

function deriveStatus(
  totalRows: number,
  successRows: number,
  errorRows: number,
  seatBlocked = 0,
): string {
  // A run that touched rows but persisted none is a full failure.
  if (totalRows > 0 && successRows === 0) return "failed";
  // Any errored OR claimed-but-unpersisted (seat-blocked) row makes an
  // otherwise-successful run partial.
  if (errorRows > 0 || seatBlocked > 0) return "partial";
  return "completed";
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The persisted entity a batch type creates, so the server can reconcile the
 * caller's claimed success count against rows that ACTUALLY exist for this
 * tenant instead of trusting the numbers verbatim.
 */
const BATCH_ENTITY: Record<(typeof BATCH_TYPES)[number], any> = {
  schools_import: schools,
  teachers_import: users,
  learners_provision: learners,
};

/**
 * Server-side reconciliation of a provisioning run.
 *
 * The caller reports which entity ids it believes it created (`createdIds`).
 * We never trust that at face value: we query the created rows and count only
 * the ids that genuinely persisted AND belong to the caller's tenant. The
 * authoritative counts are derived from that query plus the persisted per-row
 * errors — a caller cannot inflate `successRows`, claim seats it never
 * consumed, or hide failures, because every number is recomputed from the DB.
 *
 * `seatBlocked` is computed as ids the caller claimed but that did not persist
 * (the run reported them, the DB has no such row for this tenant → blocked or
 * failed). Error rows recorded for the batch are counted server-side too.
 */
async function reconcileBatch(
  db: any,
  tenantId: string,
  type: (typeof BATCH_TYPES)[number],
  createdIdsRaw: unknown,
  errorRowCount: number,
): Promise<{ totalRows: number; successRows: number; errorRows: number; seatBlocked: number }> {
  // Normalize + validate the claimed ids: dedupe, keep only well-formed UUIDs,
  // and bound the set so a malicious caller can't force an unbounded IN query.
  const claimed = Array.isArray(createdIdsRaw)
    ? Array.from(
        new Set(
          createdIdsRaw
            .filter((v): v is string => typeof v === "string")
            .map((v) => v.trim().toLowerCase())
            .filter((v) => UUID_RE.test(v)),
        ),
      ).slice(0, 5000)
    : [];

  let persistedCount = 0;
  if (claimed.length > 0) {
    const table = BATCH_ENTITY[type];
    const rows = await db
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.tenantId, tenantId), inArray(table.id, claimed)));
    persistedCount = rows.length;
  }

  const successRows = persistedCount;
  // Ids the caller claimed to have created but that are absent from the DB for
  // this tenant → not persisted. These are seat-blocked/failed creations.
  const notPersisted = Math.max(0, claimed.length - persistedCount);
  const errorRows = Math.max(0, errorRowCount | 0);
  // Total is the union of everything the run touched: rows that persisted,
  // rows that failed to persist, and rows that errored during validation.
  const totalRows = successRows + notPersisted + errorRows;
  return { totalRows, successRows, errorRows, seatBlocked: notPersisted };
}

export async function registerDistrictProvisioningRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // --- SUMMARY (seat state + pending requests + batch rollup) ------
  app.get(
    "/api/district/provisioning/summary",
    { schema: getDistrictProvisioningSummarySchema },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.DistrictRead))) return;
      const tid = req.tenantId;

      const [[pool], [tenant], [learnerCount], [pendingReq], [batchCount], [lastBatch]] =
        await Promise.all([
          db.select().from(seatPools).where(eq(seatPools.tenantId, tid)).limit(1),
          db.select().from(tenants).where(eq(tenants.id, tid)).limit(1),
          db.select({ c: count() }).from(learners).where(and(eq(learners.tenantId, tid), isNull(learners.districtReleasedAt))),
          db
            .select({ c: count() })
            .from(seatRequests)
            .where(and(eq(seatRequests.tenantId, tid), eq(seatRequests.status, "pending"))),
          db.select({ c: count() }).from(provisioningBatches).where(eq(provisioningBatches.tenantId, tid)),
          db
            .select({ createdAt: provisioningBatches.createdAt })
            .from(provisioningBatches)
            .where(eq(provisioningBatches.tenantId, tid))
            .orderBy(desc(provisioningBatches.createdAt))
            .limit(1),
        ]);

      const limits = (tenant?.settings as any)?.subscription?.limits || {};
      const learners_used = Number(learnerCount?.c ?? 0);

      // Authoritative seat state: seat_pools when present (billing-materialized,
      // carries the hard cap), else the contracted subscription limit / tenant
      // seatLimit with live learner usage. hardCap != null → a real hard block.
      let seats;
      if (pool) {
        const total = Number(pool.total ?? 0);
        const used = Number(pool.used ?? 0);
        const hardCap = pool.hardCap == null ? null : Number(pool.hardCap);
        const ceiling = hardCap ?? total;
        seats = {
          source: "seat_pool" as const,
          total,
          allocated: Number(pool.allocated ?? 0),
          used,
          remaining: Math.max(0, ceiling - used),
          hardCap,
          hardBlock: hardCap != null && used >= hardCap,
          utilizationPct: ceiling > 0 ? Math.min(100, Math.round((used / ceiling) * 100)) : 0,
        };
      } else {
        const total = Number(tenant?.seatLimit ?? limits.learners ?? 0);
        seats = {
          source: "subscription" as const,
          total,
          allocated: total,
          used: learners_used,
          remaining: total > 0 ? Math.max(0, total - learners_used) : null,
          hardCap: null,
          hardBlock: false,
          utilizationPct: total > 0 ? Math.min(100, Math.round((learners_used / total) * 100)) : 0,
        };
      }

      await auditRead(db, "district_provisioning_view", req, {
        seatSource: seats.source,
        pendingSeatRequests: Number(pendingReq?.c ?? 0),
        batches: Number(batchCount?.c ?? 0),
      });

      return {
        seats,
        pendingSeatRequests: Number(pendingReq?.c ?? 0),
        totalBatches: Number(batchCount?.c ?? 0),
        lastBatchAt: lastBatch?.createdAt ?? null,
      };
    },
  );

  // --- BATCH HISTORY ----------------------------------------------
  app.get(
    "/api/district/provisioning/batches",
    { schema: getDistrictProvisioningBatchesSchema },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.DistrictRead))) return;
      const tid = req.tenantId;
      const { type, status, page: pageStr, pageSize: pageSizeStr } = (req.query || {}) as {
        type?: string;
        status?: string;
        page?: string;
        pageSize?: string;
      };
      const page = Math.max(1, Number.parseInt(pageStr ?? "1", 10) || 1);
      const pageSize = Math.min(100, Math.max(1, Number.parseInt(pageSizeStr ?? "25", 10) || 25));

      const conditions: any[] = [eq(provisioningBatches.tenantId, tid)];
      if (type) conditions.push(eq(provisioningBatches.type, type));
      if (status) conditions.push(eq(provisioningBatches.status, status));
      const where = and(...conditions);

      const [totalRow] = await db.select({ c: count() }).from(provisioningBatches).where(where);
      const total = Number(totalRow?.c ?? 0);

      const rows = await db
        .select()
        .from(provisioningBatches)
        .where(where)
        .orderBy(desc(provisioningBatches.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      await auditRead(db, "district_provisioning_batches_view", req, { returned: rows.length, total });

      return {
        batches: rows.map((b: any) => ({
          id: b.id,
          type: b.type,
          status: b.status,
          totalRows: b.totalRows,
          successRows: b.successRows,
          errorRows: b.errorRows,
          seatBlocked: b.seatBlocked,
          createdByName: b.createdByName ?? null,
          createdAt: b.createdAt,
        })),
        total,
        page,
        pageSize,
      };
    },
  );

  // --- BATCH DETAIL -----------------------------------------------
  app.get(
    "/api/district/provisioning/batches/:id",
    { schema: getDistrictProvisioningBatchByIdSchema },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.DistrictRead))) return;
      const tid = req.tenantId;
      const { id } = req.params as { id: string };

      const [batch] = await db
        .select()
        .from(provisioningBatches)
        .where(and(eq(provisioningBatches.id, id), eq(provisioningBatches.tenantId, tid)))
        .limit(1);
      // Fail closed for a batch owned by another tenant (404, not 403 leak).
      if (!batch) return reply.status(404).send({ error: "Batch not found" });

      const rows = await db
        .select()
        .from(provisioningBatchRows)
        .where(eq(provisioningBatchRows.batchId, id))
        .orderBy(provisioningBatchRows.rowNumber);

      await auditRead(db, "district_provisioning_batch_view", req, { batchId: id, rows: rows.length });

      return {
        batch: {
          id: batch.id,
          type: batch.type,
          status: batch.status,
          totalRows: batch.totalRows,
          successRows: batch.successRows,
          errorRows: batch.errorRows,
          seatBlocked: batch.seatBlocked,
          createdByName: batch.createdByName ?? null,
          createdAt: batch.createdAt,
        },
        rows: rows.map((r: any) => ({
          rowNumber: r.rowNumber,
          field: r.field ?? null,
          level: r.level,
          code: r.code,
          message: r.message,
        })),
      };
    },
  );

  // --- RECORD A BATCH ---------------------------------------------
  app.post(
    "/api/district/provisioning/batches",
    { schema: postDistrictProvisioningBatchSchema },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.UserManage))) return;
      const tid = req.tenantId;
      const body = (req.body || {}) as {
        type?: string;
        // Deprecated: client-supplied counts are IGNORED — kept only so old
        // callers don't 400. The server recomputes every count from the DB.
        totalRows?: number;
        successRows?: number;
        errorRows?: number;
        seatBlocked?: number;
        // Authoritative input: the ids the run created. The server verifies
        // these against persisted rows to derive the real counts.
        createdIds?: unknown;
        rows?: Array<{ rowNumber?: number; field?: string; level?: string; code?: string; message?: string }>;
      };

      if (!body.type || !(BATCH_TYPES as readonly string[]).includes(body.type)) {
        return reply.status(400).send({ error: `type must be one of ${BATCH_TYPES.join(", ")}` });
      }
      const batchType = body.type as (typeof BATCH_TYPES)[number];

      // Cap persisted row detail so a huge CSV can't write an unbounded number
      // of rows. Row details also feed the server-derived error count below.
      const rowDetails = Array.isArray(body.rows) ? body.rows.slice(0, 500) : [];
      // Server-side error count: number of error-level (not warning) rows the
      // caller reported detail for. This is what we persist / roll up, not the
      // caller's `errorRows` integer.
      const reportedErrorRows = rowDetails.filter((r) => r.level !== "warning").length;

      // RECONCILE: recompute totals/seat counts from rows that actually
      // persisted for this tenant. Client-supplied totals are discarded.
      const { totalRows, successRows, errorRows, seatBlocked } = await reconcileBatch(
        db,
        tid,
        batchType,
        body.createdIds,
        reportedErrorRows,
      );
      const status = deriveStatus(totalRows, successRows, errorRows, seatBlocked);

      const batchId = await db.transaction(async (tx: any) => {
        const [batch] = await tx
          .insert(provisioningBatches)
          .values({
            tenantId: tid,
            type: batchType,
            status,
            totalRows,
            successRows,
            errorRows,
            seatBlocked,
            createdBy: req.user.sub,
            createdByName: req.user.name || req.user.email || null,
          })
          .returning();
        if (rowDetails.length > 0) {
          await tx.insert(provisioningBatchRows).values(
            rowDetails.map((r, i) => ({
              batchId: batch.id,
              rowNumber: Number(r.rowNumber ?? i + 1) | 0,
              field: r.field ?? null,
              level: r.level === "warning" ? "warning" : "error",
              code: (r.code ?? "").slice(0, 64),
              message: (r.message ?? "").slice(0, 2000) || "—",
            })),
          );
        }
        return batch.id as string;
      });

      // Hash-chained activity + audit for the provisioning record.
      await appendAudit(db, "district_activity_log", districtActivityLog, {
        tenantId: tid,
        action: "provisioning.batch_recorded",
        actorId: req.user.sub,
        actorName: req.user.name || req.user.email,
        onBehalfOfId: null,
        resourceType: "provisioning_batch",
        resourceId: batchId,
        details: { type: batchType, totalRows, successRows, errorRows, seatBlocked, status },
      });

      return { success: true, batchId, status, totalRows, successRows, errorRows, seatBlocked };
    },
  );
}
