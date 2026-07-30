/**
 * Recommendation reads + decisions (ADR 0011 §5).
 *
 * Security contract:
 *   - The actor (id, role, tenant) comes from the VERIFIED request context
 *     only. `actorRole` in a request body is ignored and rejected — the
 *     decision routes 400 when a body still carries it so stale clients
 *     fail loudly instead of silently losing their forged privilege.
 *   - Every learner-scoped read resolves ACTIVE relationships through the
 *     canonical learner-access resolver. Same-tenant membership alone is
 *     never sufficient; `GET /:id` is scoped exactly like the list route.
 *   - Decisions additionally require the approval policy (parent always;
 *     teacher/caregiver only by district delegation and only with a real
 *     matching relationship) and authority is re-checked immediately before
 *     the effect is applied.
 *   - Application is transactional: APPROVED/AMENDED → APPLYING → the
 *     durable saga → APPLIED (with a receipt) or FAILED. No fake success.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { TenantRole } from "@aivo/enterprise-core";
import {
  resolveLearnerAccess,
  type LearnerAccessDecision,
  type LearnerAccessInput,
  type LearnerRelationship,
} from "@aivo/db";
import { emitAuditEvent } from "@aivo/audit-svc";
import {
  applyRecommendation,
  type BrainProfile,
} from "../services/recommendation-effect-handlers.js";
import {
  RecommendationPolicyError,
  requireApprovalPermission,
} from "../services/recommendation-policy.js";
import { loadApprovalPolicy } from "../services/approval-policy.js";
import { isLegalTransition, type ProfileRecommendation } from "../services/types.js";
import {
  InMemoryRecommendationStore,
  ProfileStore,
  type RecommendationStore,
} from "../services/recommendation-store.js";
import {
  persistAppliedRecommendation,
  type DbLike,
} from "../services/apply-persistence.js";
import { notifyDecisionOutcome } from "../services/recommendation-notifier.js";

// Module-level defaults used when no store is injected (dev/tests).
export const defaultStore = new InMemoryRecommendationStore();
const defaultProfiles = new ProfileStore();

export function seedRecommendationForTest(recommendation: ProfileRecommendation): void {
  defaultStore.seed(recommendation);
}

export function getProfileForTest(learnerId: string): BrainProfile {
  return defaultProfiles.ensure(learnerId);
}

export function clearRecommendationStoreForTest(): void {
  defaultStore.clear();
  defaultProfiles.clear();
}

interface DecisionBody {
  amendedValue?: unknown;
  reason?: string;
}

export interface RecommendationRouteDeps {
  store?: RecommendationStore;
  profiles?: ProfileStore;
  /** Drizzle handle for relationship resolution + durable effect writes.
   *  Absent only in dev/in-memory mode. */
  db?: DbLike;
  /**
   * Canonical learner-access resolver (defaults to @aivo/db's
   * resolveLearnerAccess over `db`). Injectable for route tests.
   */
  resolveAccess?: (input: LearnerAccessInput) => Promise<LearnerAccessDecision>;
}

/** Roles that may DECIDE a recommendation (subject to policy + relationship). */
const DECISION_ROLES: ReadonlySet<TenantRole> = new Set(["parent", "teacher", "caregiver"]);

/** The relationship each deciding role must actually hold with the learner. */
const REQUIRED_RELATIONSHIP: Record<string, LearnerRelationship> = {
  parent: "guardian",
  teacher: "teacher",
  caregiver: "caregiver",
};

/**
 * Field-level projection by relationship (Phase 2): therapist summaries only
 * for therapists and guardians; teacher summaries never for caregivers.
 */
export function projectForRelationship(
  rec: ProfileRecommendation,
  relationship: LearnerRelationship,
): ProfileRecommendation {
  const full = ["guardian", "self", "platform_support"].includes(relationship);
  if (full) return rec;
  const base = { ...rec };
  if (relationship !== "therapist") base.therapistSummary = null;
  if (relationship === "caregiver") base.teacherSummary = null;
  return base;
}

