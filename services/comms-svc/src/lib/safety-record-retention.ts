import { and, asc, eq, gt, sql } from "drizzle-orm";
import { learnerAdultAlerts as alerts, learners, tenants, withTenantContext, type Database } from "@aivo/db";
import {
  SAFETY_RECORD_RETENTION_RULES,
  resolveSafetyRetention,
  type SafetyRecordCategory,
  type SafetyRetentionRule,
  type SafetyServiceContext,
} from "@aivo/aivo-intelligence-contracts";

const DAY_MS = 86_400_000;
const BATCH_SIZE = 200;

function ageAt(birthDate: string | null, date: Date): number | null {
  if (!birthDate) return null;
  const birthday = new Date(`${birthDate}T00:00:00Z`);
  if (!Number.isFinite(birthday.getTime()) || birthday > date) return null;
  return date.getUTCFullYear() - birthday.getUTCFullYear()
    - Number(date.toISOString().slice(5, 10) < birthDate.slice(5, 10));
}

export async function runSafetyRecordRetentionOnce(
  db: Database,
  options: { now?: Date; rules?: readonly SafetyRetentionRule[]; tenantId?: string } = {},
) {
  const now = options.now ?? new Date();
  const rules = (options.rules ?? SAFETY_RECORD_RETENTION_RULES).filter((r) => r.check?.checker === "codex");
  const stats = { scanned: 0, unruled: 0, pendingTrigger: 0, conflicts: 0, privacyFenced: 0, destroyed: 0 };
  const tenantIds = options.tenantId ? [{ id: options.tenantId }] : await db.select({ id: tenants.id }).from(tenants);
  for (const { id: tenantId } of tenantIds) {
    let after: string | undefined;
    for (;;) {
      const batch = await withTenantContext(db, tenantId, async (tx) => {
        const rows = await tx.select({
          id: alerts.id, raisedAt: alerts.raisedAt, jurisdiction: alerts.jurisdiction,
          context: alerts.serviceContext, category: alerts.safetyCategory, idea: alerts.servedUnderIdea,
          birthDate: learners.dateOfBirth, previousKeepUntil: alerts.keepUntil,
        }).from(alerts)
          .leftJoin(learners, and(eq(learners.id, alerts.learnerId), eq(learners.tenantId, alerts.tenantId)))
          .where(and(eq(alerts.tenantId, tenantId), eq(alerts.reason, "safety_concern"), after ? gt(alerts.id, after) : undefined))
          .orderBy(asc(alerts.id)).limit(BATCH_SIZE).for("update", { of: alerts });

        for (const row of rows) {
          stats.scanned++;
          const decision = resolveSafetyRetention({
            jurisdiction: row.jurisdiction,
            serviceContext: row.context as SafetyServiceContext | null,
            servedUnderIdea: row.idea,
            learnerAge: ageAt(row.birthDate, row.raisedAt),
            safetyCategory: row.category as SafetyRecordCategory | null,
          }, rules);
          if (decision.status === "unruled") stats.unruled++;

          const triggers = [...decision.keepAtLeast, ...decision.deleteWithin];
          // Only the alert-raised event has an authoritative timestamp here.
          const pending = triggers.some((period) => period.trigger !== "alert_raised") || row.raisedAt > now;
          if (pending) stats.pendingTrigger++;
          const deadline = (days: number) => row.raisedAt.getTime() + days * DAY_MS;
          const keepDates = decision.keepAtLeast.filter((p) => p.trigger === "alert_raised").map((p) => deadline(p.days));
          if (row.previousKeepUntil) keepDates.push(row.previousKeepUntil.getTime());
          const keepUntil = keepDates.length ? new Date(Math.max(...keepDates)) : null;
          const due = !pending && row.category !== "abuse_disclosure" && decision.deleteWithin.length
            ? new Date(Math.min(...decision.deleteWithin.map((p) => deadline(p.days)))) : null;
          const conflict = !!(due && keepUntil && keepUntil > due);
          if (conflict) stats.conflicts++;
          const deleteDueAt = conflict ? null : due;
          try {
            const destroyed = await tx.transaction(async (record) => {
              await record.update(alerts).set({
                retentionRuleIds: decision.ruleIds,
                retentionResolvedAt: now,
                keepUntil,
                deleteDueAt,
              }).where(and(eq(alerts.tenantId, tenantId), eq(alerts.id, row.id)));
              if (!decision.automaticDestruction || !deleteDueAt || deleteDueAt > now || (keepUntil && keepUntil > now)) return false;
              await record.execute(sql`select public.aivo_destroy_safety_alert(${row.id}::uuid, 'retention_rule', null, null)`);
              return true;
            });
            if (destroyed) stats.destroyed++;
          } catch (err) {
            const cause = (err as { cause?: unknown })?.cause ?? err;
            if ((cause as { code?: string })?.code !== "23514" || (cause as Error)?.message !== "subject_erasure_fenced") throw err;
            stats.privacyFenced++;
          }
        }
        return rows;
      });
      if (batch.length < BATCH_SIZE) break;
      after = batch.at(-1)!.id;
    }
  }
  return stats;
}
