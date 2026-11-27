/**
 * Parent IEP progress report bundles.
 *
 * The family subscription promises a PARENT-FACING bundle on a cadence:
 * goals, what was observed, and recommendations. Under the November 2026
 * family offer Pro receives one per calendar month and Premium one per week;
 * Free has no IEP view, report or recommendation under the family
 * subscription. A family on the baseline offer keeps what it had: the live,
 * on-demand family report routes with no schedule.
 *
 * This is NOT the school's IEP document. `sped_progress_reports`, the school
 * reporting calendar, signatures and institutional permissions belong to
 * iep-svc and are never read, written or gated here. An organization-sponsored
 * learner is not limited by the family plan.
 *
 * What this module guarantees:
 *
 *   - ONE bundle per learner per reporting period
 *     (`parent_iep_report_bundles` unique on learner + period key). A job
 *     retry, a second worker, or generation on read all converge on that row.
 *   - Late evidence REVISES the bundle in place (revision + 1, new content
 *     hash). It never creates a second bundle and never notifies again.
 *   - ONE notification per bundle, per parent, per channel
 *     (`parent_iep_report_deliveries` is the claim).
 *   - A period with too little to report is still issued, and says what is
 *     missing; nothing is invented to fill it.
 *   - Dates are civil dates in the family's reporting time zone, stored as
 *     dates, so every parent and both clients show the same day.
 *
 * Policy (who is entitled, at what cadence, which periods) is pure and lives
 * in @aivo/billing-entitlements (parent-iep-report.ts).
 */

import crypto from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import {
  brainRecommendations,
  emailOutbox,
  iepGoals,
  iepProgressNotes,
  spedGoals,
  spedGoalObservations,
  spedIepVersions,
  spedIepPlans,
  spedProgressSnapshots,
  spedServiceDeliveries,
  spedServicePrescriptions,
  learnerParents,
  effectiveLearnerPlanAssignments as learnerPlanAssignments,
  learners,
  lessonSessions,
  parentIepReportBundles,
  parentIepReportDeliveries,
  parentNotifications,
  runPrincipalScoped,
  withTenantContext,
  users,
  type Database,
  type PolicyPrincipal,
} from "@aivo/db";
import { isIepCanonicalCutoverEnabled } from "./iep-cutover.js";
import { loadLearnerPlan, planAccessInputs, type EffectivePlan } from "@aivo/entitlement-runtime";
import {
  assessParentIepReportEvidence,
  closedParentIepReportPeriodsBetween,
  isScheduledIepReportCadence,
  isSubscriptionActive,
  lastClosedParentIepReportPeriod,
  nextParentIepReportDueAt,
  normalizeTimeZone,
  parentIepReportPeriodContaining,
  resolveAcquisitionOfferVersion,
  resolveParentIepReportEntitlement,
  type ParentIepReportEntitlement,
  type ParentIepReportPeriod,
  type ScheduledIepReportCadence,
  type SubscriptionStatus,
} from "@aivo/billing-entitlements";

type Db = any;

export interface LearnerRef {
  id: string;
  tenantId: string;
  parentId: string | null;
  name: string | null;
}

export interface ParentIepAccess {
  learner: LearnerRef;
  plan: EffectivePlan;
  entitlement: ParentIepReportEntitlement;
  /** The family's reporting time zone (the account owner's; UTC when unknown). */
  timeZone: string;
}

export async function loadLearnerRef(db: Db, learnerId: string): Promise<LearnerRef | null> {
  const [row] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      parentId: learners.parentId,
      name: learners.name,
    })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  return row ?? null;
}

/** The time zone a family's report periods are counted in. */
export async function reportingTimeZone(db: Db, learner: LearnerRef): Promise<string> {
  if (!learner.parentId) return normalizeTimeZone(null);
  const [owner] = await db
    .select({ timezone: users.timezone })
    .from(users)
    .where(eq(users.id, learner.parentId))
    .limit(1);
  return normalizeTimeZone(owner?.timezone ?? null);
}

/**
 * Whether this learner's family plan includes parent IEP access, and at what
 * cadence. `null` when the learner does not exist.
 */
export async function resolveParentIepAccess(
  db: Db,
  learnerId: string,
  at: Date = new Date(),
): Promise<ParentIepAccess | null> {
  const learner = await loadLearnerRef(db, learnerId);
  if (!learner) return null;
  const plan = await loadLearnerPlan(db, learner.id, learner.tenantId, at);
  const status = planAccessInputs(plan).subscriptionStatus;
  const entitlement = resolveParentIepReportEntitlement({
    planId: plan.planId,
    storedVersion: plan.source === "assignment" ? plan.planVersion : null,
    acquisitionVersion: resolveAcquisitionOfferVersion(process.env),
    sponsorshipType: plan.sponsorshipType,
    subscriptionActive: status !== "missing" && isSubscriptionActive(status as SubscriptionStatus),
  });
  return { learner, plan, entitlement, timeZone: await reportingTimeZone(db, learner) };
}

