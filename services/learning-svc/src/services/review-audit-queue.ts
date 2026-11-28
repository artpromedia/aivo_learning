/**
 * Ongoing Educator Audit Queue, Escape-Rate Auto-Tightening, and
 * Parent/Teacher "Report This Lesson" Cross-Learner Recall (WS9 / ADR 0028).
 *
 * Replaces per-lesson human review with system-level statistical governance:
 *   1. Weekly audit sampler: draws 1% of passed lessons (minimum 20/week)
 *      deterministically into an educator audit queue.
 *   2. Escape-rate tracker: measures per-dimension defect escape rate from
 *      educator audits and automatically tightens dimensions whose escape rate
 *      exceeds threshold (e.g., `requiredReviewerPasses = 2`).
 *   3. Parent/teacher "report this lesson" recall: records the report,
 *      enqueues the lesson for high-priority educator audit, and invalidates
 *      matching `ready` rows in `lesson_reserve_items` across ALL learners
 *      holding that lesson in reserve (`invalidated_reason = 'content_review_revoked'`).
 */
import { createHash, randomBytes } from "node:crypto";
import { and, eq, or } from "drizzle-orm";
import { lessonReserveItems } from "@aivo/db";
import {
  LESSON_STUDIO_REVIEW_NOT_JUDGED,
  type LessonStudioNotJudgedDimension,
} from "./lesson-studio-review.js";

/* ------------------------------- Constants -------------------------------- */

export const DEFAULT_WEEKLY_AUDIT_SAMPLE_SHARE = 0.01;
export const DEFAULT_WEEKLY_AUDIT_MIN_SAMPLES = 20;
export const DEFAULT_ESCAPE_RATE_THRESHOLD = 0.05;
export const DEFAULT_MIN_AUDIT_COUNT_FOR_TIGHTENING = 5;
export const REPORT_RECALL_INVALIDATION_REASON = "content_review_revoked" as const;

export const ALLOWED_LESSON_REPORTER_ROLES = [
  "PARENT",
  "CAREGIVER",
  "TEACHER",
  "THERAPIST",
  "SCHOOL_ADMIN",
  "SPED_LEAD",
  "DISTRICT_ADMIN",
  "PLATFORM_ADMIN",
] as const;
export type LessonReporterRole = (typeof ALLOWED_LESSON_REPORTER_ROLES)[number];

/* -------------------------- Weekly Audit Sampler -------------------------- */

export interface PassedLessonAuditCandidate {
  verdictId: string;
  lessonDigest: string;
  generationId?: string;
  subject: string;
  gradeTarget: string;
  deliveryLevel: string;
  reviewerModelId: string;
  reviewerRevision: string;
  decidedAt: string;
}

export interface AuditQueueEntry {
  auditEntryId: string;
  weekKey: string;
  priority: "weekly_sample" | "high_report_recall";
  status: "pending_educator_audit" | "audited";
  verdictId: string | null;
  lessonDigest: string | null;
  generationId: string | null;
  subject?: string;
  gradeTarget?: string;
  deliveryLevel?: string;
  reviewerModelId?: string;
  reviewerRevision?: string;
  reportId?: string;
  reportReason?: string;
  enqueuedAt: string;
}

export interface WeeklyAuditSampleConfig {
  weekKey: string;
  sampleShare?: number;
  minWeeklySamples?: number;
  now?: () => Date;
}

export interface WeeklyAuditSampleResult {
  weekKey: string;
  totalPassed: number;
  sampleShare: number;
  minWeeklySamples: number;
  targetCount: number;
  sampledCount: number;
  belowMinimumVolume: boolean;
  entries: AuditQueueEntry[];
}

function deterministicSortKey(weekKey: string, candidate: PassedLessonAuditCandidate): string {
  return createHash("sha256")
    .update(`${weekKey}:${candidate.verdictId}:${candidate.lessonDigest}`)
    .digest("hex");
}

/**
 * Deterministically samples a fixed share (default 1%, minimum 20) of passed
 * lessons for a given week into the educator audit queue.
 */
