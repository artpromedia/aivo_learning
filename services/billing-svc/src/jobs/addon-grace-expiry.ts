/**
 * Daily tutor add-on grace expiry (`billing.addon-grace-expiry`, B15 G-049).
 *
 * A tutor add-on whose Stripe item disappeared (or whose base plan was
 * cancelled) is moved to `grace_period` with `grace_ends_at = now + 7d`.
 * Nothing ever ended that grace: readers granted on status alone, so the
 * add-on stayed on forever. This job flips every `grace_period` row past its
 * `grace_ends_at` to `expired` (the shared readers in
 * @aivo/billing-entitlements also honor `grace_ends_at` at read time, so a
 * missed run never extends access). One audit event per tenant touched.
 *
 * Idempotent: the UPDATE matches only rows still in `grace_period`.
 */
import { and, eq, lt } from "drizzle-orm";
import { tutorSubscriptions } from "@aivo/db";
import type { JobOutcome } from "@aivo/scheduling";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";
import { tutorAddonGraceExpired, tutorEntitlementChanges } from "../lib/metrics.js";

const log = createLogger("billing-svc.addon-grace-expiry");

export interface AddonGraceExpiryResult {
  expired: number;
  tenants: number;
}

export async function runAddonGraceExpiry(
  db: any,
  opts: { now?: Date } = {},
): Promise<AddonGraceExpiryResult> {
  const now = opts.now ?? new Date();
  const rows: Array<{ id: string; tenantId: string; userId: string; tutorSku: string }> = await db
    .update(tutorSubscriptions)
    .set({ status: "expired", deactivatedAt: now })
    .where(
      and(eq(tutorSubscriptions.status, "grace_period"), lt(tutorSubscriptions.graceEndsAt, now)),
    )
    .returning({
      id: tutorSubscriptions.id,
      tenantId: tutorSubscriptions.tenantId,
      userId: tutorSubscriptions.userId,
      tutorSku: tutorSubscriptions.tutorSku,
    });

  const byTenant = new Map<string, typeof rows>();
  for (const row of rows ?? []) {
    tutorAddonGraceExpired.increment(1);
    tutorEntitlementChanges.increment(1, { action: "revoke" });
    const list = byTenant.get(row.tenantId) ?? [];
    list.push(row);
    byTenant.set(row.tenantId, list);
  }
  for (const [tenantId, list] of byTenant) {
    await emitBillingAudit(db, log, {
      eventType: "billing.addon.grace_expired",
      tenantId,
      userId: list[0]?.userId ?? null,
      resourceId: tenantId,
      details: { expired: list.length, tutorSkus: list.map((r) => r.tutorSku) },
    });
  }
  if (rows?.length) log.info("tutor add-on grace expired", { expired: rows.length, tenants: byTenant.size });
  return { expired: rows?.length ?? 0, tenants: byTenant.size };
}

export async function runAddonGraceExpiryForScheduler(db: any): Promise<JobOutcome> {
  const result = await runAddonGraceExpiry(db);
  return { status: "ok", sent: result.expired };
}
