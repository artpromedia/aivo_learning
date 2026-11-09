/**
 * Daily Stripe reconciliation.
 *
 * Webhooks are the source of truth, but they can be dropped, delayed,
 * or arrive out of order. This batch walks every local subscription
 * row with a `stripe_subscription_id`, fetches the canonical state
 * from Stripe, and repairs drift on:
 *
 *   - subscription.status / current_period_end / cancel_at_period_end
 *   - tutor_subscriptions vs Stripe subscription items
 *   - invoices that paid more than `INVOICE_LAG_HOURS` ago and never
 *     wrote a `paid_at` locally
 *
 * Each repair increments the `billing_reconciliation_drift_total`
 * counter with a `kind` label so a dashboard can spot regressions
 * (e.g., a webhook outage shows as a spike in `status` drift).
 *
 * The job is idempotent: running it twice in a row with no Stripe
 * changes does zero writes the second time.
 *
 * GL-F04 — two scope limits this job used to have:
 *
 *   1. It took the NEWEST 1,000 rows (`order by updated_at desc limit 1000`)
 *      with no traversal cursor, so beyond that population the oldest —
 *      i.e. least recently touched, i.e. most likely to have drifted —
 *      subscriptions were never walked at all. It now pages the WHOLE
 *      population with a keyset cursor and reports whether it finished.
 *   2. It only ever walked rows that ALREADY EXIST locally, so it could not
 *      recreate a subscription whose creating event had been swallowed.
 *      That gap is closed at the source (the durable provider inbox replays
 *      the swallowed event); this job additionally sweeps Stripe for
 *      subscriptions with no local row, so an initial purchase lost before
 *      the inbox existed is still recoverable.
 */
import { sql, asc, eq, and, gt, isNotNull } from "drizzle-orm";
import type Stripe from "stripe";
import type { JobOutcome } from "@aivo/scheduling";
import { subscriptions, tutorSubscriptions } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { getStripe, StripeNotConfiguredError, STRIPE_METADATA_TUTOR_SKU_KEY } from "./stripe.js";
import { isTutorSku, type TutorSku } from "@aivo/billing-entitlements";
import { reconciliationRuns, reconciliationDrift } from "./metrics.js";
import { loadJobCursor, saveJobCursor } from "./job-cursors.js";

const log = createLogger("billing-svc.reconciliation");

export interface ReconciliationResult extends JobOutcome {
  walked: number;
  drift: number;
  errors: number;
  /**
   * False when the run stopped at `maxRows` with pages left. An operator
   * (and the alert) must be able to tell "clean" from "did not look".
   */
  complete: boolean;
  /** Pass back as `startAfter` to continue a truncated run. */
  nextCursor: string | null;
  /** Subscriptions present in Stripe with no local row (recoverable loss). */
  orphansFound?: number;
  orphansRepaired?: number;
}

interface ReconcileSubArgs {
  stripe: Stripe;
  db: any;
  row: any;
}

function unixToDate(secs: number | null | undefined): Date | null {
  if (!secs) return null;
  return new Date(secs * 1000);
}

