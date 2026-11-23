/**
 * Operator surface for the versioned consumer offers.
 *
 *   GET  /api/billing/admin/offers
 *     Every registered offer, which one is on sale, and whether the provider
 *     configuration each needs is in place. Missing provider setup is an
 *     explicit rollout dependency: an operator reads this before pointing
 *     `AIVO_CONSUMER_OFFER_VERSION` at an offer, and again after.
 *
 *   GET  /api/billing/admin/offers/reconciliation
 *     Live PAID learner assignments whose `plan_version` is not a registered
 *     offer. Such a row is read as the baseline offer (never the offer on
 *     sale), and is listed here with what its purchase record says so it can
 *     be reconciled instead of being assigned current limits silently.
 *
 *   POST /api/billing/admin/offers/reconciliation/backfill
 *     Restamps those rows from the purchase record (the offer of the billed
 *     Stripe Price). Dry run unless `apply: true`. A row whose purchase
 *     record names no offer is never touched: it stays flagged.
 *
 * None of these routes changes what is sold, prices a subscription, or moves
 * a subscriber between offers.
 */

import type { FastifyInstance } from "fastify";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { learnerPlanAssignments, subscriptions } from "@aivo/db";
import {
  BASELINE_CONSUMER_OFFER_VERSION,
  CONSUMER_OFFERS,
  CONSUMER_OFFER_VERSIONS,
  CONSUMER_OFFER_VERSION_ENV,
  diffConsumerOffers,
} from "@aivo/billing-entitlements";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";
import { offerSaleReadiness } from "../lib/offer-catalog.js";
import { Permission, requirePlatformPermission } from "../lib/platform-authz.js";
import { APPLE_OFFER_PRODUCT_ENV, appleOfferProductConfigured } from "../lib/apple.js";
import { GOOGLE_OFFER_PRODUCT_ENV, googleOfferProductConfigured } from "../lib/google.js";
import { acquisitionOfferVersion, resolveStripePrice } from "../lib/stripe.js";

const log = createLogger("billing-svc.offers");

const LIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];
const PAID_PLAN_IDS = ["pro", "premium"];
const MAX_ROWS = 500;

export interface UnreconciledAssignment {
  assignmentId: string;
  learnerId: string;
  tenantId: string | null;
  planId: string;
  /** The unregistered stamp the row carries. */
  storedVersion: string;
  status: string;
  /** The offer the row is READ as until reconciled: always baseline. */
  appliedOfferVersion: string;
  /** The offer its billed Stripe Price belongs to, or null when unmapped. */
  purchaseRecordOfferVersion: string | null;
  /** `backfillable` when the purchase record names an offer, else `manual_review`. */
  resolution: "backfillable" | "manual_review";
}

/** Live paid assignments whose stamp is not a registered offer version. */
export async function listUnreconciledAssignments(
  db: any,
  limit: number = MAX_ROWS,
): Promise<UnreconciledAssignment[]> {
  const rows = await db
    .select({
      id: learnerPlanAssignments.id,
      learnerId: learnerPlanAssignments.learnerId,
      tenantId: learnerPlanAssignments.tenantId,
      planId: learnerPlanAssignments.planId,
      planVersion: learnerPlanAssignments.planVersion,
      status: learnerPlanAssignments.status,
      subscriptionId: learnerPlanAssignments.subscriptionId,
    })
    .from(learnerPlanAssignments)
    .where(
      and(
        inArray(learnerPlanAssignments.status, LIVE_ASSIGNMENT_STATUSES),
        inArray(learnerPlanAssignments.planId, PAID_PLAN_IDS),
        notInArray(learnerPlanAssignments.planVersion, [...CONSUMER_OFFER_VERSIONS]),
      ),
    )
    .limit(Math.max(1, Math.min(limit, MAX_ROWS)));

  const subscriptionIds = [
    ...new Set(rows.map((r: any) => r.subscriptionId).filter(Boolean) as string[]),
  ];
  const priceBySubscription = new Map<string, string | null>();
  if (subscriptionIds.length > 0) {
    const subs = await db
      .select({ id: subscriptions.id, stripePriceId: subscriptions.stripePriceId })
      .from(subscriptions)
      .where(inArray(subscriptions.id, subscriptionIds));
    for (const s of subs) priceBySubscription.set(s.id, s.stripePriceId ?? null);
  }

  return rows.map((r: any): UnreconciledAssignment => {
    const priceId = r.subscriptionId ? (priceBySubscription.get(r.subscriptionId) ?? null) : null;
    const resolved = resolveStripePrice(priceId);
    // The purchase record must agree with the row's plan to be trusted.
    const purchaseRecordOfferVersion =
      resolved && resolved.plan === r.planId ? resolved.offerVersion : null;
    return {
      assignmentId: r.id,
      learnerId: r.learnerId,
      tenantId: r.tenantId ?? null,
      planId: r.planId,
      storedVersion: r.planVersion,
      status: r.status,
      appliedOfferVersion: BASELINE_CONSUMER_OFFER_VERSION,
      purchaseRecordOfferVersion,
      resolution: purchaseRecordOfferVersion ? "backfillable" : "manual_review",
    };
  });
}

