/**
 * Baseline requirement-policy + readiness API (ADR 0014 Decisions 1 & 3).
 *
 *   GET  /api/assessments/baseline/:learnerId/requirements
 *   PUT  /api/assessments/baseline/:learnerId/requirements
 *   POST /api/assessments/baseline/:learnerId/requirements/:requirementId/waive
 *   POST /api/assessments/baseline/:learnerId/requirements/:requirementId/reinstate
 *   GET  /api/assessments/baseline/:learnerId/readiness
 *   GET  /api/assessments/baseline/:learnerId/readiness/history
 *   POST /api/assessments/baseline/internal/relationship-event   (service token only)
 *
 * Authorization:
 *   • Full read: parent-owner (learners.parentId), an ACCEPTED/ACTIVE
 *     learner_parents co-parent seat (equal standing), PLATFORM_ADMIN,
 *     internal SERVICE token, DISTRICT_ADMIN / SPED_LEAD / SCHOOL_ADMIN
 *     in-tenant.
 *   • Contributors (teacher/therapist/caregiver with an ACCEPTED link) may
 *     read readiness/requirements but receive ONLY their own assigned rows —
 *     never other members' identities or progress.
 *   • LEARNER tokens are always refused (403): readiness is adult-facing.
 *   • Writes (PUT / waive / reinstate): parent-owner or org scope, enforced
 *     by the policy service's source rules.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { verifyJWT, matchesLegacyInternalSecret } from "@aivo/security";
import {
  learners,
  baselineRequirements,
  baselineRequirementSets,
  baselineRequirementEvidenceLinks,
  baselineReadinessSnapshots,
  adaptiveBaselineSessions,
  learnerParents,
  learnerTeachers,
  learnerCaregivers,
  learnerTherapists,
} from "@aivo/db";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  loadBaselineReadiness,
  recomputeReadiness,
  type BaselineReadinessProjection,
  type ReadinessRequirementEntry,
} from "../services/baseline-readiness.js";
import {
  getActiveSet,
  replaceRequirements,
  waiveRequirement,
  reinstateRequirement,
  type RequirementSpec,
} from "../services/baseline-requirement-policy.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

interface AuthClaims {
  sub: string;
  role: string;
  tenantId: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

async function authenticate(req: any, reply: any) {
  const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
  const presented = req.headers["x-service-token"];
  if (matchesLegacyInternalSecret(presented, internalToken)) {
    req.user = {
      sub: `service:${req.headers["x-internal-service"] || "unknown"}`,
      role: "SERVICE",
      tenantId: "*",
    };
    return;
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

async function loadLearner(db: any, learnerId: string) {
  if (!isUuid(learnerId)) return null;
  const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  return learner ?? null;
}

type ReadAccess = "full" | "contributor" | null;

/** Read-access level for readiness/requirements GETs (fail closed). */
async function readAccessFor(db: any, user: AuthClaims, learner: any): Promise<ReadAccess> {
  const role = String(user.role ?? "").toUpperCase();
  if (role === "SERVICE" || role === "PLATFORM_ADMIN") return "full";
  if (role === "LEARNER") return null;
  if (role === "PARENT" && learner.parentId && learner.parentId === user.sub) return "full";
  // Equal-standing rule (spec §19 role matrix): an ACCEPTED/ACTIVE
  // learner_parents seat (invited co-parent / guardian) reads exactly what
  // the primary parent reads. Keyed on the seat row, not the JWT role,
  // because an invited guardian's role depends on how they registered.
  if (isUuid(user.sub)) {
    const seats = await db
      .select({ id: learnerParents.id })
      .from(learnerParents)
      .where(
        and(
          eq(learnerParents.learnerId, learner.id),
          eq(learnerParents.userId, user.sub),
          inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
        ),
      )
      .limit(1);
    if (seats.length > 0) return "full";
  }
  if (role === "PARENT") return null;
  const sameTenant =
    learner.tenantId && user.tenantId && String(user.tenantId) === String(learner.tenantId);
  if (!sameTenant) return null;
  if (role === "DISTRICT_ADMIN" || role === "SPED_LEAD" || role === "SCHOOL_ADMIN") return "full";
  const contributorTables: Record<string, { table: any; userCol: any }> = {
    TEACHER: { table: learnerTeachers, userCol: learnerTeachers.teacherUserId },
    THERAPIST: { table: learnerTherapists, userCol: learnerTherapists.therapistUserId },
    CAREGIVER: { table: learnerCaregivers, userCol: learnerCaregivers.caregiverUserId },
  };
  const contributor = contributorTables[role];
  if (contributor && isUuid(user.sub)) {
    const rows = await db
      .select({ id: contributor.table.id })
      .from(contributor.table)
      .where(
        and(
          eq(contributor.table.learnerId, learner.id),
          eq(contributor.userCol, user.sub),
          eq(contributor.table.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    return rows.length > 0 ? "contributor" : null;
  }
  return null;
}

/** Contributor projection: strip every entry that isn't the caller's own. */
function filterForContributor(
  readiness: BaselineReadinessProjection,
  sub: string,
): BaselineReadinessProjection {
  const own = (e: ReadinessRequirementEntry) => e.member?.id === sub;
  const required = readiness.required.filter(own);
  const optional = readiness.optional.filter(own);
  const ownIds = new Set(
    [...required, ...optional].map((e) => e.requirementId).filter((id): id is string => !!id),
  );
  return {
    ...readiness,
    required,
    optional,
    blockers: readiness.blockers.filter((b) => b.requirementId && ownIds.has(b.requirementId)),
    nextActions: readiness.nextActions.filter(
      (a) => a.requirementId && ownIds.has(a.requirementId),
    ),
  };
}

function serializeRequirementRow(r: any) {
  const waived =
    r.waivedAt != null &&
    (r.reinstatedAt == null || new Date(r.reinstatedAt) < new Date(r.waivedAt));
  return {
    id: r.id,
    evidenceType: r.evidenceType,
    relationshipRole: r.relationshipRole,
    relationshipId: r.relationshipId,
    assessorUserId: r.assessorUserId,
    requirementScope: r.requirementScope,
    discipline: r.discipline,
    subject: r.subject,
    required: r.required,
    dueAt: r.dueAt,
    source: r.source,
    waiverAllowed: r.waiverAllowed,
    waived,
    waivedAt: r.waivedAt,
    waiverReason: r.waiverReason,
    reinstatedAt: r.reinstatedAt,
  };
}

const learnerParamsSchema = {
  type: "object",
  required: ["learnerId"],
  properties: { learnerId: { type: "string" } },
} as const;

export async function registerBaselineRequirementRoutes(app: FastifyInstance) {
  const db = () => (app as any).db;

  // ===================================================================
  // GET /api/assessments/baseline/:learnerId/requirements
  // ===================================================================
  app.get(
    "/api/assessments/baseline/:learnerId/requirements",
    {
      schema: {
        tags: ["Baseline Readiness"],
        security: [{ bearerAuth: [] }],
        params: learnerParamsSchema,
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { learnerId } = req.params as { learnerId: string };
      const learner = await loadLearner(db(), learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      const access = await readAccessFor(db(), user, learner);
      if (!access) return reply.status(403).send({ error: "Access denied" });

      const set = await getActiveSet(db(), learner);
      let rows = await db()
        .select()
        .from(baselineRequirements)
        .where(eq(baselineRequirements.requirementSetId, set.id));
      if (access === "contributor") {
        const relIds = new Set<string>();
        for (const { table, userCol } of [
          { table: learnerTeachers, userCol: learnerTeachers.teacherUserId },
          { table: learnerTherapists, userCol: learnerTherapists.therapistUserId },
          { table: learnerCaregivers, userCol: learnerCaregivers.caregiverUserId },
          { table: learnerParents, userCol: learnerParents.userId },
        ]) {
          const rels = await db()
            .select({ id: (table as any).id })
            .from(table)
            .where(and(eq((table as any).learnerId, learner.id), eq(userCol, user.sub)));
          for (const r of rels) relIds.add(r.id);
        }
        rows = rows.filter(
          (r: any) =>
            r.assessorUserId === user.sub || (r.relationshipId && relIds.has(r.relationshipId)),
        );
      }

      return reply.send({
        learnerId: learner.id,
        requirementSet: {
          id: set.id,
          version: set.version,
          status: set.status,
          source: set.source,
          startGate: set.startGate,
          finalizeGate: set.finalizeGate,
          allowParentWaiver: set.allowParentWaiver,
          policyHash: set.policyHash,
          supersedesId: set.supersedesId,
          activatedAt: set.activatedAt,
        },
        requirements: rows.map(serializeRequirementRow),
      });
    },
  );

  // ===================================================================
  // PUT /api/assessments/baseline/:learnerId/requirements
  // ===================================================================
  app.put(
    "/api/assessments/baseline/:learnerId/requirements",
    {
      schema: {
        tags: ["Baseline Readiness"],
        security: [{ bearerAuth: [] }],
        params: learnerParamsSchema,
        body: {
          type: "object",
          required: ["requirements"],
          properties: {
            requirements: {
              type: "array",
              maxItems: 40,
              items: {
                type: "object",
                required: ["evidenceType"],
                properties: {
                  evidenceType: { type: "string" },
                  relationshipRole: { type: "string", maxLength: 16 },
                  relationshipId: { type: "string" },
                  assessorUserId: { type: "string" },
                  requirementScope: { type: "string", maxLength: 20 },
                  discipline: { type: "string", maxLength: 40 },
                  subject: { type: "string", maxLength: 60 },
                  required: { type: "boolean" },
                  dueAt: { type: "string" },
                  waiverAllowed: { type: "boolean" },
                },
                additionalProperties: false,
              },
            },
            startGate: { type: "string", enum: ["strict", "advisory"] },
            allowParentWaiver: { type: "boolean" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        requirements: RequirementSpec[];
        startGate?: "strict" | "advisory";
        allowParentWaiver?: boolean;
      };
      const learner = await loadLearner(db(), learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      // Route-level scope gate (defense-in-depth; the policy service enforces
      // its own): requirement writes are parent-of-record / org-admin /
      // service only — same-tenant enforced inside readAccessFor.
      const writeAccess = await readAccessFor(db(), user, learner);
      if (writeAccess !== "full") return reply.status(403).send({ error: "Access denied" });

      try {
        const result = await replaceRequirements(db(), {
          learner,
          actor: user,
          requirements: body.requirements ?? [],
          startGate: body.startGate,
          allowParentWaiver: body.allowParentWaiver,
          request: req as any,
        });
        await emitAssessmentAudit({
          db: db(),
          request: req,
          eventType: "BASELINE_REQUIREMENTS_REPLACED",
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          resourceId: result.set.id,
          details: {
            version: result.set.version,
            changed: result.changed,
            requirementCount: result.requirements.length,
            startGate: result.set.startGate,
          },
        });
        return reply.send({
          learnerId: learner.id,
          changed: result.changed,
          requirementSet: {
            id: result.set.id,
            version: result.set.version,
            status: "active",
            source: result.set.source,
            startGate: result.set.startGate,
            finalizeGate: result.set.finalizeGate,
            allowParentWaiver: result.set.allowParentWaiver,
            policyHash: result.set.policyHash,
            supersedesId: result.set.supersedesId,
          },
          requirements: result.requirements.map(serializeRequirementRow),
          ...(result.readiness ? { readiness: result.readiness } : {}),
        });
      } catch (err: any) {
        if (err?.statusCode === 403 || err?.statusCode === 400 || err?.statusCode === 404) {
          return reply.status(err.statusCode).send({ error: err.message });
        }
        throw err;
      }
    },
  );

  // ===================================================================
  // POST .../requirements/:requirementId/waive | /reinstate
  //
  // Registered as two LITERAL routes (not a `${action}` template loop): a
  // computed path string is invisible to the route/parity/OpenAPI scanners,
  // which reported the waive and reinstate endpoints as missing backends
  // for the web client that calls them.
  // ===================================================================
  const requirementActionSchema = {
    tags: ["Baseline Readiness"],
    security: [{ bearerAuth: [] }],
    params: {
      type: "object",
      required: ["learnerId", "requirementId"],
      properties: {
        learnerId: { type: "string" },
        requirementId: { type: "string" },
      },
    },
    body: {
      type: "object",
      properties: { reason: { type: "string", maxLength: 500 } },
      additionalProperties: false,
    },
  } as const;

  /** Shared body for the waive/reinstate handlers AFTER the route-level
   *  auth + scope gates have passed (those stay inline in each registration
   *  so the route boundary itself is auditable). */
  const performRequirementAction = async (
    action: "waive" | "reinstate",
    input: { user: AuthClaims; learner: any; requirementId: string; reason: string | null; req: any; reply: any },
  ) => {
    const { user, learner, requirementId, reason, req, reply } = input;
    try {
      const fn = action === "waive" ? waiveRequirement : reinstateRequirement;
      const result = await fn(db(), {
        learner,
        actor: user,
        requirementId,
        reason,
        request: req,
      });
      await reply.send({
        requirement: serializeRequirementRow(result.requirement),
        readiness: result.readiness,
      });
      return true; // committed — the caller records the audit event
    } catch (err: any) {
      if (err?.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
        await reply.status(err.statusCode).send({ error: err.message });
        return false; // refused — nothing happened, nothing to audit
      }
      throw err;
    }
  };

  app.post(
    "/api/assessments/baseline/:learnerId/requirements/:requirementId/waive",
    { schema: requirementActionSchema, preHandler: authenticate },
    async (req: any, reply: any) => {
      const user = (req as any).user as AuthClaims;
      const { learnerId, requirementId } = req.params as { learnerId: string; requirementId: string };
      const { reason } = (req.body ?? {}) as { reason?: string };
      const learner = await loadLearner(db(), learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!isUuid(requirementId)) return reply.status(400).send({ error: "Invalid requirementId" });
      // Scope gate: parent-of-record / org-admin / service only — same-tenant
      // enforced inside readAccessFor (defense-in-depth; the policy service
      // enforces its own).
      const access = await readAccessFor(db(), user, learner);
      if (access !== "full") return reply.status(403).send({ error: "Access denied" });
      const committed = await performRequirementAction("waive", {
        user, learner, requirementId, reason: reason ?? null, req, reply,
      });
      if (!committed) return;
      await emitAssessmentAudit({
        db: db(),
        request: req,
        eventType: "BASELINE_REQUIREMENT_WAIVED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: requirementId,
        details: { reason: reason ?? null },
      });
    },
  );

  app.post(
    "/api/assessments/baseline/:learnerId/requirements/:requirementId/reinstate",
    { schema: requirementActionSchema, preHandler: authenticate },
    async (req: any, reply: any) => {
      const user = (req as any).user as AuthClaims;
      const { learnerId, requirementId } = req.params as { learnerId: string; requirementId: string };
      const { reason } = (req.body ?? {}) as { reason?: string };
      const learner = await loadLearner(db(), learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!isUuid(requirementId)) return reply.status(400).send({ error: "Invalid requirementId" });
      // Scope gate: parent-of-record / org-admin / service only — same-tenant
      // enforced inside readAccessFor (defense-in-depth; the policy service
      // enforces its own).
      const access = await readAccessFor(db(), user, learner);
      if (access !== "full") return reply.status(403).send({ error: "Access denied" });
      const committed = await performRequirementAction("reinstate", {
        user, learner, requirementId, reason: reason ?? null, req, reply,
      });
      if (!committed) return;
      await emitAssessmentAudit({
        db: db(),
        request: req,
        eventType: "BASELINE_REQUIREMENT_REINSTATED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: requirementId,
        details: { reason: reason ?? null },
      });
    },
  );

  // ===================================================================
  // GET /api/assessments/baseline/:learnerId/readiness
  // ===================================================================
  app.get(
    "/api/assessments/baseline/:learnerId/readiness",
    {
      schema: {
        tags: ["Baseline Readiness"],
        security: [{ bearerAuth: [] }],
        params: learnerParamsSchema,
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { learnerId } = req.params as { learnerId: string };
      const learner = await loadLearner(db(), learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      const access = await readAccessFor(db(), user, learner);
      if (!access) return reply.status(403).send({ error: "Access denied" });

      // On-demand view: evaluated fresh, NOT snapshotted (snapshots persist
      // only at gate decisions / recompute events).
      const loaded = await loadBaselineReadiness(db(), { learnerId: learner.id });
      const readiness =
        access === "contributor"
          ? filterForContributor(loaded.readiness, user.sub)
          : loaded.readiness;
      return reply.send(readiness);
    },
  );

  // ===================================================================
  // GET /api/assessments/baseline/:learnerId/readiness/history
  // ===================================================================
  app.get(
    "/api/assessments/baseline/:learnerId/readiness/history",
    {
      schema: {
        tags: ["Baseline Readiness"],
        security: [{ bearerAuth: [] }],
        params: learnerParamsSchema,
        querystring: {
          type: "object",
          properties: { limit: { type: "integer", minimum: 1, maximum: 100 } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { learnerId } = req.params as { learnerId: string };
      const { limit } = (req.query ?? {}) as { limit?: number };
      const learner = await loadLearner(db(), learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      const access = await readAccessFor(db(), user, learner);
      // History exposes the full member-level evidence trail — full access only.
      if (access !== "full") return reply.status(403).send({ error: "Access denied" });

      const rows = await db()
        .select()
        .from(baselineReadinessSnapshots)
        .where(eq(baselineReadinessSnapshots.learnerId, learner.id))
        .orderBy(desc(baselineReadinessSnapshots.createdAt))
        .limit(limit ?? 20);
      return reply.send({
        learnerId: learner.id,
        snapshots: rows.map((r: any) => ({
          id: r.id,
          trigger: r.trigger,
          baselineSessionId: r.baselineSessionId,
          requirementSetId: r.requirementSetId,
          requirementSetVersion: r.requirementSetVersion,
          policyHash: r.policyHash,
          snapshotHash: r.snapshotHash,
          canStart: r.canStart,
          canFinalize: r.canFinalize,
          blockers: r.blockers,
          evidence: r.evidence,
          createdAt: r.createdAt,
        })),
      });
    },
  );

  // ===================================================================
  // POST /api/assessments/baseline/internal/relationship-event
  // ===================================================================
  // family-svc (or its durable relay) mirrors relationship lifecycle events
  // here so readiness re-derives immediately. suspended/revoked additionally
  // invalidate member-specific evidence links that no finalized baseline has
  // consumed — links are NEVER deleted, and links pinned by a finalized
  // session keep their history (the completed baseline stays replayable).
  app.post(
    "/api/assessments/baseline/internal/relationship-event",
    {
      schema: {
        tags: ["Baseline Readiness"],
        body: {
          type: "object",
          required: ["learnerId", "relationshipId", "role", "kind"],
          properties: {
            learnerId: { type: "string" },
            relationshipId: { type: "string" },
            role: { type: "string", enum: ["parent", "caregiver", "teacher", "therapist"] },
            kind: {
              type: "string",
              enum: [
                "invited",
                "accepted",
                "declined",
                "expired",
                "suspended",
                "reactivated",
                "revoked",
              ],
            },
            reason: { type: "string", maxLength: 300 },
          },
          additionalProperties: false,
        },
      },
    },
    async (req, reply) => {
      // x-service-token ONLY — no JWT path for this internal mirror.
      const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
      const presented = (req.headers as any)["x-service-token"];
      if (!matchesLegacyInternalSecret(presented, internalToken)) {
        return reply.status(401).send({ error: "service token required" });
      }
      const body = req.body as {
        learnerId: string;
        relationshipId: string;
        role: string;
        kind: string;
        reason?: string;
      };
      const learner = await loadLearner(db(), body.learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!isUuid(body.relationshipId)) {
        return reply.status(400).send({ error: "Invalid relationshipId" });
      }

      let invalidatedLinks = 0;
      if (body.kind === "suspended" || body.kind === "revoked") {
        // Requirements pinned by a FINALIZED session keep their links —
        // historical baselines are replayable forever.
        const finalizedSessions = await db()
          .select({ requirementSetId: adaptiveBaselineSessions.requirementSetId })
          .from(adaptiveBaselineSessions)
          .where(eq(adaptiveBaselineSessions.learnerId, learner.id));
        const pinnedSetIds = new Set<string>(
          finalizedSessions
            .filter((s: any) => s.requirementSetId != null)
            .map((s: any) => s.requirementSetId as string),
        );
        // Live (non-invalidated) links anchored to this relationship.
        const liveLinks = await db()
          .select({
            id: baselineRequirementEvidenceLinks.id,
            requirementId: baselineRequirementEvidenceLinks.requirementId,
          })
          .from(baselineRequirementEvidenceLinks)
          .where(
            and(
              eq(baselineRequirementEvidenceLinks.relationshipId, body.relationshipId),
              isNull(baselineRequirementEvidenceLinks.invalidatedAt),
            ),
          );
        if (liveLinks.length > 0) {
          const reqRows = await db()
            .select({
              id: baselineRequirements.id,
              requirementSetId: baselineRequirements.requirementSetId,
            })
            .from(baselineRequirements)
            .where(eq(baselineRequirements.learnerId, learner.id));
          const reqSetById = new Map<string, string>(
            reqRows.map((r: any) => [r.id as string, r.requirementSetId as string]),
          );
          const now = new Date();
          const reason = body.kind === "revoked" ? "relationship_revoked" : "relationship_suspended";
          for (const link of liveLinks) {
            const setId = reqSetById.get(link.requirementId);
            if (setId == null) continue; // another learner's requirement — untouched
            const finalized = await isSetFinalized(db(), learner.id, setId, pinnedSetIds);
            if (finalized) continue;
            await db()
              .update(baselineRequirementEvidenceLinks)
              .set({ invalidatedAt: now, invalidationReason: reason })
              .where(eq(baselineRequirementEvidenceLinks.id, link.id));
            invalidatedLinks += 1;
          }
        }
      }

      const result = await recomputeReadiness(db(), {
        learner,
        trigger: "event_recompute",
        persist: "always",
      });

      await emitAssessmentAudit({
        db: db(),
        request: req as any,
        eventType: "BASELINE_READINESS_EVALUATED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: body.relationshipId,
        resourceType: "relationship_event",
        details: {
          kind: body.kind,
          role: body.role,
          reason: body.reason ?? null,
          invalidatedLinks,
          flipped: result.flipped,
          canStart: result.loaded.readiness.canStart,
          canFinalize: result.loaded.readiness.canFinalize,
        },
      });

      return reply.send({
        recomputed: true,
        canStart: result.loaded.readiness.canStart,
        canFinalize: result.loaded.readiness.canFinalize,
        invalidatedLinks,
        flipped: result.flipped,
      });
    },
  );
}

/** A set is "finalized" when any FINALIZED session of this learner pins it. */
async function isSetFinalized(
  db: any,
  learnerId: string,
  setId: string,
  pinnedSetIds: Set<string>,
): Promise<boolean> {
  if (!pinnedSetIds.has(setId)) return false;
  const rows = await db
    .select({ finalizedAt: adaptiveBaselineSessions.finalizedAt })
    .from(adaptiveBaselineSessions)
    .where(
      and(
        eq(adaptiveBaselineSessions.learnerId, learnerId),
        eq(adaptiveBaselineSessions.requirementSetId, setId),
      ),
    );
  return rows.some((r: any) => r.finalizedAt != null);
}
