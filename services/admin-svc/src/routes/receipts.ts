/**
 * Contract C-8 — durable operation receipts (admin-estate Prompt 4).
 *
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
import { getAdminOperationReceipt, retryOperationDelivery, writeAdminAudit } from "@aivo/db";
import { operationActors } from "../lib/operations.js";
import type { SchoolScopeActorClaims } from "../lib/school-scope.js";
import { getAdminReceiptSchema, postAdminReceiptRetrySchema } from "./schemas.js";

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
    reply.code(403).send({ error: "receipt_access_forbidden" });
    return null;
  }
  if (!payload.tenantId) {
    reply.code(403).send({ error: "tenant_claim_required" });
    return null;
  }
  return payload;
}

export function registerReceiptRoutes(app: FastifyInstance, db: unknown): void {
  app.get<{ Params: { operationId: string } }>(
    "/admin/receipts/:operationId",
    { schema: getAdminReceiptSchema },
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
    { schema: postAdminReceiptRetrySchema },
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
