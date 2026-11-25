import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { contentModerationLog } from "@aivo/db";
import { sql, eq, and, desc, count, gte, lte, or, ilike, getTableColumns } from "drizzle-orm";
import {
  adminSvcInternalModerationSchema,
  getAdminSvcModerationSchema,
  getAdminSvcModerationByIdSchema,
  patchAdminSvcModerationByIdSchema,
  getAdminSvcModerationStatsSchema,
} from "./schemas.js";
import { logAuditEvent } from "./audit.js";
import { capabilityPreHandler } from "../lib/auth.js";
import {
  requireInternalServicePolicy,
  requirePlatformCapabilityPolicy,
} from "../lib/owner-route-policy.js";
import {
  UUID_RE,
  decodeKeyset,
  encodeKeyset,
  likePattern,
  parseIso,
  parseLimit,
  parseSearch,
  rowsOf,
  sendInvalid,
  sendUnavailable,
} from "../lib/console-reads.js";
import { adminRouteLog } from "../lib/route-log.js";

/** content_moderation_log.status (moderation_status enum). */
export const MODERATION_STATUSES = ["PENDING", "APPROVED", "REJECTED", "ESCALATED", "LOW_CONFIDENCE"] as const;

/** Whitelisted list sorts → (sort key, direction). createdAt is the default. */
const MODERATION_SORTS: Record<string, { key: "confidence" | null; dir: "asc" | "desc" }> = {
  "createdAt:desc": { key: null, dir: "desc" },
  "createdAt:asc": { key: null, dir: "asc" },
  "flagConfidence:desc": { key: "confidence", dir: "desc" },
  "flagConfidence:asc": { key: "confidence", dir: "asc" },
};

const INTERNAL_KEY =
  internalSenderSecret("INTERNAL_SERVICE_KEY");


async function requireInternalKey(req: any, reply: any) {
  const key = req.headers["x-internal-key"];
  if (!matchesLegacyInternalSecret(key, INTERNAL_KEY)) {
    return reply.status(401).send({ error: "Unauthorized" });
  }
}

export function registerInternalModerationRoute(app: FastifyInstance, db: any) {
  // Internal: AI service posts flagged content here.
  app.post(
    "/api/admin-svc/internal/moderation",
    { schema: adminSvcInternalModerationSchema, preHandler: [requireInternalServicePolicy, requireInternalKey] },
    async (request, reply) => {
      const body = request.body as any;
      if (!body?.content || !body?.flagReason || !body?.contentType) {
        return reply.code(400).send({ error: "content, flagReason, contentType required" });
      }
      const [row] = await db
        .insert(contentModerationLog)
        .values({
          tenantId: body.tenantId || null,
          learnerId: body.learnerId || null,
          sessionId: body.sessionId || null,
          contentType: body.contentType,
          content: String(body.content).slice(0, 8000),
          flagReason: body.flagReason,
          flagConfidence: body.flagConfidence != null ? String(body.flagConfidence) : null,
          gateResults: body.gateResults || null,
          tutorSku: body.tutorSku || null,
          modelUsed: body.modelUsed || null,
          status: body.status || "PENDING",
        })
        .returning({ id: contentModerationLog.id });
      return { id: row.id, status: "logged" };
    },
  );
}

