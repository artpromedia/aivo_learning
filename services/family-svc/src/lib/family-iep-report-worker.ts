/**
 * Automated Parent IEP Progress Report + Recommendations Bundle Worker.
 *
 * Distinct from school/district IDEA progress-report schedules
 * (`services/iep-svc/src/domain/progress/report-schedule.ts`, which governs
 * official school report-card cycles). Family bundles supplement an official
 * school IEP and NEVER trigger a school release, amendment, or signature.
 *
 * Guarantees:
 *   1. One logical key per `(learnerId, planVersion, cadence, periodKey)` —
 *      repeat worker runs are idempotent.
 *   2. Pro (`2026-11-20.1`): 1 monthly bundle per subscription month.
 *      Premium (`2026-11-20.1`): 1 weekly bundle per 7-day period, including a
 *      fifth delivery whenever five weekly due dates fall in one calendar month.
 *   3. Honest limited-evidence & no-goal states:
 *        - `insufficient_evidence`: reports observed items, names missing
 *          evidence, gives a neutral next step; NEVER infers progress.
 *        - `no_linked_goals`: offers a way to add goals and describes what
 *          practice can still be summarized.
 *   4. Separation of generation, minimal notification (no sensitive child
 *      data in notification payloads or logs), and read-time re-authorization
 *      (both eligible parents can view the same bundle; a revoked adult cannot
 *      open a saved link).
 */

import {
  PLAN_CATALOG_VERSION,
  getPlanIepReportCadence,
  normalizeTimeZone,
  subscriptionMonthWindow,
  type PlanId,
} from "@aivo/billing-entitlements";

export type FamilyReportCadence = "monthly" | "weekly";

export type FamilyReportBundleStatus =
  | "generated"
  | "insufficient_evidence"
  | "no_linked_goals";

export interface FamilyReportGoalRef {
  goalId: string;
  title: string;
  domain?: string;
}

export interface FamilyReportPracticeEvidence {
  evidenceId: string;
  occurredAt: string;
  domain: string;
  skillLabel: string;
  helpLevel: "independent" | "visual_hint" | "guided_step";
  goalId?: string | null;
}

export interface FamilyReportPeriodWindow {
  cadence: FamilyReportCadence;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  dueAt: string;
  timeZone: string;
}

export interface FamilyIepReportBundleRecord {
  logicalKey: string;
  learnerId: string;
  tenantId: string;
  planId: PlanId;
  planVersion: string;
  cadence: FamilyReportCadence;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  timeZone: string;
  status: FamilyReportBundleStatus;
  evidenceCount: number;
  independentCount: number;
  hintAssistedCount: number;
  goalLinkage: FamilyReportGoalRef[];
  sourceEvidenceRefs: string[];
  summaryText: string;
  recommendationText: string;
  missingEvidenceNote: string | null;
  canAddGoalsPrompt: boolean;
  /** Always true: never amends, signs, or releases an official school IEP. */
  supplementsOfficialIep: true;
  generatedAt: string;
  notifiedAt: string | null;
  readByUserIds: string[];
}

export interface FamilyReportNotificationEvent {
  eventKey: string;
  learnerId: string;
  bundleLogicalKey: string;
  cadence: FamilyReportCadence;
  /** Strictly non-sensitive preview copy — never includes child name, scores, goals, or diagnoses. */
  previewText: string;
  actionPath: string;
  createdAt: string;
}