/** The 403 body for a learner whose family plan has no parent IEP access. */
export function parentIepDenialBody(entitlement: ParentIepReportEntitlement) {
  return {
    error: "Parent IEP access is not included in this plan",
    code: "parent_iep_access_unavailable",
    reason: entitlement.denialReason,
    planId: entitlement.planId,
    offerVersion: entitlement.offerVersion,
    recommendedPlanId: entitlement.recommendedPlanId,
    locked: true,
  };
}

/**
 * How a caller reached the learner. An INSTITUTIONAL path (a district
 * caseload, platform support) is governed by the organization's permissions
 * and is never gated by a family plan; every other path is family access.
 */
export function isInstitutionalReadPath(via: string | null | undefined): boolean {
  return via === "caseload" || via === "platform_admin";
}

// ── bundle content ──────────────────────────────────────────────────────────

export interface BundleGoal {
  goalId: string;
  domain: string | null;
  goalText: string;
  baseline: string | null;
  targetCriteria: string | null;
  /** Recorded progress toward the goal, 0–100, or null when none is recorded. */
  currentProgress: number | null;
  status: string | null;
  /** Parent-visible notes written about this goal inside the period. */
  observationsInPeriod: number;
  /** Whether the goal's recorded progress was updated inside the period. */
  updatedInPeriod: boolean;
}

export interface BundleEvidence {
  /** Completed learning sessions inside the period. */
  sessionCount: number;
  /** Their total active minutes. */
  activeMinutes: number;
  /** Actual service minutes on canonical prescriptions, when the tenant has cut over. */
  deliveredServiceMinutes?: number;
  sessionsBySubject: Array<{ subject: string; sessions: number; minutes: number }>;
  /** Parent-visible progress notes written inside the period. */
  noteCount: number;
  /** Goals with at least one observation or progress update inside the period. */
  goalsWithEvidenceCount: number;
}

export interface BundleRecommendation {
  recommendationId: string;
  type: string;
  title: string;
  description: string | null;
  /** PENDING | APPROVED | DECLINED | ADJUSTED */
  status: string | null;
  createdAt: string;
}

export interface BundleContent {
  goals: BundleGoal[];
  evidence: BundleEvidence;
  recommendations: BundleRecommendation[];
  evidenceState: "sufficient" | "low_evidence" | "no_linked_goals";
  missing: string[];
  /** Newest source row the content considered (ISO), or null when there was none. */
  sourceAsOf: string | null;
  contentHash: string;
}

const MAX_RECOMMENDATIONS = 10;

function newest(a: Date | null, b: Date | null | undefined): Date | null {
  if (!b) return a;
  return !a || b.getTime() > a.getTime() ? b : a;
}

async function legacyGoalEvidence(db: Db, learnerId: string, from: Date, to: Date) {
  const goalRows = await db
    .select({
      id: iepGoals.id,
      domain: iepGoals.domain,
      goalText: iepGoals.goalText,
      baseline: iepGoals.baseline,
      targetCriteria: iepGoals.targetCriteria,
      currentProgress: iepGoals.currentProgress,
      status: iepGoals.status,
      createdAt: iepGoals.createdAt,
      updatedAt: iepGoals.updatedAt,
    })
    .from(iepGoals)
    .where(and(eq(iepGoals.learnerId, learnerId), lt(iepGoals.createdAt, to)))
    .orderBy(iepGoals.createdAt, iepGoals.id);

  const noteRows = await db
    .select({ goalId: iepProgressNotes.goalId, createdAt: iepProgressNotes.createdAt })
    .from(iepProgressNotes)
    .where(
      and(
        eq(iepProgressNotes.learnerId, learnerId),
        eq(iepProgressNotes.visibility, "parent"),
        gte(iepProgressNotes.createdAt, from),
        lt(iepProgressNotes.createdAt, to),
      ),
    );
  return { goalRows, noteRows };
}

