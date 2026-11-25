import { FastifyInstance } from "fastify";
import {
  adminAuditLog,
  districtActivityLog,
  appendAudit,
  operationReceipts,
  getAdminOperationReceipt,
  deliveryStateForOperations,
} from "@aivo/db";
import { Permission } from "@aivo/security";
import { createReadDedupe } from "@aivo/audit-client";
import { eq, desc, asc, sql, and, gte, gt, lt, lte, or, count, ilike, getTableColumns } from "drizzle-orm";
import { startCsv, EXPORT_ROW_CAP } from "../lib/csv.js";
import {
  getAdminSvcAuditLogExportSchema,
  getAdminSvcAuditLogSchema,
  getAdminSvcAuditLogReceiptSchema,
  getAdminSvcActivitySchema,
  postAdminSvcAuditLogReadEventsSchema,
} from "./schemas.js";
import { requirePermission } from "../lib/permissions.js";
import { UUID_RE as CONSOLE_UUID_RE, parseIso, sendInvalid, sendUnavailable } from "../lib/console-reads.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requireDualAdminPolicy, requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";

export async function logAuditEvent(
  db: any,
  event: {
    action: string;
    actorId: string;
    actorEmail: string;
    actorRole: string;
    onBehalfOfId?: string | null;
    resourceType: string;
    resourceId?: string;
    details?: any;
    ipAddress?: string;
    userAgent?: string;
    tenantId?: string;
  },
) {
  // Sprint 4: route admin audit writes through the hash-chain helper so
  // every row gets prev_hash/hash. Without this, tamper evidence breaks
  // and the verifier reports the row as legacy (unhashed).
  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    action: event.action,
    actorId: event.actorId,
    actorEmail: event.actorEmail,
    actorRole: event.actorRole,
    onBehalfOfId: event.onBehalfOfId ?? null,
    resourceType: event.resourceType,
    resourceId: event.resourceId ?? null,
    details: event.details ?? null,
    ipAddress: event.ipAddress ?? null,
    userAgent: event.userAgent ?? null,
    tenantId: event.tenantId ?? null,
  });
}

// ── AdminDataGrid cursor envelope (packet A3) ───────────────────────────────
// Opaque cursors are base64url JSON; the browser never inspects them, so the
// payload can be whatever the endpoint's keyset (or offset) needs.

export function encodeCursor(cursor: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor<T extends Record<string, unknown>>(raw: unknown): T | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as T) : null;
  } catch {
    return null;
  }
}

// ── Addendum C6: audit outcome + receipt link ──────────────────────────────
// `outcome` is derived in SQL so the `result` filter and `total` agree with
// the rows. Precedence: the linked operation receipt's `result` (the
// server-issued OperationReceipt) → an explicit `details.outcome` /
// `details.result` the writer recorded → an action name that records a
// failure/denial/refusal → otherwise `success` ("recorded": the row
// records an action that happened). `outcomeSource` names which rule fired.
export const AUDIT_OUTCOMES = ["success", "failure", "partial"] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

// Fully qualified: drizzle renders a bare "id" in a SELECT list, which
// inside the subquery would bind to operation_receipts.id.
const AUDIT_ID_QUALIFIED = sql.raw(`"admin_audit_log"."id"`);
const receiptOperationIdSql = sql<string | null>`(select r.operation_id from operation_receipts r where r.audit_ref = ${AUDIT_ID_QUALIFIED}::text order by r.created_at asc limit 1)`;
const receiptResultSql = sql<string | null>`(select r.receipt->>'result' from operation_receipts r where r.audit_ref = ${AUDIT_ID_QUALIFIED}::text order by r.created_at asc limit 1)`;
const detailsOutcomeSql = sql`lower(coalesce(${adminAuditLog.details}->>'outcome', ${adminAuditLog.details}->>'result', ''))`;
const FAILURE_ACTION_RE = "(fail|denied|refused)";

const auditOutcomeSql = sql<AuditOutcome>`(case
  when ${receiptResultSql} = 'ok' then 'success'
  when ${receiptResultSql} = 'partial' then 'partial'
  when ${receiptResultSql} in ('blocked', 'error') then 'failure'
  when ${detailsOutcomeSql} in ('ok', 'success', 'succeeded') then 'success'
  when ${detailsOutcomeSql} = 'partial' then 'partial'
  when ${detailsOutcomeSql} in ('failure', 'failed', 'error', 'denied', 'refused', 'blocked') then 'failure'
  when ${adminAuditLog.action} ~* ${FAILURE_ACTION_RE} then 'failure'
  else 'success' end)`;