export function registerModerationRoutes(
  app: FastifyInstance,
  db: any,
  options: { includeInternal?: boolean } = {},
) {
  if (options.includeInternal !== false) {
    registerInternalModerationRoute(app, db);
  }

  // List with filters + pagination.
  //
  // Addendum C6 (additive): keyset `cursor` + `limit`, free-text `q`,
  // whitelisted `sort`, and `totals` — global incident counts by status
  // computed over the WHOLE log, independent of the page and the filters.
  // `page`/`perPage` keep working (offset mode) for current clients; every
  // response also carries `nextCursor` so a client can switch to keyset
  // paging from any page. A store failure is 503, never an empty page.
  app.get(
    "/api/admin-svc/moderation",
    {
      schema: getAdminSvcModerationSchema,
      preHandler: [requirePlatformCapabilityPolicy, capabilityPreHandler("content.manage")],
    },
    async (request, reply) => {
      const q = request.query as any;

      const sort = (q.sort ?? "createdAt:desc") as string;
      const sortDef = MODERATION_SORTS[sort];
      if (!sortDef) return sendInvalid(reply, "invalid_sort", { allowed: Object.keys(MODERATION_SORTS) });
      if (q.status && !MODERATION_STATUSES.includes(q.status)) {
        return sendInvalid(reply, "invalid_status", { allowed: MODERATION_STATUSES });
      }
      if (q.tenantId && !UUID_RE.test(String(q.tenantId))) return sendInvalid(reply, "invalid_tenant_id");
      const from = q.from ? parseIso(q.from) : null;
      if (q.from && !from) return sendInvalid(reply, "invalid_from");
      const to = q.to ? parseIso(q.to) : null;
      if (q.to && !to) return sendInvalid(reply, "invalid_to");
      const needle = parseSearch(q.q);
      if (!needle.ok) return sendInvalid(reply, "invalid_q");

      const cursor = decodeKeyset(q.cursor, (v) =>
        v.s === sort && typeof v.t === "string" && typeof v.id === "string" && UUID_RE.test(v.id) &&
        (sortDef.key === null || typeof v.k === "number") && !Number.isNaN(Date.parse(v.t))
          ? { k: v.k as number | undefined, t: v.t as string, id: v.id as string }
          : null,
      );
      if (cursor === null) return sendInvalid(reply, "invalid_cursor");
      const keysetMode = cursor !== undefined || q.limit !== undefined;

      let page = 1;
      let perPage = 25;
      if (keysetMode) {
        const limit = parseLimit(q.limit, 25, 200);
        if (limit === null) return sendInvalid(reply, "invalid_limit", { min: 1, max: 200 });
        perPage = limit;
      } else {
        page = Math.max(1, parseInt(q.page || "1", 10) || 1);
        perPage = Math.min(200, Math.max(1, parseInt(q.perPage || "25", 10) || 25));
      }
      const offset = (page - 1) * perPage;

      const conds: any[] = [];
      if (q.status) conds.push(eq(contentModerationLog.status, q.status));
      if (q.contentType) conds.push(eq(contentModerationLog.contentType, q.contentType));
      if (q.tutorSku) conds.push(eq(contentModerationLog.tutorSku, q.tutorSku));
      if (q.tenantId) conds.push(eq(contentModerationLog.tenantId, q.tenantId));
      if (from) conds.push(gte(contentModerationLog.createdAt, from));
      if (to) conds.push(lte(contentModerationLog.createdAt, to));
      if (needle.value) {
        const pat = likePattern(needle.value);
        conds.push(
          or(
            ilike(contentModerationLog.flagReason, pat),
            ilike(contentModerationLog.content, pat),
            ilike(contentModerationLog.contentType, pat),
            sql`coalesce(${contentModerationLog.tutorSku}, '') ILIKE ${pat}`,
            sql`coalesce(${contentModerationLog.modelUsed}, '') ILIKE ${pat}`,
          ),
        );
      }
      const whereExpr = conds.length ? and(...conds) : undefined;

      // Keyset tuple: (sort key?, created_at at ms precision, id) in the
      // sort's direction — a total order, so pages never skip or repeat.
      const createdMs = sql`date_trunc('milliseconds', ${contentModerationLog.createdAt})`;
      const keyExpr = sortDef.key === "confidence"
        ? sql`coalesce(${contentModerationLog.flagConfidence}, -1)::float8`
        : null;
      const cmp = sortDef.dir === "desc" ? sql.raw("<") : sql.raw(">");
      const pageConds = [...conds];
      if (cursor) {
        pageConds.push(
          keyExpr
            ? sql`(${keyExpr}, ${createdMs}, ${contentModerationLog.id}) ${cmp} (${cursor.k}::float8, ${cursor.t}::timestamp, ${cursor.id}::uuid)`
            : sql`(${createdMs}, ${contentModerationLog.id}) ${cmp} (${cursor.t}::timestamp, ${cursor.id}::uuid)`,
        );
      }
      const dirSql = sql.raw(sortDef.dir === "desc" ? "DESC" : "ASC");
      const orderBy = keyExpr
        ? [sql`${keyExpr} ${dirSql}`, sql`${createdMs} ${dirSql}`, sql`${contentModerationLog.id} ${dirSql}`]
        : [sql`${createdMs} ${dirSql}`, sql`${contentModerationLog.id} ${dirSql}`];

      try {
        const rowsQuery = db
          .select({ ...getTableColumns(contentModerationLog), sortKey: keyExpr ?? sql`null` })
          .from(contentModerationLog);
        const pageWhere = pageConds.length ? and(...pageConds) : undefined;
        if (pageWhere) rowsQuery.where(pageWhere);
        const fetched = await rowsQuery
          .orderBy(...orderBy)
          .limit(perPage + 1)
          .offset(keysetMode ? 0 : offset);
        const hasMore = fetched.length > perPage;
        const pageRows = fetched.slice(0, perPage);
        const last = pageRows[pageRows.length - 1];
        const nextCursor =
          hasMore && last
            ? encodeKeyset({
                s: sort,
                ...(keyExpr ? { k: Number(last.sortKey) } : {}),
                t: (last.createdAt as Date).toISOString(),
                id: last.id,
              })
            : null;
        const items = pageRows.map(({ sortKey: _k, ...row }: any) => row);

        const totalQuery = db.select({ c: count() }).from(contentModerationLog);
        if (whereExpr) totalQuery.where(whereExpr);
        const [{ c: total }] = await totalQuery;

        // Global incident totals: the whole log, no filters, no page.
        const byStatus = rowsOf<{ status: string; count: number }>(
          await db.execute(sql`
            SELECT status::text AS status, COUNT(*)::int AS count
            FROM content_moderation_log GROUP BY status
          `),
        );
        const statusTotals: Record<string, number> = Object.fromEntries(
          MODERATION_STATUSES.map((st) => [st, 0]),
        );
        for (const r of byStatus) statusTotals[r.status] = Number(r.count);
        const all = Object.values(statusTotals).reduce((a, b) => a + b, 0);

        return {
          items,
          page,
          perPage,
          total: Number(total),
          limit: perPage,
          nextCursor,
          sort,
          q: needle.value,
          totals: { all, byStatus: statusTotals, scope: "global" },
          readAt: new Date().toISOString(),
        };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "moderation list read failed");
        return sendUnavailable(reply);
      }
    },
  );

  // Single record
  app.get(
    "/api/admin-svc/moderation/:id",
    {
      schema: getAdminSvcModerationByIdSchema,
      preHandler: [requirePlatformCapabilityPolicy, capabilityPreHandler("content.manage")],
    },
    async (request, reply) => {
      const { id } = request.params as any;
      const [row] = await db
        .select()
        .from(contentModerationLog)
        .where(eq(contentModerationLog.id, id))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "Not found" });
      return row;
    },
  );

  // Update status / review notes
  app.patch(
    "/api/admin-svc/moderation/:id",
    {
      schema: patchAdminSvcModerationByIdSchema,
      preHandler: [requirePlatformCapabilityPolicy, capabilityPreHandler("content.manage")],
    },
    async (request, reply) => {
      const { id } = request.params as any;
      const { status, reviewNotes } = request.body as any;
      const allowed = ["APPROVED", "REJECTED", "ESCALATED", "PENDING"];
      if (status && !allowed.includes(status)) {
        return reply.code(400).send({ error: `status must be one of ${allowed.join(", ")}` });
      }
      const user = (request as any).user;
      const updates: any = { reviewedBy: user.sub, reviewedAt: new Date() };
      if (status) updates.status = status;
      if (reviewNotes !== undefined) updates.reviewNotes = reviewNotes;
      const [row] = await db
        .update(contentModerationLog)
        .set(updates)
        .where(eq(contentModerationLog.id, id))
        .returning();
      if (!row) return reply.code(404).send({ error: "Not found" });

      void logAuditEvent(db, {
        action: "moderation_record_reviewed",
        actorId: user.sub,
        actorEmail: user.email ?? "unknown",
        actorRole: user.role,
        resourceType: "content_moderation_log",
        resourceId: id,
        details: { status: status ?? null, reviewNotesUpdated: reviewNotes !== undefined },
        ipAddress: request.ip,
        userAgent: request.headers["user-agent"],
        tenantId: row.tenantId ?? undefined,
      }).catch(() => {});

      return row;
    },
  );

  // Aggregate stats
  app.get(
    "/api/admin-svc/moderation/stats",
    {
      schema: getAdminSvcModerationStatsSchema,
      preHandler: [requirePlatformCapabilityPolicy, capabilityPreHandler("content.manage")],
    },
    async () => {
      const byStatus = await db.execute(sql`
      SELECT status::text AS status, COUNT(*)::int AS count
      FROM content_moderation_log GROUP BY status
    `);
      const byReason = await db.execute(sql`
      SELECT flag_reason AS reason, COUNT(*)::int AS count
      FROM content_moderation_log GROUP BY flag_reason ORDER BY count DESC LIMIT 20
    `);
      const byTutor = await db.execute(sql`
      SELECT COALESCE(tutor_sku, 'unknown') AS tutor, COUNT(*)::int AS count
      FROM content_moderation_log GROUP BY tutor_sku ORDER BY count DESC LIMIT 20
    `);
      const rows = (r: any) => (Array.isArray(r) ? r : ((r as any).rows ?? []));
      return {
        byStatus: rows(byStatus),
        byReason: rows(byReason),
        byTutor: rows(byTutor),
      };
    },
  );
}
