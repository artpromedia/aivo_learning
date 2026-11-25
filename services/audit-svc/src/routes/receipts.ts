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
import type { FastifyInstance, FastifyRequest } from "fastify";
import { producerScope, tenantScope, type ScopedRequestLike } from "./events.js";
import type { EventStore } from "../services/event-store.js";
import {
  AUDIT_STATUSES,
  type ReceiptPayload,
  type ReceiptStore,
  type ReceiptFilter,
} from "../services/receipt-store.js";

/**
 * Receipt-store mutations land in the hash-chained event log like any other
 * mutation: a receipt upsert records the emitting surface's write, and an ack
 * records the human accepting responsibility for a failed audit — the ack
 * especially must be tamper-evident, it gates highRiskAllowedAfter.
 */
async function appendReceiptChainEvent(
  audit: EventStore,
  request: FastifyRequest,
  input: {
    action: string;
    tenantId: string | null;
    operationId: string;
    actorId: string;
    actorRole: string;
    details: Record<string, unknown>;
  },
): Promise<void> {
  await audit.append({
    occurred_at: new Date().toISOString(),
    tenant_id: input.tenantId,
    actor: {
      id: input.actorId,
      role: input.actorRole,
      ip: request.ip ?? "",
      ua: (request.headers["user-agent"] as string | undefined) ?? "",
    },
    action: input.action,
    entity: { type: "operation_receipt", id: input.operationId },
    outcome: "success",
    details: input.details,
    request_id: request.id,
  });
}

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

export function registerReceiptRoutes(
  app: FastifyInstance,
  store: ReceiptStore,
  audit: EventStore,
): void {
  app.post<{ Body: ReceiptPayload }>("/receipts", async (request, reply) => {
    const scope = producerScope(request as ScopedRequestLike);
    if (!scope || (scope.tenantId && scope.tenantId !== request.body?.scope?.org)) {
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
    await appendReceiptChainEvent(audit, request, {
      action: "audit.receipt.recorded",
      tenantId: row.tenantId ?? null,
      operationId: row.operationId,
      actorId: b.actor.id,
      actorRole: b.actor.role ?? "service",
      details: { actionKey: row.actionKey, result: b.result, auditStatus: row.auditStatus },
    });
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
      const ackedBy = ctx?.actorId;
      if (!scope.scoped || !ackedBy || ackedBy !== row.actorId ||
          (request.body?.ackedBy !== undefined && request.body.ackedBy !== ackedBy)) {
        return reply.code(403).send({ error:"receipt_owner_required" });
      }
      if (row.ackedAt) return reply.code(409).send({error:"already_acknowledged"});
      // A failed emission always leaves the gate closed. Record the attempt
      // before the conditional transition; an attempt is not a success receipt.
      await appendReceiptChainEvent(audit, request, {
        action: "audit.receipt.ack_requested",
        tenantId: row.tenantId ?? null,
        operationId: row.operationId,
        actorId: ackedBy,
        actorRole: ctx?.actorRole ?? "unknown",
        details: { actionKey: row.actionKey, previousAuditStatus: row.auditStatus },
      });
      const changed = await store.ack(row.operationId, ackedBy);
      if (!changed) return reply.code(409).send({error:"receipt_changed"});
      return { ok: true };
    },
  );
}
