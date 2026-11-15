/**
 * F5 — human case resolution routes (`/api/support-cases`,
 * docs/product-success/feature-contracts.md#f5).
 *
 * Authority = role + relationship + tenant on EVERY request:
 *   - `POST /signals` and `POST /internal/sweep` are service-only (verified
 *     service name, never a role alone);
 *   - every human route derives the actor from `req.enterpriseContext` and
 *     resolves the actor's OWN active relationship with the learner through
 *     the canonical resolver (`resolveLearnerAccess`, injectable for tests).
 *     Being the case owner grants nothing by itself: an owner whose
 *     relationship was revoked mid-case is refused like anyone else;
 *   - owner: acknowledge / act / outcome / handoff / resolve / close / reopen
 *     on their own cases; school_admin / sped_lead / district_admin (in
 *     scope): list / assign / handoff / resolve / close / reopen;
 *     guardians, teachers, caregivers, therapists: READ their learner's
 *     projection (evidence as counts, no narrative) and RECORD an applied
 *     action receipt; learners: never;
 *   - a tenant-scoped operator never learns a foreign case exists (404,
 *     audited).
 *
 * Errors use the programme envelope `{ error: { code, message, retryable,
 * fields? } }`; success bodies carry `source` + `asOf`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { resolveLearnerAccess, type LearnerAccessDecision, type LearnerAccessInput, type LearnerRelationship } from "@aivo/db";
import { emitAuditEvent } from "@aivo/audit-svc";
import type { RecommendationStore } from "../services/recommendation-store.js";
import { SupportCaseService, type AccessProbe } from "../services/support-cases/service.js";
import { DrizzleSupportCaseStore, InMemorySupportCaseStore, type SupportCaseStore } from "../services/support-cases/store.js";
import { makeDbAccessProbe, runSupportCaseSweepWithService } from "../services/support-cases/sweep.js";
import {
  CONTRACT,
  SERVICE,
  SupportCaseError,
  type CaseActor,
  type SupportCaseActionRecord,
  type SupportCaseEventRecord,
  type SupportCaseRecord,
} from "../services/support-cases/types.js";
import { requireServiceFrom, requireServiceToken } from "./require-service-token.js";
import { recommendationRouteLog } from "../lib/route-log.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNAL_SERVICES = ["learning-svc", "recommendation-svc", "family-svc"] as const;

/** Roles with case-management authority (list / assign) inside their scope. */
const CASE_ADMIN_ROLES: ReadonlySet<string> = new Set(["school_admin", "sped_lead", "district_admin"]);
/** Relationships that count as admin scope on a case. */
const ADMIN_RELATIONSHIPS: ReadonlySet<LearnerRelationship> = new Set(["school_admin", "sped_lead", "district_admin", "sponsor_admin", "platform_support", "service"]);
/** Relationships that may read the projection + record an applied action. */
const RELATIONSHIP_HOLDERS: ReadonlySet<LearnerRelationship> = new Set(["guardian", "teacher", "caregiver", "therapist", "case_manager"]);
/** Dev/in-memory mode (no resolver): the claimed role maps to this relationship. */
const CLAIMED_RELATIONSHIP: Record<string, LearnerRelationship> = {
  parent: "guardian",
  teacher: "teacher",
  caregiver: "caregiver",
  therapist: "therapist",
  case_manager: "case_manager",
  sped_lead: "sped_lead",
  school_admin: "school_admin",
  district_admin: "district_admin",
};

export interface SupportCaseRouteDeps {
  /** Drizzle handle; when absent the in-memory store serves dev/tests. */
  db?: unknown;
  store?: SupportCaseStore;
  /** Canonical resolver (defaults to resolveLearnerAccess over `db`). Injectable for tests. */
  resolveAccess?: (input: LearnerAccessInput) => Promise<LearnerAccessDecision>;
  /** Existing recommendation store so an action receipt can be verified. */
  recommendationStore?: RecommendationStore;
  now?: () => Date;
}

