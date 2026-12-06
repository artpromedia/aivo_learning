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
import { isPastRecommendationDeadline } from "../services/progression-timing.js";
import { explainProfileRecommendationApprovalRefusal, type TenantRole } from "@aivo/enterprise-core";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  RECOMMENDATION_ENGAGEMENT_KINDS,
  recommendationEngagements,
  recommendationFollowUps,
  resolveLearnerAccess,
  selectGoverningRevision,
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
import {
  NOT_NOW_SUPPRESSION_DAYS,
  INFORMATIONAL_RECOMMENDATION_TYPES,
  isLegalTransition,
  type ProfileRecommendation,
  type RecommendationStatus,
} from "../services/types.js";
import {
  InMemoryRecommendationStore,
  ProfileStore,
  type RecommendationStore,
} from "../services/recommendation-store.js";
import {
  persistAppliedRecommendation,
  type DbLike,
} from "../services/apply-persistence.js";
import {
  type ApproverContextInput,
  authorizeDifficultyApproval,
  type DifficultyApprovalRuleId,
  type DifficultyVariation,
  evaluateDifficultyConflict,
  extractModelSafeGenerationContext,
  isPlacementConsentRecommendation,
  type RecordedApproverFollowUp,
  resolveDifficultyApprovers,
  sanitizeApproverContext,
  type SanitizedApproverContext,
  type TenantEnrollmentInfo,
  validateDifficultyVariation,
} from "../services/difficulty-approvers.js";
import { notifyDecisionOutcome } from "../services/recommendation-notifier.js";
import { loadPlacementConsentCards, type PlacementConsentCard } from "../services/placement-consent-reminders.js";
import {
  boundedFailureReason,
  recommendationApplyFailuresTotal,
  recommendationDecisionsTotal,
  recommendationEngagementsTotal,
  recommendationStaleConflictsTotal,
} from "../lib/metrics.js";
import { recommendationRouteLog } from "../lib/route-log.js";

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
  /** WS1.6 (D3): structured variation for approve_with_variation. */
  variation?: DifficultyVariation;
  /** WS1.6 (D3): approver context (freeText for audit/approvers only; structuredOptions for generation). */
  context?: ApproverContextInput;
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
  /**
   * WS1.6 (D3): Injectable tenant enrollment resolver for `resolveDifficultyApprovers`.
   * Defaults to reading `tenants` via `db`.
   */
  loadTenantEnrollment?: (tenantId: string) => Promise<TenantEnrollmentInfo | null>;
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
 * Field-level projection by relationship (Phase 2 + migration 0232):
 *   - guardians/platform support: every audience summary (they govern);
 *   - therapist: therapistSummary + full meta (evidence, receipts) within
 *     their discipline-scoped read;
 *   - teacher: teacherSummary, never the therapist narrative;
 *   - caregiver: caregiverSummary + the shared basics (title/status/type/
 *     values/confidence/window); teacher/therapist narratives, raw
 *     evidence, receipts and the deciding user id stay parent/professional
 *     side;
 *   - learnerSummary travels ONLY on a learner ("self") projection — and
 *     the recommendation reads refuse learner-scoped callers outright, so
 *     no served payload carries it today.
 */
export function projectForRelationship(
  rec: ProfileRecommendation,
  relationship: LearnerRelationship,
): ProfileRecommendation {
  const base = { ...rec };
  if (relationship !== "self") base.learnerSummary = null;
  if (relationship === "guardian" || relationship === "platform_support") return base;
  if (relationship !== "therapist") base.therapistSummary = null;
  if (relationship !== "caregiver") base.caregiverSummary = null;
  if (relationship === "caregiver" || relationship === "self") {
    base.teacherSummary = null;
    base.evidence = [];
    base.appliedReceipt = null;
    base.decidedBy = null;
  }
  return base;
}

/** Statuses that record a completed decision (decided_by/decided_at set). */
const DECIDED_STATUSES: ReadonlySet<RecommendationStatus> = new Set([
  "APPROVED",
  "AMENDED",
  "DECLINED",
  "APPLYING",
  "APPLIED",
  "FAILED",
]);

type DecisionAction = "accept" | "amend" | "decline";

/** Whether the decided row records the SAME decision this request replays. */
function isSameDecision(
  rec: ProfileRecommendation,
  actor: { actorId: string },
  action: DecisionAction,
  amendedValue?: unknown,
): boolean {
  if (!rec.decidedBy || rec.decidedBy !== actor.actorId) return false;
  if (action === "decline") return rec.status === "DECLINED";
  const amended = rec.amendedValue !== undefined && rec.amendedValue !== null;
  const applying: RecommendationStatus[] = ["APPLYING", "APPLIED", "FAILED"];
  if (action === "accept") {
    return !amended && (rec.status === "APPROVED" || applying.includes(rec.status));
  }
  return (
    amended &&
    (rec.status === "AMENDED" || applying.includes(rec.status)) &&
    JSON.stringify(rec.amendedValue) === JSON.stringify(amendedValue)
  );
}