const auditOutcomeSourceSql = sql<"receipt" | "details" | "action" | "recorded">`(case
  when ${receiptResultSql} in ('ok', 'partial', 'blocked', 'error') then 'receipt'
  when ${detailsOutcomeSql} in ('ok', 'success', 'succeeded', 'partial', 'failure', 'failed', 'error', 'denied', 'refused', 'blocked') then 'details'
  when ${adminAuditLog.action} ~* ${FAILURE_ACTION_RE} then 'action'
  else 'recorded' end)`;

function toAuditRow(e: any) {
  const { receiptOperationId, receiptResult, ...row } = e;
  return {
    ...row,
    receipt: receiptOperationId
      ? {
          operationId: receiptOperationId,
          result: receiptResult ?? null,
          href: `/api/admin-svc/audit-log/receipts/${encodeURIComponent(receiptOperationId)}`,
        }
      : null,
  };
}

export function registerAuditRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/admin-svc/audit-log",
    {
      schema: getAdminSvcAuditLogSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.AuditRead)],
    },
    async (request, reply) => {
      // AdminDataGrid envelope (packet A3), keyset on `seq` — the audit table
      // is append-only and unbounded, so page position must not be an OFFSET
      // scan. `q`/`size` are the grid's names; `search`/`pageSize` kept for
      // pre-envelope callers.
      //
      // Addendum C6 (additive): `tenantId` and `result` filters; every row
      // carries `outcome` + `outcomeSource`, and `receipt` (the linked
      // operation_receipts row, or null); the envelope adds `readAt` and
      // echoes `filters`. A store failure is 503, never an empty page.
      const {
        action,
        actorId,
        resourceType,
        resourceId,
        from,
        to,
        size: sizeStr,
        pageSize,
        q,
        search,
        sort,
        cursor: cursorRaw,
        tenantId,
        result,
      } = request.query as any;

      const size = Math.max(1, Math.min(100, Number(sizeStr ?? pageSize ?? 50) || 50));
      const needle = q ?? search;

      if (tenantId !== undefined && tenantId !== "" && !CONSOLE_UUID_RE.test(String(tenantId))) {
        return sendInvalid(reply, "invalid_tenant_id");
      }
      if (result !== undefined && result !== "" && !AUDIT_OUTCOMES.includes(String(result) as AuditOutcome)) {
        return sendInvalid(reply, "invalid_result", { allowed: AUDIT_OUTCOMES });
      }
      // A malformed date is the caller's error (422), not a store outage.
      if (from && !parseIso(String(from))) return sendInvalid(reply, "invalid_from");
      if (to && !parseIso(String(to))) return sendInvalid(reply, "invalid_to");

      const conditions: any[] = [];
      if (action) conditions.push(eq(adminAuditLog.action, action));
      if (actorId) conditions.push(eq(adminAuditLog.actorId, actorId));
      if (resourceType) conditions.push(eq(adminAuditLog.resourceType, resourceType));
      if (resourceId) conditions.push(eq(adminAuditLog.resourceId, resourceId));
      if (from) conditions.push(gte(adminAuditLog.createdAt, new Date(from)));
      if (to) conditions.push(lte(adminAuditLog.createdAt, new Date(to)));
      if (tenantId) conditions.push(eq(adminAuditLog.tenantId, String(tenantId)));
      if (result) conditions.push(sql`${auditOutcomeSql} = ${String(result)}`);
      if (needle) {
        conditions.push(
          or(
            ilike(adminAuditLog.actorEmail, `%${needle}%`),
            ilike(adminAuditLog.action, `%${needle}%`),
            sql`${adminAuditLog.details}::text ILIKE ${"%" + needle + "%"}`,
          ),
        );
      }
      const whereOf = (conds: any[]) => (conds.length > 0 ? and(...conds) : undefined);
      const where = whereOf(conditions);

      // Sprint B3 — whitelisted sort; anything else keeps newest-first. seq is
      // insertion-ordered, so it doubles as the createdAt sort key with a
      // total order (createdAt alone ties within a millisecond).
      const ascending =
        sort === "createdAt:asc" || sort === "at:asc" || sort === "occurredAt:asc";

      const cur = decodeCursor<{ seq?: number; dir?: string }>(cursorRaw);
      const cursorSeq = cur && Number.isFinite(Number(cur.seq)) ? Number(cur.seq) : null;
      const dirPrev = cur?.dir === "prev";

      try {
        const [totalResult] = await db.select({ count: count() }).from(adminAuditLog).where(where);
        const total = Number(totalResult.count);

        const keyConds = [...conditions];
        if (cursorSeq !== null) {
          // "next" continues past the cursor in display order; "prev" walks back.
          const forward = ascending ? !dirPrev : dirPrev;
          keyConds.push(
            forward ? gt(adminAuditLog.seq, cursorSeq) : lt(adminAuditLog.seq, cursorSeq),
          );
        }
        // A prev page is fetched in reverse display order (the `size` rows
        // NEAREST the cursor), then flipped back.
        const fetchAsc = dirPrev ? !ascending : ascending;
        let entries = await db
          .select({
            ...getTableColumns(adminAuditLog),
            outcome: auditOutcomeSql,
            outcomeSource: auditOutcomeSourceSql,
            receiptOperationId: receiptOperationIdSql,
            receiptResult: receiptResultSql,
          })
          .from(adminAuditLog)
          .where(whereOf(keyConds))
          .orderBy(fetchAsc ? asc(adminAuditLog.seq) : desc(adminAuditLog.seq))
          .limit(size);
        if (dirPrev) entries = [...entries].reverse();

        // 1-based index of the first row (grid's "51–100 of …"): rows before it
        // in display order, counted against the SAME filters.
        let offset = 1;
        if (entries.length > 0 && cursorSeq !== null) {
          const first = entries[0];
          const beforeCond = ascending
            ? lt(adminAuditLog.seq, first.seq)
            : gt(adminAuditLog.seq, first.seq);
          const [beforeResult] = await db
            .select({ count: count() })
            .from(adminAuditLog)
            .where(whereOf([...conditions, beforeCond]));
          offset = Number(beforeResult.count) + 1;
        }

        const hasNext = entries.length > 0 && offset - 1 + entries.length < total;
        const readAt = new Date().toISOString();
        return {
          rows: entries.map(toAuditRow),
          nextCursor: hasNext
            ? encodeCursor({ seq: entries[entries.length - 1].seq, dir: "next" })
            : null,
          prevCursor:
            entries.length > 0 && offset > 1
              ? encodeCursor({ seq: entries[0].seq, dir: "prev" })
              : null,
          total,
          offset,
          hiddenColumns: [],
          missingSources: [],
          asOf: readAt,
          readAt,
          filters: {
            tenantId: tenantId ? String(tenantId) : null,
            result: result ? String(result) : null,
          },
        };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "audit-log read failed");
        return sendUnavailable(reply);
      }
    },
  );

  // Addendum C6 — the receipt behind an audit event, at platform scope.
  // The audit log already discloses cross-tenant audit rows to audit:read;
  // this is the same authority reading the operation_receipts row that a
  // row's `receipt.href` names. Unknown id → typed 404; store down → 503.
  app.get(
    "/api/admin-svc/audit-log/receipts/:operationId",
    {
      schema: getAdminSvcAuditLogReceiptSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.AuditRead)],
    },
    async (request, reply) => {
      const { operationId } = request.params as { operationId: string };
      if (!operationId || operationId.length > 128) {
        return reply.code(404).send({ error: "not_found", code: "receipt_not_found" });
      }
      try {
        const [row] = await db
          .select()
          .from(operationReceipts)
          .where(eq(operationReceipts.operationId, operationId))
          .limit(1);
        if (!row) return reply.code(404).send({ error: "not_found", code: "receipt_not_found" });
        let receipt = row.receipt;
        let deliveryStatus = row.deliveryStatus;
        let retryable = row.retryable;
        if (row.tenantId) {
          // Tenant-owned receipts go through the canonical read so delivery
          // truth is recomputed live from the outbox.
          const live = await getAdminOperationReceipt(db, {
            tenantId: row.tenantId,
            operationId,
          });
          if (live) {
            receipt = live.receipt;
            deliveryStatus = live.deliveryStatus;
            retryable = live.retryable;
          }
        } else {
          const live = (await deliveryStateForOperations(db, [operationId])).get(operationId);
          if (live && live.status !== "none") deliveryStatus = live.status;
        }
        return {
          operationId: row.operationId,
          tenantId: row.tenantId ?? null,
          actionKey: row.actionKey,
          auditRef: row.auditRef ?? null,
          auditStatus: row.auditStatus,
          persistenceStatus: row.persistenceStatus,
          deliveryStatus,
          retryable,
          createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
          receipt,
          readAt: new Date().toISOString(),
        };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "audit receipt read failed");
        return sendUnavailable(reply);
      }
    },
  );

  // Sprint B3 — audited CSV export of the SAME filtered query. The export
  // event lands on the audit log BEFORE streaming begins, so "who exported
  // what" is answerable even for aborted downloads.
  app.get(
    "/api/admin-svc/audit-log/export.csv",
    {
      schema: getAdminSvcAuditLogExportSchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.AuditRead)],
    },
    async (request: any, reply) => {
      const { action, actorId, resourceType, resourceId, from, to, search, sort } =
        request.query as any;
      const conditions: any[] = [];
      if (action) conditions.push(eq(adminAuditLog.action, action));
      if (actorId) conditions.push(eq(adminAuditLog.actorId, actorId));
      if (resourceType) conditions.push(eq(adminAuditLog.resourceType, resourceType));
      if (resourceId) conditions.push(eq(adminAuditLog.resourceId, resourceId));
      if (from) conditions.push(gte(adminAuditLog.createdAt, new Date(from)));
      if (to) conditions.push(lte(adminAuditLog.createdAt, new Date(to)));
      if (search) {
        conditions.push(
          or(
            ilike(adminAuditLog.actorEmail, `%${search}%`),
            ilike(adminAuditLog.action, `%${search}%`),
            sql`${adminAuditLog.details}::text ILIKE ${"%" + search + "%"}`,
          ),
        );
      }
      const where = conditions.length > 0 ? and(...conditions) : undefined;

      // Canonical 11-key writer profile (all keys, nulls explicit) so the
      // chain verifier can recompute this row — see audit-chain-verify.ts.
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "admin.data.exported",
        actorId: request.user?.sub ?? "unknown",
        actorEmail: request.user?.email ?? null,
        actorRole: String(request.user?.role ?? "UNKNOWN"),
        onBehalfOfId: null,
        resourceType: "audit_log",
        resourceId: null,
        tenantId: null,
        details: { filters: { action, actorId, resourceType, resourceId, from, to, search } },
        ipAddress: (request.headers["x-forwarded-for"] as string) || request.ip || null,
        userAgent: (request.headers["user-agent"] as string) || null,
      });

      const write = startCsv(reply, "audit-log.csv", [
        "createdAt",
        "action",
        "actorEmail",
        "actorRole",
        "resourceType",
        "resourceId",
        "tenantId",
        "details",
      ]);
      const order = sort === "createdAt:asc" ? asc(adminAuditLog.createdAt) : desc(adminAuditLog.createdAt);
      const batch = 1_000;
      for (let offset = 0; offset < EXPORT_ROW_CAP; offset += batch) {
        const rows = await db
          .select()
          .from(adminAuditLog)
          .where(where)
          .orderBy(order)
          .limit(batch)
          .offset(offset);
        for (const row of rows) {
          write([
            row.createdAt?.toISOString?.() ?? row.createdAt,
            row.action,
            row.actorEmail,
            row.actorRole,
            row.resourceType,
            row.resourceId,
            row.tenantId,
            row.details,
          ]);
        }
        if (rows.length < batch) break;
      }
      reply.raw.end();
      return reply;
    },
  );

  app.get(
    "/api/admin-svc/activity",
    {
      schema: getAdminSvcActivitySchema,
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.AuditRead)],
    },
    async () => {
      const entries = await db
        .select()
        .from(adminAuditLog)
        .orderBy(desc(adminAuditLog.createdAt))
        .limit(20);
      return entries;
    },
  );

  registerReadEventRoute(app, db);
}