export function sampleWeeklyAuditQueue(
  passedLessons: readonly PassedLessonAuditCandidate[],
  config: WeeklyAuditSampleConfig,
): WeeklyAuditSampleResult {
  const sampleShare = config.sampleShare ?? DEFAULT_WEEKLY_AUDIT_SAMPLE_SHARE;
  const minWeeklySamples = config.minWeeklySamples ?? DEFAULT_WEEKLY_AUDIT_MIN_SAMPLES;
  const enqueuedAt = (config.now ? config.now() : new Date()).toISOString();

  const totalPassed = passedLessons.length;
  const shareCount = Math.ceil(totalPassed * sampleShare);
  const desiredCount = Math.max(minWeeklySamples, shareCount);
  const targetCount = Math.min(totalPassed, desiredCount);
  const belowMinimumVolume = totalPassed < minWeeklySamples;

  const ranked = [...passedLessons]
    .map((candidate) => ({ candidate, rank: deterministicSortKey(config.weekKey, candidate) }))
    .sort((a, b) => a.rank.localeCompare(b.rank));

  const selected = ranked.slice(0, targetCount);
  const entries: AuditQueueEntry[] = selected.map(({ candidate, rank }) => ({
    auditEntryId: `aud_${rank.slice(0, 16)}`,
    weekKey: config.weekKey,
    priority: "weekly_sample",
    status: "pending_educator_audit",
    verdictId: candidate.verdictId,
    lessonDigest: candidate.lessonDigest,
    generationId: candidate.generationId ?? null,
    subject: candidate.subject,
    gradeTarget: candidate.gradeTarget,
    deliveryLevel: candidate.deliveryLevel,
    reviewerModelId: candidate.reviewerModelId,
    reviewerRevision: candidate.reviewerRevision,
    enqueuedAt,
  }));

  return {
    weekKey: config.weekKey,
    totalPassed,
    sampleShare,
    minWeeklySamples,
    targetCount,
    sampledCount: entries.length,
    belowMinimumVolume,
    entries,
  };
}

/* ------------------- Escape-Rate Tracking & Auto-Tightening --------------- */

export interface EducatorAuditOutcome {
  auditEntryId: string;
  verdictId: string;
  dimension: LessonStudioNotJudgedDimension;
  /** True when the educator found a real defect that the review agent passed. */
  escapedDefect: boolean;
  educatorNotes?: string;
  auditedAt: string;
}

export interface DimensionEscapeMetrics {
  dimension: LessonStudioNotJudgedDimension;
  auditedCount: number;
  escapedCount: number;
  escapeRate: number;
  thresholdExceeded: boolean;
  requiredReviewerPasses: number;
}

export interface TighteningEvent {
  dimension: LessonStudioNotJudgedDimension;
  previousPasses: number;
  requiredReviewerPasses: number;
  escapeRate: number;
  threshold: number;
  auditedCount: number;
  triggeredAt: string;
  reason: string;
}

export interface EscapeRateConfig {
  maxEscapeRate?: number;
  minAuditCountForTightening?: number;
  tightenedPasses?: number;
}

/**
 * Computes per-dimension escape rates from educator audit outcomes and derives
 * auto-tightened reviewer pass counts (e.g. `requiredReviewerPasses = 2`) for
 * any dimension whose escape rate exceeds threshold.
 */