async function canonicalGoalEvidence(db: Db, tenantId: string, learnerId: string, period: ParentIepReportPeriod) {
  const from = new Date(period.startsAt);
  const to = new Date(period.dueAt);
  // Rebuilding a closed period must not substitute a subsequently activated amendment.
  // An activated successor with a future effective start leaves its predecessor in force.
  const [version] = await db.select({ id: spedIepVersions.id, end: spedIepVersions.effectiveEnd })
    .from(spedIepVersions)
    .innerJoin(spedIepPlans, and(
      eq(spedIepPlans.id, spedIepVersions.planId), eq(spedIepPlans.tenantId, tenantId),
      eq(spedIepPlans.learnerId, learnerId), ne(spedIepPlans.lifecycleState, "archived"),
    ))
    .where(and(
      eq(spedIepVersions.tenantId, tenantId), eq(spedIepVersions.learnerId, learnerId),
      inArray(spedIepVersions.state, ["active", "superseded"]),
      lt(spedIepVersions.activatedAt, to),
      or(isNull(spedIepVersions.effectiveStart), lte(spedIepVersions.effectiveStart, period.periodEnd)),
    )).orderBy(desc(spedIepVersions.activatedAt), desc(spedIepVersions.versionNumber), spedIepVersions.id).limit(1);
  if (!version || (version.end && version.end < period.periodEnd)) return { goalRows: [], noteRows: [] };

  const goals = await db.select({
    id: spedGoals.id, domain: spedGoals.domain, goalText: spedGoals.statement,
    baseline: spedGoals.baselineStatement, targetCriteria: spedGoals.targetStatement, updatedAt: spedGoals.updatedAt,
  }).from(spedGoals).where(and(eq(spedGoals.tenantId, tenantId), eq(spedGoals.learnerId, learnerId),
    eq(spedGoals.versionId, version.id), lt(spedGoals.createdAt, to))).orderBy(spedGoals.createdAt, spedGoals.id);
  if (!goals.length) return { goalRows: [], noteRows: [] };
  const goalIds = goals.map((g: { id: string }) => g.id);
  const [noteRows, snapshots] = await Promise.all([
    db.select({ goalId: spedGoalObservations.goalId, createdAt: spedGoalObservations.observedAt })
      .from(spedGoalObservations).where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.learnerId, learnerId),
        inArray(spedGoalObservations.goalId, goalIds), isNull(spedGoalObservations.excludedAt),
        isNull(spedGoalObservations.supersededById), gte(spedGoalObservations.observedAt, from), lt(spedGoalObservations.observedAt, to))),
    db.selectDistinctOn([spedProgressSnapshots.goalId], { goalId: spedProgressSnapshots.goalId, status: spedProgressSnapshots.status })
      .from(spedProgressSnapshots).where(and(eq(spedProgressSnapshots.tenantId, tenantId), eq(spedProgressSnapshots.learnerId, learnerId),
        inArray(spedProgressSnapshots.goalId, goalIds), isNull(spedProgressSnapshots.objectiveId), lt(spedProgressSnapshots.dataFreshAsOf, to)))
      .orderBy(spedProgressSnapshots.goalId, desc(spedProgressSnapshots.dataFreshAsOf), desc(spedProgressSnapshots.computedAt), spedProgressSnapshots.id),
  ]);
  const status = new Map(snapshots.map((row: { goalId: string; status: string }) => [row.goalId, row.status]));
  // Measurements can be words/minute, counts, durations or rubric scores. The legacy
  // percentage field stays unknown instead of recasting these as percent complete.
  return { goalRows: goals.map((g: { id: string }) => ({ ...g, currentProgress: null, status: status.get(g.id) ?? null })), noteRows };
}

/**
 * Assemble a bundle's content for one period from what is on record: the
 * learner's goals, the practice and notes observed inside the period, and
 * the recommendations open or raised in it. Reads only; decides nothing
 * about entitlement.
 */