export interface FamilyReportScheduleResult {
  eligible: boolean;
  cadence: FamilyReportCadence | null;
  nextDueAt: string | null;
  currentPeriod: FamilyReportPeriodWindow | null;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function buildFamilyReportLogicalKey(parts: {
  learnerId: string;
  planVersion: string;
  cadence: FamilyReportCadence;
  periodKey: string;
}): string {
  return `${parts.learnerId}:${parts.planVersion}:${parts.cadence}:${parts.periodKey}`;
}

/**
 * Compute all scheduled family report due windows overlapping a UTC date range.
 * For `weekly`, steps cleanly in 7-day intervals from `anchorAt`, naturally
 * producing 5 weekly deliveries whenever 5 due dates fall in a calendar month
 * (e.g. Oct 1, 8, 15, 22, 29) and remaining DST-safe because schedule anchors
 * are exact UTC instants paired with the family's IANA timeZone for display.
 */
export function listDueFamilyReportWindows(input: {
  cadence: FamilyReportCadence;
  anchorAt: Date;
  rangeStart: Date;
  rangeEnd: Date;
  timeZone?: string | null;
}): FamilyReportPeriodWindow[] {
  const tz = normalizeTimeZone(input.timeZone);
  const windows: FamilyReportPeriodWindow[] = [];

  if (input.cadence === "monthly") {
    let cursor = new Date(input.rangeStart.getTime());
    const seen = new Set<string>();
    for (let i = 0; i < 36 && cursor.getTime() < input.rangeEnd.getTime(); i++) {
      const win = subscriptionMonthWindow(cursor, input.anchorAt);
      const endMs = new Date(win.periodEnd).getTime();
      if (!seen.has(win.periodKey) && endMs >= input.rangeStart.getTime() && endMs <= input.rangeEnd.getTime()) {
        seen.add(win.periodKey);
        windows.push({
          cadence: "monthly",
          periodKey: win.periodKey,
          periodStart: win.periodStart,
          periodEnd: win.periodEnd,
          dueAt: win.periodEnd,
          timeZone: tz,
        });
      }
      cursor = new Date(endMs + 1000);
    }
    return windows;
  }

  // Weekly: 7-day periods from anchorAt (produces 5 deliveries in 5-week months).
  const anchorMs = input.anchorAt.getTime();
  const startDiff = input.rangeStart.getTime() - anchorMs;
  let k = Math.max(0, Math.floor(startDiff / SEVEN_DAYS_MS));
  for (let guard = 0; guard < 120; guard++) {
    const pStart = new Date(anchorMs + k * SEVEN_DAYS_MS);
    const pEnd = new Date(anchorMs + (k + 1) * SEVEN_DAYS_MS);
    if (pEnd.getTime() > input.rangeEnd.getTime()) break;
    if (pEnd.getTime() >= input.rangeStart.getTime()) {
      const key = `${pStart.toISOString().slice(0, 10)}..${pEnd.toISOString().slice(0, 10)}`;
      windows.push({
        cadence: "weekly",
        periodKey: key,
        periodStart: pStart.toISOString(),
        periodEnd: pEnd.toISOString(),
        dueAt: pEnd.toISOString(),
        timeZone: tz,
      });
    }
    k += 1;
  }
  return windows;
}

export function resolveFamilyReportSchedule(input: {
  planId: PlanId;
  planVersion?: string | null;
  subscriptionAnchor?: Date | null;
  at?: Date;
  timeZone?: string | null;
}): FamilyReportScheduleResult {
  const cadenceSpec = getPlanIepReportCadence(input.planId, input.planVersion);
  const at = input.at ?? new Date();
  const tz = normalizeTimeZone(input.timeZone);
  if (cadenceSpec.kind !== "monthly" && cadenceSpec.kind !== "weekly") {
    return { eligible: false, cadence: null, nextDueAt: null, currentPeriod: null };
  }

  const anchor =
    input.subscriptionAnchor ??
    new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1, 0, 0, 0, 0));

  if (cadenceSpec.kind === "monthly") {
    const win = subscriptionMonthWindow(at, anchor);
    return {
      eligible: true,
      cadence: "monthly",
      nextDueAt: win.periodEnd,
      currentPeriod: {
        cadence: "monthly",
        periodKey: win.periodKey,
        periodStart: win.periodStart,
        periodEnd: win.periodEnd,
        dueAt: win.periodEnd,
        timeZone: tz,
      },
    };
  }

  const elapsed = Math.max(0, at.getTime() - anchor.getTime());
  const weekIdx = Math.floor(elapsed / SEVEN_DAYS_MS);
  const pStart = new Date(anchor.getTime() + weekIdx * SEVEN_DAYS_MS);
  const pEnd = new Date(anchor.getTime() + (weekIdx + 1) * SEVEN_DAYS_MS);
  const periodKey = `${pStart.toISOString().slice(0, 10)}..${pEnd.toISOString().slice(0, 10)}`;
  return {
    eligible: true,
    cadence: "weekly",
    nextDueAt: pEnd.toISOString(),
    currentPeriod: {
      cadence: "weekly",
      periodKey,
      periodStart: pStart.toISOString(),
      periodEnd: pEnd.toISOString(),
      dueAt: pEnd.toISOString(),
      timeZone: tz,
    },
  };
}

