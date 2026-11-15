/**
 * F1 — owner-side supersede of stale findings / recommendations /
 * notification tasks after a learning-error correction
 * (docs/product-success/feature-contracts.md#f1).
 *
 *   POST /api/recommendations/internal/evidence-corrections
 *     { incidentId, incidentKey, learnerId, tenantId, eventIds[], skillIds[],
 *       reviewRequiredSkillIds[], correctedAt }
 *
 * learning-svc announces the correction through its transactional outbox;
 * THIS service — the owner of findings, recommendations and notification
 * tasks — decides what becomes stale:
 *   * an OPEN finding that cites any retracted/corrected evidence id is
 *     `superseded` with `resolved_reason = evidence_corrected`;
 *   * an open (undecided / not yet applied) recommendation derived from such
 *     a finding is `WITHDRAWN` (its decision history and any applied
 *     receipt stay intact — an APPLIED recommendation is never unwound here;
 *     reversing an applied effect goes through the existing approval
 *     workflow, which this route does not pretend to be);
 *   * pending / delivered notification tasks for those findings are
 *     `suppressed` so adults are not nudged about stale evidence.
 *
 * Idempotent: a redelivery finds nothing open and answers the same counts.
 * Service identity only (learning-svc). Accommodations, approvals and
 * applied effects are untouched by construction.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, inArray, sql } from "drizzle-orm";
import { mainBrainFindings, notificationTasks, profileRecommendationsV2 } from "@aivo/db";
import { requireServiceFrom } from "./require-service-token.js";
import { recommendationRouteLog } from "../lib/route-log.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPEN_RECOMMENDATION_STATUSES = ["CORROBORATING", "READY_FOR_REVIEW", "PENDING", "CHANGES_REQUESTED", "DEFERRED"] as const;

export interface EvidenceCorrectionResult {
  incidentId: string;
  learnerId: string;
  findingsSuperseded: number;
  recommendationsWithdrawn: number;
  notificationTasksSuppressed: number;
  replayed: boolean;
}

export async function applyEvidenceCorrection(
  db: any,
  input: { incidentId: string; incidentKey: string; learnerId: string; tenantId: string | null; eventIds: string[] },
): Promise<EvidenceCorrectionResult> {
  return db.transaction(async (tx: any) => {
    const findings: Array<{ id: string }> = input.eventIds.length
      ? await tx
          .select({ id: mainBrainFindings.id })
          .from(mainBrainFindings)
          .where(
            and(
              eq(mainBrainFindings.learnerId, input.learnerId),
              ...(input.tenantId ? [eq(mainBrainFindings.tenantId, input.tenantId)] : []),
              eq(mainBrainFindings.status, "open"),
              sql`${mainBrainFindings.evidenceIds} ?| ${sql.raw(`ARRAY[${input.eventIds.map((v) => `'${v.replace(/'/g, "''")}'`).join(",")}]::text[]`)}`,
            ),
          )
      : [];
    const findingIds = findings.map((f) => f.id);
    let recommendationsWithdrawn = 0;
    let notificationTasksSuppressed = 0;
    if (findingIds.length > 0) {
      await tx
        .update(mainBrainFindings)
        .set({ status: "superseded", resolvedAt: new Date(), resolvedReason: `evidence_corrected:${input.incidentKey}`, updatedAt: new Date() })
        .where(inArray(mainBrainFindings.id, findingIds));
      const recs = await tx
        .update(profileRecommendationsV2)
        .set({ status: "WITHDRAWN", declineReason: `evidence_corrected:${input.incidentKey}`, updatedAt: new Date() })
        .where(
          and(
            inArray(profileRecommendationsV2.findingId, findingIds),
            inArray(profileRecommendationsV2.status, [...OPEN_RECOMMENDATION_STATUSES]),
          ),
        )
        .returning({ id: profileRecommendationsV2.id });
      recommendationsWithdrawn = recs.length;
      const tasks = await tx
        .update(notificationTasks)
        .set({ status: "suppressed", lastError: `evidence_corrected:${input.incidentKey}`, updatedAt: new Date() })
        .where(and(inArray(notificationTasks.findingId, findingIds), inArray(notificationTasks.status, ["pending", "delivered", "read"])))
        .returning({ id: notificationTasks.id });
      notificationTasksSuppressed = tasks.length;
    }
    return {
      incidentId: input.incidentId,
      learnerId: input.learnerId,
      findingsSuperseded: findingIds.length,
      recommendationsWithdrawn,
      notificationTasksSuppressed,
      replayed: findingIds.length === 0,
    };
  });
}

export function registerInternalEvidenceCorrectionRoutes(app: FastifyInstance, db: any): void {
  app.post(
    "/api/recommendations/internal/evidence-corrections",
    { preHandler: requireServiceFrom(["learning-svc"]) },
    async (req, reply) => {
      if (!db) return reply.status(503).send({ error: "recommendation-svc: database is not provisioned" });
      const body = (req.body ?? {}) as Record<string, unknown>;
      const incidentId = String(body.incidentId ?? "");
      const incidentKey = String(body.incidentKey ?? "");
      const learnerId = String(body.learnerId ?? "");
      const tenantId = typeof body.tenantId === "string" && body.tenantId ? body.tenantId : null;
      const eventIds = Array.isArray(body.eventIds) ? body.eventIds.filter((v): v is string => typeof v === "string" && v.length > 0) : [];
      if (!UUID_RE.test(incidentId) || !incidentKey || !UUID_RE.test(learnerId)) {
        return reply.status(400).send({ error: "incidentId (uuid), incidentKey and learnerId (uuid) are required" });
      }
      if (eventIds.length > 5000) return reply.status(400).send({ error: "eventIds[] exceeds 5000" });
      const result = await applyEvidenceCorrection(db, { incidentId, incidentKey, learnerId, tenantId, eventIds });
      recommendationRouteLog.logger.info({ event: "recommendation.evidence_corrected", ...result }, "stale findings superseded after evidence correction");
      return reply.send(result);
    },
  );
}
