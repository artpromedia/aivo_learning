/**
 * PreK interim observational baseline completion (BD-3 item 5; owner
 * decision H-4 — PreK is accommodated, never floored to K and never skipped).
 *
 * A PreK learner's /start NEVER opens a scored K-12 bank run — before this
 * route existed, parseGrade("PreK") returned null, the WHOLE bank was "in
 * range" and a 4-year-old drew grade 1–10 items. Instead the start completes
 * immediately as an OBSERVATIONAL session:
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
 * B07 — real PreK evidence: the result and the alignment patch now ALSO
 * carry the per-subject PreK status DERIVED from `prek_observation_evidence`
 * (adult-assisted observation, play discovery and first-lesson probes on the
 * K12-5 four-state ladder): `not_measured` when no evidence exists,
 * `emerging` or `observed_independent` when it does (pure derivation in
 * prek-observation-evidence.ts), plus `nextSteps` naming the observation
 * protocols still unobserved. The delivery placement itself stays the
 * honest interim: no θ, no placement score, no fabricated measurement.
 *
 * Serving gate (documented, NOT flipped here): the PRE_K Nova pack
 * (`math-prek-fall-2026`) is served through tutor-svc's existing per-band
 * resolver, PRE_K first then the K-2 fallback. `coverageMatrix.PRE_K` stays
 * `scaffold` because every `k12w5-prek-*` graph is `status: "draft"`
 * (early-childhood specialist review pending, K12-5 blocker B1); production
 * planning of PRE_K content therefore remains env-gated
 * (`band_not_authored` unless scaffold is allowed). Nothing here relabels
 * that gate: evidence can be recorded and read regardless.
 */
import {preparationStart,type PreparedStart} from "./prelearner-store.js";
import {assertConsentForCollection} from "./baseline-run-state.js";
import { baselineCompletedPayload, enqueueBaselineCompleted } from "./baseline-completed-event.js";
import { and, eq, sql } from "drizzle-orm";
import { adaptiveBaselineSessions, learners, enqueueAdaptiveEvent } from "@aivo/db";
import { EVENTS, type BaselineLifecyclePayload } from "@aivo/events";
import {
  persistReadinessSnapshot,
  BRAIN_READINESS_RECHECK_PATH,
  type LoadedBaselineReadiness,
} from "./baseline-readiness.js";
import {
  buildPreSymbolicObservationalAlignmentPatch,
  buildPrekObservationalAlignmentPatch,
} from "./curriculum-alignment.js";
import { normalizeGradeBand, type GradeBand } from "@aivo/scoring";
import {
  derivePrekStatuses,
  loadPrekObservations,
  prekNextSteps,
  prekStatusMap,
  type PrekNextStep,
  type PrekSubjectStatus,
} from "./prek-observation-evidence.js";
import { emitAssessmentAudit } from "../lib/audit.js";

export const PREK_OBSERVATIONAL_MODE = "prek_observational_interim_v1";
/**
 * J4: a PRE_SYMBOLIC learner at ANY grade takes the same observational route
 * (no scored multiple choice), placed at the enrolled grade, not measured.
 */
const PRE_SYMBOLIC_OBSERVATIONAL_MODE = "pre_symbolic_observational_v1";
type ObservationalMode = typeof PREK_OBSERVATIONAL_MODE | typeof PRE_SYMBOLIC_OBSERVATIONAL_MODE;

/** B07: the evidence-derived PreK picture that rides the observational result. */
export interface PrekObservationSummaryForBaseline {
  /** Subject token → derived status; `not_measured` wherever evidence is absent. */
  statuses: Record<string, PrekSubjectStatus>;
  evidenceCount: number;
  /** Subjects whose status moved off `not_measured` on evidence. */
  subjectsWithEvidence: string[];
  /** Observation protocols (skills) still unobserved — what to watch for next. */
  nextSteps: PrekNextStep[];
  unobservedCount: Record<string, number>;
  thresholds: { minSkills: number; minOccasions: number } | null;
}

export interface PrekObservationalResult {
  sessionId: string;
  done: true;
  resumed: boolean;
  itemsAnswered: 0;
  mode: ObservationalMode;
  placement: {
    gradeBand: string;
    measuredBand: string | null;
    status: "not_measured";
  };
  prekObservation: PrekObservationSummaryForBaseline;
}

/** Derive the learner's PreK picture from every evidence row they have (read-only). */
export async function loadPrekObservationSummary(
  db: any,
  learnerId: string,
): Promise<PrekObservationSummaryForBaseline> {
  const rows = await loadPrekObservations(db, learnerId);
  const derivations = derivePrekStatuses(
    rows.map((r) => ({
      skillId: r.skillId,
      subject: r.subject,
      level: r.level as any,
      observedAt: r.observedAt,
      sessionRef: r.sessionRef,
      source: r.source,
    })),
  );
  const statuses = prekStatusMap(derivations);
  const next = prekNextSteps(derivations);
  const first = Object.values(derivations)[0];
  return {
    statuses,
    evidenceCount: rows.length,
    subjectsWithEvidence: Object.entries(statuses)
      .filter(([, s]) => s !== "not_measured")
      .map(([subject]) => subject)
      .sort(),
    nextSteps: next.steps,
    unobservedCount: next.unobservedCount,
    thresholds: first?.thresholds ?? null,
  };
}

