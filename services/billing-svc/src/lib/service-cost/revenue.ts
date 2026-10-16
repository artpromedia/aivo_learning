/**
 * F6 — authorized revenue for the period / subject.
 *
 * Reads billing-svc's own tables only:
 *   gross     `invoices` paid in the month (amountPaid, currency), one
 *             component per invoice currency; a currency other than the
 *             period's needs a DECLARED rate (period `denominators.fx` or an
 *             `fx_rate` line on an imported provider record) — otherwise the
 *             component is `pending` / `fx_rate_not_declared` with a null
 *             value and the native amount in provenance. Nothing converts
 *             silently.
 *   discount  household `learner_subscriptions` (list − net) for learners
 *             of the tenant whose paid period overlaps the month, in the
 *             household account's currency; coupon redemptions by count
 *             (their money value is not in the ledger ⇒ `unavailable`).
 *   refund    `unavailable` — `charge.refunded` is handled as a Stripe event
 *             (routes/webhooks.ts revokes the Focus add-on); no refund
 *             ledger exists in billing-svc.
 *   credit    `unavailable` — no credit-note ledger exists.
 *   fee       processor fees from an imported provider record (`stripe`
 *             lines attributed to the subject) when present, else
 *             `unavailable`.
 *
 * Provenance names invoice ids, subscription counts and coupon codes — never
 * a learner.
 */
import { and, eq, gt, gte, inArray, lt, sql } from "drizzle-orm";
import {
  billingCouponRedemptions,
  householdBillingAccounts,
  invoices,
  learnerSubscriptions,
  learners,
} from "@aivo/db";
import {
  convertMinor,
  isoNow,
  monthRange,
  normalizeCurrency,
  resolveDeclaredFx,
  toNumber,
  type PeriodRow,
  type ProviderRecordRow,
  type RevenueDraft,
} from "./types.js";
import { latestPerProvider } from "./collect.js";

function unavailableRevenue(kind: RevenueDraft["kind"], componentKey: string, currency: string, reason: string, asOf: string, extra: Record<string, unknown> = {}): RevenueDraft {
  return { kind, componentKey, valueStatus: "unavailable", valueMinor: null, currency, fxProvenance: null, provenance: { reason, ...extra }, asOf };
}

/** Native-currency amount → period-currency component, with FX honesty (pure). */
export function revenueInPeriodCurrency(
  kind: RevenueDraft["kind"],
  componentKey: string,
  nativeMinor: number,
  nativeCurrency: string,
  period: PeriodRow,
  providerRecords: ProviderRecordRow[],
  provenance: Record<string, unknown>,
  asOf: string,
): RevenueDraft {
  const from = normalizeCurrency(nativeCurrency);
  const to = normalizeCurrency(period.currency);
  const fx = resolveDeclaredFx(from, to, period.denominators, providerRecords);
  if (from !== to && !fx) {
    return {
      kind,
      componentKey,
      valueStatus: "pending",
      valueMinor: null,
      currency: to,
      fxProvenance: null,
      provenance: { ...provenance, reason: "fx_rate_not_declared", nativeMinor, nativeCurrency: from },
      asOf,
    };
  }
  return {
    kind,
    componentKey,
    valueStatus: "actual",
    valueMinor: convertMinor(nativeMinor, fx),
    currency: to,
    fxProvenance: fx,
    provenance: { ...provenance, nativeMinor, nativeCurrency: from },
    asOf,
  };
}

export interface RevenueResult {
  revenue: RevenueDraft[];
  sources: Record<string, { status: "read" | "unavailable"; rows?: number; reason?: string }>;
}

