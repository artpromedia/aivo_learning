/**
 * Tutor add-on grace expiry (`billing.addon-grace-expiry`, G-049 / B15).
 *
 * A tutor add-on whose Stripe item disappeared, whose base plan was
 * cancelled, or that the store unsubscribed is moved to `grace_period` with
 * `grace_ends_at = now + 7 days` (webhooks.ts reconcileTutorItems,
 * reconciliationService, tutor-svc store). Nothing used to end that grace.
 *
 * Two halves enforce the end date:
 *   - read time: every gate decides through `isTutorAddonGranting` in
 *     @aivo/billing-entitlements, which stops granting a grace row at its
 *     `grace_ends_at` whether or not this job has run, so a missed or late run
 *     never extends access;
 *   - write time (this job): rows still `grace_period` whose `grace_ends_at`
 *     has been reached (`grace_ends_at <= now`, the same boundary the
 *     predicate uses) move to the terminal status `expired`, so the stored
 *     state, the live-slot unique index and every status-only reader agree.
 *
 * Grace rows with no end, or whose end had already passed when this release
 * first reached a database, were given seven days from that moment by
 * migration 0412_tutor_addon_grace_provision (P14, O21), so no NULL-end grace
 * row remains after it runs and nobody is cut off by the first deploy. A
 * NULL-end `grace_period` row that appears later is still left alone here (no
 * end date to expire it at) and still reads as granting in the predicate. No
 * current writer creates one: webhooks.ts reconcileTutorItems and
 * subscription.deleted, reconciliationService and tutor-svc routes/store.ts
 * all stamp `now + 7 days`, and the test-mode seed route
 * (routes/test-helpers.ts) does too; only a hand edit could.
 * The operator backfill (scripts/backfill-legacy-grace-ends-at.ts,
 * lib/legacy-grace-backfill.ts) was written for O21 before 0412 existed.
 * After 0412 its dry run should list no rows; it stays only as a repair
 * tool for a NULL-end row that a hand edit creates later.
 *
 * Each tenant is flipped in its own transaction together with exactly one
 * strict audit event, so a tenant is either flipped and audited or untouched
 * (and retried next run); one tenant's failure never blocks another's.
 * Idempotent: the UPDATE matches only rows still in `grace_period`.
 * `deactivated_at` keeps the time the grace began; the audit event carries the
 * expiry time.
 */
import { and, eq, isNotNull, lte } from "drizzle-orm";
import { tutorSubscriptions } from "@aivo/db";
import type { JobOutcome } from "@aivo/scheduling";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";
import { tutorAddonGraceExpired, tutorEntitlementChanges } from "../lib/metrics.js";

const log = createLogger("billing-svc.addon-grace-expiry");

export interface AddonGraceExpiryResult {
  /** Rows moved grace_period → expired. */
  expired: number;
  /** Tenants with at least one row expired (one audit event each). */
  tenants: number;
  /** Tenants whose flip + audit transaction failed (left untouched). */
  failedTenants: number;
}

function graceEndedWhere(now: Date, tenantId?: string) {
  const ended = and(
    eq(tutorSubscriptions.status, "grace_period"),
    isNotNull(tutorSubscriptions.graceEndsAt),
    lte(tutorSubscriptions.graceEndsAt, now),
  );
  return tenantId ? and(eq(tutorSubscriptions.tenantId, tenantId), ended) : ended;
}

export async function runAddonGraceExpiry(
  db: any,
  opts: { now?: Date } = {},
): Promise<AddonGraceExpiryResult> {
  const now = opts.now ?? new Date();
  const candidates: Array<{ tenantId: string }> = await db
    .selectDistinct({ tenantId: tutorSubscriptions.tenantId })
    .from(tutorSubscriptions)
    .where(graceEndedWhere(now));

  let expired = 0;
  let tenants = 0;
  let failedTenants = 0;
  for (const { tenantId } of candidates) {
    try {
      const rows = await db.transaction(async (tx: any) => {
        const flipped: Array<{ id: string; userId: string; tutorSku: string }> = await tx
          .update(tutorSubscriptions)
          .set({ status: "expired" })
          .where(graceEndedWhere(now, tenantId))
          .returning({
            id: tutorSubscriptions.id,
            userId: tutorSubscriptions.userId,
            tutorSku: tutorSubscriptions.tutorSku,
          });
        if (flipped.length === 0) return flipped;
        await emitBillingAudit(tx, log, {
          strict: true,
          eventType: "billing.addon.grace_expired",
          tenantId,
          userId: null,
          resourceId: tenantId,
          details: {
            expired: flipped.length,
            tutorSkus: flipped.map((r) => r.tutorSku).sort(),
            tutorSubscriptionIds: flipped.map((r) => r.id).sort(),
            expiredAt: now.toISOString(),
            source: "billing.addon-grace-expiry",
          },
        });
        return flipped;
      });
      if (rows.length === 0) continue;
      expired += rows.length;
      tenants += 1;
      tutorAddonGraceExpired.increment(rows.length);
      tutorEntitlementChanges.increment(rows.length, { action: "revoke" });
    } catch (err: any) {
      failedTenants += 1;
      log.error("tutor add-on grace expiry failed for a tenant", {
        tenantId,
        err: err?.message ?? String(err),
      });
    }
  }
  if (expired > 0 || failedTenants > 0) {
    log.info("tutor add-on grace expiry run", { expired, tenants, failedTenants });
  }
  return { expired, tenants, failedTenants };
}

export async function runAddonGraceExpiryForScheduler(db: any): Promise<JobOutcome> {
  const result = await runAddonGraceExpiry(db);
  return {
    status: result.failedTenants > 0 ? (result.tenants > 0 ? "partial" : "failed") : "ok",
    sent: result.expired,
    errors: result.failedTenants,
  };
}