// ── Sprint B4 — sensitive-READ auditing ─────────────────────────────────
// "Who viewed this child's data, when" must be answerable in-product, so
// the web-admin detail pages report each sensitive view here. Events land
// hash-chained on admin_audit_log (platform trail) and, when the resource
// belongs to a tenant, on district_activity_log too — that is the row a
// district admin sees on their own audit page. Per-(actor, resource)
// dedupe keeps a page refresh from spamming the trail; the window is
// documented in docs/audit-event-taxonomy.md.

const READ_EVENT_ACTIONS: Record<string, string> = {
  "admin.user.viewed": "user",
  "admin.learner.viewed": "learner",
  "admin.dsar.viewed": "dsar_request",
};
const READ_EVENT_BATCH_CAP = 20;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface AdminReadEventInput {
  action: string;
  resourceType: string;
  resourceId: string;
  tenantId?: string | null;
}

// Process-local on purpose: across replicas/restarts the worst case is an
// extra TRUE read event, never a lost one.
const readDedupe = createReadDedupe();

export function registerReadEventRoute(app: FastifyInstance, db: any) {
  app.post(
    "/api/admin-svc/audit-log/read-events",
    {
      schema: postAdminSvcAuditLogReadEventsSchema,
      // UserRead is the same permission that grants the detail pages
      // being audited — anyone able to view must be able to self-report.
      preHandler: [requireDualAdminPolicy, (req, reply) => requirePermission(req, reply, Permission.UserRead)],
    },
    async (request: any, reply) => {
      const body = request.body as { events?: unknown };
      const events = Array.isArray(body?.events) ? body.events : null;
      if (!events || events.length === 0 || events.length > READ_EVENT_BATCH_CAP) {
        return reply
          .status(400)
          .send({ error: `events must be a 1..${READ_EVENT_BATCH_CAP} item array` });
      }

      for (const raw of events) {
        const e = raw as AdminReadEventInput;
        const expectedType = READ_EVENT_ACTIONS[e?.action ?? ""];
        if (!expectedType) {
          return reply.status(400).send({ error: `unsupported read action: ${String(e?.action)}` });
        }
        if (e.resourceType !== expectedType) {
          return reply
            .status(400)
            .send({ error: `resourceType for ${e.action} must be ${expectedType}` });
        }
        if (typeof e.resourceId !== "string" || !e.resourceId || e.resourceId.length > 255) {
          return reply.status(400).send({ error: "resourceId must be a non-empty string" });
        }
        if (e.tenantId != null && !UUID_RE.test(String(e.tenantId))) {
          return reply.status(400).send({ error: "tenantId must be a uuid when present" });
        }
      }

      const actorId = String(request.user?.sub ?? "");
      const actorEmail = request.user?.email ?? null;
      const actorRole = String(request.user?.role ?? "UNKNOWN");
      const ipAddress = (request.headers["x-forwarded-for"] as string) || request.ip || null;
      const userAgent = (request.headers["user-agent"] as string) || null;

      let recorded = 0;
      let deduped = 0;
      for (const raw of events) {
        const e = raw as AdminReadEventInput;
        if (!readDedupe.shouldEmit(actorId, e.action, e.resourceType, e.resourceId)) {
          deduped += 1;
          continue;
        }
        // NO content fields in details — the redaction taxonomy forbids
        // IEP/medical/free-text in audit metadata. Actor + resource + tenant
        // identify the access; the resource row itself holds the data.
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          action: e.action,
          actorId,
          actorEmail,
          actorRole,
          onBehalfOfId: null,
          resourceType: e.resourceType,
          resourceId: e.resourceId,
          details: {},
          ipAddress,
          userAgent,
          tenantId: e.tenantId ?? null,
        });
        if (e.tenantId && UUID_RE.test(actorId)) {
          // District-visible copy: this row is what lets a district answer
          // "who viewed this child's data" on its OWN audit page. FK
          // constraints (actor/tenant must exist in this DB) are enforced —
          // a violation must never void the platform row above.
          try {
            await appendAudit(db, "district_activity_log", districtActivityLog, {
              tenantId: e.tenantId,
              action: e.action,
              actorId,
              actorName: actorEmail,
              onBehalfOfId: null,
              resourceType: e.resourceType,
              resourceId: e.resourceId,
              details: {},
            });
          } catch (err) {
            adminRouteLog.logger.warn(
              { err, tenantId: e.tenantId },
              "read-event: district trail append failed (platform row recorded)",
            );
          }
        }
        recorded += 1;
      }

      return { recorded, deduped };
    },
  );
}