export function evaluateEscapeRates(
  outcomes: readonly EducatorAuditOutcome[],
  config: EscapeRateConfig = {},
): {
  metrics: Record<LessonStudioNotJudgedDimension, DimensionEscapeMetrics>;
  dimensionPassOverrides: Partial<Record<LessonStudioNotJudgedDimension, number>>;
  tightenedDimensions: LessonStudioNotJudgedDimension[];
} {
  const maxEscapeRate = config.maxEscapeRate ?? DEFAULT_ESCAPE_RATE_THRESHOLD;
  const minCount = config.minAuditCountForTightening ?? DEFAULT_MIN_AUDIT_COUNT_FOR_TIGHTENING;
  const tightenedPasses = Math.max(2, config.tightenedPasses ?? 2);

  const counts = new Map<LessonStudioNotJudgedDimension, { audited: number; escaped: number }>();
  for (const dim of LESSON_STUDIO_REVIEW_NOT_JUDGED) {
    counts.set(dim, { audited: 0, escaped: 0 });
  }
  for (const outcome of outcomes) {
    const bucket = counts.get(outcome.dimension);
    if (!bucket) continue;
    bucket.audited += 1;
    if (outcome.escapedDefect) bucket.escaped += 1;
  }

  const metrics = {} as Record<LessonStudioNotJudgedDimension, DimensionEscapeMetrics>;
  const dimensionPassOverrides: Partial<Record<LessonStudioNotJudgedDimension, number>> = {};
  const tightenedDimensions: LessonStudioNotJudgedDimension[] = [];

  for (const dim of LESSON_STUDIO_REVIEW_NOT_JUDGED) {
    const { audited, escaped } = counts.get(dim)!;
    const escapeRate = audited > 0 ? escaped / audited : 0;
    const thresholdExceeded = audited >= minCount && escapeRate > maxEscapeRate;
    const requiredReviewerPasses = thresholdExceeded ? tightenedPasses : 1;
    metrics[dim] = {
      dimension: dim,
      auditedCount: audited,
      escapedCount: escaped,
      escapeRate,
      thresholdExceeded,
      requiredReviewerPasses,
    };
    if (thresholdExceeded) {
      dimensionPassOverrides[dim] = requiredReviewerPasses;
      tightenedDimensions.push(dim);
    }
  }

  return { metrics, dimensionPassOverrides, tightenedDimensions };
}

/* --------------- Report-This-Lesson & Cross-Learner Recall ---------------- */

export interface RecalledReserveRow {
  id: string;
  tenantId: string;
  learnerId: string;
  tutorSlug?: string;
  generationId?: string;
  contentHash?: string;
}

export interface ReserveRecallStore {
  recallMatching(input: {
    lessonDigest?: string;
    generationId?: string;
    verdictId?: string;
    reason: typeof REPORT_RECALL_INVALIDATION_REASON;
    invalidatedAt: Date;
  }): Promise<RecalledReserveRow[]>;
}

export interface ReportLessonInput {
  /** Drizzle DB handle for live Postgres recall (`lesson_reserve_items`). */
  db?: any;
  /** Optional testable/in-memory reserve store adapter (takes precedence if supplied). */
  reserveStore?: ReserveRecallStore;
  /** Optional audit queue instance to enqueue high-priority review & store report. */
  auditQueue?: ReviewAuditQueue;
  lessonDigest?: string;
  generationId?: string;
  verdictId?: string;
  reporterUserId: string;
  reporterRole: LessonReporterRole | string;
  reason: string;
  details?: string;
  reportedAt?: Date;
}

export interface LessonReportRecallResult {
  reportId: string;
  lessonDigest: string | null;
  generationId: string | null;
  verdictId: string | null;
  reporterUserId: string;
  reporterRole: string;
  reason: string;
  details: string | null;
  recalledReserveCount: number;
  affectedLearnerIds: string[];
  affectedReserveItemIds: string[];
  invalidatedReason: typeof REPORT_RECALL_INVALIDATION_REASON;
  auditQueueEntryId: string;
  recordedAt: string;
}

async function recallFromPostgresReserve(
  db: any,
  input: {
    lessonDigest?: string;
    generationId?: string;
    invalidatedAt: Date;
  },
): Promise<RecalledReserveRow[]> {
  if (!db || typeof db.update !== "function") return [];
  const matchPredicates = [];
  if (input.lessonDigest) matchPredicates.push(eq(lessonReserveItems.contentHash, input.lessonDigest));
  if (input.generationId) matchPredicates.push(eq(lessonReserveItems.generationId, input.generationId));
  if (matchPredicates.length === 0) return [];

  const rows: Array<{
    id: string;
    tenantId: string;
    learnerId: string;
    tutorSlug: string;
    generationId: string;
    contentHash: string;
  }> = await db
    .update(lessonReserveItems)
    .set({
      state: "invalidated",
      invalidatedReason: REPORT_RECALL_INVALIDATION_REASON,
      invalidatedAt: input.invalidatedAt,
    })
    .where(
      and(
        eq(lessonReserveItems.state, "ready"),
        matchPredicates.length === 1 ? matchPredicates[0]! : or(...matchPredicates),
      ),
    )
    .returning({
      id: lessonReserveItems.id,
      tenantId: lessonReserveItems.tenantId,
      learnerId: lessonReserveItems.learnerId,
      tutorSlug: lessonReserveItems.tutorSlug,
      generationId: lessonReserveItems.generationId,
      contentHash: lessonReserveItems.contentHash,
    });

  return rows;
}

