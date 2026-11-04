/**
 * Baseline policy LOCKS + EXCEPTIONS (Round 2 of the customer-admin
 * redesign; doc 03: "Policy exception approve — district admin, reason yes,
 * ticket = exception id").
 *
 * Locks read model:
 *   GET /api/assessments/baseline-policy-locks
 *     Tenant-scoped aggregate over STAMPED enforcement rows (active
 *     baseline_requirement_sets × baseline_requirements with org sources).
 *     This is what "inherited policy locks" truthfully are in this system:
 *     requirements a school-side session can see but cannot waive
 *     (waiver_allowed = false). Readable by DISTRICT_ADMIN, SCHOOL_ADMIN and
 *     SPED_LEAD of the SAME tenant — separate B2B_SCHOOL tenants have no
 *     district link, so cross-tenant "inheritance" cannot honestly exist.
 *
 * Exception lifecycle:
 *   POST /api/assessments/baseline-policy-exceptions            (request)
 *   GET  /api/assessments/baseline-policy-exceptions            (list)
 *   POST /api/assessments/baseline-policy-exceptions/:id/approve (step-up)
 *   POST /api/assessments/baseline-policy-exceptions/:id/deny
 *
 * A request must point at a REAL locked row (waiver_allowed = false, org
 * source, active set, not already waived) — the console can never file an
 * exception against something that isn't actually locked. Approval is
 * DISTRICT_ADMIN + step-up `config:update` (same scope/ledger as every
 * other baseline-policy mutation) and APPLIES the waiver through the one
 * authority allowed past the lock, in the same transaction that decides
 * the request. Requester and deciders are notified through the durable
 * notification_tasks task-center (the topbar bell).
 */
import { FastifyInstance } from "fastify";
import { and, count, countDistinct, desc, eq, inArray, isNull, isNotNull, or, sql } from "drizzle-orm";
import { verifyJWT } from "@aivo/security";
import {
  baselinePolicyExceptions,
  baselinePolicyTemplates,
  baselineRequirementSets,
  baselineRequirements,
  learners,
  notificationTasks,
  users,
} from "@aivo/db";
import { emitAssessmentAudit } from "../lib/audit.js";
import { stepUpRefused } from "./baseline-policy-templates.js";
import { waiveRequirementByPolicyException } from "../services/baseline-requirement-policy.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

interface AuthClaims {
  sub: string;
  role: string;
  tenantId: string | null;
  email?: string;
}

const VIEWER_ROLES = new Set(["DISTRICT_ADMIN", "SCHOOL_ADMIN", "SPED_LEAD"]);

/** A row is CURRENTLY waived iff waived and not reinstated since. */
const notCurrentlyWaived = or(
  isNull(baselineRequirements.waivedAt),
  and(
    isNotNull(baselineRequirements.reinstatedAt),
    sql`${baselineRequirements.reinstatedAt} >= ${baselineRequirements.waivedAt}`,
  ),
);
const currentlyWaived = and(
  isNotNull(baselineRequirements.waivedAt),
  or(
    isNull(baselineRequirements.reinstatedAt),
    sql`${baselineRequirements.reinstatedAt} < ${baselineRequirements.waivedAt}`,
  ),
);