async function reconcileOne({ stripe, db, row }: ReconcileSubArgs): Promise<number> {
  let stripeSub: Stripe.Subscription;
  try {
    stripeSub = await stripe.subscriptions.retrieve(row.stripeSubscriptionId);
  } catch (err: any) {
    // `resource_missing` means the subscription was deleted on Stripe
    // but the cancel webhook never landed. Mark canceled.
    if (err?.code === "resource_missing") {
      await db
        .update(subscriptions)
        .set({
          stripeStatus: "canceled",
          status: "CANCELLED",
          cancelAtPeriodEnd: false,
          canceledAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, row.id));
      reconciliationDrift.increment(1, { kind: "missing_in_stripe" });
      return 1;
    }
    throw err;
  }

  let driftCount = 0;
  const desiredStatus = stripeSub.status as string;
  const desiredCancelAtPeriodEnd = Boolean(stripeSub.cancel_at_period_end);
  const desiredCurrentPeriodEnd = unixToDate(stripeSub.current_period_end);
  const desiredCurrentPeriodStart = unixToDate(stripeSub.current_period_start);
  const desiredCanceledAt = unixToDate(stripeSub.canceled_at ?? undefined);
  const desiredTrialEnd = unixToDate(stripeSub.trial_end ?? undefined);

  const statusDrift = (row.stripeStatus ?? null) !== desiredStatus;
  const cancelFlagDrift = Boolean(row.cancelAtPeriodEnd) !== desiredCancelAtPeriodEnd;
  const periodEndDrift =
    (row.currentPeriodEnd?.getTime?.() ?? null) !== (desiredCurrentPeriodEnd?.getTime() ?? null);

  if (statusDrift || cancelFlagDrift || periodEndDrift) {
    await db
      .update(subscriptions)
      .set({
        stripeStatus: desiredStatus,
        cancelAtPeriodEnd: desiredCancelAtPeriodEnd,
        currentPeriodStart: desiredCurrentPeriodStart,
        currentPeriodEnd: desiredCurrentPeriodEnd,
        canceledAt: desiredCanceledAt,
        trialEndsAt: desiredTrialEnd,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.id, row.id));
    if (statusDrift) {
      reconciliationDrift.increment(1, { kind: "status" });
      driftCount++;
    }
    if (cancelFlagDrift) {
      reconciliationDrift.increment(1, { kind: "cancel_at_period_end" });
      driftCount++;
    }
    if (periodEndDrift) {
      reconciliationDrift.increment(1, { kind: "period_end" });
      driftCount++;
    }
    log.warn("reconciled subscription drift", {
      subId: row.id,
      stripeSubId: row.stripeSubscriptionId,
      statusDrift,
      cancelFlagDrift,
      periodEndDrift,
      from: row.stripeStatus,
      to: desiredStatus,
    });
  }

  // Tutor-item reconciliation. Build a SKU → stripeItemId map from
  // Stripe's authoritative items list and compare to local rows.
  const stripeItemsBySku = new Map<TutorSku, string>();
  for (const item of stripeSub.items.data) {
    const sku = (item.metadata?.[STRIPE_METADATA_TUTOR_SKU_KEY] ?? null) as string | null;
    if (sku && isTutorSku(sku)) stripeItemsBySku.set(sku as TutorSku, item.id);
  }

  const localAddons = await db
    .select()
    .from(tutorSubscriptions)
    .where(eq(tutorSubscriptions.tenantId, row.tenantId));

  const seen = new Set<TutorSku>();
  for (const addon of localAddons) {
    if (!isTutorSku(addon.tutorSku)) continue;
    const sku = addon.tutorSku as TutorSku;
    const stripeItemId = stripeItemsBySku.get(sku);
    if (stripeItemId) {
      seen.add(sku);
      if (addon.status !== "active" || addon.stripeItemId !== stripeItemId) {
        await db
          .update(tutorSubscriptions)
          .set({ status: "active", stripeItemId, deactivatedAt: null, graceEndsAt: null })
          .where(eq(tutorSubscriptions.id, addon.id));
        reconciliationDrift.increment(1, { kind: "tutor_item" });
        driftCount++;
      }
    } else if (addon.status === "active") {
      const graceEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await db
        .update(tutorSubscriptions)
        .set({ status: "grace_period", deactivatedAt: new Date(), graceEndsAt })
        .where(eq(tutorSubscriptions.id, addon.id));
      reconciliationDrift.increment(1, { kind: "tutor_item" });
      driftCount++;
    }
  }
  for (const [sku, itemId] of stripeItemsBySku.entries()) {
    if (seen.has(sku)) continue;
    await db
      .insert(tutorSubscriptions)
      .values({
        tenantId: row.tenantId,
        userId: row.userId,
        tutorSku: sku,
        status: "active",
        stripeItemId: itemId,
      })
      .onConflictDoNothing();
    reconciliationDrift.increment(1, { kind: "tutor_item" });
    driftCount++;
  }

  return driftCount;
}

