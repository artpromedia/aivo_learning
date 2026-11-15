/**
 * D7 — repair the billing rows the pre-outcome-rule webhook handler wrote.
 *
 * Before `domain/invoice-outcome` the handler treated `invoice.finalized` as
 * a payment. Two kinds of row survive from that time:
 *
 *   1. `subscriptions.payment_status = 'paid'` set by a finalization: the
 *      subscription's newest invoice mirror row is NOT paid, yet the row says
 *      the latest invoice outcome was a payment. The repair writes the value
 *      the service's own rule derives from the provider status
 *      (`paymentStatusFor(stripe_status)`: past_due / unpaid → failed;
 *      trialing / paused / incomplete → null). Where that rule still says
 *      `paid` (an active subscription whose new invoice is simply awaiting
 *      its charge) local data proves nothing, so the row is only LISTED.
 *   2. `invoices.paid_at` set on an invoice that is not paid: the receiver's
 *      clock at finalization. No unpaid invoice has a payment time, so the
 *      repair clears it.
 *
 * Paid invoices with NULL `paid_at` (a payment payload without
 * `status_transitions.paid_at`, stored before the event-time fallback) are
 * only LISTED: the true time is on the Stripe invoice, not in this database.
 *
 * DRY RUN BY DEFAULT: nothing is written unless `apply` is true. Every write
 * repeats its selection predicate, so a second run (or a row a webhook fixed
 * in between) writes nothing. The report carries counts and ids only.
 */
import { sql } from "drizzle-orm";
import { paymentStatusFor } from "../routes/webhooks.js";

export interface SubscriptionCandidateRow {
  id: string;
  stripeSubscriptionId: string;
  stripeStatus: string | null;
  latestInvoiceId: string;
  latestInvoiceStatus: string;
}

export interface UnpaidInvoiceWithPaidAtRow {
  id: string;
  stripeInvoiceId: string;
  status: string;
}

export interface PaidInvoiceWithoutPaidAtRow {
  id: string;
  stripeInvoiceId: string;
}

export interface SubscriptionRepair {
  id: string;
  stripeSubscriptionId: string;
  latestInvoiceId: string;
  to: string | null;
}

export interface LegacyInvoiceRepairPlan {
  subscriptionRepairs: SubscriptionRepair[];
  /** payment_status 'paid' over an unpaid latest invoice, but the provider status still derives 'paid'. */
  subscriptionsListedOnly: { id: string; stripeSubscriptionId: string; latestInvoiceId: string }[];
  invoicePaidAtClears: { id: string; stripeInvoiceId: string }[];
  /** Paid invoices with no paid_at: needs Stripe's status_transitions.paid_at. */
  paidInvoicesMissingPaidAt: { id: string; stripeInvoiceId: string }[];
}

/** Pure: decide what to write from the selected rows. */
export function planLegacyInvoiceRepair(input: {
  subscriptions: SubscriptionCandidateRow[];
  unpaidInvoicesWithPaidAt: UnpaidInvoiceWithPaidAtRow[];
  paidInvoicesWithoutPaidAt: PaidInvoiceWithoutPaidAtRow[];
}): LegacyInvoiceRepairPlan {
  const plan: LegacyInvoiceRepairPlan = {
    subscriptionRepairs: [],
    subscriptionsListedOnly: [],
    invoicePaidAtClears: [],
    paidInvoicesMissingPaidAt: [],
  };
  for (const row of input.subscriptions) {
    if (row.latestInvoiceStatus === "paid") continue;
    const to = paymentStatusFor((row.stripeStatus ?? "").toLowerCase());
    if (to === "paid") {
      plan.subscriptionsListedOnly.push({
        id: row.id,
        stripeSubscriptionId: row.stripeSubscriptionId,
        latestInvoiceId: row.latestInvoiceId,
      });
    } else {
      plan.subscriptionRepairs.push({
        id: row.id,
        stripeSubscriptionId: row.stripeSubscriptionId,
        latestInvoiceId: row.latestInvoiceId,
        to,
      });
    }
  }
  for (const row of input.unpaidInvoicesWithPaidAt) {
    if (row.status === "paid") continue;
    plan.invoicePaidAtClears.push({ id: row.id, stripeInvoiceId: row.stripeInvoiceId });
  }
  for (const row of input.paidInvoicesWithoutPaidAt) {
    plan.paidInvoicesMissingPaidAt.push({ id: row.id, stripeInvoiceId: row.stripeInvoiceId });
  }
  return plan;
}

export interface LegacyInvoiceRepairReport {
  mode: "dry-run" | "apply";
  counts: {
    subscriptionsToRepair: number;
    subscriptionsRepaired: number;
    subscriptionsListedOnly: number;
    invoicePaidAtToClear: number;
    invoicePaidAtCleared: number;
    paidInvoicesMissingPaidAt: number;
  };
  plan: LegacyInvoiceRepairPlan;
}

