/**
 * billing-svc governance subscriber.
 *
 * GL-F03: the export handler used to `db.select().from(subscriptions)` and
 * put the raw rows into the bundle. The subscriptions row carries provider
 * credentials and identifiers — `googlePurchaseToken` (replayable against
 * the Play Developer API), `appleOriginalTransactionId`,
 * `defaultPaymentMethodId`, `stripeCustomerId` / `stripeSubscriptionId` —
 * none of which belong in a routine portability download.
 *
 * Two fixes here:
 *   1. EXPLICIT allowlists, projected at the query, so provider credentials
 *      never leave the database and a new column is excluded by default.
 *      The subject keeps what a person actually needs: what they are
 *      subscribed to, its state and dates, and the card brand + last four
 *      that identifies their payment method without being usable.
 *   2. Invoices were selected by `tenantId`, so a subject's export
 *      contained EVERY invoice in their tenant — other people's billing
 *      records in their download. Invoices carry no user FK, so they are
 *      now correlated to the subject through their own subscriptions'
 *      Stripe customer/subscription ids, and an invoice that cannot be
 *      attributed to the subject is not exported.
 */
import type { FastifyInstance } from "fastify";
import {
  exportProjection,
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import { subscriptions, tutorSubscriptions, invoices } from "@aivo/db";
import { and, eq, inArray, or } from "drizzle-orm";

/**
 * Exportable fields per table. EXCLUDED on purpose: every provider token and
 * identifier (stripeCustomerId, stripeSubscriptionId, stripePriceId,
 * stripeItemId, googlePurchaseToken, appleOriginalTransactionId,
 * defaultPaymentMethodId) — these authenticate or address the account at the
 * provider and are of no use to the data subject.
 */
const EXPORT_FIELDS = {
  subscriptions: [
    "id",
    "tenantId",
    "userId",
    "plan",
    "status",
    "stripeStatus",
    "paymentStatus",
    // Brand + last four identify the card to a human WITHOUT being usable.
    "defaultPaymentMethodLast4",
    "defaultPaymentMethodBrand",
    "cancelAtPeriodEnd",
    "currentPeriodStart",
    "currentPeriodEnd",
    "canceledAt",
    "trialEndsAt",
    "trialStartedAt",
    "trialConsentedAt",
    "trialConsentTermsVersion",
    "provider",
    "lifecycleStatus",
    "createdAt",
    "updatedAt",
  ],
  tutorSubscriptions: [
    "id",
    "tenantId",
    "userId",
    "tutorSku",
    "status",
    "activatedAt",
    "deactivatedAt",
    "graceEndsAt",
  ],
  invoices: [
    "id",
    "tenantId",
    "number",
    "status",
    "amountDue",
    "amountPaid",
    "currency",
    "periodStart",
    "periodEnd",
    "paidAt",
    "createdAt",
    "updatedAt",
  ],
} as const;

export function registerGovernanceRoutes(app: FastifyInstance, db: any): void {
  registerGovernanceSubscriber(app, {
    service: "billing-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) return { counts: {} };
      const uid = req.subjectId;

      const [subs, tutorSubs] = await Promise.all([
        db
          .delete(subscriptions)
          .where(eq(subscriptions.userId, uid))
          .returning({ id: subscriptions.id }),
        db
          .delete(tutorSubscriptions)
          .where(eq(tutorSubscriptions.userId, uid))
          .returning({ id: tutorSubscriptions.id }),
      ]);

      // invoices are keyed by tenantId only (no userId FK); export-only for billing records.
      return {
        counts: {
          subscriptions: subs.length,
          tutor_subscriptions: tutorSubs.length,
        },
      };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) return { counts: {}, bundle: {} };
      const uid = req.subjectId;

      // The subject's own provider ids are read here ONLY to correlate
      // their invoices; they are not projected into the bundle.
      const [subs, tutorSubs, linkRows] = await Promise.all([
        db
          .select(exportProjection(subscriptions, EXPORT_FIELDS.subscriptions))
          .from(subscriptions)
          .where(eq(subscriptions.userId, uid)),
        db
          .select(exportProjection(tutorSubscriptions, EXPORT_FIELDS.tutorSubscriptions))
          .from(tutorSubscriptions)
          .where(eq(tutorSubscriptions.userId, uid)),
        db
          .select({
            stripeCustomerId: subscriptions.stripeCustomerId,
            stripeSubscriptionId: subscriptions.stripeSubscriptionId,
          })
          .from(subscriptions)
          .where(eq(subscriptions.userId, uid)),
      ]);

      // Invoices carry no user FK. Correlate them to THIS subject via their
      // own Stripe customer/subscription ids — never the whole tenant, which
      // put other people's billing records in the subject's download.
      const distinctIds = (key: "stripeCustomerId" | "stripeSubscriptionId"): string[] => {
        const out = new Set<string>();
        for (const row of linkRows as { [k: string]: string | null }[]) {
          const value = row[key];
          if (value) out.add(value);
        }
        return [...out];
      };
      const customerIds = distinctIds("stripeCustomerId");
      const subscriptionIds = distinctIds("stripeSubscriptionId");
      let inv: unknown[] = [];
      if (req.tenantId && (customerIds.length > 0 || subscriptionIds.length > 0)) {
        const attributions = [
          ...(customerIds.length > 0 ? [inArray(invoices.stripeCustomerId, customerIds)] : []),
          ...(subscriptionIds.length > 0
            ? [inArray(invoices.stripeSubscriptionId, subscriptionIds)]
            : []),
        ];
        inv = await db
          .select(exportProjection(invoices, EXPORT_FIELDS.invoices))
          .from(invoices)
          .where(and(eq(invoices.tenantId, req.tenantId), or(...attributions)));
      }

      return {
        counts: {
          subscriptions: subs.length,
          tutor_subscriptions: tutorSubs.length,
          invoices: inv.length,
        },
        bundle: { subscriptions: subs, tutor_subscriptions: tutorSubs, invoices: inv },
      };
    },
  });
}
