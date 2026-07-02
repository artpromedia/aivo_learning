import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import {
  generateRecommendations,
  type GenerateCandidatesInput,
} from "../services/recommendation-generator.js";
import {
  buildRebaselineCandidate,
  buildUpwardDeliveryCandidates,
  dedupeAgainstPending,
} from "../services/progression-candidates.js";
import type { RecommendationStore } from "../services/recommendation-store.js";
import { notifyGuardianOfPending } from "../services/recommendation-notifier.js";
import { defaultStore } from "./recommendations.js";
import { emitAuditEvent } from "@aivo/audit-svc";

export interface CandidateRouteDeps {
  store?: RecommendationStore;
  /** Drizzle handle for guardian lookup when dispatching notifications. */
  db?: { select: (...args: never[]) => unknown };
}

export function registerCandidateRoutes(app: FastifyInstance, deps: CandidateRouteDeps = {}): void {
  // Share the recommendations route's in-memory default when nothing is
  // wired (dev/tests) so a generated candidate is retrievable by the
  // accept/amend/decline routes; production injects a Postgres store.
  const store = deps.store ?? defaultStore;

  app.post<{ Body: GenerateCandidatesInput }>(
    "/api/recommendations/candidates",
    async (request, reply) => {
      const body = request.body;
      if (!body?.learnerId || !Array.isArray(body?.signals)) {
        return reply.code(400).send({ error: "learnerId and signals[] are required" });
      }
      // Tenant scope: every recommendation request runs in the caller's
      // tenant. The enterprise auth hook places tenantId on request.auth;
      // service-to-service callers (tutor-svc, learning-svc) forward the
      // learner's tenantId via the same path. If we see neither, refuse —
      // recommendation generation must never happen without a tenant.
      const ctx = request.enterpriseContext;
      const tenantId =
        ctx?.tenant?.tenantId ?? (request as any).auth?.tenantId ?? (body as any).tenantId ?? null;
      if (!tenantId) {
        return reply.code(400).send({ error: "tenantId is required (auth context or body)" });
      }
      // Tenant ownership: a recommendation request must target a learner in
      // the caller's tenant unless the caller is platform_admin (which the
      // internal-service-token resolves to). Without this, a teacher in
      // tenant A could mint pending recommendations against any learner in
      // tenant B and notify the wrong guardian.
      const isPlatform = ctx?.actorRole === "platform_admin";
      if (deps.db && !isPlatform) {
        // learners.id is a uuid column — a malformed id can never match a
        // learner, and passing it through would make Postgres throw a type
        // error (a 500 for what is really a not-found).
        const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!UUID_RE.test(body.learnerId)) {
          return reply.code(404).send({ error: "Learner not found" });
        }
        const [row] = (await (deps.db as any)
          .select({ tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, body.learnerId))) as Array<{ tenantId: string }>;
        if (!row) {
          return reply.code(404).send({ error: "Learner not found" });
        }
        if (row.tenantId !== tenantId) {
          return reply.code(403).send({ error: "Learner does not belong to caller tenant" });
        }
      }
      // Static support candidates + dynamic progression candidates
      // (upward delivery-level change, rebaseline). Progression candidates
      // are deduped against existing PENDING recommendations so the
      // per-lesson signal stream cannot spam parents with duplicates.
      const rebaseline = buildRebaselineCandidate(body);
      const candidates = [
        ...generateRecommendations(body),
        ...buildUpwardDeliveryCandidates(body),
        ...(rebaseline ? [rebaseline] : []),
      ];
      const existing = await store.listByLearner(body.learnerId);
      const recommendations = dedupeAgainstPending(candidates, existing);
      // Persist so the accept/amend/decline routes can act on them and they
      // survive a restart / are visible across replicas.
      for (const rec of recommendations) {
        await store.create(rec);
      }
      // Audit emission for generated PENDING recommendations (durable state
      // change). Fire-and-forget — never blocks candidate generation.
      if (recommendations.length > 0) {
        void emitAuditEvent({
          tenantId,
          actorRole: ctx?.actorRole ?? "system",
          action: "profile_recommendations_generated",
          resourceType: "profile_recommendation",
          learnerId: body.learnerId,
          metadata: {
            count: recommendations.length,
            recommendationIds: recommendations.map((r) => r.id),
            types: recommendations.map((r) => r.type),
          },
        });
      }
      // Sprint 5: tell the guardian (email + in-app, 24h digest-suppressed
      // by comms-svc). Fire-and-forget — never blocks candidate generation.
      if (recommendations.length > 0 && deps.db) {
        void notifyGuardianOfPending(deps.db, request.log, {
          learnerId: body.learnerId,
          recommendations,
        });
      }
      return { recommendations, tenantId };
    },
  );
}
