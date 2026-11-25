/**
 * Platform receipt read (redesign addendum C2, WS1).
 *
 *   GET /api/admin-svc/platform/receipts/:operationId
 *
 * Platform-scoped operations (platform config apply/rollback, provider
 * registry create/publish, platform-surface export jobs) write their
 * operation_receipts row with tenant_id NULL, and the customer read
 * `/admin/receipts/:operationId` is tenant-pinned and closed to platform
 * roles. This is the address their `receiptPath` names, so a client that
 * lost a mutation response can re-read the committed result.
 *
 * Registered in the PLATFORM namespace (customer roles never reach it) and
 * gated on `audit:read` — the same permission as the platform audit log,
 * which already shows these operations across tenants. Every response is
 * `cache-control: no-store`.
 */
import type { FastifyInstance } from "fastify";
import {
  getOperationReceiptUnpinned,
  resolveActorDisplayNames,
} from "@aivo/db";
import { toOperationReceiptWire } from "@aivo/admin-contracts";
import { Permission } from "@aivo/security";
import { requirePermission } from "../lib/permissions.js";
import { platformReceiptPath, sendTemporarilyUnavailable } from "../lib/operations.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" }, code: { type: "string" } },
} as const;

export function registerPlatformReceiptRoutes(app: FastifyInstance, db: unknown): void {
  app.get<{ Params: { operationId: string } }>(
    "/api/admin-svc/platform/receipts/:operationId",
    {
      schema: {
        tags: ["Admin"],
        operationId: "getAdminSvcPlatformReceipt",
        summary: "Read one operation receipt (platform staff, audit:read)",
        params: {
          type: "object",
          required: ["operationId"],
          properties: { operationId: { type: "string", minLength: 1, maxLength: 128 } },
        },
        response: {
          200: { type: "object", additionalProperties: true },
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          503: errorResponse,
        },
      },
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.AuditRead)],
    },
    async (req, reply) => {
      reply.header("cache-control", "no-store");
      const { operationId } = req.params;
      let row;
      let names: Map<string, string>;
      try {
        row = await getOperationReceiptUnpinned(db as never, operationId);
        names = row
          ? await resolveActorDisplayNames(db as never, [
              row.receipt.actor?.id,
              row.receipt.impersonator?.id,
            ])
          : new Map();
      } catch (err) {
        adminRouteLog.logger.error({ err: String(err) }, "platform receipt read failed");
        return sendTemporarilyUnavailable(reply);
      }
      if (!row) {
        return reply.code(404).send({ error: "receipt_not_found", code: "receipt_not_found" });
      }
      const stored = row.receipt;
      // Tenant receipts keep their customer address; platform ones point here.
      const receiptPath = row.tenantId
        ? `/admin/receipts/${row.operationId}`
        : platformReceiptPath(row.operationId);
      return {
        receipt: toOperationReceiptWire(stored, {
          actorDisplayName: names.get(stored.actor.id) ?? null,
          impersonatorDisplayName: stored.impersonator
            ? (names.get(stored.impersonator.id) ?? null)
            : null,
          receiptPath,
        }),
        actionLabel: stored.actionLabel,
        resource: stored.resource,
        scope: stored.scope,
        diff: stored.diff ?? [],
        tenantId: row.tenantId,
        persistenceStatus: row.persistenceStatus,
        deliveryStatus: row.deliveryStatus,
        readAt: new Date().toISOString(),
      };
    },
  );
}
