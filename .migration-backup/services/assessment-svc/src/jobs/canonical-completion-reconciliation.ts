/**
 * Canonical-completion outbox reconciliation (BD-1 item 5).
 *
 * The submit routes now enqueue the durable `assessment.canonical_completed`
 * outbox rows INSIDE the transaction that inserts the canonical assessment
 * row, so new submissions can never lose their announcement. This sweeper is
 * the backstop for history: any completed parent/teacher/therapist
 * assessment row with NO outbox row under its idempotency key
 * (`canonical:<table>:<id>`) — rows written before the transactional move,
 * or by a code path that failed after commit — gets its events enqueued and
 * its learner's readiness recomputed, so a lost announcement can only ever
 * delay a notification, never swallow it.
 *
 * Idempotent: enqueueAdaptiveEvent upserts on the idempotency key, and the
 * readiness recompute snapshots/announces only on a real flip. Bounded per
 * sweep and fleet-safe via the startSafeCron advisory lock in index.ts.
 */
import { and, desc, gte, inArray, isNotNull } from "drizzle-orm";
import {
  adaptiveEventOutbox,
  parentAssessments,
  teacherAssessments,
  therapistAssessments,
  learners,
} from "@aivo/db";
import { eq } from "drizzle-orm";
import {
  enqueueCanonicalCompletionEvents,
  parentAssessmentIsRequirementGrade,
  teacherAssessmentIsRequirementGrade,
  therapistAssessmentIsRequirementGrade,
  recomputeReadiness,
} from "../services/baseline-readiness.js";

const DEFAULT_LOOKBACK_DAYS = 14;
const DEFAULT_BATCH_LIMIT = 100;

export interface CanonicalReconcileStats {
  scanned: number;
  enqueued: number;
  recomputed: number;
  failed: number;
}

type SourceTable = "parent_assessments" | "teacher_assessments" | "therapist_assessments";

interface CompletionCandidate {
  table: SourceTable;
  row: any;
  respondentRole: "parent" | "caregiver" | "teacher" | "therapist";
  requirementGrade: boolean;
}

export async function reconcileCanonicalCompletionOutbox(
  db: any,
  log: any,
  opts: { lookbackDays?: number; limit?: number } = {},
): Promise<CanonicalReconcileStats> {
  const lookbackDays = opts.lookbackDays ?? DEFAULT_LOOKBACK_DAYS;
  const limit = opts.limit ?? DEFAULT_BATCH_LIMIT;
  const cutoff = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
  const stats: CanonicalReconcileStats = { scanned: 0, enqueued: 0, recomputed: 0, failed: 0 };

  const candidates: CompletionCandidate[] = [];
  const parentRows = await db
    .select()
    .from(parentAssessments)
    .where(and(isNotNull(parentAssessments.completedAt), gte(parentAssessments.completedAt, cutoff)))
    .orderBy(desc(parentAssessments.completedAt))
    .limit(limit);
  for (const row of parentRows) {
    candidates.push({
      table: "parent_assessments",
      row,
      // The attribution rule the route applies: a stated "parent"
      // relationship (and legacy unattributed rows) count as the parent
      // voice; everything else is the caregiver voice.
      respondentRole:
        row.submitterRelationship == null || row.submitterRelationship === "parent"
          ? "parent"
          : "caregiver",
      requirementGrade: parentAssessmentIsRequirementGrade(row),
    });
  }
  const teacherRows = await db
    .select()
    .from(teacherAssessments)
    .where(and(isNotNull(teacherAssessments.completedAt), gte(teacherAssessments.completedAt, cutoff)))
    .orderBy(desc(teacherAssessments.completedAt))
    .limit(limit);
  for (const row of teacherRows) {
    candidates.push({
      table: "teacher_assessments",
      row,
      respondentRole: "teacher",
      requirementGrade: teacherAssessmentIsRequirementGrade(row),
    });
  }
  const therapistRows = await db
    .select()
    .from(therapistAssessments)
    .where(
      and(isNotNull(therapistAssessments.completedAt), gte(therapistAssessments.completedAt, cutoff)),
    )
    .orderBy(desc(therapistAssessments.completedAt))
    .limit(limit);
  for (const row of therapistRows) {
    candidates.push({
      table: "therapist_assessments",
      row,
      respondentRole: "therapist",
      requirementGrade: therapistAssessmentIsRequirementGrade(row),
    });
  }

  stats.scanned = candidates.length;
  if (candidates.length === 0) return stats;

  // One query answers which keys already exist — the brain-audience key is
  // the canonical existence marker (both audiences are enqueued together).
  const keys = candidates.map((c) => `canonical:${c.table}:${c.row.id}`);
  const existing = await db
    .select({ idempotencyKey: adaptiveEventOutbox.idempotencyKey })
    .from(adaptiveEventOutbox)
    .where(inArray(adaptiveEventOutbox.idempotencyKey, keys));
  const existingKeys = new Set(existing.map((r: any) => r.idempotencyKey));

  const learnersToRecompute = new Map<string, string>(); // learnerId → tenantId
  for (const candidate of candidates) {
    const key = `canonical:${candidate.table}:${candidate.row.id}`;
    if (existingKeys.has(key)) continue;
    try {
      await enqueueCanonicalCompletionEvents(db, {
        learner: { id: candidate.row.learnerId, tenantId: candidate.row.tenantId },
        canonicalSourceType: candidate.table,
        canonicalSourceId: candidate.row.id,
        respondentUserId: candidate.row.submittedBy ?? null,
        respondentRole: candidate.respondentRole,
        instrumentVersion: candidate.row.instrumentVersion ?? null,
        requirementGrade: candidate.requirementGrade,
      });
      stats.enqueued += 1;
      learnersToRecompute.set(candidate.row.learnerId, candidate.row.tenantId);
      log?.info?.(
        { source_table: candidate.table, source_id: candidate.row.id },
        "canonical_completion_outbox_reconciled",
      );
    } catch (err: any) {
      stats.failed += 1;
      log?.warn?.(
        { source_table: candidate.table, source_id: candidate.row.id, err_message: err?.message },
        "canonical_completion_outbox_reconcile_failed",
      );
    }
  }

  // One readiness recompute per affected learner — snapshots + announces only
  // on a real canStart/canFinalize flip.
  for (const [learnerId, tenantId] of learnersToRecompute) {
    try {
      let learnerTenantId = tenantId;
      if (!learnerTenantId) {
        const [learner] = await db
          .select({ tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, learnerId))
          .limit(1);
        learnerTenantId = learner?.tenantId ?? "";
      }
      await recomputeReadiness(db, {
        learner: { id: learnerId, tenantId: learnerTenantId },
        trigger: "event_recompute",
        persist: "on_flip",
      });
      stats.recomputed += 1;
    } catch (err: any) {
      stats.failed += 1;
      log?.warn?.(
        { learner_id: learnerId, err_message: err?.message },
        "canonical_completion_readiness_recompute_failed",
      );
    }
  }

  if (stats.enqueued > 0 || stats.failed > 0) {
    log?.info?.({ ...stats, lookback_days: lookbackDays }, "canonical_completion_reconcile_sweep");
  }
  return stats;
}
