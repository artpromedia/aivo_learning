/**
 * F2 — service-internal rebaseline requests (abc-design §F2).
 *
 *   POST /api/recommendations/internal/rebaseline-requests
 *     { transitionId, learnerId, fromFramework, toFramework }
 *
 * family-svc commits a `family_to_school_link` continuity transition whose
 * framework changes and calls this route as its external effect: it creates
 * a PENDING `rebaseline_request` recommendation for the guardian with
 * proposedValue { reason: "framework_change", fromFramework, toFramework,
 * transitionId } — a guardian decision, never auto-applied, delivered
 * through the normal care-team notifier.
 *
 * Verified the same way `internal-evidence-corrections` is: the verified
 * service identity, allowlist { family-svc }. Idempotent per transitionId —
 * a replay returns the existing PENDING row (dedupKey carries the
 * transitionId), never a duplicate recommendation.
 */
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { requireServiceFrom } from "./require-service-token.js";
import { notifyCareTeamOfPending } from "../services/recommendation-notifier.js";
import { dedupKeyFor, defaultRequiredRecipients, type ProfileRecommendation } from "../services/types.js";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { recommendationRouteLog } from "../lib/route-log.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerInternalRebaselineRoutes(app: FastifyInstance, db: any): void {
  app.post(
    "/api/recommendations/internal/rebaseline-requests",
    { preHandler: requireServiceFrom(["family-svc"]) },
    async (req, reply) => {
      if (!db) return reply.status(503).send({ error: "recommendation-svc: database is not provisioned" });
      const body = (req.body ?? {}) as Record<string, unknown>;
      const transitionId = String(body.transitionId ?? "");
      const learnerId = String(body.learnerId ?? "");
      if (!transitionId || !UUID_RE.test(learnerId)) {
        return reply.status(400).send({ error: "transitionId and learnerId (uuid) are required" });
      }
      const fromFramework = typeof body.fromFramework === "string" ? body.fromFramework : null;
      const toFramework = typeof body.toFramework === "string" ? body.toFramework : null;

      const dedupKey = dedupKeyFor("rebaseline_request", `framework_change:${transitionId}`);
      const store = new DrizzleRecommendationStore(db);

      // Idempotent per transitionId — an open candidate under this key is
      // the prior effect, returned verbatim.
      const existing = await store.listOpenByLearner(learnerId, dedupKey);
      if (existing.length > 0) {
        return reply.send({ recommendationId: existing[0].id, replayed: true });
      }

      // Scope the caller-supplied learnerId to the tenant the verified
      // service caller declared — a mismatched tenant is not found, never a
      // cross-tenant write.
      const callerTenantId = String((req.headers as Record<string, unknown>)["x-tenant-id"] ?? "");
      const [learner] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(and(eq(learners.id, learnerId), eq(learners.tenantId, callerTenantId)))
        .limit(1);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });

      const now = new Date().toISOString();
      const rec: ProfileRecommendation = {
        id: randomUUID(),
        learnerId,
        tenantId: learner.tenantId,
        type: "rebaseline_request",
        title: "Re-baseline — curriculum framework changed",
        parentSummary:
          "Your learner's school link moved them to a different curriculum framework, so the " +
          "existing placement may no longer fit. A short re-baseline (seeded from current " +
          "estimates) will recalibrate their lessons.",
        currentValue: "baseline_placement",
        proposedValue: { reason: "framework_change", fromFramework, toFramework, transitionId },
        confidence: 0.7,
        evidenceSufficiency: "adequate",
        severity: "notice",
        evidence: [{
          source: "baseline",
          metric: "framework_change",
          value: 1,
          summary: `School link moved the curriculum framework${fromFramework ? ` from ${fromFramework}` : ""}${toFramework ? ` to ${toFramework}` : ""}.`,
          occurredAt: now,
          metadata: { transitionId },
        }],
        safety: {
          requiresParentApproval: true,
          affectsIEP: false,
          affectsInstructionalAccess: false,
          reversible: true,
        },
        status: "PENDING",
        dedupKey,
        requiredRecipients: defaultRequiredRecipients("rebaseline_request"),
        policyVersion: "f2-framework-change-v1",
        createdAt: now,
        updatedAt: now,
      };
      await store.create(rec);
      await notifyCareTeamOfPending(db, recommendationRouteLog.logger, { learnerId, recommendations: [rec] });
      recommendationRouteLog.logger.info({ event: "recommendation.rebaseline_requested", learnerId, transitionId }, "framework-change rebaseline request created");
      return reply.code(201).send({ recommendationId: rec.id, replayed: false });
    },
  );
}
