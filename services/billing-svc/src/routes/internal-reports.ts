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
import { subscriptions, seatPools } from "@aivo/db";
import { normalizeStoredPlan, PLAN_CATALOG, type PlanId } from "@aivo/billing-entitlements";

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
  if (!auth?.startsWith("Bearer ") || auth.slice(7) !== expected) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

export function registerInternalReportsRoutes(app: FastifyInstance, db: any): void {
  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/internal/reports/subscriptions",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply.status(503).send({ error: "billing-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const tenantId = req.query.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });

      const subs: { plan: string; status: string | null; stripeStatus: string | null }[] = await db
        .select({ plan: subscriptions.plan, status: subscriptions.status, stripeStatus: subscriptions.stripeStatus })
        .from(subscriptions)
        .where(eq(subscriptions.tenantId, tenantId));

      let topPlan: PlanId = "free";
      let mrrCents = 0;
      for (const sub of subs) {
        if (!isActiveSubscription(sub)) continue;
        const { planId } = normalizeStoredPlan(sub.plan);
        if (PLAN_RANK[planId] > PLAN_RANK[topPlan]) topPlan = planId;
        mrrCents += PLAN_CATALOG[planId].amountCents ?? 0;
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
}