export async function completePrekObservationalBaseline(
  db: any,
  input: {
    learner: any;
    readinessCtx: LoadedBaselineReadiness;
    /** The completed preparation round this start uses; null when it uses none (preparation is optional). */
    preparation: PreparedStart | null;
    accessPreferences?: unknown;
    accessContext?: unknown;
    request?: unknown;
    log?: any;
    /** J4: `pre_symbolic` for a PRE_SYMBOLIC learner at a school grade. */
    pathway?: "prek" | "pre_symbolic";
  },
): Promise<PrekObservationalResult> {
  const { learner, readinessCtx } = input;
  const preparation = input.preparation;
  const preSymbolic = input.pathway === "pre_symbolic";
  const mode: ObservationalMode = preSymbolic ? PRE_SYMBOLIC_OBSERVATIONAL_MODE : PREK_OBSERVATIONAL_MODE;
  const enrolledBand: GradeBand = (preSymbolic ? normalizeGradeBand(learner.gradeLevel) : null) ?? "K";
  const placement: PrekObservationalResult["placement"] = preSymbolic
    ? { gradeBand: enrolledBand, measuredBand: null, status: "not_measured" }
    : { gradeBand: "K", measuredBand: "PRE_K", status: "not_measured" };

  // Idempotent replay (a start that uses no preparation round): an existing
  // finalized observational session answers again instead of appending a
  // duplicate. The PreK picture is re-derived from the evidence as it stands
  // now (observations may have been recorded since the session completed).
  if (!preparation) {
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
    if (existing && (existing.state as any)?.observational === mode) {
      return {
        sessionId: existing.id,
        done: true,
        resumed: true,
        itemsAnswered: 0,
        mode,
        placement,
        prekObservation: await loadPrekObservationSummary(db, learner.id),
      };
    }
  }

  const now = new Date();
  const { sessionId, prekObservation, resumed } = await db.transaction(
    async (tx: any): Promise<{ sessionId:string; prekObservation:PrekObservationSummaryForBaseline; resumed:boolean }> => {
      if (preparation) {
        await assertConsentForCollection(tx,learner);
        await preparationStart(tx,learner,preparation.scope,true,preparation);
        // The preparation lock serializes parallel starts. Recheck for this
        // exact cycle under that lock before appending a completed PreK run.
        const [prior]=await tx.select({id:adaptiveBaselineSessions.id}).from(adaptiveBaselineSessions).where(and(
          eq(adaptiveBaselineSessions.learnerId,learner.id),eq(adaptiveBaselineSessions.status,"completed"),
          sql`${adaptiveBaselineSessions.state}->'preparation'->>'cycleId' = ${preparation.scope.cycleId}`,
          sql`${adaptiveBaselineSessions.state}->>'observational' = ${mode}`
        )).limit(1);
        if(prior)return {sessionId:prior.id,prekObservation:await loadPrekObservationSummary(tx,learner.id),resumed:true};
      }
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
            observational: mode,
            ...(preparation ? { preparation: preparation.scope } : {}),
            bankParams: { gradeBand: learner.gradeLevel ?? (preSymbolic ? enrolledBand : "PreK"), countPerSubject: 0 },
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

      // The honest PreK interim placement — nothing measured, nothing faked —
      // plus the evidence-derived PreK status (B07), still `not_measured`
      // wherever no observation exists.
      const summary = await loadPrekObservationSummary(tx, learner.id);
      const [learnerRow] = await tx
        .select({ curriculumAlignment: learners.curriculumAlignment })
        .from(learners)
        .where(eq(learners.id, learner.id))
        .limit(1);
      const patch = preSymbolic
        ? buildPreSymbolicObservationalAlignmentPatch({
            currentAlignment: learnerRow?.curriculumAlignment ?? null,
            enrolledBand,
            now,
          })
        : buildPrekObservationalAlignmentPatch({
            currentAlignment: learnerRow?.curriculumAlignment ?? null,
            now,
            prekObservation: { statuses: summary.statuses, evidenceCount: summary.evidenceCount },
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
      // The completed (observational) baseline on the web event spine, atomic
      // with the completion: nothing was scored, so score/total are 0 — the
      // honest PreK interim, never a measured result.
      await enqueueBaselineCompleted(tx, {
        tenantId: learner.tenantId ?? null,
        payload: baselineCompletedPayload({
          learnerId: learner.id,
          sessionId: session.id,
          answers: [],
          itemFor: () => undefined,
          functioningLevel: learner.functioningLevel,
        }),
      });
      return { sessionId: session.id, prekObservation: summary, resumed:false };
    },
  );

  if(!resumed)await emitAssessmentAudit({
    db,
    request: input.request as any,
    eventType: "BASELINE_PREK_OBSERVATIONAL_COMPLETED",
    tenantId: learner.tenantId ?? null,
    learnerId: learner.id,
    resourceId: sessionId,
    resourceType: "adaptive_baseline_session",
    details: {
      mode,
      gradeLevel: learner.gradeLevel ?? null,
      prekEvidenceCount: prekObservation.evidenceCount,
      prekSubjectsWithEvidence: prekObservation.subjectsWithEvidence,
    },
  });

  return {
    sessionId,
    done: true,
    resumed,
    itemsAnswered: 0,
    mode,
    placement,
    prekObservation,
  };
}
