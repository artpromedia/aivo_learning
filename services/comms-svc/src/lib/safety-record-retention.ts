import { createHash } from "node:crypto";
import { and, asc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import {
  dsarRequests,
  learnerAdultAlerts as alerts,
  learners,
  safetyRecordDecisionTargets as decisionTargets,
  safetyRecordSubjects as keptSubjects,
  schoolSafeguardingContacts,
  tenants,
  users,
  withTenantContext,
  type Database,
  type TenantTransaction,
} from "@aivo/db";
import { enqueueEmail } from "./email-outbox.js";
import { safetyModeratorEmail } from "./safety-moderator.js";
import {
  SAFETY_RECORD_RETENTION_RULES,
  resolveSafetyRetention,
  retentionDeadline,
  type SafetyRecordCategory,
  type SafetyRetentionRule,
  type SafetyServiceContext,
} from "@aivo/aivo-intelligence-contracts";

const BATCH_SIZE = 200;
const DAY_MS = 86_400_000;
/**
 * The sweep runs once a day (startSafeCron's default period) and destroys a
 * record on the first run at or after its stored `delete_due_at`. That date
 * is planned this far ahead of the rule's deadline, one period and a day of
 * slack, so a run up to a day late still destroys the record within the rule.
 * It is never before keep-until (Codex's CX13 re-check, finding 3).
 */
export const DESTRUCTION_LEAD_MS = 2 * DAY_MS;

/** The stored destruction date for a rule deadline: the lead ahead of it, never before keep-until. */
export function plannedDestruction(deadline: Date, keepUntil: Date | null): Date {
  return new Date(Math.max(deadline.getTime() - DESTRUCTION_LEAD_MS, keepUntil?.getTime() ?? Number.NEGATIVE_INFINITY));
}

/**
 * An abuse disclosure is never destroyed on a timer (D14); its custodian
 * decides (0510). The decision is asked for this far ahead of the rule's
 * deadline, so the custodian has a month to act before it passes, and never
 * before keep-until. Undecided, it is asked again every week.
 */
export const DECISION_LEAD_MS = 30 * DAY_MS;
export const DECISION_REMINDER_MS = 7 * DAY_MS;

/** The decision date the sweep writes for an abuse disclosure's rule deadline. */
export function plannedDecision(deadline: Date, keepUntil: Date | null): Date {
  return new Date(Math.max(deadline.getTime() - DECISION_LEAD_MS, keepUntil?.getTime() ?? Number.NEGATIVE_INFINITY));
}
const retentionFields = {
  id: alerts.id, raisedAt: alerts.raisedAt, jurisdiction: alerts.jurisdiction,
  context: alerts.serviceContext, category: alerts.safetyCategory, idea: alerts.servedUnderIdea,
  servicesEndedAt: alerts.servicesEndedAt, accountClosedAt: alerts.accountClosedAt,
  // A closed family record outlives the learner row (0501); its date of birth
  // is then read from the kept subject, so an age-based rule still applies.
  birthDate: sql<string | null>`coalesce(${learners.dateOfBirth}, ${keptSubjects.dateOfBirth})::text`,
  previousKeepUntil: alerts.keepUntil,
  schoolId: alerts.schoolId,
};

const learnerJoin = and(eq(learners.id, alerts.learnerId), eq(learners.tenantId, alerts.tenantId));
const keptSubjectJoin = and(eq(keptSubjects.learnerId, alerts.learnerId), eq(keptSubjects.tenantId, alerts.tenantId));

function ageAt(birthDate: string | null, date: Date): number | null {
  if (!birthDate) return null;
  const birthday = new Date(`${birthDate}T00:00:00Z`);
  if (!Number.isFinite(birthday.getTime()) || birthday > date) return null;
  return date.getUTCFullYear() - birthday.getUTCFullYear()
    - Number(date.toISOString().slice(5, 10) < birthDate.slice(5, 10));
}

function resolveRecord(
  row: Pick<typeof alerts.$inferSelect, "raisedAt" | "jurisdiction" | "servicesEndedAt" | "accountClosedAt"> & {
    context: string | null; category: string | null; idea: boolean | null; birthDate: string | null; previousKeepUntil: Date | null;
  },
  now: Date,
  rules: readonly SafetyRetentionRule[],
) {
  const decision = resolveSafetyRetention({
    jurisdiction: row.jurisdiction,
    serviceContext: row.context as SafetyServiceContext | null,
    servedUnderIdea: row.idea,
    learnerAge: ageAt(row.birthDate, row.raisedAt),
    safetyCategory: row.category as SafetyRecordCategory | null,
  }, rules);
  const dates = { alert_raised: row.raisedAt, services_ended: row.servicesEndedAt, account_closed: row.accountClosedAt };
  function deadlines(periods: typeof decision.keepAtLeast) {
    // A period in years counts calendar years, never past the anniversary.
    return periods.flatMap(({ trigger, ...span }) => {
      const event = dates[trigger];
      return event && event <= now ? [retentionDeadline(event, span.years !== undefined ? { years: span.years } : { days: span.days! }).getTime()] : [];
    });
  }
  const keepDates = deadlines(decision.keepAtLeast);
  const deleteDates = deadlines(decision.deleteWithin);
  const pending = keepDates.length < decision.keepAtLeast.length || deleteDates.length < decision.deleteWithin.length;
  if (row.previousKeepUntil) keepDates.push(row.previousKeepUntil.getTime());
  const keepUntil = keepDates.length ? new Date(Math.max(...keepDates)) : null;
  const ruleDue = !pending && deleteDates.length ? new Date(Math.min(...deleteDates)) : null;
  const abuse = row.category === "abuse_disclosure";
  // An abuse disclosure carries no destruction date; its custodian decides.
  const due = abuse ? null : ruleDue;
  const conflict = !!(ruleDue && keepUntil && keepUntil > ruleDue);
  // No record of an IEP in AIVO does not establish that IDEA notice is unnecessary.
  const needsNotice = decision.parentNoticeByCustodian ||
    (row.context === "school" && row.idea !== false && row.jurisdiction?.split("-")[0] === "US");
  const deleteDueAt = due && !conflict ? plannedDestruction(due, keepUntil) : null;
  const decisionDueAt = abuse && ruleDue && !conflict && decision.status === "ruled" ? plannedDecision(ruleDue, keepUntil) : null;
  return { decision, pending, keepUntil, conflict, needsNotice, deleteDueAt, decisionDueAt };
}

function codexRules(rules = SAFETY_RECORD_RETENTION_RULES) {
  return rules.filter((r) => r.check?.checker === "codex");
}

export async function destroySchoolSafetyRecord(
  tx: TenantTransaction,
  input: { tenantId: string; alertId: string; officerId: string; parentNoticeConfirmed: boolean },
  rules?: readonly SafetyRetentionRule[],
) {
  const [row] = await tx.select(retentionFields).from(alerts)
    .leftJoin(learners, learnerJoin)
    .leftJoin(keptSubjects, keptSubjectJoin)
    .innerJoin(schoolSafeguardingContacts, and(eq(schoolSafeguardingContacts.schoolId, alerts.schoolId),
      eq(schoolSafeguardingContacts.tenantId, alerts.tenantId), eq(schoolSafeguardingContacts.userId, input.officerId),
      eq(schoolSafeguardingContacts.role, "records_officer"), isNull(schoolSafeguardingContacts.revokedAt)))
    .innerJoin(users, and(eq(users.id, schoolSafeguardingContacts.userId), eq(users.tenantId, alerts.tenantId), isNull(users.deactivatedAt)))
    .where(and(eq(alerts.tenantId, input.tenantId), eq(alerts.id, input.alertId),
      eq(alerts.serviceContext, "school"), eq(alerts.reason, "safety_concern")))
    .for("update", { of: [alerts, schoolSafeguardingContacts, users] });
  if (!row) return { status: "not_found" } as const;
  const now = new Date();
  const { decision, pending, conflict, keepUntil, needsNotice } = resolveRecord(row, now, codexRules(rules));
  if (decision.status !== "ruled" || pending || conflict || (keepUntil && keepUntil > now)) {
    return { status: "retained" } as const;
  }
  if (needsNotice && !input.parentNoticeConfirmed) return { status: "notice_required" } as const;
  await tx.update(alerts).set({ retentionRuleIds: decision.ruleIds, retentionResolvedAt: now, keepUntil, deleteDueAt: null })
    .where(and(eq(alerts.id, row.id), eq(alerts.tenantId, input.tenantId)));
  const [result] = await tx.execute<{ id: string }>(sql`
    select public.aivo_destroy_safety_alert(${row.id}::uuid, 'custodian_instruction', ${input.officerId}::uuid, 'records_officer') as id
  `);
  return { status: "destroyed", destructionId: result!.id } as const;
}

/** The database refused with this message prefix (23514). */
function refusedWith(err: unknown, prefix: string): boolean {
  const cause = ((err as { cause?: unknown })?.cause ?? err) as { code?: unknown; message?: unknown } | null;
  return cause?.code === "23514" && typeof cause.message === "string" &&
    (cause.message === prefix || cause.message.startsWith(`${prefix}:`));
}

type SweptRecord = { id: string; context: string | null; schoolId: string | null };

/** Who is asked for an abuse disclosure's decision: the school's records officers, or AIVO's on-call safety moderator. */
async function decisionRecipients(tx: TenantTransaction, tenantId: string, record: SweptRecord): Promise<string[]> {
  if (record.context === "family") {
    const moderator = safetyModeratorEmail();
    return moderator ? [moderator] : [];
  }
  if (record.context !== "school" || !record.schoolId) return [];
  const officers = await tx.selectDistinct({ email: users.email }).from(schoolSafeguardingContacts)
    .innerJoin(users, and(eq(users.id, schoolSafeguardingContacts.userId), eq(users.tenantId, tenantId)))
    .where(and(eq(schoolSafeguardingContacts.tenantId, tenantId), eq(schoolSafeguardingContacts.schoolId, record.schoolId),
      eq(schoolSafeguardingContacts.role, "records_officer"), isNull(schoolSafeguardingContacts.revokedAt),
      isNull(users.deactivatedAt), isNotNull(users.email)));
  return officers.flatMap(({ email }) => (email ? [email] : []));
}

/** The decision request. It names the record by id only: never the child, never the child's words. */
export function decisionNotice(context: "school" | "family", alertId: string) {
  const custodian = context === "school"
    ? "A safety record your school keeps in AIVO has reached the date by which its records officer decides whether it is destroyed or kept."
    : "A family safety record AIVO keeps has reached the date by which AIVO's safety moderator decides whether it is destroyed or kept.";
  return {
    subject: "Safety record decision due",
    textBody: `${custodian} Open it in AIVO and record the decision, with a reason. Record ID: ${alertId}. This message does not contain the record.`,
  };
}

/**
 * An abuse disclosure's decision date (0510). The sweep writes the rule's
 * date; the database moves it to a later keep decision's review date. Once
 * the date has passed, the custodian is asked, and asked again each week
 * until they decide. Returns what happened, for the run's counts.
 */
async function sweepDecisionDate(
  tx: TenantTransaction,
  tenantId: string,
  record: SweptRecord,
  ruleIds: string[],
  decisionDueAt: Date | null,
  now: Date,
): Promise<"none" | "pending" | "escalated" | "waiting" | "unroutable"> {
  const context = record.context === "school" || record.context === "family" ? record.context : null;
  if (!decisionDueAt || !context) {
    await tx.delete(decisionTargets).where(and(eq(decisionTargets.tenantId, tenantId), eq(decisionTargets.alertId, record.id)));
    return "none";
  }
  const [target] = await tx.insert(decisionTargets)
    .values({ alertId: record.id, tenantId, serviceContext: context, retentionRuleIds: ruleIds, ruleDueAt: decisionDueAt, decisionDueAt })
    .onConflictDoUpdate({
      target: decisionTargets.alertId,
      set: { serviceContext: context, retentionRuleIds: ruleIds, ruleDueAt: decisionDueAt, computedAt: now },
    })
    .returning({ decisionDueAt: decisionTargets.decisionDueAt, escalatedAt: decisionTargets.escalatedAt, escalationCount: decisionTargets.escalationCount });
  if (!target || target.decisionDueAt > now) return "pending";
  if (target.escalatedAt && now.getTime() - target.escalatedAt.getTime() < DECISION_REMINDER_MS) return "waiting";
  const recipients = await decisionRecipients(tx, tenantId, record);
  if (!recipients.length) return "unroutable";
  const escalation = target.escalationCount + 1;
  const notice = decisionNotice(context, record.id);
  for (const to of recipients) {
    const addressKey = createHash("sha256").update(to.trim().toLowerCase()).digest("hex").slice(0, 16);
    await enqueueEmail(tx, {
      kind: "raw", to, tenantId, tag: "safety-record-decision", ...notice,
      dedupeKey: `safety-decision|${record.id}|${escalation}|${addressKey}`,
    });
  }
  await tx.update(decisionTargets)
    .set({ escalationCount: escalation, escalatedAt: now })
    .where(and(eq(decisionTargets.tenantId, tenantId), eq(decisionTargets.alertId, record.id)));
  return "escalated";
}

/**
 * The daily sweep. For each safety record it records the rule decision, then
 * destroys a record that has come due. An abuse disclosure is never
 * destroyed here: it gets a decision date, and its custodian is asked once
 * the date has passed (0510; `decisionsOverdue`, `decisionsEscalated`, and
 * `decisionsUnroutable` when nobody can be asked). Two cases keep a due
 * record or change the path (0508):
 * - a learner under the privacy-erasure fence: the decision cannot be
 *   written, so it is passed to `aivo_destroy_fenced_safety_alert`, which
 *   checks it as the rule basis does (`privacyFenced` counts these records);
 * - an active legal hold: the database refuses the destruction, the record
 *   and its recorded decision stay, and the sweep goes on (`legalHold`).
 */
export async function runSafetyRecordRetentionOnce(
  db: Database,
  options: { now?: Date; rules?: readonly SafetyRetentionRule[]; tenantId?: string } = {},
) {
  const now = options.now ?? new Date();
  const rules = codexRules(options.rules);
  const stats = {
    scanned: 0, unruled: 0, pendingTrigger: 0, conflicts: 0, privacyFenced: 0, legalHold: 0, destroyed: 0,
    decisionsOverdue: 0, decisionsEscalated: 0, decisionsUnroutable: 0,
  };
  const tenantIds = options.tenantId ? [{ id: options.tenantId }] : await db.select({ id: tenants.id }).from(tenants);
  for (const { id: tenantId } of tenantIds) {
    let after: string | undefined;
    for (;;) {
      const batch = await withTenantContext(db, tenantId, async (tx) => {
        const rows = await tx.select(retentionFields).from(alerts)
          .leftJoin(learners, learnerJoin)
          .leftJoin(keptSubjects, keptSubjectJoin)
          .where(and(eq(alerts.tenantId, tenantId), eq(alerts.reason, "safety_concern"), after ? gt(alerts.id, after) : undefined))
          .orderBy(asc(alerts.id)).limit(BATCH_SIZE).for("update", { of: alerts });

        for (const row of rows) {
          stats.scanned++;
          const { decision, pending, conflict, keepUntil, deleteDueAt, decisionDueAt, needsNotice } = resolveRecord(row, now, rules);
          if (decision.status === "unruled") stats.unruled++;
          if (pending) stats.pendingTrigger++;
          if (conflict) stats.conflicts++;
          let fenced = false;
          try {
            await tx.transaction(async (record) => {
              await record.update(alerts).set({
                retentionRuleIds: decision.ruleIds,
                retentionResolvedAt: now,
                keepUntil,
                deleteDueAt,
              }).where(and(eq(alerts.tenantId, tenantId), eq(alerts.id, row.id)));
            });
          } catch (err) {
            if (!refusedWith(err, "subject_erasure_fenced")) throw err;
            fenced = true;
            stats.privacyFenced++;
          }
          if (row.category === "abuse_disclosure") {
            // Keyed by the alert, so a fenced learner's record is dated too.
            const asked = await sweepDecisionDate(tx, tenantId, row, decision.ruleIds, decisionDueAt, now);
            if (asked === "escalated" || asked === "waiting" || asked === "unroutable") stats.decisionsOverdue++;
            if (asked === "escalated") stats.decisionsEscalated++;
            if (asked === "unroutable") stats.decisionsUnroutable++;
            continue;
          }
          if (!decision.automaticDestruction || needsNotice || !deleteDueAt || deleteDueAt > now || (keepUntil && keepUntil > now)) continue;
          try {
            await tx.transaction(async (record) => {
              await record.execute(fenced
                ? sql`select public.aivo_destroy_fenced_safety_alert(${row.id}::uuid, ${JSON.stringify(decision.ruleIds)}::text::jsonb,
                    ${deleteDueAt.toISOString()}::timestamptz, ${keepUntil ? keepUntil.toISOString() : null}::timestamptz)`
                : sql`select public.aivo_destroy_safety_alert(${row.id}::uuid, 'retention_rule', null, null)`);
            });
            stats.destroyed++;
          } catch (err) {
            if (!refusedWith(err, "safety_destruction_legal_hold")) throw err;
            stats.legalHold++;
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

/**
 * D14 / DV19: a parent asked for a family safety record to be destroyed
 * sooner and AIVO's safety moderator decides. Either decision acts only on a
 * family record and only against an open erasure request (DSAR type
 * `erasure`) for that learner from a parent whose identity was verified
 * (16 CFR 312.6); an access or portability request never authorizes
 * destruction. An abuse disclosure needs the moderator's own explicit
 * decision. The database function keeps the final say (keep-until, custody).
 */
export async function decideFamilySafetyRecordByModerator(
  tx: TenantTransaction,
  input: {
    tenantId: string;
    alertId: string;
    moderatorId: string;
    dsarRequestId: string;
    decision: "destroy" | "keep";
    abuseDisclosureDecision: boolean;
  },
) {
  const [row] = await tx.select({ id: alerts.id, learnerId: alerts.learnerId, serviceContext: alerts.serviceContext, safetyCategory: alerts.safetyCategory })
    .from(alerts)
    .where(and(eq(alerts.tenantId, input.tenantId), eq(alerts.id, input.alertId), eq(alerts.reason, "safety_concern")))
    .for("update");
  if (!row) return { status: "not_found" } as const;
  if (row.serviceContext !== "family") return { status: "not_family_record" } as const;
  const [request] = await tx.select({ id: dsarRequests.id, type: dsarRequests.type, requesterRole: dsarRequests.requesterRole, status: dsarRequests.status })
    .from(dsarRequests)
    .where(and(eq(dsarRequests.id, input.dsarRequestId), eq(dsarRequests.tenantId, input.tenantId),
      eq(dsarRequests.subjectId, row.learnerId), eq(dsarRequests.identityVerified, true)));
  const open = request
    && String(request.requesterRole ?? "").toUpperCase() === "PARENT"
    && !["rejected", "fulfilled"].includes(request.status);
  if (!open) return { status: "identity_not_verified" } as const;
  if (request.type !== "erasure") return { status: "not_erasure_request" } as const;
  if (input.decision === "keep") return { status: "kept" } as const;
  if (row.safetyCategory === "abuse_disclosure" && !input.abuseDisclosureDecision) return { status: "abuse_decision_required" } as const;
  const [result] = await tx.execute<{ id: string }>(sql`
    select public.aivo_destroy_safety_alert(${row.id}::uuid, 'custodian_instruction', ${input.moderatorId}::uuid, 'safety_moderator') as id
  `);
  return { status: "destroyed", destructionId: result!.id } as const;
}