/**
 * Records a parent/teacher "report this lesson" report, enqueues the lesson for
 * high-priority educator audit, and invalidates ALL matching `ready` rows in
 * `lesson_reserve_items` across EVERY learner holding that lesson in reserve.
 */
export async function reportLessonAndRecallFromReserve(
  input: ReportLessonInput,
): Promise<LessonReportRecallResult> {
  const lessonDigest = input.lessonDigest?.trim() || null;
  const generationId = input.generationId?.trim() || null;
  const verdictId = input.verdictId?.trim() || null;
  const reason = input.reason.trim();
  const details = input.details?.trim() || null;

  if (!lessonDigest && !generationId && !verdictId) {
    throw new Error("reportLessonAndRecallFromReserve requires at least one of lessonDigest, generationId, or verdictId.");
  }
  if (reason.length < 3) {
    throw new Error("reportLessonAndRecallFromReserve requires a non-empty reason (at least 3 characters).");
  }

  const now = input.reportedAt ?? new Date();
  const recordedAt = now.toISOString();
  const reportId = `lrp_${randomBytes(10).toString("hex")}`;

  let recalled: RecalledReserveRow[] = [];
  if (input.reserveStore) {
    recalled = await input.reserveStore.recallMatching({
      ...(lessonDigest ? { lessonDigest } : {}),
      ...(generationId ? { generationId } : {}),
      ...(verdictId ? { verdictId } : {}),
      reason: REPORT_RECALL_INVALIDATION_REASON,
      invalidatedAt: now,
    });
  } else if (input.db) {
    recalled = await recallFromPostgresReserve(input.db, {
      ...(lessonDigest ? { lessonDigest } : {}),
      ...(generationId ? { generationId } : {}),
      invalidatedAt: now,
    });
  }

  const affectedLearnerIds = [...new Set(recalled.map((r) => r.learnerId))];
  const affectedReserveItemIds = recalled.map((r) => r.id);
  const queue = input.auditQueue ?? defaultReviewAuditQueue;

  const auditEntry = queue.enqueueReportedLesson({
    reportId,
    lessonDigest,
    generationId,
    verdictId,
    reason,
    recordedAt,
  });

  const result: LessonReportRecallResult = {
    reportId,
    lessonDigest,
    generationId,
    verdictId,
    reporterUserId: input.reporterUserId,
    reporterRole: input.reporterRole,
    reason,
    details,
    recalledReserveCount: recalled.length,
    affectedLearnerIds,
    affectedReserveItemIds,
    invalidatedReason: REPORT_RECALL_INVALIDATION_REASON,
    auditQueueEntryId: auditEntry.auditEntryId,
    recordedAt,
  };

  queue.recordReport(result);
  return result;
}

/* ------------------------ Stateful Audit Queue Service -------------------- */

export class ReviewAuditQueue {
  private readonly queue: AuditQueueEntry[] = [];
  private readonly outcomes: EducatorAuditOutcome[] = [];
  private readonly reports: LessonReportRecallResult[] = [];
  private readonly tighteningHistory: TighteningEvent[] = [];
  private readonly passCounts = new Map<LessonStudioNotJudgedDimension, number>();
  private readonly config: Required<EscapeRateConfig>;

  constructor(config: EscapeRateConfig = {}) {
    this.config = {
      maxEscapeRate: config.maxEscapeRate ?? DEFAULT_ESCAPE_RATE_THRESHOLD,
      minAuditCountForTightening: config.minAuditCountForTightening ?? DEFAULT_MIN_AUDIT_COUNT_FOR_TIGHTENING,
      tightenedPasses: Math.max(2, config.tightenedPasses ?? 2),
    };
    for (const dim of LESSON_STUDIO_REVIEW_NOT_JUDGED) {
      this.passCounts.set(dim, 1);
    }
  }

