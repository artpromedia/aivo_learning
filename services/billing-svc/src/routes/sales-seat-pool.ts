/**
 * RT-08 — internal seat-pool provisioning for a commercially authorized
 * sales order.
 *
 *   POST /api/billing/internal/seat-pools/:tenantId/provision
 *
 * Service-to-service only: admin-svc's fulfillment worker calls it through
 * the canonical internal contract (`callInternalService`, `x-service-token`
 * + `x-internal-service` + audience `billing-svc`). A human token is
 * refused — the pool is minted by the order's `seat_pool` step, never by a
 * console click, and admin-svc only enqueues that step after the order
 * carries a commercial authorization.
 *
 * `mode` (default `new`) says what the order does to the pool:
 *   - `new`  a first contract: create the pool, or claim an empty one;
 *   - `add`  an expansion: total += seats on the existing pool;
 *   - `set`  a renewal: total = seats, never below what is allocated.
 * Every mode is idempotent on the order id (recorded in
 * `metadata.salesOrders` under the pool lock).
 *
 * What `new` does, under a row lock on the tenant's pool:
 *   - no pool yet          → create it with `total = seats`;
 *   - the pool already
 *     names this order     → replay: nothing changes (`provisioned: false`);
 *   - an EMPTY pool (total
 *     0, nothing allocated) → claim it: `total = seats`;
 *   - anything else        → 409 `seat_pool_already_provisioned`. Expansion
 *     and renewal orders on a pool that already has capacity are not
 *     supported yet; refusing is safer than guessing whether to add or
 *     replace.
 *
 * The quoted unit price is written to `metadata.perSeatCents`, the override
 * the MRR/ARR rollup in routes/seats.ts already honours, so revenue reports
 * show what was sold. Allocation of the pool to schools stays with the
 * district (`POST /api/billing/:tenantId/allocate`, RT-03).
 *
 * The pool write and its `billing.seats.pool_provisioned` audit row commit
 * together (strict audit inside the transaction).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { resolveServiceIdentity } from "@aivo/security";
import { seatPools, tenants } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";

const log = createLogger("billing-svc.sales-seat-pool");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SEATS = 1_000_000;

const MODES = ["new", "add", "set"] as const;
type Mode = (typeof MODES)[number];

class PoolConflict extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly total: number | null,
    readonly allocated: number | null,
  ) {
    super(message);
  }
}

function fail(reply: FastifyReply, status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return reply.code(status).send({ error: code, code, message, ...extra });
}

function isUniqueViolation(err: unknown): boolean {
  let cursor: any = err;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    if (cursor.code === "23505") return true;
    cursor = cursor.cause;
  }
  return false;
}

function poolView(pool: any) {
  return {
    tenant_id: pool.tenantId,
    plan_id: pool.planId,
    total: pool.total,
    allocated: pool.allocated,
    used: pool.used,
    per_seat_cents: (pool.metadata as any)?.perSeatCents ?? null,
  };
}

export function registerSalesSeatPoolRoutes(app: FastifyInstance, db: any) {
  app.post(
    "/api/billing/internal/seat-pools/:tenantId/provision",
    {
      schema: {
        tags: ["BillingInternal"],
        summary: "Provision a tenant's seat pool for a commercially authorized sales order (service-to-service)",
        params: {
          type: "object",
          required: ["tenantId"],
          properties: { tenantId: { type: "string" } },
        },
        body: { type: "object", additionalProperties: true },
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", additionalProperties: true },
          401: { type: "object", additionalProperties: true },
          404: { type: "object", additionalProperties: true },
          409: { type: "object", additionalProperties: true },
          503: { type: "object", additionalProperties: true },
        },
      },
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const service = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "billing-svc" });
      if (service.kind !== "service") {
        return fail(
          reply,
          401,
          "service_identity_required",
          service.kind === "invalid" ? `service token rejected: ${service.reason}` : "service identity required",
        );
      }

      const { tenantId } = req.params as { tenantId: string };
      const body = (req.body ?? {}) as Record<string, unknown>;
      const orderId = typeof body.orderId === "string" ? body.orderId : "";
      const orderReference = typeof body.orderReference === "string" ? body.orderReference.slice(0, 32) : null;
      const seats = body.seats;
      const perSeatCents = body.perSeatCents;
      const planId = typeof body.planId === "string" && body.planId.trim() ? body.planId.trim() : "enterprise";
      const mode = (body.mode === undefined ? "new" : body.mode) as Mode;
      const actorUserId =
        typeof body.actorUserId === "string" && UUID_RE.test(body.actorUserId) ? body.actorUserId : null;

      if (!UUID_RE.test(tenantId)) return fail(reply, 404, "tenant_not_found", "tenant not found");
      if (!UUID_RE.test(orderId)) return fail(reply, 400, "invalid_order_id", "orderId (UUID) is required");
      if (typeof seats !== "number" || !Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS) {
        return fail(reply, 400, "invalid_seats", `seats must be an integer between 1 and ${MAX_SEATS}`);
      }
      if (typeof perSeatCents !== "number" || !Number.isInteger(perSeatCents) || perSeatCents < 0) {
        return fail(reply, 400, "invalid_per_seat_cents", "perSeatCents must be a non-negative integer");
      }
      if (!(MODES as readonly string[]).includes(mode)) {
        return fail(reply, 400, "invalid_mode", 'mode must be "new", "add" or "set"');
      }

      const run = () =>
        db.transaction(async (tx: any) => {
          const [tenant] = await tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
          if (!tenant) return { kind: "tenant_not_found" as const };
          const [pool] = await tx
            .select()
            .from(seatPools)
            .where(eq(seatPools.tenantId, tenantId))
            .for("update")
            .limit(1);
          const now = new Date();
          if (!pool) {
            if (mode !== "new") {
              throw new PoolConflict("seat_pool_not_found", `mode "${mode}" needs an existing pool`, null, null);
            }
            const [created] = await tx
              .insert(seatPools)
              .values({
                tenantId,
                planId,
                total: seats,
                allocated: 0,
                used: 0,
                metadata: { perSeatCents, salesOrders: [orderId], provisionedBy: "sales_order" },
              })
              .returning();
            await emitBillingAudit(tx, log, {
              strict: true,
              eventType: "billing.seats.pool_provisioned",
              tenantId,
              userId: actorUserId,
              resourceId: created.id,
              details: { orderId, orderReference, seats, perSeatCents, planId, previousTotal: null, service: service.identity.serviceName },
            });
            return { kind: "ok" as const, provisioned: true, pool: created };
          }
          const metadata = (pool.metadata ?? {}) as Record<string, unknown>;
          const orders = Array.isArray(metadata.salesOrders) ? (metadata.salesOrders as string[]) : [];
          // The order id is the idempotency key for every mode: a retried or
          // redelivered call for an order already applied changes nothing, so
          // an expansion's seats are never added twice.
          if (orders.includes(orderId)) return { kind: "ok" as const, provisioned: false, pool };
          let total: number;
          if (mode === "new") {
            if (pool.total !== 0 || pool.allocated !== 0) {
              throw new PoolConflict(
                "seat_pool_already_provisioned",
                "the tenant already has seat capacity that this order did not provision",
                pool.total,
                pool.allocated,
              );
            }
            total = seats;
          } else if (mode === "add") {
            total = pool.total + seats;
            if (total > MAX_SEATS) {
              throw new PoolConflict("invalid_seats", "the pool would exceed the seat maximum", pool.total, pool.allocated);
            }
          } else {
            // Renewal: the new term's contracted seats, never below what is
            // already allocated to schools (that needs a deallocation first).
            if (seats < pool.allocated) {
              throw new PoolConflict(
                "seat_pool_below_allocated",
                `the pool has ${pool.allocated} seats allocated to schools; it cannot be set to ${seats}`,
                pool.total,
                pool.allocated,
              );
            }
            total = seats;
          }
          const [updated] = await tx
            .update(seatPools)
            .set({
              planId,
              total,
              metadata: { ...metadata, perSeatCents, salesOrders: [...orders, orderId], provisionedBy: "sales_order" },
              updatedAt: now,
            })
            .where(eq(seatPools.id, pool.id))
            .returning();
          await emitBillingAudit(tx, log, {
            strict: true,
            eventType: "billing.seats.pool_provisioned",
            tenantId,
            userId: actorUserId,
            resourceId: updated.id,
            details: { orderId, orderReference, mode, seats, perSeatCents, planId, previousTotal: pool.total, total, service: service.identity.serviceName },
          });
          return { kind: "ok" as const, provisioned: true, pool: updated };
        });

      let out: any;
      try {
        try {
          out = await run();
        } catch (err) {
          // Two first-time provisions raced on seat_pools_tenant_unique: the
          // loser re-reads under the lock and resolves to replay or conflict.
          if (!isUniqueViolation(err)) throw err;
          out = await run();
        }
      } catch (err) {
        if (err instanceof PoolConflict) {
          return fail(reply, 409, err.code, err.message, { total: err.total, allocated: err.allocated });
        }
        log.error("seat pool provision failed", { err: (err as Error)?.message ?? String(err), tenantId, orderId });
        return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
      }
      if (out.kind === "tenant_not_found") return fail(reply, 404, "tenant_not_found", "tenant not found");
      return { ok: true, provisioned: out.provisioned, orderId, pool: poolView(out.pool) };
    },
  );
}