const rowsOf = (result: any): any[] => (Array.isArray(result) ? result : (result?.rows ?? []));

/**
 * Optional tenant scope. The CLI never sets it (the repair is a whole-table
 * scan in production); a test sets it so an --apply run touches only the
 * rows that test seeded, never another suite's rows in a shared database.
 */
export interface LegacyInvoiceRepairScope {
  tenantIds?: readonly string[];
}

function tenantFilter(column: string, scope: LegacyInvoiceRepairScope) {
  if (!scope.tenantIds) return sql``;
  if (scope.tenantIds.length === 0) return sql` AND false`;
  return sql` AND ${sql.raw(column)} IN (${sql.join(
    scope.tenantIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  )})`;
}

async function selectRows(db: any, scope: LegacyInvoiceRepairScope) {
  const subscriptions = rowsOf(
    await db.execute(sql`
      SELECT s.id::text AS id,
             s.stripe_subscription_id AS "stripeSubscriptionId",
             s.stripe_status AS "stripeStatus",
             li.stripe_invoice_id AS "latestInvoiceId",
             li.status AS "latestInvoiceStatus"
        FROM subscriptions s
        JOIN LATERAL (
          SELECT i.stripe_invoice_id, i.status
            FROM invoices i
           WHERE i.stripe_subscription_id = s.stripe_subscription_id
           ORDER BY i.period_start DESC NULLS LAST, i.created_at DESC, i.id DESC
           LIMIT 1
        ) li ON true
       WHERE s.payment_status = 'paid'
         AND s.stripe_subscription_id IS NOT NULL
         AND li.status <> 'paid'${tenantFilter("s.tenant_id", scope)}
       ORDER BY s.id`),
  ) as SubscriptionCandidateRow[];
  const unpaidInvoicesWithPaidAt = rowsOf(
    await db.execute(sql`
      SELECT id::text AS id, stripe_invoice_id AS "stripeInvoiceId", status
        FROM invoices
       WHERE status <> 'paid' AND paid_at IS NOT NULL${tenantFilter("tenant_id", scope)}
       ORDER BY id`),
  ) as UnpaidInvoiceWithPaidAtRow[];
  const paidInvoicesWithoutPaidAt = rowsOf(
    await db.execute(sql`
      SELECT id::text AS id, stripe_invoice_id AS "stripeInvoiceId"
        FROM invoices
       WHERE status = 'paid' AND paid_at IS NULL${tenantFilter("tenant_id", scope)}
       ORDER BY id`),
  ) as PaidInvoiceWithoutPaidAtRow[];
  return { subscriptions, unpaidInvoicesWithPaidAt, paidInvoicesWithoutPaidAt };
}

export async function repairLegacyInvoiceRows(
  db: any,
  opts: { apply?: boolean } & LegacyInvoiceRepairScope = {},
): Promise<LegacyInvoiceRepairReport> {
  // The UPDATEs below are by row id, so the scope of the selection is the
  // scope of every write.
  const plan = planLegacyInvoiceRepair(await selectRows(db, opts));
  let subscriptionsRepaired = 0;
  let invoicePaidAtCleared = 0;
  if (opts.apply) {
    for (const r of plan.subscriptionRepairs) {
      // The guard repeats the selection: still 'paid', and the newest invoice
      // is still not paid. A webhook that settled it in between wins.
      const result = rowsOf(
        await db.execute(sql`
          UPDATE subscriptions s
             SET payment_status = ${r.to}, updated_at = now()
           WHERE s.id = ${r.id}::uuid
             AND s.payment_status = 'paid'
             AND (
               SELECT i.status FROM invoices i
                WHERE i.stripe_subscription_id = s.stripe_subscription_id
                ORDER BY i.period_start DESC NULLS LAST, i.created_at DESC, i.id DESC
                LIMIT 1
             ) <> 'paid'
          RETURNING s.id`),
      );
      subscriptionsRepaired += result.length;
    }
    for (const r of plan.invoicePaidAtClears) {
      const result = rowsOf(
        await db.execute(sql`
          UPDATE invoices
             SET paid_at = NULL, updated_at = now()
           WHERE id = ${r.id}::uuid AND status <> 'paid' AND paid_at IS NOT NULL
          RETURNING id`),
      );
      invoicePaidAtCleared += result.length;
    }
  }
  return {
    mode: opts.apply ? "apply" : "dry-run",
    counts: {
      subscriptionsToRepair: plan.subscriptionRepairs.length,
      subscriptionsRepaired,
      subscriptionsListedOnly: plan.subscriptionsListedOnly.length,
      invoicePaidAtToClear: plan.invoicePaidAtClears.length,
      invoicePaidAtCleared,
      paidInvoicesMissingPaidAt: plan.paidInvoicesMissingPaidAt.length,
    },
    plan,
  };
}