interface CaseScope {
  actor: CaseActor;
  relationship: LearnerRelationship;
  relationships: LearnerRelationship[];
  isOwner: boolean;
  isAdmin: boolean;
  isService: boolean;
}

function envelope<T extends object>(body: T, now: Date): T & { source: { service: string; contract: string }; asOf: string } {
  return { ...body, source: { service: SERVICE, contract: CONTRACT }, asOf: now.toISOString() };
}

function fail(reply: FastifyReply, err: unknown): FastifyReply {
  if (err instanceof SupportCaseError) return reply.code(err.status).send(err.toBody());
  throw err;
}

function forbidden(reply: FastifyReply, reason: string): FastifyReply {
  return reply.code(403).send({ error: { code: "FORBIDDEN", message: reason, retryable: false } });
}

function notFound(reply: FastifyReply): FastifyReply {
  return reply.code(404).send({ error: { code: "NOT_FOUND", message: "support case not found", retryable: false } });
}

/** Relationship-scoped projection: ids only for admins/owner, counts for relationship holders, never narrative. */
export function projectCase(c: SupportCaseRecord, scope: Pick<CaseScope, "isOwner" | "isAdmin" | "isService">) {
  if (scope.isOwner || scope.isAdmin || scope.isService) return c;
  return {
    id: c.id,
    tenantId: c.tenantId,
    learnerId: c.learnerId,
    category: c.category,
    status: c.status,
    urgency: c.urgency,
    subjectKey: c.subjectKey,
    skillId: c.skillId,
    evidenceRefs: {
      findingCount: c.evidenceRefs.findingIds.length,
      observationCount: c.evidenceRefs.observationIds.length,
      recommendationCount: c.evidenceRefs.recommendationIds.length,
    },
    signalCount: c.signalCount,
    lastSignalAt: c.lastSignalAt,
    ownerRole: c.ownerRole,
    assignedAt: c.assignedAt,
    acknowledgedAt: c.acknowledgedAt,
    nextActionDueAt: c.nextActionDueAt,
    reviewDeadlineAt: c.reviewDeadlineAt,
    escalationLevel: c.escalationLevel,
    safePolicyApplied: c.safePolicyApplied,
    resolvedAt: c.resolvedAt,
    closedAt: c.closedAt,
    closureReason: c.closureReason,
    reopenCount: c.reopenCount,
    version: c.version,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function projectEvents(events: SupportCaseEventRecord[], full: boolean) {
  return full ? events : events.map((e) => ({ id: e.id, kind: e.kind, actorRole: e.actorRole, createdAt: e.createdAt }));
}

function projectActions(actions: SupportCaseActionRecord[], full: boolean) {
  return full
    ? actions
    : actions.map((a) => ({
        id: a.id,
        kind: a.kind,
        appliedByRole: a.appliedByRole,
        appliedAt: a.appliedAt,
        outcomeCheckDueAt: a.outcomeCheckDueAt,
        outcomeVerdict: a.outcome?.verdict ?? null,
        outcomeRecordedAt: a.outcomeRecordedAt,
      }));
}

export function registerSupportCaseRoutes(app: FastifyInstance, deps: SupportCaseRouteDeps = {}): void {
  const db = deps.db ?? null;
  const store: SupportCaseStore = deps.store ?? (db ? new DrizzleSupportCaseStore(db as never) : new InMemorySupportCaseStore());
  const resolveAccess =
    deps.resolveAccess ?? (db ? (input: LearnerAccessInput) => resolveLearnerAccess(db as never, input) : null);
  const clock = deps.now ?? (() => new Date());

  // The assignee / backup probe uses the SAME resolver as the human routes.
  const hasAccess = resolveAccess
    ? async (probe: AccessProbe) => {
        try {
          const d = await resolveAccess({
            actorId: probe.userId,
            actorRole: probe.role,
            actorTenantId: probe.tenantId,
            learnerId: probe.learnerId,
            supportReason: `support_case:${probe.caseId}`,
          });
          return d.allow && !d.relationships.every((r) => r === "self");
        } catch {
          return false;
        }
      }
    : db
      ? makeDbAccessProbe(db as never)
      : async (probe: AccessProbe) => probe.role !== "learner"; // dev-only: claimed role, nothing else
  const service = new SupportCaseService({
    store,
    hasAccess,
    now: clock,
    ...(deps.recommendationStore
      ? {
          lookupRecommendation: async (id: string) => {
            const rec = await deps.recommendationStore!.get(id);
            return rec ? { status: rec.status, appliedReceipt: rec.appliedReceipt } : null;
          },
        }
      : {}),
  });

  function audit(req: FastifyRequest, action: string, c: { id: string; tenantId: string; learnerId: string } | null, metadata: Record<string, unknown> = {}): void {
    const ctx = req.enterpriseContext;
    void emitAuditEvent({
      tenantId: c?.tenantId ?? ctx?.tenant?.tenantId,
      actorId: ctx?.actorId,
      actorRole: ctx?.actorRole ?? "unknown",
      action,
      resourceType: "support_case",
      resourceId: c?.id,
      learnerId: c?.learnerId,
      metadata,
    });
  }

  async function learnerScope(
    req: FastifyRequest,
    reply: FastifyReply,
    learnerId: string,
    tenantId?: string,
    caseRecord?: SupportCaseRecord,
    fallbackSupportReason?: string,
  ): Promise<CaseScope | null> {
    const ctx = req.enterpriseContext;
    if (!ctx?.actorId || !ctx.actorRole) {
      void reply.code(401).send({ error: { code: "UNAUTHENTICATED", message: "Authentication required", retryable: false } });
      return null;
    }
    const actor: CaseActor = { actorId: ctx.actorId, actorRole: ctx.actorRole };
    if (ctx.actorRole === "service") {
      return { actor, relationship: "service", relationships: ["service"], isOwner: false, isAdmin: true, isService: true };
    }
    if (ctx.actorRole === "learner") {
      audit(req, "SUPPORT_CASE_ACCESS_DENIED", caseRecord ?? null, { learnerId, reason: "learner_scope" });
      void forbidden(reply, "support cases are an adult surface");
      return null;
    }
    if (tenantId && ctx.actorRole !== "platform_admin" && ctx.tenant?.tenantId !== tenantId) {
      // Foreign tenant: the record does not exist for this operator.
      audit(req, "SUPPORT_CASE_ACCESS_DENIED", caseRecord ?? null, { learnerId, reason: "cross_tenant" });
      void notFound(reply);
      return null;
    }
    let relationships: LearnerRelationship[];
    if (!resolveAccess) {
      const rel = CLAIMED_RELATIONSHIP[ctx.actorRole];
      if (!rel) {
        void forbidden(reply, "no active relationship");
        return null;
      }
      relationships = [rel];
    } else {
      const supportReason =
        typeof req.headers["x-support-reason"] === "string"
          ? (req.headers["x-support-reason"] as string)
          : CASE_ADMIN_ROLES.has(ctx.actorRole)
            ? (fallbackSupportReason ?? `support_case:${caseRecord?.id ?? learnerId}`)
            : undefined;
      const decision = await resolveAccess({
        actorId: ctx.actorId,
        actorRole: ctx.actorRole,
        actorTenantId: ctx.tenant?.tenantId,
        learnerId,
        supportReason,
      });
      if (!decision.allow) {
        audit(req, "SUPPORT_CASE_ACCESS_DENIED", caseRecord ?? null, { learnerId, reason: decision.reason });
        if (decision.reason === "learner_not_found") void notFound(reply);
        else void forbidden(reply, decision.reason);
        return null;
      }
      relationships = decision.relationships;
    }
    const usable = relationships.filter((r) => r !== "self");
    if (usable.length === 0) {
      audit(req, "SUPPORT_CASE_ACCESS_DENIED", caseRecord ?? null, { learnerId, reason: "learner_scope" });
      void forbidden(reply, "support cases are an adult surface");
      return null;
    }
    const isAdmin = usable.some((r) => ADMIN_RELATIONSHIPS.has(r));
    return {
      actor,
      relationship: usable.find((r) => ADMIN_RELATIONSHIPS.has(r)) ?? usable[0]!,
      relationships: usable,
      isOwner: false,
      isAdmin,
      isService: false,
    };
  }

  /** Case and learner-list reads share the same live relationship resolution. */
  async function scopeFor(req: FastifyRequest, reply: FastifyReply, c: SupportCaseRecord): Promise<CaseScope | null> {
    const base = await learnerScope(req, reply, c.learnerId, c.tenantId, c);
    if (!base || base.isService) return base;
    return { ...base, isOwner: c.ownerUserId === base.actor.actorId };
  }

  /**
   * Resolve a case for the authenticated actor. `actorId` is passed explicitly
   * by every handler (read from `req.enterpriseContext`) so the mutation's
   * dependence on the verified identity is visible at the route, not only
   * inside `scopeFor`.
   */
  async function loadCase(
    req: FastifyRequest,
    reply: FastifyReply,
    actorId: string | undefined,
    id: string,
  ): Promise<{ c: SupportCaseRecord; scope: CaseScope } | null> {
    if (!actorId) {
      void reply.code(401).send({ error: { code: "UNAUTHENTICATED", message: "Authentication required", retryable: false } });
      return null;
    }
    if (!UUID_RE.test(id)) {
      void notFound(reply);
      return null;
    }
    const c = await service.get(id);
    if (!c) {
      void notFound(reply);
      return null;
    }
    const scope = await scopeFor(req, reply, c);
    return scope ? { c, scope } : null;
  }

  /* -------------------------------------------------------------- */
  /* Service routes                                                   */
  /* -------------------------------------------------------------- */

  app.post("/api/support-cases/signals", { preHandler: requireServiceFrom(SIGNAL_SERVICES) }, async (req, reply) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const tenantId = String(b.tenantId ?? "");
    const learnerId = String(b.learnerId ?? "");
    const fields: Array<{ field: string; code: string }> = [];
    if (!UUID_RE.test(tenantId)) fields.push({ field: "tenantId", code: "uuid_required" });
    if (!UUID_RE.test(learnerId)) fields.push({ field: "learnerId", code: "uuid_required" });
    if (typeof b.category !== "string") fields.push({ field: "category", code: "required" });
    if (b.schoolId !== undefined && b.schoolId !== null && !UUID_RE.test(String(b.schoolId))) fields.push({ field: "schoolId", code: "uuid_required" });
    if (fields.length > 0) {
      return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "invalid signal", retryable: false, fields } });
    }
    const now = clock();
    try {
      const result = await service.ingestSignal(
        {
          tenantId,
          learnerId,
          schoolId: typeof b.schoolId === "string" ? b.schoolId : null,
          category: b.category as never,
          subjectKey: typeof b.subjectKey === "string" ? b.subjectKey : null,
          skillId: typeof b.skillId === "string" ? b.skillId : null,
          evidence: (b.evidence ?? {}) as never,
          urgency: typeof b.urgency === "string" ? b.urgency : undefined,
          safeguardingRef: typeof b.safeguardingRef === "string" ? b.safeguardingRef : null,
          source: req.enterpriseContext?.serviceName ?? "service",
        },
        now,
      );
      audit(req, result.created ? "SUPPORT_CASE_CREATED" : "SUPPORT_CASE_SIGNAL", result.case, { ...result, case: undefined });
      return reply.code(result.created ? 201 : 200).send(envelope({ ...result }, now));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post("/api/support-cases/internal/sweep", { preHandler: requireServiceToken }, async (req, reply) => {
    const b = (req.body ?? {}) as { now?: unknown };
    const now = typeof b.now === "string" && !Number.isNaN(new Date(b.now).getTime()) ? new Date(b.now) : clock();
    const result = await runSupportCaseSweepWithService(service, now, recommendationRouteLog.logger as never);
    return reply.send(envelope(result, now));
  });

  /* -------------------------------------------------------------- */
  /* Reads                                                            */
  /* -------------------------------------------------------------- */

  app.get<{ Querystring: { tenantId?: string; status?: string; ownerUserId?: string; learnerId?: string } }>(
    "/api/support-cases",
    async (req, reply) => {
      const ctx = req.enterpriseContext;
      if (!ctx?.actorId || !ctx.actorRole) {
        return reply.code(401).send({ error: { code: "UNAUTHENTICATED", message: "Authentication required", retryable: false } });
      }
      if (ctx.actorRole === "learner") return forbidden(reply, "support cases are an adult surface");
      const tenantId = req.query.tenantId ?? ctx.tenant?.tenantId ?? "";
      if (!UUID_RE.test(tenantId)) {
        return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "tenantId (uuid) is required", retryable: false, fields: [{ field: "tenantId", code: "uuid_required" }] } });
      }
      if (ctx.actorRole !== "service" && ctx.actorRole !== "platform_admin" && ctx.tenant?.tenantId !== tenantId) {
        audit(req, "SUPPORT_CASE_ACCESS_DENIED", null, { reason: "cross_tenant", tenantId });
        return notFound(reply);
      }
      const now = clock();
      const isCaseAdmin = ctx.actorRole === "service" || CASE_ADMIN_ROLES.has(ctx.actorRole);
      const rows = await store.listCases({
        tenantId,
        status: req.query.status as never,
        // Non-admins list only what they own; owning still needs access below.
        ownerUserId: isCaseAdmin ? req.query.ownerUserId : ctx.actorId,
        learnerId: req.query.learnerId,
        limit: 200,
      });
      const cases: unknown[] = [];
      for (const c of rows) {
        const scope = await silentScope(req, c);
        if (!scope) continue;
        if (!(scope.isOwner || scope.isAdmin || scope.isService)) continue;
        cases.push(projectCase(c, scope));
      }
      return reply.send(envelope({ cases }, now));
    },
  );

  app.get<{ Params: { learnerId: string } }>("/api/support-cases/learners/:learnerId", async (req, reply) => {
    const ctx = req.enterpriseContext;
    if (!ctx?.actorId || !ctx.actorRole) {
      return reply.code(401).send({ error: { code: "UNAUTHENTICATED", message: "Authentication required", retryable: false } });
    }
    const learnerId = req.params.learnerId;
    if (!UUID_RE.test(learnerId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "learnerId must be a UUID", retryable: false } });
    }
    const baseScope = await learnerScope(req, reply, learnerId, undefined, undefined, `support_case_list:${learnerId}`);
    if (!baseScope) return;
    if (baseScope.isService) return forbidden(reply, "a learner relationship is required");

    const tenantId = ctx.tenant?.tenantId;
    if (!tenantId || !UUID_RE.test(tenantId)) {
      return forbidden(reply, "a tenant-scoped learner relationship is required");
    }
    const rows = await store.listCases({ tenantId, learnerId, limit: 50 });
    const cases: unknown[] = [];
    for (const c of rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
      const scope = { ...baseScope, isOwner: c.ownerUserId === baseScope.actor.actorId };
      if (!(scope.isOwner || scope.isAdmin || scope.isService || scope.relationships.some((r) => RELATIONSHIP_HOLDERS.has(r)))) continue;
      cases.push(projectCase(c, scope));
    }
    audit(req, "SUPPORT_CASE_LEARNER_LIST", null, { learnerId, count: cases.length });
    return reply.send(envelope({ cases }, clock()));
  });

  /** scopeFor without replying — used by the list filter. */
  async function silentScope(req: FastifyRequest, c: SupportCaseRecord): Promise<CaseScope | null> {
    let refused = false;
    const sink = {
      code: () => sink,
      send: () => {
        refused = true;
        return sink;
      },
    } as unknown as FastifyReply;
    const scope = await scopeFor(req, sink, c);
    return refused ? null : scope;
  }

  app.get<{ Params: { id: string } }>("/api/support-cases/:id", async (req, reply) => {
    const loaded = await loadCase(req, reply, req.enterpriseContext?.actorId, req.params.id);
    if (!loaded) return;
    const { c, scope } = loaded;
    if (!(scope.isOwner || scope.isAdmin || scope.isService || scope.relationships.some((r) => RELATIONSHIP_HOLDERS.has(r)))) {
      return forbidden(reply, "no relationship with this learner");
    }
    const history = await service.getWithHistory(c.id);
    const full = scope.isOwner || scope.isAdmin || scope.isService;
    audit(req, "SUPPORT_CASE_READ", c, { relationship: scope.relationship, full });
    return reply.send(
      envelope(
        {
          case: projectCase(c, scope),
          events: projectEvents(history?.events ?? [], full),
          actions: projectActions(history?.actions ?? [], full),
        },
        clock(),
      ),
    );
  });

  /* -------------------------------------------------------------- */
  /* Mutations                                                        */
  /* -------------------------------------------------------------- */

  type Body = Record<string, unknown>;

  app.post<{ Params: { id: string }; Body: Body }>("/api/support-cases/:id/assign", async (req, reply) => {
    const loaded = await loadCase(req, reply, req.enterpriseContext?.actorId, req.params.id);
    if (!loaded) return;
    const { c, scope } = loaded;
    if (!(scope.isAdmin || scope.isService)) return forbidden(reply, "only tenant/school admins, SPED leads or service escalation may assign");
    try {
      const updated = await service.assign(c.id, scope.actor, req.body ?? {});
      audit(req, "SUPPORT_CASE_ASSIGNED", c, { ownerUserId: updated.ownerUserId, ownerRole: updated.ownerRole });
      return reply.send(envelope({ case: updated }, clock()));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post<{ Params: { id: string }; Body: Body }>("/api/support-cases/:id/acknowledge", async (req, reply) => {
    const loaded = await loadCase(req, reply, req.enterpriseContext?.actorId, req.params.id);
    if (!loaded) return;
    const { c, scope } = loaded;
    if (!scope.isOwner) return forbidden(reply, "only the case owner may acknowledge");
    try {
      const updated = await service.acknowledge(c.id, scope.actor, req.body ?? {});
      audit(req, "SUPPORT_CASE_ACKNOWLEDGED", c);
      return reply.send(envelope({ case: updated }, clock()));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post<{ Params: { id: string }; Body: Body }>("/api/support-cases/:id/actions", async (req, reply) => {
    const loaded = await loadCase(req, reply, req.enterpriseContext?.actorId, req.params.id);
    if (!loaded) return;
    const { c, scope } = loaded;
    const mayRecord = scope.isOwner || scope.relationships.some((r) => RELATIONSHIP_HOLDERS.has(r));
    if (!mayRecord) return forbidden(reply, "only the owner or a relationship holder may record an applied action");
    try {
      const result = await service.recordAction(c.id, scope.actor, req.body ?? {});
      audit(req, "SUPPORT_CASE_ACTION_RECORDED", c, { actionId: result.action.id, kind: result.action.kind });
      return reply.code(201).send(envelope({ case: projectCase(result.case, scope), action: result.action }, clock()));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post<{ Params: { id: string; actionId: string }; Body: Body }>("/api/support-cases/:id/actions/:actionId/outcome", async (req, reply) => {
    const loaded = await loadCase(req, reply, req.enterpriseContext?.actorId, req.params.id);
    if (!loaded) return;
    const { c, scope } = loaded;
    if (!scope.isOwner) return forbidden(reply, "only the case owner may record an outcome check");
    if (!UUID_RE.test(req.params.actionId)) return notFound(reply);
    try {
      const result = await service.recordOutcome(c.id, req.params.actionId, scope.actor, req.body ?? {});
      audit(req, "SUPPORT_CASE_OUTCOME_RECORDED", c, { actionId: result.action.id, verdict: result.action.outcome?.verdict });
      return reply.send(envelope(result, clock()));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post<{ Params: { id: string }; Body: Body }>("/api/support-cases/:id/handoff", async (req, reply) => {
    const loaded = await loadCase(req, reply, req.enterpriseContext?.actorId, req.params.id);
    if (!loaded) return;
    const { c, scope } = loaded;
    if (!(scope.isOwner || scope.isAdmin || scope.isService)) return forbidden(reply, "only the owner or an admin may hand off");
    try {
      const updated = await service.handoff(c.id, scope.actor, req.body ?? {});
      audit(req, "SUPPORT_CASE_HANDOFF", c, { toUserId: updated.ownerUserId, toRole: updated.ownerRole });
      return reply.send(envelope({ case: updated }, clock()));
    } catch (err) {
      return fail(reply, err);
    }
  });

  const handleOperation = async (
    op: "resolve" | "close" | "reopen",
    req: FastifyRequest<{ Params: { id: string }; Body: Body }>,
    reply: FastifyReply,
  ) => {
    const loaded = await loadCase(req, reply, req.enterpriseContext?.actorId, req.params.id);
    if (!loaded) return;
    const { c, scope } = loaded;
    if (!(scope.isOwner || scope.isAdmin || scope.isService)) return forbidden(reply, `only the owner or an admin may ${op}`);
    try {
      const body = req.body ?? {};
      const updated =
        op === "resolve"
          ? await service.resolve(c.id, scope.actor, body)
          : op === "close"
            ? await service.close(c.id, { ...scope.actor, isAdmin: scope.isAdmin || scope.isService }, body)
            : await service.reopen(c.id, scope.actor, body);
      audit(req, `SUPPORT_CASE_${op.toUpperCase()}D`, c, { reason: typeof body.reason === "string" ? body.reason : undefined });
      return reply.send(envelope({ case: updated }, clock()));
    } catch (err) {
      return fail(reply, err);
    }
  };

  app.post<{ Params: { id: string }; Body: Body }>("/api/support-cases/:id/resolve", (req, reply) =>
    handleOperation("resolve", req, reply));
  app.post<{ Params: { id: string }; Body: Body }>("/api/support-cases/:id/close", (req, reply) =>
    handleOperation("close", req, reply));
  app.post<{ Params: { id: string }; Body: Body }>("/api/support-cases/:id/reopen", (req, reply) =>
    handleOperation("reopen", req, reply));

  app.put<{ Params: { userId: string }; Body: Body }>("/api/support-cases/reviewers/:userId/availability", async (req, reply) => {
    const actorId = req.enterpriseContext?.actorId;
    const actorRole = req.enterpriseContext?.actorRole;
    if (!actorId || !actorRole) {
      return reply.code(401).send({ error: { code: "UNAUTHENTICATED", message: "Authentication required", retryable: false } });
    }
    const tenantId = req.enterpriseContext?.tenant?.tenantId;
    if (!tenantId || !UUID_RE.test(tenantId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "tenant context required", retryable: false } });
    }
    const self = actorId === req.params.userId;
    if (!self && !CASE_ADMIN_ROLES.has(actorRole) && actorRole !== "service") {
      return forbidden(reply, "only the reviewer or an admin may set availability");
    }
    if (actorRole === "learner") return forbidden(reply, "support cases are an adult surface");
    try {
      const availability = await service.setAvailability(tenantId, req.params.userId, { actorId, actorRole }, req.body ?? {});
      audit(req, "SUPPORT_CASE_REVIEWER_AVAILABILITY", null, { userId: req.params.userId, status: availability.status });
      return reply.send(envelope({ availability }, clock()));
    } catch (err) {
      return fail(reply, err);
    }
  });
}