export async function buildParentIepBundleContent(
  db: Db,
  learnerId: string,
  period: ParentIepReportPeriod,
  tenantId?: string,
): Promise<BundleContent> {
  const from = new Date(period.startsAt);
  const to = new Date(period.dueAt);
  let asOf: Date | null = null;

  const tenant = tenantId ?? (await loadLearnerRef(db, learnerId))?.tenantId;
  if (!tenant) throw new Error("Parent IEP report learner is unavailable");
  const { goalRows, noteRows, deliveredServiceMinutes } = await isIepCanonicalCutoverEnabled(tenant)
    ? await withTenantContext(db, tenant, async tx => {
        const goals = await canonicalGoalEvidence(tx, tenant, learnerId, period);
        const [services] = await tx.select({
          minutes: sql<number>`coalesce(sum(${spedServiceDeliveries.deliveredMinutes}), 0)`.mapWith(Number),
          latest: sql<Date | null>`max(${spedServiceDeliveries.createdAt})`.mapWith(spedServiceDeliveries.createdAt),
        }).from(spedServiceDeliveries)
          .innerJoin(spedServicePrescriptions, and(
            eq(spedServicePrescriptions.id, spedServiceDeliveries.servicePrescriptionId),
            eq(spedServicePrescriptions.tenantId, tenant), eq(spedServicePrescriptions.learnerId, learnerId),
            eq(spedServicePrescriptions.versionId, spedServiceDeliveries.versionId),
            eq(spedServicePrescriptions.planId, spedServiceDeliveries.planId),
          ))
          .where(and(eq(spedServiceDeliveries.tenantId, tenant), eq(spedServiceDeliveries.learnerId, learnerId),
            inArray(spedServiceDeliveries.outcome, ["delivered", "partial"]),
            gte(spedServiceDeliveries.scheduledFor, from), lt(spedServiceDeliveries.scheduledFor, to)));
        asOf = newest(asOf, services?.latest);
        return { ...goals, deliveredServiceMinutes: services?.minutes ?? 0 };
      })
    : { ...await legacyGoalEvidence(db, learnerId, from, to), deliveredServiceMinutes: undefined };
  const notesByGoal = new Map<string, number>();
  for (const n of noteRows) {
    asOf = newest(asOf, n.createdAt);
    if (n.goalId) notesByGoal.set(n.goalId, (notesByGoal.get(n.goalId) ?? 0) + 1);
  }

  const goals: BundleGoal[] = goalRows.map((g: any) => {
    const updatedInPeriod =
      !!g.updatedAt && g.updatedAt.getTime() >= from.getTime() && g.updatedAt.getTime() < to.getTime();
    if (updatedInPeriod) asOf = newest(asOf, g.updatedAt);
    return {
      goalId: g.id,
      domain: g.domain ?? null,
      goalText: g.goalText,
      baseline: g.baseline ?? null,
      targetCriteria: g.targetCriteria ?? null,
      currentProgress:
        typeof g.currentProgress === "number" && Number.isFinite(g.currentProgress)
          ? g.currentProgress
          : null,
      status: g.status ?? null,
      observationsInPeriod: notesByGoal.get(g.id) ?? 0,
      updatedInPeriod,
    };
  });

  const sessionRows = await db
    .select({
      subject: lessonSessions.subject,
      durationSeconds: lessonSessions.durationSeconds,
      completedAt: lessonSessions.completedAt,
    })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.status, "COMPLETED"),
        gte(lessonSessions.completedAt, from),
        lt(lessonSessions.completedAt, to),
      ),
    );
  const bySubject = new Map<string, { sessions: number; seconds: number }>();
  let totalSeconds = 0;
  for (const s of sessionRows) {
    asOf = newest(asOf, s.completedAt);
    const seconds = Math.max(0, s.durationSeconds ?? 0);
    totalSeconds += seconds;
    const cur = bySubject.get(s.subject) ?? { sessions: 0, seconds: 0 };
    cur.sessions += 1;
    cur.seconds += seconds;
    bySubject.set(s.subject, cur);
  }

  const recRows = await db
    .select({
      id: brainRecommendations.id,
      type: brainRecommendations.type,
      title: brainRecommendations.title,
      description: brainRecommendations.description,
      status: brainRecommendations.status,
      createdAt: brainRecommendations.createdAt,
    })
    .from(brainRecommendations)
    .where(and(eq(brainRecommendations.learnerId, learnerId), lt(brainRecommendations.createdAt, to)))
    .orderBy(desc(brainRecommendations.createdAt), brainRecommendations.id);
  // Recommendations raised in the period, plus any still awaiting the
  // parent's decision when it closed.
  const recommendations: BundleRecommendation[] = recRows
    .filter((r: any) => r.status === "PENDING" || (r.createdAt && r.createdAt.getTime() >= from.getTime()))
    .slice(0, MAX_RECOMMENDATIONS)
    .map((r: any) => {
      asOf = newest(asOf, r.createdAt);
      return {
        recommendationId: r.id,
        type: String(r.type),
        title: r.title,
        description: r.description ?? null,
        status: r.status ?? null,
        createdAt: r.createdAt.toISOString(),
      };
    });

  const evidence: BundleEvidence = {
    sessionCount: sessionRows.length,
    activeMinutes: Math.round(totalSeconds / 60),
    ...(deliveredServiceMinutes !== undefined ? { deliveredServiceMinutes } : {}),
    sessionsBySubject: [...bySubject.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([subject, v]) => ({ subject, sessions: v.sessions, minutes: Math.round(v.seconds / 60) })),
    noteCount: noteRows.length,
    goalsWithEvidenceCount: goals.filter((g) => g.observationsInPeriod > 0 || g.updatedInPeriod).length,
  };

  const assessment = assessParentIepReportEvidence({
    linkedGoalCount: goals.length,
    sessionCount: evidence.sessionCount,
    goalsWithEvidenceCount: evidence.goalsWithEvidenceCount,
  });

  const canonical = JSON.stringify({
    goals,
    evidence,
    recommendations,
    evidenceState: assessment.state,
    missing: assessment.missing,
  });
  return {
    goals,
    evidence,
    recommendations,
    evidenceState: assessment.state,
    missing: assessment.missing,
    sourceAsOf: asOf ? (asOf as Date).toISOString() : null,
    contentHash: crypto.createHash("sha256").update(canonical).digest("hex"),
  };
}

// ── generation ──────────────────────────────────────────────────────────────

export type BundleRow = typeof parentIepReportBundles.$inferSelect;

export interface GenerateResult {
  bundle: BundleRow;
  /** `created`: first issue. `revised`: late evidence changed it. `unchanged`: nothing to do. */
  outcome: "created" | "revised" | "unchanged";
}

/**
 * Issue (or bring up to date) the bundle for one learner and one period.
 *
 * Idempotent: the unique (learner, period) row is inserted with
 * ON CONFLICT DO NOTHING, so two workers that reach the same period produce
 * one bundle. When the row exists and the content now differs (late
 * evidence), it is revised in place.
 */
