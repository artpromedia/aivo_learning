/**
 * O21 — legacy tutor add-on grace rows with no end date (owner accepted the
 * recommended default on 2026-11-15).
 *
 * Every current writer that moves a tutor add-on to `grace_period`
 * (webhooks.ts reconcileTutorItems and subscription.deleted,
 * reconciliationService, tutor-svc store) sets `grace_ends_at = now + 7 days`
 * and `deactivated_at = now`. Rows written before `grace_ends_at` existed
 * carry `grace_period` with a NULL end: `isTutorAddonGranting` keeps granting
 * them and the `billing.addon-grace-expiry` job has no date to end them at.
 *
 * The backfill sets `grace_ends_at = deactivated_at + 7 days` (the row's last
 * status change plus the grace length the writers and the job use today).
 * The expiry job then ends every backfilled row whose date has passed on its
 * next run; a row whose date is still ahead keeps its remaining grace.
 *
 * A NULL-end row whose `deactivated_at` is also NULL has no recorded status
 * change, so it is LISTED only and never written: inventing a start date
 * would end a customer's add-on on a guess.
 *
 * DRY RUN BY DEFAULT: nothing is written unless `apply` is true. Each tenant
 * is written in its own transaction with one strict
 * `billing.addon.grace_backfilled` audit event; the UPDATE repeats the
 * selection predicate, so a second run (or a row that changed in between)
 * writes nothing. The report carries counts, tenant ids and row ids only,
 * never a customer name or contact detail.
 */
import { and, eq, isNull, isNotNull, inArray, sql } from "drizzle-orm";
import { tutorSubscriptions } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "./audit.js";

const log = createLogger("billing-svc.legacy-grace-backfill");

/** The grace length every `grace_period` writer uses today (7 days). */
export const TUTOR_ADDON_GRACE_DAYS = 7;
const GRACE_MS = TUTOR_ADDON_GRACE_DAYS * 24 * 60 * 60 * 1000;

export interface LegacyGraceRow {
  id: string;
  tenantId: string;
  tutorSku: string;
  deactivatedAt: Date | null;
}

export interface LegacyGraceBackfillReport {
  mode: "dry-run" | "apply";
  counts: {
    /** grace_period rows with NULL grace_ends_at. */
    nullEndRows: number;
    /** ...of which have a deactivated_at, so an end date can be derived. */
    backfillable: number;
    /** ...of which the derived end date has already passed (the job ends them on its next run). */
    endedOnBackfill: number;
    /** ...with no deactivated_at either: listed only. */
    listedOnly: number;
    /** Rows written (apply only). */
    backfilled: number;
    /** Tenants whose write failed (apply only; left untouched). */
    failedTenants: number;
  };
  /** Affected tenants (backfillable rows), sorted, with their row counts. */
  tenants: Array<{ tenantId: string; rows: number; endedOnBackfill: number }>;
  /** Rows that cannot be backfilled (no deactivated_at): id and tenant only. */
  listedOnly: Array<{ id: string; tenantId: string }>;
}

function legacyNullEndWhere(tenantIds?: readonly string[]) {
  const where = and(eq(tutorSubscriptions.status, "grace_period"), isNull(tutorSubscriptions.graceEndsAt));
  return tenantIds ? and(inArray(tutorSubscriptions.tenantId, [...tenantIds]), where) : where;
}

export function derivedGraceEnd(deactivatedAt: Date): Date {
  return new Date(deactivatedAt.getTime() + GRACE_MS);
}

export async function backfillLegacyGraceEndsAt(
  db: any,
  opts: {
    apply?: boolean;
    now?: Date;
    /**
     * Restrict the run to these tenants. The CLI never passes it (the
     * backfill is global); tests do, so a shared database's other rows are
     * never read or written.
     */
    tenantIds?: readonly string[];
  } = {},
): Promise<LegacyGraceBackfillReport> {
  const apply = opts.apply === true;
  const now = opts.now ?? new Date();
  if (opts.tenantIds && opts.tenantIds.length === 0) {
    throw new Error("backfillLegacyGraceEndsAt: tenantIds, when given, must name at least one tenant");
  }
  const rows: LegacyGraceRow[] = await db
    .select({
      id: tutorSubscriptions.id,
      tenantId: tutorSubscriptions.tenantId,
      tutorSku: tutorSubscriptions.tutorSku,
      deactivatedAt: tutorSubscriptions.deactivatedAt,
    })
    .from(tutorSubscriptions)
    .where(legacyNullEndWhere(opts.tenantIds));

  const byTenant = new Map<string, LegacyGraceRow[]>();
  const listedOnly: Array<{ id: string; tenantId: string }> = [];
  for (const row of rows) {
    if (!row.deactivatedAt) {
      listedOnly.push({ id: row.id, tenantId: row.tenantId });
      continue;
    }
    const list = byTenant.get(row.tenantId) ?? [];
    list.push(row);
    byTenant.set(row.tenantId, list);
  }

  const tenants = [...byTenant.entries()]
    .map(([tenantId, list]) => ({
      tenantId,
      rows: list.length,
      endedOnBackfill: list.filter((r) => derivedGraceEnd(r.deactivatedAt!).getTime() <= now.getTime())
        .length,
    }))
    .sort((a, b) => a.tenantId.localeCompare(b.tenantId));

  let backfilled = 0;
  let failedTenants = 0;
  if (apply) {
    for (const { tenantId } of tenants) {
      const ids = byTenant.get(tenantId)!.map((r) => r.id);
      try {
        const written = await db.transaction(async (tx: any) => {
          const updated: Array<{ id: string; tutorSku: string; graceEndsAt: Date }> = await tx
            .update(tutorSubscriptions)
            .set({
              graceEndsAt: sql`${tutorSubscriptions.deactivatedAt} + make_interval(days => ${TUTOR_ADDON_GRACE_DAYS})`,
            })
            .where(
              and(
                eq(tutorSubscriptions.tenantId, tenantId),
                inArray(tutorSubscriptions.id, ids),
                legacyNullEndWhere(),
                isNotNull(tutorSubscriptions.deactivatedAt),
              ),
            )
            .returning({
              id: tutorSubscriptions.id,
              tutorSku: tutorSubscriptions.tutorSku,
              graceEndsAt: tutorSubscriptions.graceEndsAt,
            });
          if (updated.length === 0) return updated;
          await emitBillingAudit(tx, log, {
            strict: true,
            eventType: "billing.addon.grace_backfilled",
            tenantId,
            userId: null,
            resourceId: tenantId,
            details: {
              backfilled: updated.length,
              tutorSkus: updated.map((r) => r.tutorSku).sort(),
              tutorSubscriptionIds: updated.map((r) => r.id).sort(),
              graceDays: TUTOR_ADDON_GRACE_DAYS,
              source: "billing.legacy-grace-backfill",
              decision: "O21",
            },
          });
          return updated;
        });
        backfilled += written.length;
      } catch (err) {
        failedTenants += 1;
        log.error({ event: "billing.legacy_grace_backfill_failed", tenantId, err }, "legacy grace backfill failed for a tenant");
      }
    }
  }

  const backfillable = tenants.reduce((n, t) => n + t.rows, 0);
  return {
    mode: apply ? "apply" : "dry-run",
    counts: {
      nullEndRows: rows.length,
      backfillable,
      endedOnBackfill: tenants.reduce((n, t) => n + t.endedOnBackfill, 0),
      listedOnly: listedOnly.length,
      backfilled,
      failedTenants,
    },
    tenants,
    listedOnly: listedOnly.sort((a, b) => a.id.localeCompare(b.id)),
  };
}
