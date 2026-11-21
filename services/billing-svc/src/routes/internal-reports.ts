/**
 * Internal reporting endpoint (reports-svc wiring, RS-P0 PR3-P0-01).
 *
 * GET /api/internal/reports/subscriptions?tenantId= →
 *   { tenantId, plan, mrrUsd, seatsLicensed, seatsActive }
 *
 * Real numbers from billing's own tables, tenant-scoped at the query:
 *   - plan      → the highest-tier plan among the tenant's active
 *                 subscriptions (catalog order free < pro < premium <
 *                 enterprise), "free" when none.
 *   - mrrUsd    → Σ catalog monthly price over active subscriptions
 *                 (enterprise custom pricing has no catalog amount and
 *                 contributes 0 until priced via invoices — a real gap in
 *                 the catalog, not fabricated data).
 *   - seats     → the tenant's seat pool (total / used); 0 when no pool
 *                 exists (a real zero: no seats provisioned).
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer only; 503 fail-closed when unset.
 */
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { subscriptions, seatPools, tenants } from "@aivo/db";
import {
  normalizeStoredPlan,
  PLAN_CATALOG,
  SEAT_LIST_RATE_CENTS,
  SEAT_LIST_RATE_CURRENCY,
  type PlanId,
} from "@aivo/billing-entitlements";
import { hasInternalServiceToken, matchesLegacyInternalSecret, resolveServiceIdentity } from "@aivo/security";
import { computeMrrCents, MRR_RECOGNIZED_STATUSES } from "../domain/seats.js";
import { monthlyListCentsForSubscription } from "../lib/offer-catalog.js";

const PLAN_RANK: Record<PlanId, number> = { free: 0, pro: 1, premium: 2, enterprise: 3 };

/** Stripe-truth first; the legacy enum only decides when stripeStatus is absent. */
function isActiveSubscription(row: { stripeStatus: string | null; status: string | null }): boolean {
  if (row.stripeStatus) return ["active", "trialing", "past_due"].includes(row.stripeStatus);
  return row.status === "ACTIVE";
}

async function requireServiceToken(req: any, reply: any) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ") || !matchesLegacyInternalSecret(auth.slice(7), expected)) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

type SubLine = {
  tenantId?: string;
  plan: string;
  status: string | null;
  stripeStatus: string | null;
  /** The billed Stripe Price: names the offer version the row pays. */
  stripePriceId?: string | null;
};
type PoolLine = { planId: string; total: number; metadata: unknown };

export interface TenantBillingFacts {
  tenantId: string;
  /** Monthly recurring revenue in minor units; null when the price is not known. */
  mrrCents: number | null;
  currency: typeof SEAT_LIST_RATE_CURRENCY;
  interval: "month";
  /** Licensed seats; null when neither a seat pool nor a tenant cap exists. */
  seats: number | null;
  basis: "seat_pool" | "plan_catalog" | "none";
}

function lifecycle(sub: SubLine): string {
  return (sub.stripeStatus ?? sub.status ?? "").toLowerCase();
}

/**
 * Billing's MRR for one tenant, by the same rules as GET /api/billing/:tenantId/summary:
 * a seat pool bills per seat (pool override, else the seat list rate); without a
 * pool, each recognized subscription bills its catalog monthly price. A plan
 * with no list price (custom enterprise) makes the figure unknown, not 0.
 */
export function tenantBillingFacts(input: {
  tenantId: string;
  pool: PoolLine | null;
  seatLimit: number | null;
  subs: SubLine[];
}): TenantBillingFacts {
  const base = { tenantId: input.tenantId, currency: SEAT_LIST_RATE_CURRENCY, interval: "month" as const };
  if (input.pool) {
    const override = (input.pool.metadata as { perSeatCents?: unknown } | null)?.perSeatCents;
    const perSeat =
      typeof override === "number" && Number.isFinite(override) && override >= 0
        ? override
        : SEAT_LIST_RATE_CENTS[input.pool.planId];
    const status =
      input.subs.length === 0 ? "active" : input.subs.some((s) => MRR_RECOGNIZED_STATUSES.has(lifecycle(s))) ? "active" : lifecycle(input.subs[0]!);
    return {
      ...base,
      mrrCents:
        perSeat == null
          ? null
          : computeMrrCents([{ amountCents: perSeat, interval: "month", quantity: Math.max(0, input.pool.total), status }]),
      seats: input.pool.total,
      basis: "seat_pool",
    };
  }
  const recognized = input.subs.filter((s) => MRR_RECOGNIZED_STATUSES.has(lifecycle(s)));
  // Each subscription bills the list price of the offer it was BOUGHT under
  // (read from its billed Price), not the offer on sale.
  const amounts = recognized.map((s) => monthlyListCentsForSubscription(s));
  return {
    ...base,
    mrrCents: amounts.some((a) => a == null) ? null : computeMrrCents(
      recognized.map((s, i) => ({ amountCents: amounts[i]!, interval: "month", status: lifecycle(s) })),
    ),
    seats: input.seatLimit,
    basis: input.subs.length ? "plan_catalog" : "none",
  };
}

