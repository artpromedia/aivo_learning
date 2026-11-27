/**
 * J4 / D2 — service-internal placement consent.
 *
 *   POST /api/recommendations/internal/placement-consent
 *
 * assessment-svc's baseline finalize enqueues this call (transactional
 * outbox) instead of treating its served placement as final. The body is the
 * outbox envelope; `payload` carries the per-subject baseline thetas, the
 * enrolled grade and the bands the finalize served. Each measured subject
 * becomes a PENDING delivery-policy/2 placement recommendation, decided under
 * the D3 approver rule and applied only on approval.
 *
 * learning-svc's placement-probe completion uses the same route with a
 * `probe` payload ({ subjectKey, band, currentBand, reason, sessionId }): the
 * probe's band becomes a pending placement recommendation too.
 *
 * Caller allowlist { assessment-svc, learning-svc }. Idempotent: a subject
 * with an open placement recommendation is not duplicated.
 */
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import type { AuthoredGradeLadder } from "@aivo/scoring";
import { requireServiceFrom } from "./require-service-token.js";
import { notifyCareTeamOfPending } from "../services/recommendation-notifier.js";
import {
  buildPlacementProbeConsentCandidate,
  buildPlacementV2ConsentCandidates,
} from "../services/progression-candidates.js";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import type { ProfileRecommendation } from "../services/types.js";
import type { PlacementParentReport } from "../services/placement-parent-report.js";
import { recommendationRouteLog } from "../lib/route-log.js";

function parentReportOf(value: unknown): PlacementParentReport | null {
  const r = record(value);
  const comfort = stringMap(r.comfort);
  if (Object.keys(comfort).length === 0) return null;
  return {
    assessmentId: typeof r.assessmentId === "string" ? r.assessmentId : null,
    submitterRelationship: typeof r.submitterRelationship === "string" ? r.submitterRelationship : null,
    comfort,
  };
}

export const PLACEMENT_CONSENT_PATH = "/api/recommendations/internal/placement-consent";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function numberMap(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, v] of Object.entries(record(value))) {
    if (typeof v === "number" && Number.isFinite(v)) out[key] = v;
  }
  return out;
}

function stringMap(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, v] of Object.entries(record(value))) {
    if (typeof v === "string") out[key] = v;
  }
  return out;
}

export interface PlacementConsentRouteDeps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  store?: Pick<DrizzleRecommendationStore, "listOpenByLearner" | "create"> | any;
  notify?: typeof notifyCareTeamOfPending;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function registerInternalPlacementConsentRoutes(app: FastifyInstance, db: any, deps: PlacementConsentRouteDeps = {}): void {
  app.post(
    PLACEMENT_CONSENT_PATH,
    { preHandler: requireServiceFrom(["assessment-svc", "learning-svc"]) },
    async (req, reply) => {
      if (!db) return reply.status(503).send({ error: "recommendation-svc: database is not provisioned" });
      const body = record(req.body);
      const payload = record(body.payload ?? body);
      const learnerId = String(payload.learnerId ?? body.learnerId ?? "");
      const tenantId = String(body.tenantId ?? payload.tenantId ?? "");
      const enrolledGrade = typeof payload.enrolledGrade === "string" ? payload.enrolledGrade : "";
      const subjectThetas = numberMap(payload.subjectThetas);
      const probe = payload.probe === undefined ? null : record(payload.probe);
      const caller = req.enterpriseContext?.serviceName ?? "";
      if (probe && caller !== "learning-svc") {
        return reply.status(403).send({ error: "service_not_authorized", detail: "placement probes come from learning-svc" });
      }
      if (!probe && caller !== "assessment-svc") {
        return reply.status(403).send({ error: "service_not_authorized", detail: "baseline placement comes from assessment-svc" });
      }
      if (!UUID_RE.test(learnerId) || !tenantId) {
        return reply.status(400).send({ error: "learnerId (uuid) and tenantId are required" });
      }
      if (probe && (typeof probe.subjectKey !== "string" || typeof probe.band !== "string")) {
        return reply.status(400).send({ error: "probe.subjectKey and probe.band are required" });
      }
      if (!probe && (!enrolledGrade || Object.keys(subjectThetas).length === 0)) {
        return reply.status(400).send({ error: "learnerId (uuid), tenantId, enrolledGrade and subjectThetas are required" });
      }

      // Scope the learner to the tenant the outbox row carries — a mismatch
      // is not found, never a cross-tenant write.
      const [learner] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
        .limit(1);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });

      const ladder = record(payload.ladder);
      const probeCandidate = probe
        ? buildPlacementProbeConsentCandidate({
            learnerId,
            tenantId: String(learner.tenantId),
            subjectKey: String(probe.subjectKey),
            band: String(probe.band),
            currentBand: typeof probe.currentBand === "string" ? probe.currentBand : null,
            reason: typeof probe.reason === "string" ? probe.reason : null,
            ...(typeof probe.sessionId === "string" ? { sessionId: probe.sessionId } : {}),
          })
        : null;
      if (probe && !probeCandidate) return reply.status(400).send({ error: "probe band or subject is not recognised" });
      const candidates = probeCandidate ? [probeCandidate] : buildPlacementV2ConsentCandidates({
        learnerId,
        tenantId: String(learner.tenantId),
        enrolledGrade,
        subjectThetas,
        currentDeliveryLevels: stringMap(payload.currentDeliveryLevels),
        currentGlobalDeliveryLevel:
          typeof payload.currentGlobalDeliveryLevel === "string" ? payload.currentGlobalDeliveryLevel : null,
        ...(Object.keys(ladder).length > 0 ? { ladder: ladder as unknown as AuthoredGradeLadder } : {}),
        isNewBaseline: true,
        ...(typeof payload.sessionId === "string" ? { baselineSessionId: payload.sessionId } : {}),
        parentReport: parentReportOf(payload.parentReport),
      });

      const store = deps.store ?? new DrizzleRecommendationStore(db);
      const created: ProfileRecommendation[] = [];
      const replayed: string[] = [];
      for (const rec of candidates) {
        rec.tenantId = String(learner.tenantId);
        const open = rec.dedupKey ? await store.listOpenByLearner(learnerId, rec.dedupKey) : [];
        if (open.length > 0) {
          replayed.push(open[0].id);
          continue;
        }
        await store.create(rec);
        created.push(rec);
      }
      if (created.length > 0) {
        await (deps.notify ?? notifyCareTeamOfPending)(db, recommendationRouteLog.logger, { learnerId, recommendations: created });
      }
      recommendationRouteLog.logger.info(
        {
          event: "recommendation.placement_consent_requested",
          source: probe ? "placement_probe" : "baseline",
          learnerId,
          created: created.length,
          replayed: replayed.length,
        },
        "placement consent recommendations created",
      );
      return reply.code(created.length > 0 ? 201 : 200).send({
        recommendationIds: created.map((r) => r.id),
        replayedIds: replayed,
      });
    },
  );
}
