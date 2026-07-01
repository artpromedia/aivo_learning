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
  appendAudit,
  adminAuditLog,
  districtActivityLog,
} from "@aivo/db";
import { Permission } from "@aivo/security";
import { eq, and, count, desc } from "drizzle-orm";
import {
  getDistrictProvisioningSummarySchema,
  getDistrictProvisioningBatchesSchema,
  getDistrictProvisioningBatchByIdSchema,
  postDistrictProvisioningBatchSchema,
} from "./schemas.js";
import { delegatedAdminRbacV2Enabled, requestHasPermission } from "../lib/permissions.js";

const BATCH_TYPES = ["schools_import", "teachers_import", "learners_provision"] as const;

function ensureDistrictPermission(req: any, reply: any, permission: Permission): boolean {
  if (!delegatedAdminRbacV2Enabled() || requestHasPermission(req.user, permission)) {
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
    req.log?.warn?.({ err: String(err) }, `${action} audit append failed`);
  }
}

function deriveStatus(totalRows: number, successRows: number, errorRows: number): string {
  if (totalRows > 0 && successRows === 0) return "failed";
  if (errorRows > 0) return "partial";
  return "completed";
}

export async function registerDistrictProvisioningRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // --- SUMMARY (seat state + pending requests + batch rollup) ------
  app.get(
    "/api/district/provisioning/summary",
    { schema: getDistrictProvisioningSummarySchema },
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
      const tid = req.tenantId;

      const [[pool], [tenant], [learnerCount], [pendingReq], [batchCount], [lastBatch]] =
        await Promise.all([
          db.select().from(seatPools).where(eq(seatPools.tenantId, tid)).limit(1),
          db.select().from(tenants).where(eq(tenants.id, tid)).limit(1),
          db.select({ c: count() }).from(learners).where(eq(learners.tenantId, tid)),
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
      if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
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
      if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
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
      if (!ensureDistrictPermission(req, reply, Permission.UserManage)) return;
      const tid = req.tenantId;
      const body = (req.body || {}) as {
        type?: string;
        totalRows?: number;
        successRows?: number;
        errorRows?: number;
        seatBlocked?: number;
        rows?: Array<{ rowNumber?: number; field?: string; level?: string; code?: string; message?: string }>;
      };

      if (!body.type || !(BATCH_TYPES as readonly string[]).includes(body.type)) {
        return reply.status(400).send({ error: `type must be one of ${BATCH_TYPES.join(", ")}` });
      }
      const totalRows = Math.max(0, Number(body.totalRows ?? 0) | 0);
      const successRows = Math.max(0, Number(body.successRows ?? 0) | 0);
      const errorRows = Math.max(0, Number(body.errorRows ?? 0) | 0);
      const seatBlocked = Math.max(0, Number(body.seatBlocked ?? 0) | 0);
      const status = deriveStatus(totalRows, successRows, errorRows);
      // Cap persisted row detail so a huge CSV can't write an unbounded number
      // of rows; the counts above remain the source of truth for the totals.
      const rowDetails = Array.isArray(body.rows) ? body.rows.slice(0, 500) : [];

      const batchId = await db.transaction(async (tx: any) => {
        const [batch] = await tx
          .insert(provisioningBatches)
          .values({
            tenantId: tid,
            type: body.type,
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
        details: { type: body.type, totalRows, successRows, errorRows, status },
      });

      return { success: true, batchId, status };
    },
  );
}