/** billing-accounts exposes every tenant's MRR: only admin-svc, addressed to billing-svc, may read it. */
const BILLING_ACCOUNTS_CALLERS = new Set(["admin-svc"]);

async function requireBillingAccountsCaller(req: any, reply: any) {
  if (!hasInternalServiceToken()) {
    return reply.status(503).send({ error: "internal_service_token_unconfigured" });
  }
  const caller = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "billing-svc" });
  if (caller.kind !== "service") {
    return reply.status(401).send({ error: "internal_service_token_required" });
  }
  if (req.headers["x-aivo-audience"] !== "billing-svc" || !BILLING_ACCOUNTS_CALLERS.has(caller.identity.serviceName)) {
    return reply.status(403).send({ error: "service_caller_not_allowed" });
  }
}

export function registerInternalReportsRoutes(app: FastifyInstance, db: any): void {
  /**
   * GET /api/internal/reports/billing-accounts → { accounts: TenantBillingFacts[], sourceAsOf }
   * Every tenant with a subscription or a seat pool; the admin billing
   * console reads MRR and seats from here (billing owns both).
   */
  app.get(
    "/api/internal/reports/billing-accounts",
    { preHandler: requireBillingAccountsCaller },
    async (_req, reply) => {
      if (!db) {
        return reply.status(503).send({ error: "billing-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const [subs, pools, caps]: [SubLine[], (PoolLine & { tenantId: string })[], { id: string; seatLimit: number | null }[]] =
        await Promise.all([
          db
            .select({
              tenantId: subscriptions.tenantId,
              plan: subscriptions.plan,
              status: subscriptions.status,
              stripeStatus: subscriptions.stripeStatus,
              stripePriceId: subscriptions.stripePriceId,
            })
            .from(subscriptions),
          db
            .select({ tenantId: seatPools.tenantId, planId: seatPools.planId, total: seatPools.total, metadata: seatPools.metadata })
            .from(seatPools),
          db.select({ id: tenants.id, seatLimit: tenants.seatLimit }).from(tenants),
        ]);
      const subsByTenant = new Map<string, SubLine[]>();
      for (const s of subs) {
        const k = String(s.tenantId);
        subsByTenant.set(k, [...(subsByTenant.get(k) ?? []), s]);
      }
      const poolByTenant = new Map(pools.map((p) => [String(p.tenantId), p]));
      const capByTenant = new Map(caps.map((c) => [String(c.id), c.seatLimit ?? null]));
      const ids = new Set([...subsByTenant.keys(), ...poolByTenant.keys()]);
      const accounts = [...ids].map((tenantId) =>
        tenantBillingFacts({
          tenantId,
          pool: poolByTenant.get(tenantId) ?? null,
          seatLimit: capByTenant.get(tenantId) ?? null,
          subs: subsByTenant.get(tenantId) ?? [],
        }),
      );
      return reply.send({ accounts, sourceAsOf: new Date().toISOString() });
    },
  );

  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/internal/reports/subscriptions",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply.status(503).send({ error: "billing-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const tenantId = req.query.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });

      const subs: {
        plan: string;
        status: string | null;
        stripeStatus: string | null;
        stripePriceId: string | null;
      }[] = await db
        .select({
          plan: subscriptions.plan,
          status: subscriptions.status,
          stripeStatus: subscriptions.stripeStatus,
          stripePriceId: subscriptions.stripePriceId,
        })
        .from(subscriptions)
        .where(eq(subscriptions.tenantId, tenantId));

      let topPlan: PlanId = "free";
      let mrrCents = 0;
      for (const sub of subs) {
        if (!isActiveSubscription(sub)) continue;
        const { planId } = normalizeStoredPlan(sub.plan);
        if (PLAN_RANK[planId] > PLAN_RANK[topPlan]) topPlan = planId;
        mrrCents += monthlyListCentsForSubscription(sub) ?? 0;
      }

      const [pool] = await db
        .select({ total: seatPools.total, used: seatPools.used })
        .from(seatPools)
        .where(eq(seatPools.tenantId, tenantId));

      return reply.send({
        tenantId,
        plan: topPlan,
        mrrUsd: Math.round(mrrCents) / 100,
        seatsLicensed: pool?.total ?? 0,
        seatsActive: pool?.used ?? 0,
      });
    },
  );

  /**
   * Household billing migration DRY-RUN (read-only). Maps every live paid
   * per-learner assignment onto its prospective household LearnerSubscription
   * with old amount, new amount, learner position, discount, and household
   * totals, plus the exception report (missing ownership, provider
   * quantity > 1, shared provider subscriptions). Writes nothing; the
   * discount policy itself stays behind AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY.
   */
  app.get<{ Querystring: { grandfatherOwnerIds?: string } }>(
    "/api/internal/reports/household-migration-dry-run",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply
          .status(503)
          .send({ error: "billing-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const { buildHouseholdMigrationDryRun } = await import("../lib/household-migration.js");
      const grandfatherOwnerIds = (req.query.grandfatherOwnerIds ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const report = await buildHouseholdMigrationDryRun(db, { grandfatherOwnerIds });
      return reply.send(report);
    },
  );
}
