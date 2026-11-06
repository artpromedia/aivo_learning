/**
 * PreK interim observational baseline completion (BD-3 item 5; owner
 * decision H-4 — PreK is accommodated, never floored to K and never skipped).
 *
 * Until the full play-based PreK discovery (BD-5) ships, a PreK learner's
 * /start NEVER opens a scored K-12 bank run — before this route existed,
 * parseGrade("PreK") returned null, the WHOLE bank was "in range" and a
 * 4-year-old drew grade 1–10 items. Instead the start completes immediately
 * as an OBSERVATIONAL session:
 *
 *   - one adaptive_baseline_sessions row, completed + finalized atomically,
 *     with zero scored items and the observational marker in its state;
 *   - the learner's curriculum alignment set to the honest PreK interim
 *     placement (delivery at K — the explicit PRE_K→K projection — with
 *     every subject `not_measured`, so the lesson shell's placement probe
 *     finds the real level in the first lessons);
 *   - the readiness snapshot + baseline.started/finalized outbox events, so
 *     projections and notifications move exactly like a measured run's.
 *
 * The child can start lessons straight away instead of being blocked or
 * mis-measured. No θ, no placement score, no fabricated measurement
 * anywhere.
 */
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { adaptiveBaselineSessions, learners, enqueueAdaptiveEvent } from "@aivo/db";
import { EVENTS, type BaselineLifecyclePayload } from "@aivo/events";
import {
  persistReadinessSnapshot,
  BRAIN_READINESS_RECHECK_PATH,
  type LoadedBaselineReadiness,
} from "./baseline-readiness.js";
import { buildPrekObservationalAlignmentPatch } from "./curriculum-alignment.js";
import { emitAssessmentAudit } from "../lib/audit.js";

export const PREK_OBSERVATIONAL_MODE = "prek_observational_interim_v1";

export interface PrekObservationalResult {
  sessionId: string;
  done: true;
  resumed: boolean;
  itemsAnswered: 0;
  mode: typeof PREK_OBSERVATIONAL_MODE;
  placement: {
    gradeBand: "K";
    measuredBand: "PRE_K";
    status: "not_measured";
  };
}

export async function completePrekObservationalBaseline(
  db: any,
  input: {
    learner: any;
    readinessCtx: LoadedBaselineReadiness;
    accessPreferences?: unknown;
    accessContext?: unknown;
    request?: unknown;
    log?: any;
  },
): Promise<PrekObservationalResult> {
  const { learner, readinessCtx } = input;

  // Idempotent replay: an existing finalized observational session answers
  // again instead of appending a duplicate.
  const [existing] = await db
    .select({ id: adaptiveBaselineSessions.id, state: adaptiveBaselineSessions.state })
    .from(adaptiveBaselineSessions)
    .where(
      and(
        eq(adaptiveBaselineSessions.learnerId, learner.id),
        eq(adaptiveBaselineSessions.status, "completed"),
      ),
    )
    .orderBy(sql`${adaptiveBaselineSessions.startedAt} DESC`)
    .limit(1);
  if (existing && (existing.state as any)?.observational === PREK_OBSERVATIONAL_MODE) {
    return {
      sessionId: existing.id,
      done: true,
      resumed: true,
      itemsAnswered: 0,
      mode: PREK_OBSERVATIONAL_MODE,
      placement: { gradeBand: "K", measuredBand: "PRE_K", status: "not_measured" },
    };
  }

  const now = new Date();
  const sessionId: string = await db.transaction(async (tx: any) => {
    const [session] = await tx
      .insert(adaptiveBaselineSessions)
      .values({
        tenantId: learner.tenantId,
        learnerId: learner.id,
        status: "completed",
        startedAt: now,
        completedAt: now,
        finalizedAt: now,
        state: {
          observational: PREK_OBSERVATIONAL_MODE,
          bankParams: { gradeBand: learner.gradeLevel ?? "PreK", countPerSubject: 0 },
          itemsAnswered: 0,
          ...(input.accessPreferences ? { accessPreferences: input.accessPreferences } : {}),
          ...(input.accessContext ? { accessContext: input.accessContext } : {}),
        },
        requirementSetId: readinessCtx.set.id,
        requirementSetVersion: readinessCtx.set.version,
        policyHash: readinessCtx.set.policyHash,
      })
      .returning();

    const snap = await persistReadinessSnapshot(tx, {
      learner,
      readiness: readinessCtx.readiness,
      trigger: "baseline_start",
      sessionId: session.id,
    });
    await tx
      .update(adaptiveBaselineSessions)
      .set({ readinessSnapshotId: snap.id })
      .where(eq(adaptiveBaselineSessions.id, session.id));

    // The honest PreK interim placement — nothing measured, nothing faked.
    const [learnerRow] = await tx
      .select({ curriculumAlignment: learners.curriculumAlignment })
      .from(learners)
      .where(eq(learners.id, learner.id))
      .limit(1);
    const patch = buildPrekObservationalAlignmentPatch({
      currentAlignment: learnerRow?.curriculumAlignment ?? null,
      now,
    });
    await tx
      .update(learners)
      .set({ curriculumAlignment: patch.alignment })
      .where(eq(learners.id, learner.id));

    const payload: BaselineLifecyclePayload = {
      learnerId: learner.id,
      sessionId: session.id,
      requirementSetId: readinessCtx.set.id,
      requirementSetVersion: readinessCtx.set.version,
      policyHash: readinessCtx.set.policyHash,
      readinessSnapshotId: snap.id,
    };
    for (const eventType of [EVENTS.BASELINE_STARTED, EVENTS.BASELINE_FINALIZED]) {
      await enqueueAdaptiveEvent(tx, {
        tenantId: learner.tenantId,
        learnerId: learner.id,
        eventType,
        aggregateType: "adaptive_baseline_session",
        aggregateId: session.id,
        payload: payload as unknown as Record<string, unknown>,
        sourceService: "assessment-svc",
        audience: "brain-svc",
        targetPath: BRAIN_READINESS_RECHECK_PATH,
        idempotencyKey: `${eventType}:${session.id}`,
      });
    }
    return session.id;
  });

  await emitAssessmentAudit({
    db,
    request: input.request as any,
    eventType: "BASELINE_PREK_OBSERVATIONAL_COMPLETED",
    tenantId: learner.tenantId ?? null,
    learnerId: learner.id,
    resourceId: sessionId,
    resourceType: "adaptive_baseline_session",
    details: { mode: PREK_OBSERVATIONAL_MODE, gradeLevel: learner.gradeLevel ?? null },
  });

  return {
    sessionId,
    done: true,
    resumed: false,
    itemsAnswered: 0,
    mode: PREK_OBSERVATIONAL_MODE,
    placement: { gradeBand: "K", measuredBand: "PRE_K", status: "not_measured" },
  };
}