export function registerOfferRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/billing/admin/offers", async (req, reply) => {
    const me = await requirePlatformPermission(req, reply, Permission.BillingRead);
    if (!me) return;
    const onSale = acquisitionOfferVersion();
    return {
      offerOnSale: onSale,
      configuredBy: CONSUMER_OFFER_VERSION_ENV,
      offers: CONSUMER_OFFERS.map((offer) => {
        const readiness = offerSaleReadiness(offer.version);
        const storeRail = (
          envByOffer: Readonly<Record<string, Record<"pro" | "premium", string>>>,
          configured: (plan: "pro" | "premium", version: string) => boolean,
        ) => ({
          pro: {
            env: envByOffer[offer.version]?.pro ?? null,
            configured: configured("pro", offer.version),
          },
          premium: {
            env: envByOffer[offer.version]?.premium ?? null,
            configured: configured("premium", offer.version),
          },
        });
        return {
          version: offer.version,
          label: offer.label,
          approvedAt: offer.approvedAt,
          onSale: offer.version === onSale,
          plans: offer.plans,
          readiness: {
            ...readiness,
            apple: storeRail(APPLE_OFFER_PRODUCT_ENV, appleOfferProductConfigured),
            google: storeRail(GOOGLE_OFFER_PRODUCT_ENV, googleOfferProductConfigured),
          },
          // What changes relative to the baseline offer.
          changesFromBaseline:
            offer.version === CONSUMER_OFFER_VERSIONS[0]
              ? []
              : diffConsumerOffers(CONSUMER_OFFER_VERSIONS[0], offer.version),
        };
      }),
    };
  });

  app.get("/api/billing/admin/offers/reconciliation", async (req, reply) => {
    const me = await requirePlatformPermission(req, reply, Permission.BillingRead);
    if (!me) return;
    const rows = await listUnreconciledAssignments(db);
    return {
      count: rows.length,
      truncated: rows.length >= MAX_ROWS,
      backfillable: rows.filter((r) => r.resolution === "backfillable").length,
      manualReview: rows.filter((r) => r.resolution === "manual_review").length,
      rows,
    };
  });

  app.post<{ Body: { apply?: boolean } }>(
    "/api/billing/admin/offers/reconciliation/backfill",
    async (req, reply) => {
      const me = await requirePlatformPermission(req, reply, Permission.BillingManage);
      if (!me) return;
      const apply = req.body?.apply === true;
      const rows = await listUnreconciledAssignments(db);
      const candidates = rows.filter((r) => r.resolution === "backfillable");
      let updated = 0;
      if (apply) {
        for (const r of candidates) {
          // Guarded on the stamp we read: a row a webhook restamped in the
          // meantime is left alone.
          const res = await db
            .update(learnerPlanAssignments)
            .set({ planVersion: r.purchaseRecordOfferVersion, updatedAt: new Date() })
            .where(
              and(
                eq(learnerPlanAssignments.id, r.assignmentId),
                eq(learnerPlanAssignments.planVersion, r.storedVersion),
              ),
            )
            .returning({ id: learnerPlanAssignments.id });
          if (res.length > 0) {
            updated += 1;
            await emitBillingAudit(db, log, {
              eventType: "learner.plan_version_reconciled",
              tenantId: r.tenantId,
              userId: me.sub,
              resourceId: r.assignmentId,
              details: {
                learnerId: r.learnerId,
                planId: r.planId,
                from: r.storedVersion,
                to: r.purchaseRecordOfferVersion,
                basis: "billed_stripe_price",
              },
            });
          }
        }
      }
      return {
        dryRun: !apply,
        examined: rows.length,
        backfillable: candidates.length,
        updated,
        manualReview: rows.filter((r) => r.resolution === "manual_review"),
      };
    },
  );
}