export function registerRecommendationRoutes(
  app: FastifyInstance,
  deps: RecommendationRouteDeps = {},
): void {
  const store = deps.store ?? defaultStore;
  const profiles = deps.profiles ?? defaultProfiles;
  const db = deps.db ?? null;
  const loadTenantEnrollment = deps.loadTenantEnrollment;
  const followUpResponsesByRecId = new Map<string, RecordedApproverFollowUp[]>();

  /** Read durable post-approval follow-ups from Postgres (migration 0469 / D-08), falling back to memory only when db is absent. */
  async function listFollowUpResponses(
    recommendationId: string,
    tenantId: string,
  ): Promise<RecordedApproverFollowUp[]> {
    if (!db) return [...(followUpResponsesByRecId.get(recommendationId) ?? [])];
    return await (db as any).transaction(async (tx: any) => {
      await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`);
      const rows = await tx
        .select()
        .from(recommendationFollowUps)
        .where(
          and(
            eq(recommendationFollowUps.tenantId, tenantId),
            eq(recommendationFollowUps.recommendationId, recommendationId),
          ),
        )
        .orderBy(asc(recommendationFollowUps.recordedAt));
      return rows.map((row: any) => ({
        actorId: String(row.actorId),
        actorRole: String(row.actorRole),
        responseType: "decline" as const,
        context: (row.contextJson ?? {}) as RecordedApproverFollowUp["context"],
        recordedAt:
          row.recordedAt instanceof Date ? row.recordedAt.toISOString() : String(row.recordedAt),
        approvalStood: row.approvalStood !== false,
      }));
    });
  }

  /** Durably record a post-approval decline in Postgres (migration 0469 / D-08), returning the updated chronological list. */
  async function recordFollowUpResponse(
    rec: ProfileRecommendation,
    followUp: RecordedApproverFollowUp,
  ): Promise<RecordedApproverFollowUp[]> {
    if (!db) {
      const list = followUpResponsesByRecId.get(rec.id) ?? [];
      list.push(followUp);
      followUpResponsesByRecId.set(rec.id, list);
      return [...list];
    }
    return await (db as any).transaction(async (tx: any) => {
      await tx.execute(sql`SELECT set_config('app.tenant_id', ${rec.tenantId}, true)`);
      await tx.insert(recommendationFollowUps).values({
        recommendationId: rec.id,
        tenantId: rec.tenantId,
        learnerId: rec.learnerId,
        actorId: followUp.actorId,
        actorRole: followUp.actorRole,
        responseType: followUp.responseType,
        contextJson: followUp.context ?? {},
        approvalStood: followUp.approvalStood,
        recordedAt: new Date(followUp.recordedAt),
      });
      const rows = await tx
        .select()
        .from(recommendationFollowUps)
        .where(
          and(
            eq(recommendationFollowUps.tenantId, rec.tenantId),
            eq(recommendationFollowUps.recommendationId, rec.id),
          ),
        )
        .orderBy(asc(recommendationFollowUps.recordedAt));
      return rows.map((row: any) => ({
        actorId: String(row.actorId),
        actorRole: String(row.actorRole),
        responseType: "decline" as const,
        context: (row.contextJson ?? {}) as RecordedApproverFollowUp["context"],
        recordedAt:
          row.recordedAt instanceof Date ? row.recordedAt.toISOString() : String(row.recordedAt),
        approvalStood: row.approvalStood !== false,
      }));
    });
  }

  /** The learner's enrolled grade from the learner record, or null without a db. */
  async function enrolledGradeOf(learnerId: string): Promise<string | null> {
    if (!db) return null;
    const { learners } = await import("@aivo/db");
    const [row] = await (db as any)
      .select({ gradeLevel: learners.gradeLevel })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    return row?.gradeLevel == null ? null : String(row.gradeLevel);
  }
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
    /** Set by the decision guard: a relationship denial is then typed
     *  `relationship_required` so the UI can explain it (E1). */
    opts: { decision?: boolean } = {},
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
        void reply.code(403).send({
          error: "Forbidden",
          reason: decision.reason,
          ...(opts.decision && decision.reason === "no_active_relationship"
            ? {
                code: "relationship_required",
                detail:
                  `Deciding this recommendation requires an active ` +
                  `${REQUIRED_RELATIONSHIP[ctx.actorRole] ?? "guardian"} relationship with this learner`,
              }
            : {}),
        });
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

  /**
   * Recommendation payloads are ADULT decision surfaces. A learner-scoped
   * caller (verified "learner" role, or a resolved "self" relationship) is
   * refused outright — learners get age-appropriate explanations through
   * learner surfaces (learnerSummary is authored for those), never the
   * decision payload. Findings reads keep their own self projection.
   */
  async function requireAdultLearnerScope(
    request: FastifyRequest,
    reply: FastifyReply,
    learnerId: string,
  ): Promise<{ relationship: LearnerRelationship; relationships: LearnerRelationship[] } | null> {
    const scope = await requireLearnerScope(request, reply, learnerId);
    if (!scope) return null;
    if (scope.relationship === "self" || request.enterpriseContext?.actorRole === "learner") {
      void reply.code(403).send({ error: "learner_scope_forbidden" });
      void emitAuditEvent({
        tenantId: request.enterpriseContext?.tenant?.tenantId,
        actorRole: request.enterpriseContext?.actorRole ?? "unknown",
        action: "recommendation_access_denied",
        resourceType: "learner",
        resourceId: learnerId,
        learnerId,
        metadata: { reason: "learner_scope_forbidden" },
      });
      return null;
    }
    return scope;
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

  async function projectAdultRead(
    recommendations: ProfileRecommendation[],
    role: TenantRole,
    scope: { relationship: LearnerRelationship; relationships: LearnerRelationship[] },
  ) {
    // Lists may contain several recommendations for one enrollment. Resolve
    // its policy once for this request; every write rechecks the relationship.
    const resolutions = new Map<string, ReturnType<typeof resolveDifficultyApprovers>>();
    // E2E-11: a placement card states which level lessons use while it is
    // unanswered, and where its reminders stand. One read per learner.
    const placementCards = new Map<string, PlacementConsentCard>();
    for (const learnerId of new Set(recommendations.filter(isPlacementConsentRecommendation).map((rec) => rec.learnerId))) {
      for (const [id, card] of await loadPlacementConsentCards(db, learnerId, recommendations)) placementCards.set(id, card);
    }
    return Promise.all(recommendations.map(async (rec) => {
      const projected = projectForRelationship(rec, scope.relationship);
      if (isPlacementConsentRecommendation(rec)) {
        const card = placementCards.get(rec.id);
        return card ? { ...projected, placementConsent: card } : projected;
      }
      if (rec.type !== "delivery_level_change") return projected;
      let resolution = resolutions.get(rec.tenantId);
      if (!resolution) {
        resolution = resolveDifficultyApprovers(rec.learnerId, rec.tenantId, { db, loadTenantEnrollment });
        resolutions.set(rec.tenantId, resolution);
      }
      const rule = await resolution;
      const canRespond = !rec.safety.affectsIEP &&
        !(rec.decisionScope === "school_governed" && role === "parent") &&
        authorizeDifficultyApproval({ actorRole: role, activeRelationships: scope.relationships, resolution: rule }).allowed;
      const approved = rec.status === "APPROVED" || rec.status === "AMENDED" || rec.status === "APPLIED";
      return {
        ...projected,
        difficultyDecision: {
          canDecide: rec.status === "PENDING" && canRespond,
          ...(approved && { canRecordFollowUp: canRespond }),
          rule: rule.rule,
        },
        ...(approved && canRespond && { followUpResponses: await listFollowUpResponses(rec.id, rec.tenantId) }),
      };
    }));
  }

  app.get<{ Params: { id: string } }>("/api/recommendations/:id", async (request, reply) => {
    const recommendation = await store.get(request.params.id);
    if (!recommendation) return reply.code(404).send({ error: "Not found" });
    const scope = await requireAdultLearnerScope(request, reply, recommendation.learnerId);
    if (!scope) return;
    const [projected] = await projectAdultRead([recommendation], request.enterpriseContext!.actorRole!, scope);
    const followUpResponses =
      recommendation.type === "delivery_level_change" &&
      (recommendation.status === "APPROVED" || recommendation.status === "AMENDED" || recommendation.status === "APPLIED")
        ? await listFollowUpResponses(recommendation.id, recommendation.tenantId)
        : [];
    return followUpResponses.length > 0 ? { ...projected, followUpResponses } : projected;
  });

  app.get<{ Params: { learnerId: string }; Querystring: { status?: string; includeDifficultyFollowUps?: string } }>(
    "/api/recommendations/learner/:learnerId",
    async (request, reply) => {
      const scope = await requireAdultLearnerScope(request, reply, request.params.learnerId);
      if (!scope) return;
      const all = await store.listByLearner(request.params.learnerId);
      const status = request.query?.status;
      const filtered = request.query?.includeDifficultyFollowUps === "true"
        ? all.filter(r => r.status === "PENDING" || (
          r.type === "delivery_level_change" && !isPlacementConsentRecommendation(r) &&
          (r.status === "APPROVED" || r.status === "AMENDED" || r.status === "APPLIED")
        ))
        : status ? all.filter(r => r.status === status) : all;
      filtered.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return {
        recommendations: await projectAdultRead(filtered, request.enterpriseContext!.actorRole!, scope),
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
      const {
        resolveEffectiveMonitoringDisclosure,
        sanitizeAgentAnnotation,
      } = await import("../services/monitor-agent.js");
      const { learners, mainBrainFindings } = await import("@aivo/db");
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
      let learnerTenantId: string | null =
        typeof rows?.[0]?.tenantId === "string"
          ? rows[0].tenantId
          : request.enterpriseContext?.tenant?.tenantId ?? null;
      if (!learnerTenantId) {
        try {
          const [lrn] = await dbAny
            .select({ tenantId: learners.tenantId })
            .from(learners)
            .where(eq(learners.id, request.params.learnerId))
            .limit(1);
          learnerTenantId = lrn?.tenantId ?? null;
        } catch {
          learnerTenantId = null;
        }
      }
      const disclosure = await resolveEffectiveMonitoringDisclosure(dbAny, learnerTenantId);
      const hasValidAgentAnnotation = rows.some((f: Record<string, unknown>) =>
        Boolean(
          sanitizeAgentAnnotation(((f.explanation ?? {}) as Record<string, unknown>).agentAnnotation),
        ),
      );
      const monitoring =
        disclosure.monitoring === "model" && hasValidAgentAnnotation ? "model" : "deterministic";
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
          const explanation = (f.explanation ?? {}) as Record<string, unknown>;
          const rawAnnotation =
            monitoring === "model" && scope.relationship !== "self"
              ? sanitizeAgentAnnotation(explanation.agentAnnotation)
              : null;
          const audienceAllowed =
            !rawAnnotation?.requiredAudience ||
            rawAnnotation.requiredAudience.length === 0 ||
            rawAnnotation.requiredAudience.includes(audienceKey) ||
            (scope.relationship === "school_admin" &&
              rawAnnotation.requiredAudience.includes("school_admin"));
          const agentAnnotation =
            rawAnnotation && audienceAllowed
              ? {
                  findingType: rawAnnotation.findingType,
                  explanation: rawAnnotation.explanation,
                  conflicts: rawAnnotation.conflicts,
                  possibleContributingFactors: rawAnnotation.possibleContributingFactors,
                  proposedAction: rawAnnotation.proposedAction,
                  modelVersion: rawAnnotation.modelVersion,
                  promptVersion: rawAnnotation.promptVersion,
                }
              : undefined;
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
              typeof explanation[audienceKey] === "string"
                ? explanation[audienceKey]
                : typeof explanation.parent === "string"
                  ? explanation.parent
                  : "",
            ...(agentAnnotation ? { agentAnnotation } : {}),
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
  ): Promise<{
    actorId: string;
    actorRole: TenantRole;
    approvalRule?: DifficultyApprovalRuleId;
  } | null> {
    const ctx = request.enterpriseContext;
    const role = ctx?.actorRole;
    const actorId = ctx?.actorId;
    if (!role || !actorId) {
      void reply.code(401).send({ error: "Authentication required" });
      return null;
    }
    // Typed refusals (E1): `error` keeps its historic token so existing
    // clients keep working; `code` + `reason` tell the UI WHICH refusal it
    // is (role can never decide / district has not delegated / IEP process
    // / missing relationship).
    if (!DECISION_ROLES.has(role)) {
      const refusal = explainProfileRecommendationApprovalRefusal(role, {
        recType: recommendation.type,
        affectsIep: recommendation.safety?.affectsIEP ?? false,
      });
      void reply.code(403).send({
        error: "approval_role_not_allowed",
        code: refusal?.code ?? "approval_role_not_allowed",
        reason: refusal?.reason ?? `The ${role} role cannot decide recommendations.`,
      });
      return null;
    }
    const scope = await requireLearnerScope(request, reply, recommendation.learnerId, {
      decision: true,
    });
    if (!scope) return null;
    const required = REQUIRED_RELATIONSHIP[role];
    if (!scope.relationships.includes(required)) {
      void reply.code(403).send({
        error: "approval_relationship_missing",
        code: "relationship_required",
        reason: `Deciding this recommendation requires an active ${required} relationship with this learner.`,
        detail: `Role ${role} requires an active ${required} relationship with this learner`,
      });
      return null;
    }
    // Decision governance (migration 0232): on a school_governed row the
    // school-side roles decide per district policy — the parent gets a
    // TYPED refusal (the parent surface renders "the school decides this",
    // not a generic policy error). 'family_b2c' (the default) keeps the
    // historic behavior: parent always authoritative, teacher/caregiver
    // only by district delegation.
    if (recommendation.decisionScope === "school_governed" && role === "parent") {
      void reply.code(403).send({ error: "school_governed_decision" });
      return null;
    }

    // WS1.2 (D2) & WS1.6 (D3): Delivery-level changes resolve approver
    // eligibility from the tenant whose lessons are being adjusted via the
    // single canonical `resolveDifficultyApprovers` function.
    const isPlacementConsent = isPlacementConsentRecommendation(recommendation);
    if (
      recommendation.type === "delivery_level_change" &&
      (isPlacementConsent || loadTenantEnrollment !== undefined)
    ) {
      const resolution = await resolveDifficultyApprovers(
        recommendation.learnerId,
        recommendation.tenantId,
        { db, loadTenantEnrollment, isPlacementConsent },
      );
      const auth = authorizeDifficultyApproval({
        actorRole: role,
        activeRelationships: scope.relationships,
        resolution,
      });
      if (!auth.allowed) {
        void reply.code(403).send({
          error: auth.code,
          code: auth.code,
          reason: auth.reason,
          rule: resolution.rule,
        });
        return null;
      }
      return { actorId, actorRole: role, approvalRule: auth.rule };
    }

    try {
      requireApprovalPermission(
        role,
        recommendation,
        await loadApprovalPolicy(db, recommendation.learnerId),
      );
    } catch (error) {
      if (error instanceof RecommendationPolicyError) {
        void reply.code(403).send({
          error: error.code,
          ...(error.refusal ? { code: error.refusal.code, reason: error.refusal.reason } : {}),
        });
        return null;
      }
      throw error;
    }
    return { actorId, actorRole: role };
  }

  /**
   * Typed answer for a row that cannot take this decision transition.
   * A REPLAY of the SAME decision by the SAME actor is idempotent — 200
   * with the current row + alreadyDecided — so a double-click or a retried
   * request never reads as an error. A DIFFERENT decision (or actor)
   * against a decided row gets 409 already_decided with the decision
   * facts; a never-decided row keeps the historic illegal_transition
   * envelope. Returns true when a reply was sent.
   */
  function answerDecidedState(
    reply: FastifyReply,
    recommendation: ProfileRecommendation,
    actor: { actorId: string; actorRole: TenantRole },
    action: DecisionAction,
    target: RecommendationStatus,
    amendedValue?: unknown,
  ): boolean {
    if (isLegalTransition(recommendation.status, target)) return false;
    if (DECIDED_STATUSES.has(recommendation.status) && recommendation.decidedAt) {
      if (isSameDecision(recommendation, actor, action, amendedValue)) {
        void reply.code(200).send({
          recommendation,
          result: { status: recommendation.status },
          alreadyDecided: true,
        });
        return true;
      }
      void reply.code(409).send({
        error: "already_decided",
        status: recommendation.status,
        decidedBy: recommendation.decidedBy ?? undefined,
        decidedRole: recommendation.decidedRole ?? undefined,
        decidedAt: recommendation.decidedAt ?? undefined,
      });
      return true;
    }
    void reply
      .code(409)
      .send({ error: "illegal_transition", from: recommendation.status, to: target });
    return true;
  }

  /**
   * The GOVERNING profile version (newest approved, tenant-scoped) — the
   * "current" side of a stale 409, and exactly the version the apply saga's
   * stale check compared against. A newer pending revision governs nothing.
   */
  async function currentProfileVersion(learnerId: string, tenantId: string): Promise<number | null> {
    if (!db) return null;
    const governing = await selectGoverningRevision(db, { tenantId, learnerId });
    return governing?.profileVersion ?? null;
  }

  type ApplyOutcome =
    | { kind: "final" }
    | { kind: "conflict"; current: ProfileRecommendation | undefined }
    | { kind: "stale"; currentVersion: number | null };

  /**
   * (fromStatus) —CAS→ APPLYING → saga → APPLIED | FAILED.
   *
   * The first write is a compare-and-swap from the status this request READ
   * — a concurrent decision that moved the row first makes the CAS miss and
   * this request answers a typed conflict instead of running the saga a
   * second time. A stale base profile version does NOT fail the row: the
   * claim is reverted (row back to `fromStatus`, decision fields cleared —
   * nothing irreversible) so the family can re-decide against fresh state.
   * Every other saga failure keeps the honest FAILED + reason path.
   */
  async function applyDecision(
    request: FastifyRequest,
    recommendation: ProfileRecommendation,
    actor: { actorId: string; actorRole: TenantRole },
    target: "APPROVED" | "AMENDED",
    fromStatus: RecommendationStatus,
  ): Promise<ApplyOutcome> {
    const now = new Date().toISOString();
    recommendation.decidedBy = actor.actorId;
    recommendation.decidedRole = actor.actorRole;
    recommendation.decidedAt = now;
    recommendation.updatedAt = now;

    // In-memory mode claims the decision status itself (its apply step
    // requires APPROVED/AMENDED); Postgres claims APPLYING as before.
    const claimed = await store.update(
      recommendation.id,
      {
        status: db ? "APPLYING" : target,
        amendedValue: recommendation.amendedValue,
        decidedBy: recommendation.decidedBy,
        decidedRole: recommendation.decidedRole,
        decidedAt: recommendation.decidedAt,
      },
      { expectStatusIn: [fromStatus], requireBeforeDeadline: true },
    );
    if (!claimed) {
      return { kind: "conflict", current: await store.get(recommendation.id) };
    }

    if (!db) {
      // Dev/in-memory mode: mutate the scratch profile so tests observe the
      // effect shape; production always has a db (server.ts enforces it).
      recommendation.status = target;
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
      return { kind: "final" };
    }

    recommendation.status = "APPLYING";
    const outcome = await persistAppliedRecommendation(db, recommendationRouteLog.logger, recommendation, {
      actorId: actor.actorId,
      actorRole: actor.actorRole,
      correlationId: request.enterpriseContext?.correlationId,
    });
    if (outcome.ok) {
      recommendation.appliedReceipt = outcome.receipt;
      if (!outcome.receipt.details?.brainEffect) {
        recommendation.status = "APPLIED";
        recommendation.appliedAt = new Date().toISOString();
      }
      return { kind: "final" };
    }
    if (outcome.reason === "stale_base_profile_version") {
      // Revert the claim: back to the pre-decision status with the decision
      // fields cleared. The saga wrote nothing (it rolled back), so the row
      // is exactly as reviewable as before this request.
      await store.update(
        recommendation.id,
        {
          status: fromStatus,
          decidedBy: null,
          decidedRole: null,
          decidedAt: null,
          amendedValue: null,
        },
        { expectStatusIn: ["APPLYING"] },
      );
      recommendation.status = fromStatus;
      recommendation.decidedBy = null;
      recommendation.decidedRole = null;
      recommendation.decidedAt = null;
      recommendation.amendedValue = null;
      recommendationStaleConflictsTotal.increment();
      return {
        kind: "stale",
        currentVersion: await currentProfileVersion(recommendation.learnerId, recommendation.tenantId),
      };
    }
    recommendation.status = "FAILED";
    recommendation.declineReason = outcome.reason;
    recommendationApplyFailuresTotal.increment(1, {
      reason: boundedFailureReason(outcome.reason),
    });
    return { kind: "final" };
  }

  /** Persist the terminal state + verified-actor audit + care-team notify. */
  async function finalizeDecision(
    request: FastifyRequest,
    recommendation: ProfileRecommendation,
    actor: {
      actorId: string;
      actorRole: TenantRole;
      approvalRule?: DifficultyApprovalRuleId;
    },
    action: "approved" | "amended" | "declined",
    opts: {
      persist?: boolean;
      variation?: DifficultyVariation;
      context?: SanitizedApproverContext;
    } = {},
  ): Promise<void> {
    if (opts.persist !== false && recommendation.status !== "APPLYING") {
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
    }
    recommendationDecisionsTotal.increment(1, { action, role: actor.actorRole });
    const responseType =
      action === "approved"
        ? "approve"
        : action === "amended"
          ? "approve_with_variation"
          : "decline";
    // Verified-actor audit (never body-derived). Context free-text lives ONLY
    // in audit log & approver views — never forwarded to models.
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
        approverRole: actor.actorRole,
        responseType,
        ...(actor.approvalRule ? { approvalRule: actor.approvalRule } : {}),
        ...(opts.variation ? { variation: opts.variation } : {}),
        ...(opts.context
          ? {
              contextFreeText: opts.context.freeText,
              contextStructuredOptions: opts.context.structuredOptions,
            }
          : {}),
      },
    });
    if (db) {
      await notifyDecisionOutcome(db, recommendationRouteLog.logger, recommendation, action);
    }
  }

  /** Shared conflict/stale answering after applyDecision. Returns true when
   *  a reply was sent (the handler must return). */
  function answerApplyOutcome(
    reply: FastifyReply,
    outcome: ApplyOutcome,
    recommendation: ProfileRecommendation,
    actor: { actorId: string; actorRole: TenantRole },
    action: DecisionAction,
    target: RecommendationStatus,
    amendedValue?: unknown,
  ): boolean {
    if (outcome.kind === "conflict") {
      const current = outcome.current;
      if (!current) {
        void reply.code(404).send({ error: "Not found" });
        return true;
      }
      if (current.status === "EXPIRED" || isPastRecommendationDeadline(current)) {
        void reply.code(409).send({ error: "recommendation_expired", status: "EXPIRED" });
        return true;
      }
      if (!answerDecidedState(reply, current, actor, action, target, amendedValue)) {
        // The row raced back to a decidable state (e.g. a concurrent stale
        // revert). Honest conflict rather than a silent second attempt.
        void reply.code(409).send({ error: "already_decided", status: current.status });
      }
      return true;
    }
    if (outcome.kind === "stale") {
      void reply.code(409).send({
        error: "stale_recommendation",
        baseProfileVersion: recommendation.baseProfileVersion ?? null,
        currentProfileVersion: outcome.currentVersion,
      });
      return true;
    }
    return false;
  }

  app.post<{ Params: { id: string }; Body: DecisionBody }>(
    "/api/recommendations/:id/accept",
    async (request, reply) => {
      if (rejectBodyActorRole(request, reply)) return;
      const recommendation = await store.get(request.params.id);
      if (!recommendation) return reply.code(404).send({ error: "Not found" });
      const actor = await authorizeDecision(request, reply, recommendation);
      if (!actor) return;
      if (isPastRecommendationDeadline(recommendation)) {
        return reply.code(409).send({ error: "recommendation_expired", status: "EXPIRED" });
      }
      if (INFORMATIONAL_RECOMMENDATION_TYPES.has(recommendation.type)) {
        return reply.code(409).send({ error: "recommendation_informational_only" });
      }
      const sanitizedContext = request.body?.context
        ? sanitizeApproverContext(request.body.context)
        : undefined;
      if (recommendation.type === "delivery_level_change") {
        const conflict = evaluateDifficultyConflict({
          currentStatus: recommendation.status,
          incomingAction: "accept",
        });
        if (conflict.outcome === "refuse_closed_declined") {
          return reply.code(409).send({
            error: conflict.error,
            reason: conflict.reason,
            status: recommendation.status,
          });
        }
      }
      if (answerDecidedState(reply, recommendation, actor, "accept", "APPROVED")) return;
      const fromStatus = recommendation.status;
      if (
        sanitizedContext &&
        sanitizedContext.structuredOptions.length > 0 &&
        recommendation.proposedValue &&
        typeof recommendation.proposedValue === "object"
      ) {
        // Only allow-listed structured options reach generation; never freeText.
        recommendation.proposedValue = {
          ...(recommendation.proposedValue as Record<string, unknown>),
          structuredSupports: extractModelSafeGenerationContext(sanitizedContext).structuredOptions,
        };
      }
      const outcome = await applyDecision(request, recommendation, actor, "APPROVED", fromStatus);
      if (answerApplyOutcome(reply, outcome, recommendation, actor, "accept", "APPROVED")) return;
      await finalizeDecision(request, recommendation, actor, "approved", {
        persist: !recommendation.appliedReceipt?.details?.brainEffect || !db,
        context: sanitizedContext,
      });
      return { recommendation, result: { status: recommendation.status } };
    },
  );

  app.post<{ Params: { id: string }; Body: DecisionBody }>(
    "/api/recommendations/:id/amend",
    async (request, reply) => {
      if (rejectBodyActorRole(request, reply)) return;
      const recommendation = await store.get(request.params.id);
      if (!recommendation) return reply.code(404).send({ error: "Not found" });
      const hasVariation = request.body?.variation !== undefined;
      if (request.body?.amendedValue === undefined && !hasVariation) {
        return reply.code(400).send({ error: "amendedValue or variation is required" });
      }
      const actor = await authorizeDecision(request, reply, recommendation);
      if (!actor) return;
      if (isPastRecommendationDeadline(recommendation)) {
        return reply.code(409).send({ error: "recommendation_expired", status: "EXPIRED" });
      }
      if (INFORMATIONAL_RECOMMENDATION_TYPES.has(recommendation.type)) {
        return reply.code(409).send({ error: "recommendation_informational_only" });
      }
      const sanitizedContext = request.body?.context
        ? sanitizeApproverContext(request.body.context)
        : undefined;
      if (recommendation.type === "delivery_level_change") {
        const conflict = evaluateDifficultyConflict({
          currentStatus: recommendation.status,
          incomingAction: "amend",
        });
        if (conflict.outcome === "refuse_closed_declined") {
          return reply.code(409).send({
            error: conflict.error,
            reason: conflict.reason,
            status: recommendation.status,
          });
        }
      }

      let amendedValue: unknown = request.body?.amendedValue;
      let validatedVariation: DifficultyVariation | undefined;
      if (hasVariation && request.body?.variation) {
        const proposedObj =
          recommendation.proposedValue && typeof recommendation.proposedValue === "object"
            ? (recommendation.proposedValue as Record<string, unknown>)
            : {};
        const fromBand = String(proposedObj.from ?? recommendation.currentValue ?? "");
        const proposedToBand = String(proposedObj.to ?? "");
        // D-08: the stretch limit is measured from the learner's enrolled grade
        // on the server's learner record, never from the request body.
        const enrolledBand = String(
          (await enrolledGradeOf(recommendation.learnerId)) ?? proposedObj.enrolledBand ?? proposedToBand,
        );
        const validation = validateDifficultyVariation(request.body.variation, {
          fromBand,
          proposedToBand,
          enrolledBand,
          recommendedSubjectKey:
            typeof proposedObj.subjectKey === "string" ? proposedObj.subjectKey : null,
        });
        if (!validation.ok) {
          return reply.code(400).send({
            error: validation.code,
            code: validation.code,
            reason: validation.reason,
          });
        }
        validatedVariation = validation.normalized;
        const baseAmended =
          amendedValue && typeof amendedValue === "object"
            ? (amendedValue as Record<string, unknown>)
            : { ...proposedObj };
        const structuredSupports = [
          ...new Set([
            ...(validatedVariation.addedSupports ?? []),
            ...(sanitizedContext?.structuredOptions ?? []),
          ]),
        ];
        amendedValue = {
          ...baseAmended,
          to: validation.effectiveBand,
          variation: validatedVariation,
          ...(structuredSupports.length > 0 ? { structuredSupports } : {}),
        };
      }

      if (answerDecidedState(reply, recommendation, actor, "amend", "AMENDED", amendedValue)) {
        return;
      }
      const fromStatus = recommendation.status;
      recommendation.amendedValue = amendedValue;
      const outcome = await applyDecision(request, recommendation, actor, "AMENDED", fromStatus);
      if (
        answerApplyOutcome(reply, outcome, recommendation, actor, "amend", "AMENDED", amendedValue)
      ) {
        return;
      }
      await finalizeDecision(request, recommendation, actor, "amended", {
        persist: !recommendation.appliedReceipt?.details?.brainEffect || !db,
        variation: validatedVariation,
        context: sanitizedContext,
      });
      return {
        recommendation,
        result: { status: recommendation.status },
        ...(validatedVariation ? { variation: validatedVariation } : {}),
      };
    },
  );

  app.post<{ Params: { id: string }; Body: DecisionBody }>(
    "/api/recommendations/:id/decline",
    async (request, reply) => {
      if (rejectBodyActorRole(request, reply)) return;
      const recommendation = await store.get(request.params.id);
      if (!recommendation) return reply.code(404).send({ error: "Not found" });
      const actor = await authorizeDecision(request, reply, recommendation);
      if (!actor) return;
      if (isPastRecommendationDeadline(recommendation)) {
        return reply.code(409).send({ error: "recommendation_expired", status: "EXPIRED" });
      }
      const sanitizedContext = request.body?.context
        ? sanitizeApproverContext(request.body.context)
        : sanitizeApproverContext({ freeText: request.body?.reason });

      // WS1.6 (D3): First decision applies. If already approved (with or
      // without variation), a later decline is recorded in the audit log and
      // shown to other approvers, and does NOT undo the approval.
      if (recommendation.type === "delivery_level_change") {
        const conflict = evaluateDifficultyConflict({
          currentStatus: recommendation.status,
          incomingAction: "decline",
        });
        if (conflict.outcome === "record_post_approval_decline" || recommendation.status === "APPLYING") {
          const recordedAt = new Date().toISOString();
          const followUp: RecordedApproverFollowUp = {
            actorId: actor.actorId,
            actorRole: actor.actorRole,
            responseType: "decline",
            context: sanitizedContext,
            recordedAt,
            approvalStood: true,
          };
          const list = await recordFollowUpResponse(recommendation, followUp);
          void emitAuditEvent({
            tenantId: recommendation.tenantId,
            actorRole: actor.actorRole,
            action: "profile_recommendation_post_approval_decline_recorded",
            resourceType: "profile_recommendation",
            resourceId: recommendation.id,
            learnerId: recommendation.learnerId,
            reason: sanitizedContext.freeText ?? request.body?.reason,
            metadata: {
              recommendationType: recommendation.type,
              existingStatus: recommendation.status,
              decidedBy: actor.actorId,
              approverRole: actor.actorRole,
              responseType: "decline",
              approvalStands: true,
              ...(actor.approvalRule ? { approvalRule: actor.approvalRule } : {}),
              contextFreeText: sanitizedContext.freeText,
              contextStructuredOptions: sanitizedContext.structuredOptions,
            },
          });
          return reply.code(200).send({
            recommendation,
            recorded: true,
            approvalStands: true,
            followUp,
            followUpResponses: list,
          });
        }
      }

      if (answerDecidedState(reply, recommendation, actor, "decline", "DECLINED")) return;
      const fromStatus = recommendation.status;
      const now = new Date().toISOString();
      const reason = request.body?.reason;
      // "Not now" contract: the service-side stamp that makes the client's
      // two-week promise true — candidate dedup honours cooldownUntil.
      const cooldownUntil = reason?.startsWith("not_now")
        ? new Date(Date.now() + NOT_NOW_SUPPRESSION_DAYS * 24 * 60 * 60 * 1000).toISOString()
        : undefined;
      // CAS straight to DECLINED — a concurrent decision that moved the row
      // first is answered as a typed conflict, never overwritten.
      const declined = await store.update(
        recommendation.id,
        {
          status: "DECLINED",
          declineReason: reason,
          decidedBy: actor.actorId,
          decidedRole: actor.actorRole,
          decidedAt: now,
          updatedAt: now,
          ...(cooldownUntil ? { cooldownUntil } : {}),
        },
        { expectStatusIn: [fromStatus], requireBeforeDeadline: true },
      );
      if (!declined) {
        const current = await store.get(recommendation.id);
        if (!current) return reply.code(404).send({ error: "Not found" });
        if (current.status === "EXPIRED" || isPastRecommendationDeadline(current)) {
          return reply.code(409).send({ error: "recommendation_expired", status: "EXPIRED" });
        }
        if (!answerDecidedState(reply, current, actor, "decline", "DECLINED")) {
          void reply.code(409).send({ error: "already_decided", status: current.status });
        }
        return;
      }
      // The CAS write already persisted the decision — finalize only audits
      // and notifies (persist:false avoids a second, unguarded write).
      await finalizeDecision(request, declined, actor, "declined", {
        persist: false,
        context: sanitizedContext,
      });
      return { recommendation: declined };
    },
  );

  // ── Non-decision engagements (migration 0232) ─────────────────────────
  // Acknowledge / comment / observation / suggest_review from ANY accepted
  // care-team relationship (guardian, teacher, caregiver, therapist).
  // Engagements never change the recommendation's status — decisions stay
  // on the decision routes above.

  /** Relationships that may record an engagement. */
  const ENGAGEMENT_RELATIONSHIPS: ReadonlySet<LearnerRelationship> = new Set([
    "guardian",
    "teacher",
    "caregiver",
    "therapist",
  ]);

  app.post<{ Params: { id: string }; Body: { kind?: string; body?: string } }>(
    "/api/recommendations/:id/engagements",
    async (request, reply) => {
      // Same contract as decisions: the actor comes from the VERIFIED
      // context only; a body actorRole fails loudly.
      if (rejectBodyActorRole(request, reply)) return;
      const recommendation = await store.get(request.params.id);
      if (!recommendation) return reply.code(404).send({ error: "Not found" });
      const kind = request.body?.kind;
      if (
        typeof kind !== "string" ||
        !(RECOMMENDATION_ENGAGEMENT_KINDS as readonly string[]).includes(kind)
      ) {
        return reply.code(400).send({
          error: "invalid_engagement_kind",
          allowed: RECOMMENDATION_ENGAGEMENT_KINDS,
        });
      }
      const scope = await requireAdultLearnerScope(request, reply, recommendation.learnerId);
      if (!scope) return;
      if (!ENGAGEMENT_RELATIONSHIPS.has(scope.relationship)) {
        return reply.code(403).send({ error: "engagement_relationship_not_allowed" });
      }
      if (!db) {
        // Engagements are durable-by-definition; there is no in-memory tier.
        return reply.code(503).send({ error: "engagements_unavailable" });
      }
      const actorId = request.enterpriseContext!.actorId!;
      const body =
        typeof request.body?.body === "string" && request.body.body.trim().length > 0
          ? request.body.body.trim().slice(0, 2000)
          : null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dbAny = db as any;
      const [row] = await dbAny
        .insert(recommendationEngagements)
        .values({
          recommendationId: recommendation.id,
          tenantId: recommendation.tenantId || null,
          learnerId: recommendation.learnerId,
          actorUserId: actorId,
          // Verified relationship, never the body.
          actorRole: scope.relationship,
          kind,
          body,
        })
        .onConflictDoNothing()
        .returning();
      if (!row) {
        // uq_recommendation_ack_once: an acknowledge replay is idempotent —
        // return the existing row instead of erroring (and count nothing).
        const [existing] = await dbAny
          .select()
          .from(recommendationEngagements)
          .where(
            and(
              eq(recommendationEngagements.recommendationId, recommendation.id),
              eq(recommendationEngagements.actorUserId, actorId),
              eq(recommendationEngagements.kind, kind),
            ),
          )
          .limit(1);
        return reply.code(200).send({ engagement: existing ?? null, alreadyRecorded: true });
      }
      recommendationEngagementsTotal.increment(1, { kind, role: scope.relationship });
      void emitAuditEvent({
        tenantId: recommendation.tenantId,
        actorRole: request.enterpriseContext?.actorRole ?? "unknown",
        action: "recommendation_engagement_recorded",
        resourceType: "profile_recommendation",
        resourceId: recommendation.id,
        learnerId: recommendation.learnerId,
        metadata: { kind, relationship: scope.relationship },
      });
      return reply.code(201).send({ engagement: row });
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/recommendations/:id/engagements",
    async (request, reply) => {
      const recommendation = await store.get(request.params.id);
      if (!recommendation) return reply.code(404).send({ error: "Not found" });
      // Same read scope as the recommendation itself.
      const scope = await requireAdultLearnerScope(request, reply, recommendation.learnerId);
      if (!scope) return;
      if (!db) return { engagements: [] };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rows = await (db as any)
        .select()
        .from(recommendationEngagements)
        .where(eq(recommendationEngagements.recommendationId, recommendation.id))
        .orderBy(asc(recommendationEngagements.createdAt));
      return { engagements: rows };
    },
  );
}