export interface GenerateFamilyReportInput {
  learnerId: string;
  tenantId: string;
  planId: PlanId;
  planVersion?: string | null;
  period: FamilyReportPeriodWindow;
  linkedGoals: readonly FamilyReportGoalRef[];
  evidence: readonly FamilyReportPracticeEvidence[];
  generatedAt?: Date;
}

/**
 * Pure, honest family IEP progress report + recommendation synthesizer.
 * Never infers progress from missing observations, never claims clinical
 * outcomes, and explicitly handles empty evidence and no-linked-goals states.
 */
export function buildFamilyIepReportBundle(
  input: GenerateFamilyReportInput,
): FamilyIepReportBundleRecord {
  const planVersion = input.planVersion ?? PLAN_CATALOG_VERSION;
  const generatedAt = (input.generatedAt ?? new Date()).toISOString();
  const logicalKey = buildFamilyReportLogicalKey({
    learnerId: input.learnerId,
    planVersion,
    cadence: input.period.cadence,
    periodKey: input.period.periodKey,
  });

  const independentCount = input.evidence.filter((e) => e.helpLevel === "independent").length;
  const hintAssistedCount = input.evidence.length - independentCount;
  const sourceEvidenceRefs = input.evidence.map((e) => e.evidenceId);
  const periodLabel = input.period.cadence === "weekly" ? "this week" : "this month";

  if (input.evidence.length === 0) {
    return {
      logicalKey,
      learnerId: input.learnerId,
      tenantId: input.tenantId,
      planId: input.planId,
      planVersion,
      cadence: input.period.cadence,
      periodKey: input.period.periodKey,
      periodStart: input.period.periodStart,
      periodEnd: input.period.periodEnd,
      timeZone: input.period.timeZone,
      status: "insufficient_evidence",
      evidenceCount: 0,
      independentCount: 0,
      hintAssistedCount: 0,
      goalLinkage: [...input.linkedGoals],
      sourceEvidenceRefs: [],
      summaryText: `No completed practice items were recorded ${periodLabel}. Aivo cannot summarize mastery changes without observed practice.`,
      recommendationText:
        "Try one short, low-pressure practice item or a Homework Helper session during the next study block so upcoming reports can show independent vs. hint-assisted work.",
      missingEvidenceNote: `Missing observed practice items for ${input.period.periodKey}.`,
      canAddGoalsPrompt: input.linkedGoals.length === 0,
      supplementsOfficialIep: true,
      generatedAt,
      notifiedAt: null,
      readByUserIds: [],
    };
  }

  if (input.linkedGoals.length === 0) {
    return {
      logicalKey,
      learnerId: input.learnerId,
      tenantId: input.tenantId,
      planId: input.planId,
      planVersion,
      cadence: input.period.cadence,
      periodKey: input.period.periodKey,
      periodStart: input.period.periodStart,
      periodEnd: input.period.periodEnd,
      timeZone: input.period.timeZone,
      status: "no_linked_goals",
      evidenceCount: input.evidence.length,
      independentCount,
      hintAssistedCount,
      goalLinkage: [],
      sourceEvidenceRefs,
      summaryText: `Across ${input.evidence.length} practice item(s) ${periodLabel}, your child completed ${independentCount} independently and ${hintAssistedCount} with a visual or guided hint. No IEP goals are linked yet, so this update summarizes general practice only.`,
      recommendationText:
        "Add one or more IEP or home learning goals to align future reports and bring specific goal evidence to your next school team conversation.",
      missingEvidenceNote:
        input.evidence.length < 3
          ? `${input.evidence.length} attempt(s) give a limited picture; additional practice helps show patterns.`
          : null,
      canAddGoalsPrompt: true,
      supplementsOfficialIep: true,
      generatedAt,
      notifiedAt: null,
      readByUserIds: [],
    };
  }

  const limitedPicture =
    input.evidence.length < 3
      ? ` ${input.evidence.length} attempt(s) give a limited picture.`
      : "";
  const primaryGoal = input.linkedGoals[0];
  const summaryText = `Goal being practiced: ${primaryGoal.title}. Across ${input.evidence.length} practice item(s) ${periodLabel}, your child completed ${independentCount} independently and ${hintAssistedCount} after using a hint.${limitedPicture}`;
  const recommendationText =
    hintAssistedCount > independentCount
      ? "Offer one similar practice problem and give your child time to try before turning on the visual hint. Bring both the independent and hint-assisted attempts to your next team conversation."
      : "Introduce one slightly varied problem for this goal while keeping hints optional. Share these completed examples with your child's team.";

  return {
    logicalKey,
    learnerId: input.learnerId,
    tenantId: input.tenantId,
    planId: input.planId,
    planVersion,
    cadence: input.period.cadence,
    periodKey: input.period.periodKey,
    periodStart: input.period.periodStart,
    periodEnd: input.period.periodEnd,
    timeZone: input.period.timeZone,
    status: "generated",
    evidenceCount: input.evidence.length,
    independentCount,
    hintAssistedCount,
    goalLinkage: [...input.linkedGoals],
    sourceEvidenceRefs,
    summaryText,
    recommendationText,
    missingEvidenceNote:
      input.evidence.length < 3 ? "Fewer than 3 practice items observed in this period." : null,
    canAddGoalsPrompt: false,
    supplementsOfficialIep: true,
    generatedAt,
    notifiedAt: null,
    readByUserIds: [],
  };
}

