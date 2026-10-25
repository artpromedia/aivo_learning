/**
 * research-svc governance subscriber (B07 / G-008).
 *
 * Owns `research_measurement_records`: measurement participant rows
 * (learner-keyed, pseudonymized for exports), their per-participant
 * observations, and the requester attribution on aggregated measurement
 * exports. Erase deletes observations before participants (FK order);
 * `measurement_exports` rows carry only aggregated, suppressed results —
 * never per-learner values — so an export REQUESTED by the subject is kept
 * for research reproducibility with its `requestedBy` anonymized in place.
 */
import type { FastifyInstance } from "fastify";
import {
  exportProjection,
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import {
  learners,
  measurementExports,
  measurementObservations,
  measurementParticipants,
} from "@aivo/db";
import { and, eq, inArray, or } from "drizzle-orm";

const EXPORT_FIELDS = {
  measurementParticipants: [
    "id",
    "protocolId",
    "stage",
    "stageTimes",
    "exit",
    "exitReason",
    "exitAt",
    "cohortLabel",
    "createdAt",
  ],
  measurementObservations: [
    "id",
    "participantId",
    "measureId",
    "window",
    "evidenceClass",
    "value",
    "missingReason",
    "observedAt",
  ],
  measurementExports: ["id", "protocolId", "protocolVersion", "exportVersion", "createdAt"],
} as const;

const ANONYMIZED_REQUESTER = "[erased-subject]";

/** learners.id aliases for the subject (`learners.id` or `learners.userId`). */
async function resolveLearnerIds(db: any, req: GovernanceSubjectRequest): Promise<string[]> {
  const uid = req.subjectId;
  if (!/^[0-9a-f-]{36}$/i.test(uid)) throw new Error("research_subject_resolution_required");
  const rows = await db
    .select({ id: learners.id })
    .from(learners)
    .where(
      and(
        or(eq(learners.id, uid), eq(learners.userId, uid)),
        req.tenantId ? eq(learners.tenantId, req.tenantId) : undefined,
      ),
    );
  return [...new Set<string>(rows.map((r: any) => r.id))];
}

export function registerGovernanceRoutes(app: FastifyInstance, db: any): void {
  registerGovernanceSubscriber(app, {
    service: "research-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) throw new Error("research_lifecycle_store_unavailable");
      const learnerIds = await resolveLearnerIds(db, req);
      const counts: Record<string, number> = {
        measurement_observations: 0,
        measurement_participants: 0,
      };
      const anonymizedCounts: Record<string, number> = {};
      if (learnerIds.length) {
        const participantRows = await db
          .select({ id: measurementParticipants.id })
          .from(measurementParticipants)
          .where(inArray(measurementParticipants.learnerId, learnerIds));
        const participantIds = participantRows.map((r: any) => r.id);
        if (participantIds.length) {
          const observations = await db
            .delete(measurementObservations)
            .where(inArray(measurementObservations.participantId, participantIds))
            .returning({ id: measurementObservations.id });
          counts.measurement_observations = observations.length;
          const participants = await db
            .delete(measurementParticipants)
            .where(inArray(measurementParticipants.id, participantIds))
            .returning({ id: measurementParticipants.id });
          counts.measurement_participants = participants.length;
        }
      }
      // Aggregated exports hold no per-learner values; scrub the requester
      // attribution in place rather than destroying reproducibility records.
      const exportsAnonymized = await db
        .update(measurementExports)
        .set({ requestedBy: ANONYMIZED_REQUESTER })
        .where(eq(measurementExports.requestedBy, req.subjectId))
        .returning({ id: measurementExports.id });
      anonymizedCounts.measurement_exports = exportsAnonymized.length;
      return { counts, anonymizedCounts };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) throw new Error("research_lifecycle_store_unavailable");
      const learnerIds = await resolveLearnerIds(db, req);
      let participants: unknown[] = [];
      let observations: unknown[] = [];
      if (learnerIds.length) {
        const participantRows = await db
          .select({ id: measurementParticipants.id })
          .from(measurementParticipants)
          .where(inArray(measurementParticipants.learnerId, learnerIds));
        const participantIds = participantRows.map((r: any) => r.id);
        participants = await db
          .select(
            exportProjection(measurementParticipants, EXPORT_FIELDS.measurementParticipants),
          )
          .from(measurementParticipants)
          .where(inArray(measurementParticipants.learnerId, learnerIds));
        observations = participantIds.length
          ? await db
              .select(
                exportProjection(measurementObservations, EXPORT_FIELDS.measurementObservations),
              )
              .from(measurementObservations)
              .where(inArray(measurementObservations.participantId, participantIds))
          : [];
      }
      const requestedExports = await db
        .select(exportProjection(measurementExports, EXPORT_FIELDS.measurementExports))
        .from(measurementExports)
        .where(eq(measurementExports.requestedBy, req.subjectId));
      return {
        counts: {
          measurement_participants: participants.length,
          measurement_observations: observations.length,
          measurement_exports: requestedExports.length,
        },
        bundle: {
          measurement_participants: participants,
          measurement_observations: observations,
          measurement_exports: requestedExports,
        },
      };
    },
  });
}