export async function registerBaselinePolicyExceptionRoutes(app: FastifyInstance) {
  const db = () => (app as any).db;

  async function authenticate(req: any, reply: any) {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
    try {
      req.user = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
    } catch {
      return reply.status(401).send({ error: "Invalid token" });
    }
  }

  /** Customer org viewer of the SAME tenant, or null (reply already sent). */
  function tenantViewer(req: any, reply: any): { user: AuthClaims; tenantId: string } | null {
    const user = req.user as AuthClaims;
    const role = String(user.role ?? "").toUpperCase();
    if (!VIEWER_ROLES.has(role) || !isUuid(user.tenantId)) {
      reply.status(403).send({ error: "Access denied" });
      return null;
    }
    return { user, tenantId: user.tenantId };
  }

  /** Durable bell notification fan-out to tenant users (best-effort). */
  async function notifyUsers(
    recipients: Array<{ id: string; role: string }>,
    n: { kind: string; title: string; body: string; path: string; dedupeKey: string; learnerId?: string | null; tenantId: string },
  ): Promise<void> {
    for (const r of recipients) {
      await db()
        .insert(notificationTasks)
        .values({
          tenantId: n.tenantId,
          learnerId: n.learnerId ?? null,
          audienceUserId: r.id,
          audienceRole: r.role.toLowerCase(),
          kind: n.kind,
          title: n.title,
          body: n.body,
          deepLink: { path: n.path },
          priority: "normal",
          dedupeKey: `${n.dedupeKey}:${r.id}`,
        })
        .onConflictDoNothing();
    }
  }

  async function tenantAdmins(tenantId: string, roles: string[]): Promise<Array<{ id: string; role: string }>> {
    return db()
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(
        and(
          eq(users.tenantId, tenantId),
          inArray(users.role, roles as Array<typeof users.$inferSelect.role>),
          isNull(users.deactivatedAt),
        ),
      );
  }

  async function loadException(id: string): Promise<any | null> {
    if (!isUuid(id)) return null;
    const [row] = await db()
      .select()
      .from(baselinePolicyExceptions)
      .where(eq(baselinePolicyExceptions.id, id))
      .limit(1);
    return row ?? null;
  }

  // ===================================================================
  // GET /api/assessments/baseline-policy-locks — tenant locks aggregate
  // ===================================================================
  app.get(
    "/api/assessments/baseline-policy-locks",
    { preHandler: authenticate },
    async (req: any, reply) => {
      const viewer = tenantViewer(req, reply);
      if (!viewer) return;
      const { tenantId } = viewer;

      const orgRows = and(
        eq(baselineRequirementSets.tenantId, tenantId),
        eq(baselineRequirementSets.status, "active"),
        inArray(baselineRequirements.source, ["district", "programme"]),
        eq(baselineRequirements.required, true),
      );

      const [[lockAgg], [waivedAgg], [pendingAgg]] = await Promise.all([
        db()
          .select({
            lockedRequirements: count(),
            learners: countDistinct(baselineRequirements.learnerId),
            policySources: countDistinct(baselineRequirementSets.sourceScopeId),
            policyVersions: countDistinct(baselineRequirementSets.policyHash),
          })
          .from(baselineRequirements)
          .innerJoin(
            baselineRequirementSets,
            eq(baselineRequirements.requirementSetId, baselineRequirementSets.id),
          )
          .where(and(orgRows, eq(baselineRequirements.waiverAllowed, false), notCurrentlyWaived)),
        db()
          .select({ waivedLocked: count() })
          .from(baselineRequirements)
          .innerJoin(
            baselineRequirementSets,
            eq(baselineRequirements.requirementSetId, baselineRequirementSets.id),
          )
          .where(and(orgRows, eq(baselineRequirements.waiverAllowed, false), currentlyWaived)),
        db()
          .select({ pending: count() })
          .from(baselinePolicyExceptions)
          .where(
            and(
              eq(baselinePolicyExceptions.tenantId, tenantId),
              eq(baselinePolicyExceptions.status, "pending"),
            ),
          ),
      ]);

      // Optional bounded row listing — the school-side "request exception"
      // flow needs REAL locked rows to point at (an exception request must
      // reference an actual requirement id, never a fabricated one). The
      // truncation is explicit: `rowsTruncated` says when there are more
      // locked rows than the page shows.
      let rows: unknown[] | undefined;
      let rowsTruncated: boolean | undefined;
      if (String(req.query?.include ?? "") === "rows") {
        const limit = Math.min(100, Math.max(1, Number(req.query?.limit ?? 25) || 25));
        const lockedRows = await db()
          .select({
            requirementId: baselineRequirements.id,
            learnerId: baselineRequirements.learnerId,
            learnerName: learners.name,
            evidenceType: baselineRequirements.evidenceType,
            source: baselineRequirements.source,
            dueAt: baselineRequirements.dueAt,
            policyHash: baselineRequirementSets.policyHash,
            pendingExceptionId: baselinePolicyExceptions.id,
          })
          .from(baselineRequirements)
          .innerJoin(
            baselineRequirementSets,
            eq(baselineRequirements.requirementSetId, baselineRequirementSets.id),
          )
          .innerJoin(learners, eq(baselineRequirements.learnerId, learners.id))
          .leftJoin(
            baselinePolicyExceptions,
            and(
              eq(baselinePolicyExceptions.requirementId, baselineRequirements.id),
              eq(baselinePolicyExceptions.status, "pending"),
            ),
          )
          .where(and(orgRows, eq(baselineRequirements.waiverAllowed, false), notCurrentlyWaived))
          .orderBy(learners.name, baselineRequirements.evidenceType)
          .limit(limit + 1);
        rowsTruncated = lockedRows.length > limit;
        rows = lockedRows.slice(0, limit);
      }

      return reply.send({
        tenantId,
        asOf: new Date().toISOString(),
        lockedRequirements: Number(lockAgg?.lockedRequirements ?? 0),
        learnersUnderOrgPolicy: Number(lockAgg?.learners ?? 0),
        policySources: Number(lockAgg?.policySources ?? 0),
        policyVersions: Number(lockAgg?.policyVersions ?? 0),
        waivedLockedRequirements: Number(waivedAgg?.waivedLocked ?? 0),
        pendingExceptions: Number(pendingAgg?.pending ?? 0),
        ...(rows !== undefined ? { rows, rowsTruncated } : {}),
      });
    },
  );

  // ===================================================================
  // POST /api/assessments/baseline-policy-exceptions — file a request
  // ===================================================================
  app.post(
    "/api/assessments/baseline-policy-exceptions",
    { preHandler: authenticate },
    async (req: any, reply) => {
      const viewer = tenantViewer(req, reply);
      if (!viewer) return;
      const { user, tenantId } = viewer;
      const body = (req.body ?? {}) as { requirementId?: string; reason?: string };
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
      if (!isUuid(body.requirementId)) {
        return reply.status(400).send({ error: "requirementId required" });
      }
      if (reason.length < 3) return reply.status(400).send({ error: "reason required" });
      if (!isUuid(user.sub)) return reply.status(403).send({ error: "Access denied" });

      // The lock must be REAL: an org-mandated, non-waivable, not-yet-waived
      // requirement on an ACTIVE set for a learner of THIS tenant.
      const [target] = await db()
        .select({
          requirementId: baselineRequirements.id,
          learnerId: baselineRequirements.learnerId,
          source: baselineRequirements.source,
          waiverAllowed: baselineRequirements.waiverAllowed,
          waivedAt: baselineRequirements.waivedAt,
          reinstatedAt: baselineRequirements.reinstatedAt,
          evidenceType: baselineRequirements.evidenceType,
          setStatus: baselineRequirementSets.status,
          sourceScopeId: baselineRequirementSets.sourceScopeId,
          setTenantId: baselineRequirementSets.tenantId,
        })
        .from(baselineRequirements)
        .innerJoin(
          baselineRequirementSets,
          eq(baselineRequirements.requirementSetId, baselineRequirementSets.id),
        )
        .where(eq(baselineRequirements.id, body.requirementId))
        .limit(1);
      if (!target || target.setTenantId !== tenantId) {
        return reply.status(404).send({ error: "requirement_not_found" });
      }
      if (target.setStatus !== "active") {
        return reply.status(409).send({ error: "requirement_set_not_active" });
      }
      if (target.source !== "district" && target.source !== "programme") {
        return reply.status(409).send({ error: "not_an_org_requirement" });
      }
      if (target.waiverAllowed === true) {
        return reply.status(409).send({ error: "requirement_is_waivable", hint: "use_waive" });
      }
      const waivedNow =
        target.waivedAt != null &&
        (target.reinstatedAt == null || new Date(target.reinstatedAt) < new Date(target.waivedAt));
      if (waivedNow) return reply.status(409).send({ error: "requirement_already_waived" });

      // Template lineage when the stamping scope row still resolves to one.
      let templateId: string | null = null;
      if (isUuid(target.sourceScopeId)) {
        const [tpl] = await db()
          .select({ id: baselinePolicyTemplates.id })
          .from(baselinePolicyTemplates)
          .where(eq(baselinePolicyTemplates.id, target.sourceScopeId))
          .limit(1);
        templateId = tpl?.id ?? null;
      }

      let created: any;
      try {
        [created] = await db()
          .insert(baselinePolicyExceptions)
          .values({
            tenantId,
            requirementId: target.requirementId,
            learnerId: target.learnerId,
            templateId,
            reason,
            status: "pending",
            requestedBy: user.sub,
            requestedRole: String(user.role ?? "").toUpperCase(),
          })
          .returning();
      } catch (err: any) {
        // Drizzle wraps the pg error; the SQLSTATE may sit on `cause`.
        if (String(err?.code) === "23505" || String(err?.cause?.code) === "23505") {
          return reply.status(409).send({ error: "exception_already_pending" });
        }
        throw err;
      }

      await emitAssessmentAudit({
        db: db(),
        request: req,
        eventType: "BASELINE_POLICY_EXCEPTION_REQUESTED",
        tenantId,
        learnerId: target.learnerId,
        resourceId: created.id,
        resourceType: "baseline_policy_exception",
        details: {
          requirementId: target.requirementId,
          evidenceType: target.evidenceType,
          source: target.source,
          templateId,
          reason,
        },
      });

      // Tell the deciders (best-effort — the pending row is the record).
      try {
        const deciders = await tenantAdmins(tenantId, ["DISTRICT_ADMIN"]);
        await notifyUsers(deciders, {
          tenantId,
          learnerId: target.learnerId,
          kind: "policy_exception_requested",
          title: "Policy exception requested",
          body: `A ${String(user.role ?? "").toLowerCase()} requested an exception to an org-mandated baseline requirement (${target.evidenceType}). Reason: ${reason}`,
          path: "/admin/district/baseline-policies",
          dedupeKey: `policy_exception_requested:${created.id}`,
        });
      } catch {
        /* best-effort */
      }

      return reply.status(201).send({ exception: created });
    },
  );

  // ===================================================================
  // GET /api/assessments/baseline-policy-exceptions — tenant list
  // ===================================================================
  app.get(
    "/api/assessments/baseline-policy-exceptions",
    { preHandler: authenticate },
    async (req: any, reply) => {
      const viewer = tenantViewer(req, reply);
      if (!viewer) return;
      const { tenantId } = viewer;
      const status = typeof req.query?.status === "string" ? req.query.status : null;
      const limit = Math.min(200, Math.max(1, Number(req.query?.limit ?? 100) || 100));

      const conditions = [eq(baselinePolicyExceptions.tenantId, tenantId)];
      if (status) conditions.push(eq(baselinePolicyExceptions.status, status));

      const rows = await db()
        .select({
          id: baselinePolicyExceptions.id,
          requirementId: baselinePolicyExceptions.requirementId,
          learnerId: baselinePolicyExceptions.learnerId,
          learnerName: learners.name,
          templateId: baselinePolicyExceptions.templateId,
          templateName: baselinePolicyTemplates.name,
          reason: baselinePolicyExceptions.reason,
          status: baselinePolicyExceptions.status,
          requestedBy: baselinePolicyExceptions.requestedBy,
          requestedRole: baselinePolicyExceptions.requestedRole,
          decidedBy: baselinePolicyExceptions.decidedBy,
          decidedAt: baselinePolicyExceptions.decidedAt,
          decisionReason: baselinePolicyExceptions.decisionReason,
          evidenceType: baselineRequirements.evidenceType,
          requirementSource: baselineRequirements.source,
          createdAt: baselinePolicyExceptions.createdAt,
        })
        .from(baselinePolicyExceptions)
        .innerJoin(learners, eq(baselinePolicyExceptions.learnerId, learners.id))
        .innerJoin(
          baselineRequirements,
          eq(baselinePolicyExceptions.requirementId, baselineRequirements.id),
        )
        .leftJoin(
          baselinePolicyTemplates,
          eq(baselinePolicyExceptions.templateId, baselinePolicyTemplates.id),
        )
        .where(and(...conditions))
        .orderBy(desc(baselinePolicyExceptions.createdAt))
        .limit(limit);

      return reply.send({ exceptions: rows });
    },
  );

  // ===================================================================
  // POST .../:id/approve — district admin + step-up; APPLIES the waiver
  // ===================================================================
  app.post(
    "/api/assessments/baseline-policy-exceptions/:id/approve",
    { preHandler: authenticate },
    async (req: any, reply) => {
      const user = req.user as AuthClaims;
      if (String(user.role ?? "").toUpperCase() !== "DISTRICT_ADMIN" || !isUuid(user.tenantId)) {
        return reply.status(403).send({ error: "Access denied" });
      }
      if (await stepUpRefused(req, reply)) return;
      const body = (req.body ?? {}) as { decisionReason?: string };
      const decisionReason =
        typeof body.decisionReason === "string" ? body.decisionReason.trim().slice(0, 500) : "";
      if (decisionReason.length < 3) {
        return reply.status(400).send({ error: "decisionReason required" });
      }

      const exception = await loadException((req.params as any).id);
      if (!exception || exception.tenantId !== user.tenantId) {
        return reply.status(404).send({ error: "exception_not_found" });
      }
      if (exception.status !== "pending") {
        return reply.status(409).send({ error: "exception_already_decided", status: exception.status });
      }
      const [learner] = await db()
        .select()
        .from(learners)
        .where(eq(learners.id, exception.learnerId))
        .limit(1);
      if (!learner || String(learner.tenantId) !== String(user.tenantId)) {
        return reply.status(404).send({ error: "learner_not_found" });
      }

      // Decide + apply in ONE transaction: the exception row never says
      // "approved" while the lock is still enforced, and vice versa.
      const now = new Date();
      let decided: any;
      let waiver: any;
      await db().transaction(async (tx: any) => {
        [decided] = await tx
          .update(baselinePolicyExceptions)
          .set({
            status: "approved",
            decidedBy: isUuid(user.sub) ? user.sub : null,
            decidedAt: now,
            decisionReason,
            updatedAt: now,
          })
          .where(
            and(
              eq(baselinePolicyExceptions.id, exception.id),
              eq(baselinePolicyExceptions.status, "pending"),
            ),
          )
          .returning();
        if (!decided) {
          const err: any = new Error("exception_already_decided");
          err.statusCode = 409;
          throw err;
        }
        waiver = await waiveRequirementByPolicyException(tx, {
          learner,
          actor: { sub: user.sub, role: user.role, tenantId: user.tenantId },
          requirementId: exception.requirementId,
          exceptionId: exception.id,
          reason: decisionReason,
          request: req,
        });
      });

      await emitAssessmentAudit({
        db: db(),
        request: req,
        eventType: "BASELINE_POLICY_EXCEPTION_APPROVED",
        tenantId: user.tenantId,
        learnerId: exception.learnerId,
        resourceId: exception.id,
        resourceType: "baseline_policy_exception",
        details: {
          requirementId: exception.requirementId,
          decisionReason,
          requestedBy: exception.requestedBy,
        },
      });

      // Tell the requester (best-effort).
      try {
        await notifyUsers([{ id: exception.requestedBy, role: exception.requestedRole || "school_admin" }], {
          tenantId: user.tenantId,
          learnerId: exception.learnerId,
          kind: "policy_exception_decided",
          title: "Policy exception approved",
          body: `Your policy-exception request was approved: ${decisionReason}`,
          path: "/admin/school/sped",
          dedupeKey: `policy_exception_decided:${exception.id}`,
        });
      } catch {
        /* best-effort */
      }

      return reply.send({
        exception: decided,
        requirement: waiver?.requirement ?? null,
        readiness: waiver?.readiness
          ? { canStart: waiver.readiness.canStart, canFinalize: waiver.readiness.canFinalize }
          : null,
      });
    },
  );

  // ===================================================================
  // POST .../:id/deny — district admin decision with reason
  // ===================================================================
  app.post(
    "/api/assessments/baseline-policy-exceptions/:id/deny",
    { preHandler: authenticate },
    async (req: any, reply) => {
      const user = req.user as AuthClaims;
      if (String(user.role ?? "").toUpperCase() !== "DISTRICT_ADMIN" || !isUuid(user.tenantId)) {
        return reply.status(403).send({ error: "Access denied" });
      }
      const body = (req.body ?? {}) as { decisionReason?: string };
      const decisionReason =
        typeof body.decisionReason === "string" ? body.decisionReason.trim().slice(0, 500) : "";
      if (decisionReason.length < 3) {
        return reply.status(400).send({ error: "decisionReason required" });
      }
      const exception = await loadException((req.params as any).id);
      if (!exception || exception.tenantId !== user.tenantId) {
        return reply.status(404).send({ error: "exception_not_found" });
      }
      const now = new Date();
      const [decided] = await db()
        .update(baselinePolicyExceptions)
        .set({
          status: "denied",
          decidedBy: isUuid(user.sub) ? user.sub : null,
          decidedAt: now,
          decisionReason,
          updatedAt: now,
        })
        .where(
          and(
            eq(baselinePolicyExceptions.id, exception.id),
            eq(baselinePolicyExceptions.status, "pending"),
          ),
        )
        .returning();
      if (!decided) {
        return reply.status(409).send({ error: "exception_already_decided", status: exception.status });
      }

      await emitAssessmentAudit({
        db: db(),
        request: req,
        eventType: "BASELINE_POLICY_EXCEPTION_DENIED",
        tenantId: user.tenantId,
        learnerId: exception.learnerId,
        resourceId: exception.id,
        resourceType: "baseline_policy_exception",
        details: {
          requirementId: exception.requirementId,
          decisionReason,
          requestedBy: exception.requestedBy,
        },
      });

      try {
        await notifyUsers([{ id: exception.requestedBy, role: exception.requestedRole || "school_admin" }], {
          tenantId: user.tenantId,
          learnerId: exception.learnerId,
          kind: "policy_exception_decided",
          title: "Policy exception denied",
          body: `Your policy-exception request was denied: ${decisionReason}`,
          path: "/admin/school/sped",
          dedupeKey: `policy_exception_decided:${exception.id}`,
        });
      } catch {
        /* best-effort */
      }

      return reply.send({ exception: decided });
    },
  );
}