export async function generateParentIepBundle(
  db: Db,
  args: { access: ParentIepAccess; period: ParentIepReportPeriod; at?: Date },
): Promise<GenerateResult> {
  const { access, period } = args;
  const at = args.at ?? new Date();
  const content = await buildParentIepBundleContent(db, access.learner.id, period, access.learner.tenantId);

  const inserted = await db
    .insert(parentIepReportBundles)
    .values({
      learnerId: access.learner.id,
      tenantId: access.learner.tenantId,
      cadence: period.cadence,
      periodKey: period.periodKey,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      timeZone: period.timeZone,
      dueAt: new Date(period.dueAt),
      planId: access.entitlement.planId,
      planVersion: access.entitlement.offerVersion,
      evidenceState: content.evidenceState,
      missing: content.missing,
      goals: content.goals,
      evidence: content.evidence,
      recommendations: content.recommendations,
      contentHash: content.contentHash,
      generatedAt: at,
      sourceAsOf: content.sourceAsOf ? new Date(content.sourceAsOf) : null,
    })
    .onConflictDoNothing({
      target: [parentIepReportBundles.learnerId, parentIepReportBundles.periodKey],
    })
    .returning();
  if (inserted.length > 0) return { bundle: inserted[0], outcome: "created" };

  const [existing] = await db
    .select()
    .from(parentIepReportBundles)
    .where(
      and(
        eq(parentIepReportBundles.learnerId, access.learner.id),
        eq(parentIepReportBundles.periodKey, period.periodKey),
      ),
    )
    .limit(1);
  if (existing.contentHash === content.contentHash) return { bundle: existing, outcome: "unchanged" };

  // Late evidence: revise the SAME bundle. Guarded on the hash we read, so
  // two workers revising at once apply one revision, not two.
  const revised = await db
    .update(parentIepReportBundles)
    .set({
      evidenceState: content.evidenceState,
      missing: content.missing,
      goals: content.goals,
      evidence: content.evidence,
      recommendations: content.recommendations,
      contentHash: content.contentHash,
      revision: sql`${parentIepReportBundles.revision} + 1`,
      sourceAsOf: content.sourceAsOf ? new Date(content.sourceAsOf) : null,
      updatedAt: at,
    })
    .where(
      and(
        eq(parentIepReportBundles.id, existing.id),
        eq(parentIepReportBundles.contentHash, existing.contentHash),
      ),
    )
    .returning();
  if (revised.length > 0) return { bundle: revised[0], outcome: "revised" };
  const [current] = await db
    .select()
    .from(parentIepReportBundles)
    .where(eq(parentIepReportBundles.id, existing.id))
    .limit(1);
  return { bundle: current, outcome: "unchanged" };
}

// ── delivery ────────────────────────────────────────────────────────────────

const LIVE_PARENT_SEAT_STATUSES = ["ACCEPTED", "ACTIVE"];

/** The parents a bundle is for: the account owner and every live parent seat. */
export async function eligibleParentIds(db: Db, learner: LearnerRef): Promise<string[]> {
  const ids = new Set<string>();
  if (learner.parentId) ids.add(learner.parentId);
  const seats = await db
    .select({ userId: learnerParents.userId })
    .from(learnerParents)
    .where(
      and(
        eq(learnerParents.learnerId, learner.id),
        inArray(learnerParents.status, LIVE_PARENT_SEAT_STATUSES),
      ),
    );
  for (const s of seats) if (s.userId) ids.add(s.userId);
  return [...ids];
}

function periodLabel(bundle: Pick<BundleRow, "cadence" | "periodStart" | "periodEnd">): string {
  if (bundle.cadence === "monthly") {
    const [y, m] = String(bundle.periodStart).split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(Date.UTC(y, m - 1, 1)),
    );
  }
  return `${bundle.periodStart} to ${bundle.periodEnd}`;
}

export function bundleActionPath(bundle: Pick<BundleRow, "id" | "learnerId">): string {
  return `/parent/learners/${bundle.learnerId}/iep/reports/${bundle.id}`;
}

export interface DeliveryResult {
  inAppCreated: number;
  emailQueued: number;
  duplicates: number;
  failures: number;
}

/**
 * Notify each eligible parent that a bundle is ready, exactly once per
 * parent and channel. The claim row and the in-app notification commit
 * together; a retry that loses the claim does nothing.
 */