export async function collectRevenue(
  db: any,
  period: PeriodRow,
  providerRecords: ProviderRecordRow[],
  opts: { now?: Date } = {},
): Promise<RevenueResult> {
  const asOf = isoNow(opts.now);
  const currency = normalizeCurrency(period.currency);
  const { start, end } = monthRange(period.period);
  const out: RevenueDraft[] = [];
  const sources: RevenueResult["sources"] = {};

  if (period.subjectKind === "cohort") {
    for (const kind of ["gross", "discount", "refund", "credit", "fee"] as const) {
      out.push(unavailableRevenue(kind, `${kind}:cohort:none`, currency, "cohort_membership_not_declared", asOf));
    }
    sources.invoices = { status: "unavailable", reason: "cohort_membership_not_declared" };
    return { revenue: out, sources };
  }

  // ── gross: invoices paid in the month ─────────────────────────────────
  const invoiceConds = [eq(invoices.status, "paid"), gte(invoices.paidAt, start), lt(invoices.paidAt, end), gt(invoices.amountPaid, 0)];
  if (period.subjectKind === "tenant") invoiceConds.push(eq(invoices.tenantId, period.subjectKey));
  const paid: { id: string; amountPaid: number; currency: string }[] = await db
    .select({ id: invoices.id, amountPaid: invoices.amountPaid, currency: invoices.currency })
    .from(invoices)
    .where(and(...invoiceConds))
    .orderBy(invoices.id);
  sources.invoices = { status: "read", rows: paid.length };
  const byCurrency = new Map<string, { sum: number; ids: string[] }>();
  for (const inv of paid) {
    const cur = normalizeCurrency(inv.currency);
    const g = byCurrency.get(cur) ?? { sum: 0, ids: [] };
    g.sum += toNumber(inv.amountPaid);
    g.ids.push(inv.id);
    byCurrency.set(cur, g);
  }
  if (byCurrency.size === 0) {
    out.push({
      kind: "gross",
      componentKey: "gross:invoices:none",
      valueStatus: "actual",
      valueMinor: 0,
      currency,
      fxProvenance: null,
      provenance: { invoiceIds: [], note: "no paid invoice recorded for the subject in the period (billing-svc owns the invoice table)" },
      asOf,
    });
  }
  for (const [cur, g] of [...byCurrency.entries()].sort()) {
    out.push(revenueInPeriodCurrency("gross", `gross:invoices:${cur}`, g.sum, cur, period, providerRecords, { invoiceIds: g.ids, invoiceCount: g.ids.length }, asOf));
  }

  // ── discount: household per-learner subscriptions (list − net) ────────
  const subConds = [
    inArray(learnerSubscriptions.status, ["active", "past_due"]),
    lt(learnerSubscriptions.currentPeriodStart, end),
    gt(learnerSubscriptions.currentPeriodEnd, start),
  ];
  if (period.subjectKind === "tenant") subConds.push(eq(learners.tenantId, period.subjectKey));
  const subs: { cur: string; count: string; list: string; net: string }[] = await db
    .select({
      cur: householdBillingAccounts.currency,
      count: sql<string>`count(*)`,
      list: sql<string>`coalesce(sum(${learnerSubscriptions.listAmountCents}), 0)`,
      net: sql<string>`coalesce(sum(${learnerSubscriptions.netAmountCents}), 0)`,
    })
    .from(learnerSubscriptions)
    .innerJoin(learners, eq(learners.id, learnerSubscriptions.learnerId))
    .innerJoin(householdBillingAccounts, eq(householdBillingAccounts.id, learnerSubscriptions.householdBillingAccountId))
    .where(and(...subConds))
    .groupBy(householdBillingAccounts.currency);
  sources.learner_subscriptions = { status: "read", rows: subs.length };
  if (subs.length === 0) {
    out.push({
      kind: "discount",
      componentKey: "discount:learner_subscriptions:none",
      valueStatus: "actual",
      valueMinor: 0,
      currency,
      fxProvenance: null,
      provenance: { subscriptionCount: 0, note: "no household learner subscription overlaps the period for the subject" },
      asOf,
    });
  }
  for (const s of [...subs].sort((a, b) => (a.cur < b.cur ? -1 : 1))) {
    const cur = normalizeCurrency(s.cur);
    const discount = toNumber(s.list) - toNumber(s.net);
    out.push(
      revenueInPeriodCurrency("discount", `discount:learner_subscriptions:${cur}`, discount, cur, period, providerRecords, { subscriptionCount: toNumber(s.count), listMinor: toNumber(s.list), netMinor: toNumber(s.net) }, asOf),
    );
  }

  // ── discount: coupon redemptions (count known, money value not in ledger) ─
  const couponConds = [eq(billingCouponRedemptions.status, "succeeded"), gte(billingCouponRedemptions.redeemedAt, start), lt(billingCouponRedemptions.redeemedAt, end)];
  if (period.subjectKind === "tenant") couponConds.push(eq(billingCouponRedemptions.tenantId, period.subjectKey));
  const coupons: { code: string; count: string }[] = await db
    .select({ code: billingCouponRedemptions.code, count: sql<string>`count(*)` })
    .from(billingCouponRedemptions)
    .where(and(...couponConds))
    .groupBy(billingCouponRedemptions.code)
    .orderBy(billingCouponRedemptions.code);
  sources.billing_coupon_redemptions = { status: "read", rows: coupons.length };
  if (coupons.length === 0) {
    out.push({
      kind: "discount",
      componentKey: "discount:coupons:none",
      valueStatus: "actual",
      valueMinor: 0,
      currency,
      fxProvenance: null,
      provenance: { couponCodes: [], redemptions: 0, note: "no succeeded coupon redemption for the subject in the period" },
      asOf,
    });
  } else {
    out.push(
      unavailableRevenue("discount", "discount:coupons:redemptions", currency, "discount_amount_not_in_ledger", asOf, {
        couponCodes: coupons.map((c) => c.code),
        redemptions: coupons.reduce((s, c) => s + toNumber(c.count), 0),
        note: "billing_coupon_redemptions records the redemption, not the money value applied by the provider",
      }),
    );
  }

  // ── refund / credit: no ledger ────────────────────────────────────────
  out.push(
    unavailableRevenue("refund", "refund:stripe_events:none", currency, "no_refund_ledger", asOf, {
      note: "charge.refunded is applied as a Stripe webhook event (Focus add-on revocation) and not persisted as a refund ledger",
    }),
  );
  out.push(unavailableRevenue("credit", "credit:ledger:none", currency, "no_credit_ledger", asOf));

  // ── fee: processor fees from an imported provider record ─────────────
  let feeFound = false;
  for (const [provider, rec] of latestPerProvider(providerRecords)) {
    const lines = (rec.lines ?? []).filter(
      (l) => l.category === "fee" && typeof l.amountMinor === "number" && (period.subjectKind === "platform" || l.tenantRef === period.subjectKey),
    );
    if (lines.length === 0) continue;
    feeFound = true;
    const native = lines.reduce((s, l) => s + (l.amountMinor as number), 0);
    out.push(revenueInPeriodCurrency("fee", `fee:provider_billing:${provider}`, native, rec.currency, period, providerRecords, { exportDigest: rec.exportDigest, lines: lines.length }, asOf));
  }
  if (!feeFound) out.push(unavailableRevenue("fee", "fee:provider_billing:none", currency, "no_provider_record", asOf));

  return { revenue: out, sources };
}
