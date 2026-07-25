/**
 * Packet A5 — the `/receipts` surface (operation receipt store).
 *
 *   POST /receipts                    upsert by operationId (service/platform only)
 *   GET  /receipts                    keyset query: ?actor=&actionKey=&cursor=&limit=
 *   GET  /receipts/blocked?actor=     unacked-failed gate (server side of
 *                                     highRiskAllowedAfter, @aivo/admin-contracts/receipt)
 *   GET  /receipts/:operationId       single receipt by operation id
 *   POST /receipts/:operationId/ack   accept responsibility for a failed audit
 *
 * Same tenant-scope rules as routes/events.ts: service/platform principals are
 * unscoped, tenant principals are pinned to their own tenant's receipts.
 */
import type { FastifyInstance } from "fastify";
import { tenantScope, type ScopedRequestLike } from "./events.js";
import {
  AUDIT_STATUSES,
  type ReceiptPayload,
  type ReceiptStore,
  type ReceiptFilter,
} from "../services/receipt-store.js";

function parseFilter(q: Record<string, unknown>): ReceiptFilter {
  const s = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : undefined);
  const n = (k: string) => (q[k] != null && !Number.isNaN(Number(q[k])) ? Number(q[k]) : undefined);
  return {
    tenantId: s("tenantId"),
    actorId: s("actor"),
    actionKey: s("actionKey"),
    cursor: s("cursor"),
    limit: n("limit"),
  };
}

export function registerReceiptRoutes(app: FastifyInstance, store: ReceiptStore): void {
  app.post<{ Body: ReceiptPayload }>("/receipts", async (request, reply) => {
    const scope = tenantScope(request as ScopedRequestLike);
    if (scope === null || scope.scoped) {
      // Receipts are written by the emitting surfaces (services and the
      // platform console) — tenant principals only read their own.
      return reply.code(403).send({ error: "service or platform principal required" });
    }
    const b = request.body;
    // The contract's RECEIPT_REQUIRED_FIELDS, minus the display-only ones the
    // store never reads (actionLabel/resource/scope render client-side).
    if (!b?.operationId || !b?.actionKey || !b?.actor?.id || !b?.result || !b?.at || !b?.auditStatus) {
      return reply
        .code(400)
        .send({ error: "operationId, actionKey, actor.id, result, at, auditStatus are required" });
    }
    if (!(AUDIT_STATUSES as readonly string[]).includes(b.auditStatus)) {
      // A malformed status would corrupt the blocked-gate query downstream.
      return reply.code(400).send({ error: `auditStatus must be one of ${AUDIT_STATUSES.join("|")}` });
    }
    const row = await store.upsert(b);
    return reply.code(201).send(row);
  });

  app.get("/receipts", async (request, reply) => {
    const scope = tenantScope(request as ScopedRequestLike);
    if (scope === null) return reply.code(403).send({ error: "no tenant context" });
    const filter = parseFilter((request.query ?? {}) as Record<string, unknown>);
    if (scope.scoped) filter.tenantId = scope.tenantId;
    return store.query(filter);
  });

  // Static route resolves before the `:operationId` param route in Fastify's
  // router. `blocked` is the server side of highRiskAllowedAfter: an actor with
  // an unacknowledged failed-audit receipt may not run further high-risk ops.
  app.get("/receipts/blocked", async (request, reply) => {
    const scope = tenantScope(request as ScopedRequestLike);
    if (scope === null) return reply.code(403).send({ error: "no tenant context" });
    const query = (request.query ?? {}) as Record<string, unknown>;
    const ctx = (request as ScopedRequestLike).enterpriseContext;
    const actor = typeof query.actor === "string" && query.actor ? query.actor : ctx?.actorId;
    if (!actor) return reply.code(400).send({ error: "actor is required" });
    const blocked = await store.hasUnackedFailed(actor, scope.scoped ? scope.tenantId : undefined);
    return { blocked };
  });

  app.get<{ Params: { operationId: string } }>("/receipts/:operationId", async (request, reply) => {
    const scope = tenantScope(request as ScopedRequestLike);
    if (scope === null) return reply.code(403).send({ error: "no tenant context" });
    const row = await store.getByOperationId(request.params.operationId);
    // Cross-tenant operation ids 404 (not 403): don't confirm the receipt exists.
    if (!row || (scope.scoped && row.tenantId !== scope.tenantId)) {
      return reply.code(404).send({ error: "not found" });
    }
    return row;
  });

  app.post<{ Params: { operationId: string }; Body: { ackedBy?: string } }>(
    "/receipts/:operationId/ack",
    async (request, reply) => {
      const scope = tenantScope(request as ScopedRequestLike);
      if (scope === null) return reply.code(403).send({ error: "no tenant context" });
      const row = await store.getByOperationId(request.params.operationId);
      if (!row || (scope.scoped && row.tenantId !== scope.tenantId)) {
        return reply.code(404).send({ error: "not found" });
      }
      if (row.auditStatus !== "failed") {
        // Acknowledging a healthy receipt is a client bug — surface it.
        return reply.code(409).send({ error: "not_failed" });
      }
      const ctx = (request as ScopedRequestLike).enterpriseContext;
      const ackedBy =
        typeof request.body?.ackedBy === "string" && request.body.ackedBy
          ? request.body.ackedBy
          : ctx?.actorId;
      if (!ackedBy) return reply.code(400).send({ error: "ackedBy is required" });
      await store.ack(row.operationId, ackedBy);
      return { ok: true };
    },
  );
}
