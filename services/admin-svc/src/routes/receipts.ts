/**
 * Contract C-8 — durable operation receipts (admin-estate Prompt 4).
 *
 * GET  /admin/receipts                     — redesign B2: keyset-paged index
 *                                            of the tenant's receipts (school
 *                                            roles: their campus only), live
 *                                            delivery truth per page.
 * GET  /admin/receipts/:operationId        — the receipt, tenant-pinned,
 *                                            with delivery truth recomputed
 *                                            LIVE from the outbox on every
 *                                            read.
 * POST /admin/receipts/:operationId/retry  — manual replay of the
 *                                            operation's dead-lettered
 *                                            deliveries (audited).
 *
 * Registered inside the enterprise namespace (requireEnterpriseActor wall),
 * with an admin-role allowlist on top. A receipt that does not exist and a
 * receipt belonging to another tenant answer IDENTICALLY (403) — receipts
 * are evidence, and confirming a foreign operation id exists would leak the
 * shape of another customer's operations. apps/web maps that 403 to its
 * notFound state.
 *
 * The body is the OperationReceipt contract object itself
 * (@aivo/admin-contracts/receipt) plus additive lifecycle fields
 * (persistenceStatus, deliveryStatus, warnings, retryable).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  RECEIPT_LIST_STATUSES,
  SCHOOL_SCOPED_ADMIN_ROLES,
  getAdminOperationReceipt,
  listAdminOperationReceipts,
  resolveSchoolAccessContext,
  retryOperationDelivery,
  writeAdminAudit,
  type ReceiptListStatus,
} from "@aivo/db";
import { operationActors } from "../lib/operations.js";
import type { SchoolScopeActorClaims } from "../lib/school-scope.js";
import { getAdminReceiptSchema, listAdminReceiptsSchema, postAdminReceiptRetrySchema } from "./schemas.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requireDistrictAdminPolicy } from "../lib/owner-route-policy.js";

const LIST_DEFAULT_LIMIT = 25;
const LIST_MAX_LIMIT = 100;

function invalid(reply: FastifyReply, code: string, extra: Record<string, unknown> = {}) {
  return reply.code(422).send({ error: "validation", code, ...extra });
}

function parseIso(raw: string | undefined): Date | null | "invalid" {
  if (raw === undefined || raw === "") return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}

function encodeListCursor(last: { createdAt: Date; operationId: string }): string {
  return Buffer.from(JSON.stringify({ t: last.createdAt.toISOString(), id: last.operationId }), "utf8").toString("base64url");
}

function decodeListCursor(raw: string): { createdAt: Date; operationId: string } | null {
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { t?: unknown; id?: unknown };
    if (typeof v.t !== "string" || typeof v.id !== "string" || !v.id) return null;
    const at = new Date(v.t);
    return Number.isNaN(at.getTime()) ? null : { createdAt: at, operationId: v.id };
  } catch {
    return null;
  }
}

/** Receipts are an ADMIN surface: staff roles never read other people's
 *  operation records. PLATFORM_ADMIN is absent by design — operators come
 *  through audited impersonation (which carries a customer role). */
const RECEIPT_ROLES = new Set(["DISTRICT_ADMIN", "SCHOOL_ADMIN", "SPED_LEAD"]);

interface ReceiptActor extends SchoolScopeActorClaims {
  tenantId?: string;
}

function requireReceiptActor(req: FastifyRequest, reply: FastifyReply): ReceiptActor | null {
  // The enterprise namespace guard verified the JWT and stashed the payload.
  const payload = (req as FastifyRequest & { user?: ReceiptActor }).user;
  if (!payload?.sub || !RECEIPT_ROLES.has(payload.role)) {
    reply.code(403).send({ error: "receipt_access_forbidden", code: "receipt_access_forbidden" });
    return null;
  }
  if (!payload.tenantId) {
    reply.code(403).send({ error: "tenant_claim_required", code: "tenant_claim_required" });
    return null;
  }
  return payload;
}