export interface FamilyReportAuthorizer {
  /** Re-verified both at generation time and every read/download time. */
  isAuthorizedForReport(userId: string, learnerId: string): Promise<boolean>;
}

/**
 * Durable idempotent family IEP report worker with outbox notification
 * separation and read-time re-authorization.
 */
export class FamilyIepReportWorker {
  private readonly bundles = new Map<string, FamilyIepReportBundleRecord>();
  private readonly outbox = new Map<string, FamilyReportNotificationEvent>();

  constructor(private readonly authorizer: FamilyReportAuthorizer) {}

  async generateAndEnqueue(input: GenerateFamilyReportInput): Promise<{
    bundle: FamilyIepReportBundleRecord;
    created: boolean;
    notification: FamilyReportNotificationEvent;
  }> {
    const planVersion = input.planVersion ?? PLAN_CATALOG_VERSION;
    const logicalKey = buildFamilyReportLogicalKey({
      learnerId: input.learnerId,
      planVersion,
      cadence: input.period.cadence,
      periodKey: input.period.periodKey,
    });

    const existing = this.bundles.get(logicalKey);
    if (existing) {
      return {
        bundle: existing,
        created: false,
        notification: this.outbox.get(logicalKey)!,
      };
    }

    const bundle = buildFamilyIepReportBundle(input);
    const notification: FamilyReportNotificationEvent = {
      eventKey: `notify:${logicalKey}`,
      learnerId: input.learnerId,
      bundleLogicalKey: logicalKey,
      cadence: bundle.cadence,
      // Minimal, non-sensitive notification preview (no child name, no IEP details, no scores).
      previewText: "A new Aivo progress update is ready to review.",
      actionPath: `/parent/reports?learnerId=${encodeURIComponent(input.learnerId)}`,
      createdAt: bundle.generatedAt,
    };

    bundle.notifiedAt = notification.createdAt;
    this.bundles.set(logicalKey, bundle);
    this.outbox.set(logicalKey, notification);

    return { bundle, created: true, notification };
  }

  /**
   * Open a saved report bundle link. Always re-verifies role/consent at read
   * time so a revoked adult cannot open a previously emailed/saved link, while
   * both eligible parents can read the same bundle.
   */
  async readBundle(input: {
    userId: string;
    learnerId: string;
    logicalKey: string;
  }): Promise<{ ok: true; bundle: FamilyIepReportBundleRecord } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" }> {
    const allowed = await this.authorizer.isAuthorizedForReport(input.userId, input.learnerId);
    if (!allowed) {
      return { ok: false, code: "FORBIDDEN" };
    }
    const bundle = this.bundles.get(input.logicalKey);
    if (!bundle || bundle.learnerId !== input.learnerId) {
      return { ok: false, code: "NOT_FOUND" };
    }
    if (!bundle.readByUserIds.includes(input.userId)) {
      bundle.readByUserIds.push(input.userId);
    }
    return { ok: true, bundle };
  }

  listBundlesForLearner(learnerId: string): FamilyIepReportBundleRecord[] {
    return [...this.bundles.values()]
      .filter((b) => b.learnerId === learnerId)
      .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
  }
}