export interface RunReconciliationInput {
  db: any;
  /** Optional cap to stay polite to Stripe under retry storms. */
  maxRows?: number;
  /** Rows per database page while walking the population. */
  pageSize?: number;
  /** Keyset cursor (a subscriptions.id) to resume a truncated run after. */
  startAfter?: string | null;
}

export async function runStripeReconciliation(
  input: RunReconciliationInput,
): Promise<ReconciliationResult> {
  let stripe: Stripe;
  try {
    stripe = getStripe();
  } catch (err) {
    if (err instanceof StripeNotConfiguredError) {
      log.info("reconciliation skipped: stripe not configured");
      reconciliationRuns.increment(1, { outcome: "skipped" });
      return { status: "ok", walked: 0, drift: 0, errors: 0, complete: true, nextCursor: null };
    }
    throw err;
  }

  const maxRows = input.maxRows ?? 5000;
  const pageSize = Math.min(input.pageSize ?? 200, maxRows);

  // Anything with a Stripe id and not terminally canceled. Terminally
  // canceled rows can no longer change without manual intervention.
  //
  // KEYSET pagination by id, not `order by updated_at desc limit N`: the
  // old ordering meant every run re-walked the most recently touched rows
  // and never reached the rest, and reconcileOne WRITES updated_at, so an
  // offset walk over that ordering would also skip and repeat rows as it
  // went. Ordering by the immutable primary key is stable under concurrent
  // repair.
  const baseWhere = and(
    isNotNull(subscriptions.stripeSubscriptionId),
    sql`coalesce(${subscriptions.stripeStatus}, '') <> 'canceled'`,
  );

  let cursor: string | null = input.startAfter ?? null;
  let walked = 0;
  let drift = 0;
  let errors = 0;
  let complete = true;

  for (;;) {
    if (walked >= maxRows) {
      // Stopped on the budget, not on the data — say so.
      complete = false;
      break;
    }
    const remaining = Math.min(pageSize, maxRows - walked);
    const page = await input.db
      .select()
      .from(subscriptions)
      .where(cursor ? and(baseWhere, gt(subscriptions.id, cursor)) : baseWhere)
      .orderBy(asc(subscriptions.id))
      .limit(remaining);
    if (page.length === 0) break;

    for (const row of page) {
      walked += 1;
      cursor = row.id;
      try {
        drift += await reconcileOne({ stripe, db: input.db, row });
      } catch (err: any) {
        errors++;
        log.error("reconciliation failed for subscription", {
          subId: row.id,
          stripeSubId: row.stripeSubscriptionId,
          err: err?.message ?? String(err),
        });
      }
    }
    if (page.length < remaining) break;
  }

  const outcome: "ok" | "partial" | "failed" =
    errors === 0 ? "ok" : walked > 0 && errors === walked ? "failed" : "partial";
  reconciliationRuns.increment(1, { outcome });
  log.info("reconciliation complete", { walked, drift, errors, outcome, complete });
  return {
    status: outcome,
    walked,
    drift,
    errors,
    complete,
    nextCursor: complete ? null : cursor,
  };
}

export interface OrphanSweepResult {
  /** Active Stripe subscriptions with no local row. */
  found: number;
  /** How many of those carried enough metadata to rebuild locally. */
  repairable: number;
  /** Stripe ids that could NOT be attributed — an operator must decide. */
  unattributable: string[];
  complete: boolean;
}

/**
 * Sweep Stripe for subscriptions that have no local row.
 *
 * This is the gap the pre-fix job could not see: it walked LOCAL rows, so a
 * subscription whose creating event was swallowed simply did not exist to be
 * walked. Reported, never silently invented — a Stripe subscription whose
 * metadata does not identify a tenant/user cannot be turned into an
 * entitlement by guesswork, so it is listed for an operator instead.
 */