export async function deliverParentIepBundle(
  db: Db,
  log: { warn: (o: unknown, m?: string) => void },
  args: { bundle: BundleRow; learner: LearnerRef; at?: Date },
): Promise<DeliveryResult> {
  const { bundle, learner } = args;
  const at = args.at ?? new Date();
  const result: DeliveryResult = { inAppCreated: 0, emailQueued: 0, duplicates: 0, failures: 0 };
  const parents = await eligibleParentIds(db, learner);
  const firstName = (learner.name ?? "").trim().split(/\s+/)[0] || "your child";
  const label = periodLabel(bundle);
  const title = `${firstName}'s progress report for ${label} is ready`;
  const body =
    bundle.evidenceState === "sufficient"
      ? "See what was practiced, how each goal is going, and what Aivo recommends next."
      : "There was not enough to report on every goal this time. The report says what is missing.";
  const actionPath = bundleActionPath(bundle);
  const appUrl = (process.env.APP_URL ?? "").trim().replace(/\/+$/, "");

  for (const parentId of parents) {
    try {
      const outcome = await db.transaction(async (tx: any) => {
        const claimed = await tx
          .insert(parentIepReportDeliveries)
          .values({
            bundleId: bundle.id,
            learnerId: learner.id,
            parentUserId: parentId,
            channel: "in_app",
            state: "delivered",
            deliveredAt: at,
          })
          .onConflictDoNothing({
            target: [
              parentIepReportDeliveries.bundleId,
              parentIepReportDeliveries.parentUserId,
              parentIepReportDeliveries.channel,
            ],
          })
          .returning({ id: parentIepReportDeliveries.id });
        if (claimed.length === 0) return "duplicate" as const;
        await tx.insert(parentNotifications).values({
          parentId,
          learnerId: learner.id,
          type: "parent_iep_report_ready",
          title: title.slice(0, 500),
          body,
          actionUrl: actionPath,
          urgency: "normal",
        });
        return "created" as const;
      });
      if (outcome === "created") result.inAppCreated += 1;
      else result.duplicates += 1;
    } catch (err: any) {
      result.failures += 1;
      log.warn({ err: err?.message, bundleId: bundle.id, parentId }, "parent IEP report in-app notice failed");
    }

    try {
      const [parent] = await db.select({ email: users.email }).from(users).where(eq(users.id, parentId)).limit(1);
      const to = typeof parent?.email === "string" ? parent.email.trim() : "";
      if (!to) continue;
      const queued = await db.transaction(async (tx: any) => {
        const claimed = await tx
          .insert(parentIepReportDeliveries)
          .values({
            bundleId: bundle.id,
            learnerId: learner.id,
            parentUserId: parentId,
            channel: "email",
            state: "delivered",
            deliveredAt: at,
          })
          .onConflictDoNothing({
            target: [
              parentIepReportDeliveries.bundleId,
              parentIepReportDeliveries.parentUserId,
              parentIepReportDeliveries.channel,
            ],
          })
          .returning({ id: parentIepReportDeliveries.id });
        if (claimed.length === 0) return false;
        await tx
          .insert(emailOutbox)
          .values({
            dedupeKey: `parent-iep-report|${bundle.id}|${parentId}`,
            sendKind: "template",
            toEmail: to,
            templateAlias: "parent_iep_progress_report_ready",
            templateModel: {
              learnerName: firstName,
              period: label,
              cadence: bundle.cadence,
              evidenceState: bundle.evidenceState,
              reportUrl: appUrl ? `${appUrl}${actionPath}` : null,
            },
            tag: "parent_iep_progress_report_ready",
            metadata: { learnerId: learner.id, bundleId: bundle.id, periodKey: bundle.periodKey },
            tenantId: learner.tenantId,
            status: "pending",
          } as any)
          .onConflictDoNothing();
        return true;
      });
      if (queued) result.emailQueued += 1;
    } catch (err: any) {
      result.failures += 1;
      log.warn({ err: err?.message, bundleId: bundle.id, parentId }, "parent IEP report email queue failed");
    }
  }

  await db
    .update(parentIepReportBundles)
    .set({
      deliveryState: result.failures > 0 ? "failed" : "delivered",
      deliveredAt: result.failures > 0 ? null : at,
      deliveryAttempts: sql`${parentIepReportBundles.deliveryAttempts} + 1`,
      lastDeliveryError: result.failures > 0 ? `${result.failures} delivery write(s) failed` : null,
      updatedAt: at,
    })
    .where(eq(parentIepReportBundles.id, bundle.id));
  return result;
}

// ── which periods are due ───────────────────────────────────────────────────

/** How far back a catch-up run looks when a learner already has bundles. */
const CATCH_UP_LIMIT = 4;
/** How long after a period closes late evidence may still revise its bundle. */
export const LATE_EVIDENCE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The closed periods a learner is owed a bundle for at `at`, oldest first.
 *
 * A period is owed when it closed after the learner's plan took effect and
 * after the newest bundle already issued. When the learner has no bundle of
 * the current cadence yet (a new subscriber, or a tier change), only the most
 * recent closed period is issued: a change of cadence takes effect from the
 * first period that closes after it and never back-fills earlier ones.
 */