  enqueueWeeklySample(
    passedLessons: readonly PassedLessonAuditCandidate[],
    sampleConfig: WeeklyAuditSampleConfig,
  ): WeeklyAuditSampleResult {
    const sampled = sampleWeeklyAuditQueue(passedLessons, sampleConfig);
    this.queue.push(...sampled.entries);
    return sampled;
  }

  enqueueReportedLesson(input: {
    reportId: string;
    lessonDigest: string | null;
    generationId: string | null;
    verdictId: string | null;
    reason: string;
    recordedAt: string;
  }): AuditQueueEntry {
    const entry: AuditQueueEntry = {
      auditEntryId: `aud_rep_${randomBytes(8).toString("hex")}`,
      weekKey: input.recordedAt.slice(0, 10),
      priority: "high_report_recall",
      status: "pending_educator_audit",
      verdictId: input.verdictId,
      lessonDigest: input.lessonDigest,
      generationId: input.generationId,
      reportId: input.reportId,
      reportReason: input.reason,
      enqueuedAt: input.recordedAt,
    };
    this.queue.unshift(entry);
    return entry;
  }

  recordReport(report: LessonReportRecallResult): void {
    this.reports.push(report);
  }

  recordEducatorAuditOutcome(outcome: EducatorAuditOutcome): {
    tighteningEvents: TighteningEvent[];
    metrics: Record<LessonStudioNotJudgedDimension, DimensionEscapeMetrics>;
  } {
    this.outcomes.push(outcome);
    const entry = this.queue.find((q) => q.auditEntryId === outcome.auditEntryId);
    if (entry) entry.status = "audited";

    const evaluated = evaluateEscapeRates(this.outcomes, this.config);
    const newEvents: TighteningEvent[] = [];

    for (const dim of LESSON_STUDIO_REVIEW_NOT_JUDGED) {
      const m = evaluated.metrics[dim];
      const prev = this.passCounts.get(dim) ?? 1;
      if (m.thresholdExceeded && m.requiredReviewerPasses > prev) {
        this.passCounts.set(dim, m.requiredReviewerPasses);
        const ev: TighteningEvent = {
          dimension: dim,
          previousPasses: prev,
          requiredReviewerPasses: m.requiredReviewerPasses,
          escapeRate: m.escapeRate,
          threshold: this.config.maxEscapeRate,
          auditedCount: m.auditedCount,
          triggeredAt: outcome.auditedAt,
          reason: `Escape rate ${(m.escapeRate * 100).toFixed(1)}% exceeded threshold ${(this.config.maxEscapeRate * 100).toFixed(1)}% over ${m.auditedCount} audits.`,
        };
        this.tighteningHistory.push(ev);
        newEvents.push(ev);
      }
    }

    return { tighteningEvents: newEvents, metrics: evaluated.metrics };
  }

  getRequiredReviewerPasses(dimension: LessonStudioNotJudgedDimension): number {
    return this.passCounts.get(dimension) ?? 1;
  }

  getDimensionPassOverrides(): Partial<Record<LessonStudioNotJudgedDimension, number>> {
    const out: Partial<Record<LessonStudioNotJudgedDimension, number>> = {};
    for (const [dim, passes] of this.passCounts.entries()) {
      if (passes > 1) out[dim] = passes;
    }
    return out;
  }

  getEscapeReport(): ReturnType<typeof evaluateEscapeRates> {
    return evaluateEscapeRates(this.outcomes, this.config);
  }

  listPendingQueue(): readonly AuditQueueEntry[] {
    return this.queue.filter((e) => e.status === "pending_educator_audit");
  }

  listTighteningHistory(): readonly TighteningEvent[] {
    return [...this.tighteningHistory];
  }

  listReports(): readonly LessonReportRecallResult[] {
    return [...this.reports];
  }

  reset(): void {
    this.queue.length = 0;
    this.outcomes.length = 0;
    this.reports.length = 0;
    this.tighteningHistory.length = 0;
    for (const dim of LESSON_STUDIO_REVIEW_NOT_JUDGED) {
      this.passCounts.set(dim, 1);
    }
  }
}

export const defaultReviewAuditQueue = new ReviewAuditQueue();