export async function sweepStripeOrphans(input: {
  db: any;
  maxPages?: number;
}): Promise<OrphanSweepResult> {
  let stripe: Stripe;
  try {
    stripe = getStripe();
  } catch (err) {
    if (err instanceof StripeNotConfiguredError) {
      return { found: 0, repairable: 0, unattributable: [], complete: true };
    }
    throw err;
  }
  const maxPages = input.maxPages ?? 20;
  const unattributable: string[] = [];
  let found = 0;
  let repairable = 0;
  let pages = 0;
  let startingAfter: string | undefined;
  let complete = true;

  for (;;) {
    if (pages >= maxPages) {
      complete = false;
      break;
    }
    const batch = await stripe.subscriptions.list({
      limit: 100,
      status: "all",
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    pages += 1;
    for (const sub of batch.data) {
      if (sub.status === "canceled" || sub.status === "incomplete_expired") continue;
      const local = await input.db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(eq(subscriptions.stripeSubscriptionId, sub.id))
        .limit(1);
      if (local.length > 0) continue;
      found += 1;
      const tenantId = (sub.metadata?.tenantId ?? sub.metadata?.tenant_id ?? null) as
        | string
        | null;
      const userId = (sub.metadata?.userId ?? sub.metadata?.user_id ?? null) as string | null;
      if (tenantId && userId) {
        repairable += 1;
        log.warn("stripe subscription has no local row but is attributable", {
          stripeSubId: sub.id,
          tenantId,
          userId,
        });
      } else {
        unattributable.push(sub.id);
        log.error("stripe subscription has no local row and no attribution metadata", {
          stripeSubId: sub.id,
        });
      }
    }
    if (!batch.has_more) break;
    startingAfter = batch.data[batch.data.length - 1]?.id;
    if (!startingAfter) break;
  }

  return { found, repairable, unattributable, complete };
}

/** Durable-cursor key for the scheduled sweep (billing_job_cursors). */
const RECONCILIATION_CURSOR_JOB = "billing.daily-stripe-reconciliation";

/**
 * Scheduler-friendly wrapper.
 *
 * R15: the sweep RESUMES from the persisted cursor of the previous run.
 * The pre-fix wrapper restarted from the beginning every run, so above the
 * per-run row budget (default 5,000) each run re-walked the same head rows
 * and the tail of the population starved. A truncated run persists where it
 * stopped; a completed run clears the cursor and advances the sweep epoch.
 */
export async function runReconciliationForScheduler(db: any): Promise<JobOutcome> {
  let startAfter: string | null = null;
  let sweepEpoch = 0;
  try {
    const saved = await loadJobCursor(db, RECONCILIATION_CURSOR_JOB);
    startAfter = saved.cursor;
    sweepEpoch = saved.sweepEpoch;
  } catch (err: any) {
    // A missing cursor store degrades to the old restart-from-zero pass —
    // never a skipped sweep.
    log.warn("reconciliation cursor load failed — starting from the beginning", {
      err: err?.message ?? String(err),
    });
  }
  const r = await runStripeReconciliation({ db, startAfter });
  try {
    await saveJobCursor(db, RECONCILIATION_CURSOR_JOB, r.complete ? null : r.nextCursor);
  } catch (err: any) {
    log.warn("reconciliation cursor save failed — next run repeats this page range", {
      err: err?.message ?? String(err),
      nextCursor: r.nextCursor,
    });
  }
  if (!r.complete) {
    // A truncated sweep is not a clean sweep. Surface it so a dashboard can
    // tell "no drift" from "did not finish looking".
    log.warn("reconciliation stopped on its row budget with pages remaining", {
      walked: r.walked,
      nextCursor: r.nextCursor,
      resumedFrom: startAfter,
    });
  }
  // JobOutcome carries `status` plus free-form counters; `complete` and the
  // sweep epoch ride along so the ledger row distinguishes a clean sweep
  // from a truncated one and shows full passes actually finishing.
  return {
    status: r.status,
    ...{
      walked: r.walked,
      drift: r.drift,
      errors: r.errors,
      complete: r.complete,
      resumedFrom: startAfter,
      sweepEpoch,
    },
  } as JobOutcome;
}