export function registerRecommendationRoutes(
  app: FastifyInstance,
  deps: RecommendationRouteDeps = {},
): void {
  const store = deps.store ?? defaultStore;
  const profiles = deps.profiles ?? defaultProfiles;
  const db = deps.db ?? null;
  const resolveAccess =
    deps.resolveAccess ??
    (db ? (input: LearnerAccessInput) => resolveLearnerAccess(db as never, input) : null);

  /**
   * Resolve the caller's active relationship with a learner, replying 403/
   * 404 when access is denied. Returns null after replying. In dev/in-memory
   * mode (no db), only guardians-by-claim are allowed through — tests
   * register routes with a store and set x-actor headers.
   */
  async function requireLearnerScope(
    request: FastifyRequest,
    reply: FastifyReply,
    learnerId: string,
  ): Promise<{ relationship: LearnerRelationship; relationships: LearnerRelationship[] } | null> {
    const ctx = request.enterpriseContext;
    if (!ctx?.actorId || !ctx.actorRole) {
      void reply.code(401).send({ error: "Authentication required" });
      return null;
    }
    if (ctx.actorRole === "service") {
      // Internal services read on behalf of verified upstream contexts
      // (e.g. family-svc bridge); they carry the learner scope themselves.
      return { relationship: "service", relationships: ["service"] };
    }
    if (!resolveAccess) {
      // Dev/in-memory mode: honor the claimed role but nothing else.
      return {
        relationship: (REQUIRED_RELATIONSHIP[ctx.actorRole] ?? "guardian") as LearnerRelationship,
        relationships: [
          (REQUIRED_RELATIONSHIP[ctx.actorRole] ?? "guardian") as LearnerRelationship,
        ],
      };
    }
    const decision = await resolveAccess({
      actorId: ctx.actorId,
      actorRole: ctx.actorRole,
      actorTenantId: ctx.tenant?.tenantId,
      learnerId,
      supportReason:
        typeof request.headers["x-support-reason"] === "string"
          ? (request.headers["x-support-reason"] as string)
          : undefined,
    });
    if (!decision.allow) {
      if (decision.reason === "learner_not_found") {
        void reply.code(404).send({ error: "Learner not found" });
      } else {
        void reply.code(403).send({ error: "Forbidden", reason: decision.reason });
      }
      void emitAuditEvent({
        tenantId: ctx.tenant?.tenantId,
        actorRole: ctx.actorRole,
        action: "recommendation_access_denied",
        resourceType: "learner",
        resourceId: learnerId,
        learnerId,
        metadata: { reason: decision.reason },
      });
      return null;
    }
    if (decision.reason === "granted_support_access") {
      void emitAuditEvent({
        tenantId: ctx.tenant?.tenantId,
        actorRole: ctx.actorRole,
        action: "recommendation_support_access",
        resourceType: "learner",
        resourceId: learnerId,
        learnerId,
        metadata: { supportReason: request.headers["x-support-reason"] },
      });
    }
    return {
      relationship: decision.relationship ?? "guardian",
      relationships: decision.relationships,
    };
  }

  /** Reject bodies that still carry a client-supplied actorRole. */
  function rejectBodyActorRole(request: FastifyRequest, reply: FastifyReply): boolean {
    const body = request.body as Record<string, unknown> | undefined;
    if (body && Object.prototype.hasOwnProperty.call(body, "actorRole")) {
      void reply.code(400).send({
        error: "actorRole is not accepted in request bodies",
        detail: "The decision actor is derived from the verified request context.",
      });
      return true;
    }
    return false;
  }

  app.get<{ Params: { id: string } }>("/api/recommendations/:id", async (request, reply) => {
    const recommendation = await store.get(request.params.id);
    if (!recommendation) return reply.code(404).send({ error: "Not found" });
    const scope = await requireLearnerScope(request, reply, recommendation.learnerId);
    if (!scope) return;
    return projectForRelationship(recommendation, scope.relationship);
  });

  app.get<{ Params: { learnerId: string }; Querystring: { status?: string } }>(
    "/api/recommendations/learner/:learnerId",
    async (request, reply) => {
      const scope = await requireLearnerScope(request, reply, request.params.learnerId);
      if (!scope) return;
      const all = await store.listByLearner(request.params.learnerId);
      const status = request.query?.status;
      const filtered = status ? all.filter((r) => r.status === status) : all;
      filtered.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return {
        recommendations: filtered.map((r) => projectForRelationship(r, scope.relationship)),
      };
    },
  );

  // BD-01 (Main Brain design handoff): findings read model. Relationship-
  // scoped like every learner read; each finding carries ONE audience-
  // appropriate explanation string (parent/teacher/therapist projection —
  // never the whole audience map to a narrower role), the full trend used,
  // period, confidence, and model/policy versions. Never invents rows: an
  // empty list is the honest "no findings sections" state, not "no
  // concerns".
  app.get<{ Params: { learnerId: string }; Querystring: { status?: string; limit?: string } }>(
    "/api/findings/learner/:learnerId",
    async (request, reply) => {
      const scope = await requireLearnerScope(request, reply, request.params.learnerId);
      if (!scope) return;
      // Monitoring discriminator (ATM-08): the UI must be able to tell
      // "monitoring is not running" from "monitoring ran and found nothing".
      // Derived from what actually executes: no DB → the reconciliation
      // sweep never registered → off; DB → the deterministic monitor runs;
      // the agent flag upgrades the label to model-assisted.
      if (!db) return { findings: [], monitoring: "off" };
      const { monitorAgentMode } = await import("../services/monitor-agent.js");
      const monitoring = monitorAgentMode() !== "off" ? "model" : "deterministic";
      const { mainBrainFindings } = await import("@aivo/db");
      const { and, desc, eq } = await import("drizzle-orm");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dbAny = db as any;
      const status = request.query?.status ?? "open";
      const max = Math.min(100, Math.max(1, Number(request.query?.limit ?? 25) || 25));
      const rows = await dbAny
        .select()
        .from(mainBrainFindings)
        .where(
          and(
            eq(mainBrainFindings.learnerId, request.params.learnerId),
            ...(status === "all" ? [] : [eq(mainBrainFindings.status, status)]),
          ),
        )
        .orderBy(desc(mainBrainFindings.createdAt))
        .limit(max);
      const audienceKey =
        scope.relationship === "teacher" ||
        scope.relationship === "school_admin" ||
        scope.relationship === "sped_lead"
          ? "teacher"
          : scope.relationship === "therapist"
            ? "therapist"
            : scope.relationship === "self"
              ? "learner"
              : "parent"; // guardians, caregivers, platform support
      const fullTrend = scope.relationship !== "caregiver" && scope.relationship !== "self";
      return {
        findings: rows.map((f: Record<string, unknown>) => {
          const explanation = (f.explanation ?? {}) as Record<string, string>;
          return {
            id: f.id,
            findingType: f.findingType,
            status: f.status,
            subjectKey: f.subjectKey,
            skillId: f.skillId,
            severity: f.severity,
            confidence: f.confidence,
            evidenceSufficiency: f.evidenceSufficiency,
            explanation:
              explanation[audienceKey] ?? explanation.parent ?? "",
            ...(fullTrend ? { trend: f.trend } : {}),
            windowStart: f.windowStart,
            windowEnd: f.windowEnd,
            iepRelevant: f.iepRelevant,
            modelVersion: f.modelVersion,
            policyVersion: f.policyVersion,
            createdAt: f.createdAt,
            resolvedAt: f.resolvedAt,
            resolvedReason: f.resolvedReason,
          };
        }),
        monitoring,
      };
    },
  );

  /**
   * Shared decision guard: verified role must be a decision role, must hold
   * the matching ACTIVE relationship, and must pass the tenant approval
   * policy for the recommendation type. Returns the verified actor or null
   * after replying.
   */
  async function authorizeDecision(
    request: FastifyRequest,
    reply: FastifyReply,
    recommendation: ProfileRecommendation,
  ): Promise<{ actorId: string; actorRole: TenantRole } | null> {
    const ctx = request.enterpriseContext;
    const role = ctx?.actorRole;
    const actorId = ctx?.actorId;
    if (!role || !actorId) {
      void reply.code(401).send({ error: "Authentication required" });
      return null;
    }
    if (!DECISION_ROLES.has(role)) {
      void reply.code(403).send({ error: "approval_role_not_allowed" });
      return null;
    }
    const scope = await requireLearnerScope(request, reply, recommendation.learnerId);
    if (!scope) return null;
    const required = REQUIRED_RELATIONSHIP[role];
    if (!scope.relationships.includes(required)) {
      void reply.code(403).send({
        error: "approval_relationship_missing",
        detail: `Role ${role} requires an active ${required} relationship with this learner`,
      });
      return null;
    }
    try {
      requireApprovalPermission(
        role,
        recommendation,
        await loadApprovalPolicy(db, recommendation.learnerId),
      );
    } catch (error) {
      if (error instanceof RecommendationPolicyError) {
        void reply.code(403).send({ error: error.code });
        return null;
      }
      throw error;
    }
    return { actorId, actorRole: role };
  }

  /** APPROVED/AMENDED → APPLYING → saga → APPLIED | FAILED. */
  async function applyDecision(
    request: FastifyRequest,
    recommendation: ProfileRecommendation,
    actor: { actorId: string; actorRole: TenantRole },
  ): Promise<void> {
    const now = new Date().toISOString();
    recommendation.decidedBy = actor.actorId;
    recommendation.decidedRole = actor.actorRole;
    recommendation.decidedAt = now;
    recommendation.updatedAt = now;

    if (!db) {
      // Dev/in-memory mode: mutate the scratch profile so tests observe the
      // effect shape; production always has a db (server.ts enforces it).
      const profile = profiles.ensure(recommendation.learnerId);
      const result = applyRecommendation(recommendation, profile);
      if (result.status === "APPLIED") {
        recommendation.status = "APPLIED";
        recommendation.appliedAt = result.appliedAt;
        recommendation.appliedReceipt = {
          rowsTouched: [],
          outboxEventIds: [],
          appliedBy: actor.actorId,
          appliedRole: actor.actorRole,
          details: { inMemory: true },
        };
        if (result.snapshot) await store.recordSnapshot(result.snapshot, recommendation.id);
      } else {
        recommendation.status = "FAILED";
        recommendation.declineReason = result.reason;
      }
      return;
    }

    recommendation.status = "APPLYING";
    await store.update(recommendation.id, {
      status: "APPLYING",
      amendedValue: recommendation.amendedValue,
      decidedBy: recommendation.decidedBy,
      decidedRole: recommendation.decidedRole,
      decidedAt: recommendation.decidedAt,
    });
    const outcome = await persistAppliedRecommendation(db, request.log, recommendation, {
      actorId: actor.actorId,
      actorRole: actor.actorRole,
      correlationId: request.enterpriseContext?.correlationId,
    });
    if (outcome.ok) {
      recommendation.status = "APPLIED";
      recommendation.appliedAt = new Date().toISOString();
      recommendation.appliedReceipt = outcome.receipt;
    } else {
      recommendation.status = "FAILED";
      recommendation.declineReason = outcome.reason;
    }
  }

  async function finalizeDecision(
    request: FastifyRequest,
    recommendation: ProfileRecommendation,
    actor: { actorId: string; actorRole: TenantRole },
    action: "approved" | "amended" | "declined",
  ): Promise<void> {
    await store.update(recommendation.id, {
      status: recommendation.status,
      amendedValue: recommendation.amendedValue,
      appliedAt: recommendation.appliedAt,
      appliedReceipt: recommendation.appliedReceipt,
      declineReason: recommendation.declineReason,
      decidedBy: recommendation.decidedBy,
      decidedRole: recommendation.decidedRole,
      decidedAt: recommendation.decidedAt,
      updatedAt: recommendation.updatedAt,
    });
    // Verified-actor audit (never body-derived).
    void emitAuditEvent({
      tenantId: recommendation.tenantId,
      actorRole: actor.actorRole,
      action: `profile_recommendation_${action}`,
      resourceType: "profile_recommendation",
      resourceId: recommendation.id,
      learnerId: recommendation.learnerId,
      reason: recommendation.declineReason,
      metadata: {
        recommendationType: recommendation.type,
        outcome: recommendation.status,
        decidedBy: actor.actorId,
      },
    });
    if (db) {
      await notifyDecisionOutcome(db, request.log, recommendation, action);
    }
  }

  app.post<{ Params: { id: string }; Body: DecisionBody }>(
    "/api/recommendations/:id/accept",
    async (request, reply) => {
      if (rejectBodyActorRole(request, reply)) return;
      const recommendation = await store.get(request.params.id);
      if (!recommendation) return reply.code(404).send({ error: "Not found" });
      if (!isLegalTransition(recommendation.status, "APPROVED")) {
        return reply
          .code(409)
          .send({ error: "illegal_transition", from: recommendation.status, to: "APPROVED" });
      }
      const actor = await authorizeDecision(request, reply, recommendation);
      if (!actor) return;
      recommendation.status = "APPROVED";
      await applyDecision(request, recommendation, actor);
      await finalizeDecision(request, recommendation, actor, "approved");
      return { recommendation, result: { status: recommendation.status } };
    },
  );

  app.post<{ Params: { id: string }; Body: DecisionBody }>(
    "/api/recommendations/:id/amend",
    async (request, reply) => {
      if (rejectBodyActorRole(request, reply)) return;
      const recommendation = await store.get(request.params.id);
      if (!recommendation) return reply.code(404).send({ error: "Not found" });
      if (request.body?.amendedValue === undefined) {
        return reply.code(400).send({ error: "amendedValue is required" });
      }
      if (!isLegalTransition(recommendation.status, "AMENDED")) {
        return reply
          .code(409)
          .send({ error: "illegal_transition", from: recommendation.status, to: "AMENDED" });
      }
      const actor = await authorizeDecision(request, reply, recommendation);
      if (!actor) return;
      recommendation.status = "AMENDED";
      recommendation.amendedValue = request.body.amendedValue;
      await applyDecision(request, recommendation, actor);
      await finalizeDecision(request, recommendation, actor, "amended");
      return { recommendation, result: { status: recommendation.status } };
    },
  );

  app.post<{ Params: { id: string }; Body: DecisionBody }>(
    "/api/recommendations/:id/decline",
    async (request, reply) => {
      if (rejectBodyActorRole(request, reply)) return;
      const recommendation = await store.get(request.params.id);
      if (!recommendation) return reply.code(404).send({ error: "Not found" });
      if (!isLegalTransition(recommendation.status, "DECLINED")) {
        return reply
          .code(409)
          .send({ error: "illegal_transition", from: recommendation.status, to: "DECLINED" });
      }
      const actor = await authorizeDecision(request, reply, recommendation);
      if (!actor) return;
      const now = new Date().toISOString();
      recommendation.status = "DECLINED";
      recommendation.declineReason = request.body?.reason;
      recommendation.decidedBy = actor.actorId;
      recommendation.decidedRole = actor.actorRole;
      recommendation.decidedAt = now;
      recommendation.updatedAt = now;
      await finalizeDecision(request, recommendation, actor, "declined");
      return { recommendation };
    },
  );
}