export function registerReceiptRoutes(app: FastifyInstance, db: unknown): void {
  /**
   * Redesign B2 — receipt index. Tenant from the verified session, never
   * the query. District roles see the district (optionally narrowed with
   * ?schoolId=); SCHOOL_ADMIN / SPED_LEAD see only the campus the shared
   * resolver proves they are assigned to (the token's primary school, or
   * ?schoolId= when they hold several). In a single-campus tenant the
   * tenant IS the campus, so its whole receipt set is in scope.
   *
   * `status` is the receipt result (ok|partial|blocked|error); delivery
   * truth is the separate `deliveryStatus` — "ok" with deliveryStatus
   * "queued" is committed-but-undelivered, never success.
   */
  app.get<{
    Querystring: {
      cursor?: string;
      limit?: string;
      status?: string;
      kind?: string;
      actorId?: string;
      from?: string;
      to?: string;
      schoolId?: string;
    };
  }>("/admin/receipts", { schema: listAdminReceiptsSchema, preHandler: requireDistrictAdminPolicy }, async (req, reply) => {
    const actor = requireReceiptActor(req, reply);
    if (!actor) return;
    if (!db) {
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    }
    const q = req.query ?? {};

    let limit = LIST_DEFAULT_LIMIT;
    if (q.limit !== undefined && q.limit !== "") {
      const n = Number(q.limit);
      if (!Number.isInteger(n) || n < 1 || n > LIST_MAX_LIMIT) return invalid(reply, "invalid_limit", { max: LIST_MAX_LIMIT });
      limit = n;
    }
    let after: { createdAt: Date; operationId: string } | null = null;
    if (q.cursor) {
      after = decodeListCursor(q.cursor);
      if (!after) return invalid(reply, "invalid_cursor");
    }
    let status: ReceiptListStatus | null = null;
    if (q.status) {
      if (!(RECEIPT_LIST_STATUSES as readonly string[]).includes(q.status)) {
        return invalid(reply, "invalid_status", { allowed: RECEIPT_LIST_STATUSES });
      }
      status = q.status as ReceiptListStatus;
    }
    for (const field of ["kind", "actorId"] as const) {
      const v = q[field];
      if (v !== undefined && (v.length === 0 || v.length > 128)) return invalid(reply, `invalid_${field}`);
    }
    const from = parseIso(q.from);
    const to = parseIso(q.to);
    if (from === "invalid") return invalid(reply, "invalid_from");
    if (to === "invalid") return invalid(reply, "invalid_to");
    if (from && to && from >= to) return invalid(reply, "invalid_range");

    // Campus scope through the ONE shared resolver.
    const schoolScoped = (SCHOOL_SCOPED_ADMIN_ROLES as readonly string[]).includes(actor.role);
    let campusKeys: string[] | null = null;
    if (schoolScoped || q.schoolId) {
      let resolution;
      try {
        resolution = await resolveSchoolAccessContext(db, actor, q.schoolId ?? null);
      } catch {
        return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
      }
      if (!resolution.ok) {
        return reply.code(resolution.status).send({ error: resolution.code, code: resolution.code, message: resolution.message });
      }
      campusKeys = resolution.ctx.singleCampusTenant ? null : resolution.ctx.campusKeys;
    }

    try {
      const page = await listAdminOperationReceipts(db as never, {
        tenantId: actor.tenantId!,
        campusKeys,
        limit,
        after,
        status,
        kind: q.kind ?? null,
        actorId: q.actorId ?? null,
        from,
        to,
      });
      reply.header("cache-control", "no-store");
      return {
        items: page.items,
        nextCursor: page.hasMore && page.last ? encodeListCursor(page.last) : null,
        readAt: new Date().toISOString(),
      };
    } catch (err) {
      adminRouteLog.logger.error({ err: (err as Error)?.message }, "receipt list read failed");
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    }
  });

  app.get<{ Params: { operationId: string } }>(
    "/admin/receipts/:operationId",
    { schema: getAdminReceiptSchema, preHandler: requireDistrictAdminPolicy },
    async (req, reply) => {
      const actor = requireReceiptActor(req, reply);
      if (!actor) return;
      if (!db) return reply.code(503).send({ error: "database_unavailable" });

      const row = await getAdminOperationReceipt(db as never, {
        tenantId: actor.tenantId!,
        operationId: req.params.operationId,
      });
      // Missing and foreign are the same answer — no existence oracle.
      if (!row) return reply.code(403).send({ error: "receipt_not_found" });

      return {
        ...row.receipt,
        persistenceStatus: row.persistenceStatus,
        deliveryStatus: row.deliveryStatus,
        warnings: row.warnings,
        retryable: row.retryable,
      };
    },
  );

  app.post<{ Params: { operationId: string } }>(
    "/admin/receipts/:operationId/retry",
    { schema: postAdminReceiptRetrySchema, preHandler: requireDistrictAdminPolicy },
    async (req, reply) => {
      const actor = requireReceiptActor(req, reply);
      if (!actor) return;
      if (!db) return reply.code(503).send({ error: "database_unavailable" });

      const { operationId } = req.params;
      // The retry is itself an administrative action: its audit row and the
      // requeue commit together, and an audit failure refuses the retry —
      // the lifecycle's own rule applied to its own lever.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await (db as any).transaction(async (tx: any) => {
        const outcome = await retryOperationDelivery(tx, {
          tenantId: actor.tenantId!,
          operationId,
        });
        if (!outcome.found) return outcome;
        const { actor: subject, impersonator } = operationActors(actor);
        await writeAdminAudit(tx, {
          action: "operation_delivery_retried",
          actorId: impersonator?.id ?? subject.id,
          actorEmail: (impersonator ? "" : (subject.email ?? "")) || "",
          actorRole: impersonator?.role ?? subject.role,
          onBehalfOfId: impersonator ? subject.id : null,
          resourceType: "admin_operation",
          resourceId: operationId,
          details: { retried: outcome.retried, deliveryStatus: outcome.status },
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string | undefined) ?? null,
          tenantId: actor.tenantId ?? null,
        });
        return outcome;
      });

      if (!result.found) return reply.code(403).send({ error: "receipt_not_found" });
      return { ok: true, operationId, retried: result.retried, deliveryStatus: result.status };
    },
  );
}