export async function duePeriods(
  db: Db,
  access: ParentIepAccess,
  cadence: ScheduledIepReportCadence,
  at: Date,
): Promise<ParentIepReportPeriod[]> {
  const [latest] = await db
    .select({ dueAt: parentIepReportBundles.dueAt, cadence: parentIepReportBundles.cadence })
    .from(parentIepReportBundles)
    .where(eq(parentIepReportBundles.learnerId, access.learner.id))
    .orderBy(desc(parentIepReportBundles.dueAt))
    .limit(1);
  const planStart = access.plan.effectiveAt ?? null;
  const sameCadence = latest && latest.cadence === cadence;
  if (!sameCadence) {
    const last = lastClosedParentIepReportPeriod(cadence, at, access.timeZone);
    const due = new Date(last.dueAt).getTime();
    if (planStart && due <= new Date(planStart).getTime()) return [];
    if (latest && due <= new Date(latest.dueAt).getTime()) return [];
    return [last];
  }
  const after = new Date(
    Math.max(new Date(latest.dueAt).getTime(), planStart ? new Date(planStart).getTime() : 0),
  );
  return closedParentIepReportPeriodsBetween(cadence, after, at, access.timeZone, CATCH_UP_LIMIT);
}

export interface EnsureResult {
  created: BundleRow[];
  revised: BundleRow[];
}

/**
 * Bring one learner's bundles up to date: issue every period that is owed and
 * revise the most recent bundle if late evidence changed it. Safe to call
 * from the scheduled job and from a parent's read (so a missed job run never
 * hides a report that is due). Does nothing for a learner whose plan has no
 * scheduled cadence.
 */
export async function ensureParentIepBundles(
  db: Db,
  access: ParentIepAccess,
  at: Date = new Date(),
): Promise<EnsureResult> {
  const out: EnsureResult = { created: [], revised: [] };
  if (!access.entitlement.allowed) return out;
  if (access.entitlement.source !== "family_plan") return out;
  if (!isScheduledIepReportCadence(access.entitlement.cadence)) return out;
  const cadence = access.entitlement.cadence;

  for (const period of await duePeriods(db, access, cadence, at)) {
    const r = await generateParentIepBundle(db, { access, period, at });
    if (r.outcome === "created") out.created.push(r.bundle);
  }

  // Late evidence for the most recently closed period.
  const last = lastClosedParentIepReportPeriod(cadence, at, access.timeZone);
  if (at.getTime() - new Date(last.dueAt).getTime() <= LATE_EVIDENCE_WINDOW_MS) {
    const [existing] = await db
      .select({ id: parentIepReportBundles.id })
      .from(parentIepReportBundles)
      .where(
        and(
          eq(parentIepReportBundles.learnerId, access.learner.id),
          eq(parentIepReportBundles.periodKey, last.periodKey),
        ),
      )
      .limit(1);
    if (existing && !out.created.some((b) => b.id === existing.id)) {
      const r = await generateParentIepBundle(db, { access, period: last, at });
      if (r.outcome === "revised") out.revised.push(r.bundle);
    }
  }
  return out;
}

// ── the scheduled job ───────────────────────────────────────────────────────

export interface ParentIepJobResult {
  learnersScanned: number;
  bundlesCreated: number;
  bundlesRevised: number;
  notificationsCreated: number;
  redelivered: number;
  failures: number;
}

const LIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];
const JOB_PAGE = 200;

/**
 * One pass of the parent IEP report job: for every learner on a live paid
 * family plan, issue the bundles that are due, revise for late evidence, and
 * notify. A failed delivery is retried on the next pass. Per-learner failures
 * are counted and do not stop the pass.
 */
export async function runParentIepReportsOnce(
  db: Db,
  opts: { log: { warn: (o: unknown, m?: string) => void }; now?: Date },
): Promise<ParentIepJobResult> {
  const at = opts.now ?? new Date();
  const result: ParentIepJobResult = {
    learnersScanned: 0,
    bundlesCreated: 0,
    bundlesRevised: 0,
    notificationsCreated: 0,
    redelivered: 0,
    failures: 0,
  };

  let cursor = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const page = await db
      .select({ learnerId: learnerPlanAssignments.learnerId })
      .from(learnerPlanAssignments)
      .where(
        and(
          inArray(learnerPlanAssignments.status, LIVE_ASSIGNMENT_STATUSES),
          inArray(learnerPlanAssignments.planId, ["pro", "premium"]),
          sql`${learnerPlanAssignments.learnerId} > ${cursor}`,
        ),
      )
      .orderBy(learnerPlanAssignments.learnerId)
      .limit(JOB_PAGE);
    if (page.length === 0) break;
    cursor = page[page.length - 1].learnerId;

    for (const { learnerId } of page) {
      result.learnersScanned += 1;
      try {
        const access = await resolveParentIepAccess(db, learnerId, at);
        if (!access) continue;
        const ensured = await ensureParentIepBundles(db, access, at);
        result.bundlesCreated += ensured.created.length;
        result.bundlesRevised += ensured.revised.length;
        for (const bundle of ensured.created) {
          const d = await deliverParentIepBundle(db, opts.log, { bundle, learner: access.learner, at });
          result.notificationsCreated += d.inAppCreated;
          result.failures += d.failures;
        }
        // A bundle whose delivery did not complete is retried; the claims
        // make the retry notify only the parents who were missed.
        if (access.entitlement.allowed) {
          const pending = await db
            .select()
            .from(parentIepReportBundles)
            .where(
              and(
                eq(parentIepReportBundles.learnerId, learnerId),
                inArray(parentIepReportBundles.deliveryState, ["pending", "failed"]),
              ),
            )
            .limit(CATCH_UP_LIMIT);
          for (const bundle of pending) {
            if (ensured.created.some((b) => b.id === bundle.id)) continue;
            const d = await deliverParentIepBundle(db, opts.log, { bundle, learner: access.learner, at });
            result.redelivered += d.inAppCreated;
            result.failures += d.failures;
          }
        }
      } catch (err: any) {
        result.failures += 1;
        opts.log.warn({ err: err?.message, learnerId }, "parent IEP report pass failed for learner");
      }
    }
    if (page.length < JOB_PAGE) break;
  }
  return result;
}

// ── read models ─────────────────────────────────────────────────────────────

export function bundleSummary(b: BundleRow) {
  return {
    id: b.id,
    learnerId: b.learnerId,
    cadence: b.cadence,
    periodKey: b.periodKey,
    /** Civil dates in `timeZone`, both inclusive: show them as written. */
    periodStart: b.periodStart,
    periodEnd: b.periodEnd,
    timeZone: b.timeZone,
    dueAt: b.dueAt.toISOString(),
    evidenceState: b.evidenceState,
    missing: b.missing,
    goalCount: Array.isArray(b.goals) ? (b.goals as unknown[]).length : 0,
    recommendationCount: Array.isArray(b.recommendations) ? (b.recommendations as unknown[]).length : 0,
    revision: b.revision,
    generatedAt: b.generatedAt.toISOString(),
    revisedAt: b.revision > 1 ? b.updatedAt.toISOString() : null,
    deliveryState: b.deliveryState,
    deliveredAt: b.deliveredAt ? b.deliveredAt.toISOString() : null,
  };
}

export function bundleDetail(b: BundleRow) {
  return {
    ...bundleSummary(b),
    planId: b.planId,
    offerVersion: b.planVersion,
    goals: b.goals,
    evidence: b.evidence,
    recommendations: b.recommendations,
    sourceAsOf: b.sourceAsOf ? b.sourceAsOf.toISOString() : null,
    contentHash: b.contentHash,
    /** This is a parent report from Aivo practice, not a school-issued IEP document. */
    documentKind: "parent_progress_report",
  };
}

/** The schedule a parent sees: the cadence, the period in progress and the next due date. */
export function parentIepSchedule(access: ParentIepAccess, at: Date = new Date()) {
  const cadence = access.entitlement.cadence;
  if (!access.entitlement.allowed || !isScheduledIepReportCadence(cadence)) {
    return { cadence, currentPeriod: null, nextDueAt: null, timeZone: access.timeZone };
  }
  const current = parentIepReportPeriodContaining(cadence, at, access.timeZone);
  return {
    cadence,
    currentPeriod: { periodKey: current.periodKey, periodStart: current.periodStart, periodEnd: current.periodEnd },
    nextDueAt: nextParentIepReportDueAt(cadence, at, access.timeZone),
    timeZone: access.timeZone,
  };
}

// ── the plan gate for the family IEP read routes ────────────────────────────

/**
 * The family-plan gate for a family IEP read (goals, profile, documents,
 * progress, the live report). Call it AFTER the caller has been authorized
 * to read the learner; `via` is how that authorization was reached.
 *
 * It answers "does this learner's FAMILY PLAN include parent IEP access?":
 *   - an institutional path (a district caseload, platform support) is not a
 *     family access and is never gated here;
 *   - an organization-sponsored learner is governed by its contract;
 *   - a family on the baseline offer keeps its on-demand access;
 *   - a Free learner under the family offer is refused, for the parent and
 *     for anyone the family invited alike.
 *
 * Returns `null` when the read may proceed, otherwise the body to send with
 * a 403. A plan that cannot be resolved is refused too (retryable): IEP data
 * is not served on a guess.
 */
export async function familyIepAccessDenial(
  db: Database,
  claims: Pick<PolicyPrincipal, "tenantId" | "sub" | "role">,
  learnerId: string,
  via: string | null | undefined,
): Promise<Record<string, unknown> | null> {
  if (isInstitutionalReadPath(via)) return null;
  let access: ParentIepAccess | null;
  try {
    access = await runPrincipalScoped(db, claims, (tx) => resolveParentIepAccess(tx, learnerId));
  } catch {
    access = null;
  }
  if (!access) {
    return {
      error: "Plan could not be confirmed. Please try again.",
      code: "parent_iep_access_unconfirmed",
      retryable: true,
    };
  }
  if (access.entitlement.allowed) return null;
  return parentIepDenialBody(access.entitlement);
}
