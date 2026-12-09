import { FastifyInstance } from "fastify";
import { eq, and, desc, inArray } from "drizzle-orm";
import {
  iepGoals,
  spedGoals,
  withTenantContext,
  therapyGoals,
  therapySessions,
  goalProgressMeasurements,
  rubricAssessmentDimensions,
  brainInsights,
  teacherInsights,
  learners,
  learnerTherapists,
} from "@aivo/db";
import { authenticateRequest, isUuid, runScoped, type AuthUser } from "../auth.js";
import {
  authorizeLearnerRead,
  listReadableLearnerIds,
  sendLearnerReadDenied,
  GOAL_MEASUREMENT_CONTRIBUTE,
  IEP_GOALS_READ,
  RUBRIC_ASSESSMENT_CONTRIBUTE,
  RUBRIC_STATE_READ,
  TEACHER_INSIGHT_CONTRIBUTE,
  THERAPY_GOAL_CONTRIBUTE,
  THERAPY_GOALS_READ,
  THERAPY_SESSION_CONTRIBUTE,
  type LearnerReadPolicy,
} from "../lib/learner-read-access.js";
import {
  computeGoalProgressStates,
  validateMeasurementInput,
  type MeasurementRow,
} from "../services/goal-progress.js";
import {
  computeRubricStates,
  validateDimensionInput,
  type RubricDimensionRow,
} from "../services/rubric-state.js";
import { partitionRosterIep } from "../lib/roster-iep.js";
import { familyIepAccessDenial } from "../lib/parent-iep-reports.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  getIepGoalsSchema,
  getTherapyGoalsSchema,
  createTherapyGoalSchema,
  createTherapySessionSchema,
  createTeacherInsightSchema,
  postGoalMeasurementSchema,
  getGoalProgressSchema,
  postRubricAssessmentSchema,
  getRubricStateSchema,
} from "./schemas.js";

/**
 * Top-level "across all my learners" read endpoints used by the web
 * caregiver / therapist dashboards (and tracked in Phase 4 backend gaps).
 *
 * The per-learner counterparts already live in `iep.ts` at
 * `/api/family/iep/:learnerId/goals`; those require parent ownership and
 * therefore cannot be reused by an invited caregiver or therapist who has
 * an accepted collaboration link but no parental ownership of the learner.
 *
 * Both endpoints respond with the shape the web pages already destructure:
 *
 *   { goals: Array<{
 *       id, learnerId, title, progressPct, targetDate?, status,
 *       category?       // therapy-goals only — domain mapped to category
 *     }>
 *   }
 */
export async function registerFamilyGoalsRoutes(app: FastifyInstance) {
  const db = (
    app as unknown as {
      db: ReturnType<typeof import("@aivo/db").createDb>;
    }
  ).db;

  /**
   * Audit A01 (C01 fix round 1, F2): every learnerId the caller may READ
   * under `policy`. This used to union ACCEPTED legacy teacher / caregiver /
   * therapist links with no canonical grant, permission key, tombstone,
   * expiry or sensitivity check — a caregiver whose canonical grant the
   * parent REVOKED still listed the child's IEP goal text through the stale
   * link. Now: ownership, plus every candidate relationship decided by
   * `authorizeLearnerRead` under the endpoint's policy (lib/learner-read-access).
   * PLATFORM_ADMIN sees the entire tenant catalogue (unchanged).
   */
  async function accessibleLearnerIds(
    claims: AuthUser,
    policy: LearnerReadPolicy,
  ): Promise<{ ok: true; learnerIds: string[] } | { ok: false; reason: "authorization_unavailable" }> {
    if (claims.role === "PLATFORM_ADMIN") {
      const rows = await runScoped(db, claims, (tx) =>
        tx.select({ id: learners.id }).from(learners).where(eq(learners.tenantId, claims.tenantId)),
      );
      return { ok: true, learnerIds: rows.map((r) => r.id) };
    }
    return listReadableLearnerIds(db, claims, policy);
  }

  app.get("/api/family/iep-goals", { schema: getIepGoalsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    try {
      const access = await accessibleLearnerIds(claims, IEP_GOALS_READ);
      if (!access.ok) throw new Error("IEP goal authorization is unavailable");
      const learnerIds = access.learnerIds;
      if (learnerIds.length === 0) return { goals: [] };
      const roster = await runScoped(db, claims, (tx) =>
        tx
          .select({ id: learners.id, tenantId: learners.tenantId })
          .from(learners)
          .where(inArray(learners.id, learnerIds)),
      );
      if (roster.length !== learnerIds.length) throw new Error("Incomplete authorized learner roster");
      const { legacy, canonical } = await partitionRosterIep(db, roster);
      const rows: {
        id: string;
        learnerId: string;
        title: string;
        progressPct: number | null;
        status: string;
        createdAt: Date;
      }[] = [];
      if (legacy.length) {
        const goals = await runScoped(db, claims, (tx) =>
          tx.select().from(iepGoals).where(inArray(iepGoals.learnerId, legacy)),
        );
        rows.push(
          ...goals.map((g) => ({
            id: g.id,
            learnerId: g.learnerId,
            title: g.goalText,
            progressPct: g.currentProgress ?? 0,
            status: g.status ?? "active",
            createdAt: g.createdAt,
          })),
        );
      }

      const allowed = new Map<string, string[]>();
      for (const [learnerId, version] of canonical) {
        const grant = await authorizeLearnerRead(db, claims, learnerId, IEP_GOALS_READ);
        if (!grant.allow) {
          if (grant.reason === "authorization_unavailable")
            throw new Error("IEP goal authorization is unavailable");
          continue;
        }
        const denial = await familyIepAccessDenial(db, claims, learnerId, grant.via);
        if (denial?.retryable) throw new Error("IEP access could not be resolved");
        if (denial) continue;
        const ids = allowed.get(version.tenantId) ?? [];
        ids.push(learnerId);
        allowed.set(version.tenantId, ids);
      }
      for (const [tenantId, ids] of allowed) {
        const goals = await withTenantContext(db, tenantId, (tx) =>
          tx
            .select({
              id: spedGoals.id,
              learnerId: spedGoals.learnerId,
              versionId: spedGoals.versionId,
              planId: spedGoals.planId,
              title: spedGoals.statement,
              createdAt: spedGoals.createdAt,
            })
            .from(spedGoals)
            .where(
              and(
                eq(spedGoals.tenantId, tenantId),
                inArray(spedGoals.learnerId, ids),
                inArray(
                  spedGoals.versionId,
                  ids.map((id) => canonical.get(id)!.versionId),
                ),
              ),
            ),
        );
        for (const goal of goals) {
          const effective = canonical.get(goal.learnerId);
          if (effective?.versionId === goal.versionId && effective.planId === goal.planId)
            rows.push({
              id: goal.id,
              learnerId: goal.learnerId,
              title: goal.title,
              progressPct: null,
              status: "active",
              createdAt: goal.createdAt,
            });
        }
      }
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id));
      return { goals: rows.map(({ createdAt, ...goal }) => goal) };
    } catch {
      return reply
        .code(503)
        .send({
          error: "IEP goals are temporarily unavailable",
          code: "iep_read_unavailable",
          retryable: true,
        });
    }
  });

  app.get(
    "/api/family/therapy-goals",
    { schema: getTherapyGoalsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const access = await accessibleLearnerIds(claims, THERAPY_GOALS_READ);
      if (!access.ok) return sendLearnerReadDenied(reply, { allow: false, reason: access.reason });
      const learnerIds = access.learnerIds;
      if (learnerIds.length === 0) return { goals: [] };

      const rows = await db
        .select()
        .from(therapyGoals)
        .where(inArray(therapyGoals.learnerId, learnerIds))
        .orderBy(desc(therapyGoals.createdAt));

      const goals = rows.map((g) => {
        // therapy_goals.current_progress is varchar — accept "75%", "75",
        // "in progress", etc. and project to a 0–100 integer.
        let progressPct = 0;
        if (typeof g.currentProgress === "string") {
          const match = g.currentProgress.match(/(\d+(?:\.\d+)?)/);
          if (match) {
            const parsed = Math.round(parseFloat(match[1]));
            progressPct = Math.max(0, Math.min(100, parsed));
          }
        }
        return {
          id: g.id,
          learnerId: g.learnerId,
          title: g.goalText,
          // Therapy domain (e.g. "speech", "occupational") maps to the
          // `category` field the dashboards render as a pill.
          category: g.domain ?? "general",
          progressPct,
          targetDate: undefined,
          status: g.status ?? "active",
        };
      });

      return { goals };
    },
  );

  app.post(
    "/api/family/therapy-goals",
    { schema: createTherapyGoalSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId, goalText, domain } = (request.body as any) || {};
      const text = typeof goalText === "string" ? goalText.trim() : "";
      if (!learnerId || !text) {
        return reply.code(400).send({ error: "learnerId and goalText are required" });
      }

      // EXPLICIT write authority (lib/learner-read-access THERAPY_GOAL_CONTRIBUTE).
      const decision = await authorizeLearnerRead(db, claims, learnerId, THERAPY_GOAL_CONTRIBUTE);
      if (!decision.allow) return sendLearnerReadDenied(reply, decision);

      const [row] = await db
        .insert(therapyGoals)
        .values({
          tenantId: claims.tenantId,
          learnerId,
          goalText: text,
          domain: typeof domain === "string" && domain ? domain : null,
          currentProgress: "0%",
          status: "active",
        })
        .returning();

      return reply.send({
        goal: {
          id: row.id,
          learnerId: row.learnerId,
          title: row.goalText,
          category: row.domain ?? "general",
          progressPct: 0,
          status: row.status ?? "active",
        },
      });
    },
  );

  /**
   * Record a therapy session note (SOAP-style). Persists into therapy_sessions
   * so the note survives — previously the mobile therapist screen faked a save.
   * Access mirrors therapy-goals: parent ownership or an accepted collaboration
   * link to the learner (PLATFORM_ADMIN sees the tenant).
   */
  app.post(
    "/api/family/therapy-sessions",
    { schema: createTherapySessionSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const body = (request.body as Record<string, unknown>) || {};
      const learnerId = typeof body.learnerId === "string" ? body.learnerId : "";
      const outcome = typeof body.outcome === "string" ? body.outcome.trim() : "";
      if (!learnerId || !outcome) {
        return reply.code(400).send({ error: "learnerId and outcome are required" });
      }

      // EXPLICIT write authority (lib/learner-read-access THERAPY_SESSION_CONTRIBUTE).
      const decision = await authorizeLearnerRead(db, claims, learnerId, THERAPY_SESSION_CONTRIBUTE);
      if (!decision.allow) return sendLearnerReadDenied(reply, decision);

      // A caseload can span households. Bind both the session and its goals
      // to the authorized learner, without disclosing which supplied id failed.
      const [learner] = await runScoped(db, claims, (tx) => tx
        .select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)).limit(1));
      if (!learner) return reply.code(403).send({ error: "learner_access_denied" });
      const goalIds: unknown[] = Array.isArray(body.goalIds) ? body.goalIds : [];
      if (!goalIds.every(isUuid)) return reply.code(400).send({ error: "invalid_therapy_goals" });
      const goalsAddressed = [...new Set(goalIds.map((id) => id.toLowerCase()))];
      if (goalsAddressed.length) {
        const matched = await db.select({ id: therapyGoals.id }).from(therapyGoals).where(and(
          eq(therapyGoals.tenantId, learner.tenantId),
          eq(therapyGoals.learnerId, learnerId),
          inArray(therapyGoals.id, goalsAddressed),
        ));
        if (matched.length !== goalsAddressed.length) return reply.code(400).send({ error: "invalid_therapy_goals" });
      }

      // Resolve the caller's therapist link to this learner when they have one
      // (therapist_id is a nullable FK — parents/admins record with null).
      const [link] = await db
        .select({ id: learnerTherapists.id })
        .from(learnerTherapists)
        .where(
          and(
            eq(learnerTherapists.tenantId, learner.tenantId),
            eq(learnerTherapists.learnerId, learnerId),
            eq(learnerTherapists.therapistUserId, claims.sub),
            eq(learnerTherapists.status, "ACCEPTED"),
          ),
        )
        .limit(1);

      const sessionDate =
        typeof body.sessionDate === "string" && body.sessionDate
          ? new Date(body.sessionDate)
          : new Date();
      const duration =
        typeof body.durationMinutes === "number" ? `${body.durationMinutes} min` : null;

      const [row] = await db
        .insert(therapySessions)
        .values({
          tenantId: learner.tenantId,
          learnerId,
          therapistId: link?.id ?? null,
          sessionDate,
          notes: outcome,
          goalsAddressed,
          // Structured SOAP-ish detail the note form captures.
          progressUpdates: {
            skillTargeted: typeof body.skillTargeted === "string" ? body.skillTargeted : "",
            method: typeof body.method === "string" ? body.method : "",
            recommendations: typeof body.recommendations === "string" ? body.recommendations : "",
          },
          duration,
        })
        .returning();

      await emitFamilyAudit({
        db,
        request,
        eventType: "THERAPY_SESSION_RECORDED",
        tenantId: learner.tenantId,
        learnerId,
        resourceId: row.id,
        details: { therapistLinked: Boolean(link?.id) },
      });

      return reply.code(201).send({ session: row });
    },
  );

  /**
   * Record a teacher's qualitative insight about a learner. The handler
   * writes to the dedicated `teacher_insights` table (the canonical record)
   * AND mirrors the row into `brain_insights` (source = "teacher") so the
   * existing learner-brain-profile readers (recommendations, etc.) keep
   * working without a migration sweep. Previously the mobile teacher
   * screen faked a save.
   */
  app.post(
    "/api/family/teacher-insights",
    { schema: createTeacherInsightSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const body = (request.body as Record<string, unknown>) || {};
      const learnerId = typeof body.learnerId === "string" ? body.learnerId : "";
      const insightText = typeof body.insightText === "string" ? body.insightText.trim() : "";
      if (!learnerId || !insightText) {
        return reply.code(400).send({ error: "learnerId and insightText are required" });
      }

      // EXPLICIT write authority (lib/learner-read-access TEACHER_INSIGHT_CONTRIBUTE).
      const decision = await authorizeLearnerRead(db, claims, learnerId, TEACHER_INSIGHT_CONTRIBUTE);
      if (!decision.allow) return sendLearnerReadDenied(reply, decision);

      const domain = typeof body.domain === "string" && body.domain ? body.domain : null;

      // Canonical write: dedicated teacher_insights row, tenant-scoped.
      const [row] = await db
        .insert(teacherInsights)
        .values({
          tenantId: claims.tenantId,
          learnerId,
          teacherUserId: claims.sub,
          insightText,
          domain,
        })
        .returning();

      // Mirror into brain_insights so existing readers (recommendations,
      // learner brain profile) see it without a separate migration.
      await db.insert(brainInsights).values({
        learnerId,
        source: "teacher",
        sourceUserId: claims.sub,
        insightText,
        domain,
      });

      await emitFamilyAudit({
        db,
        request,
        eventType: "TEACHER_INSIGHT_SUBMITTED",
        tenantId: claims.tenantId,
        learnerId,
        resourceId: row.id,
        details: { domain: row.domain ?? null, mirrored: "brain_insights" },
      });

      return reply.code(201).send({ insight: row });
    },
  );

  /**
   * GL-A6-2 — structured goal-progress capture. One measurement per POST, in
   * the contracts CLOSED measure vocabulary (compliance proxies are
   * unrepresentable); supported vs independent evidence recorded per row.
   */
  app.post<{
    Params: { goalId: string };
    Body: {
      domain?: string;
      measureKind?: string;
      value?: number;
      unit?: string;
      direction?: string;
      evidenceChannel?: string;
      isBaseline?: boolean;
      isTarget?: boolean;
      occurredAt?: string;
    };
  }>("/api/family/goals/:goalId/measurements", { schema: postGoalMeasurementSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const [goal] = await db
      .select()
      .from(therapyGoals)
      .where(eq(therapyGoals.id, request.params.goalId))
      .limit(1);
    if (!goal) return reply.code(404).send({ error: "goal not found" });

    // EXPLICIT write authority (lib/learner-read-access GOAL_MEASUREMENT_CONTRIBUTE).
    const decision = await authorizeLearnerRead(db, claims, goal.learnerId, GOAL_MEASUREMENT_CONTRIBUTE);
    if (!decision.allow) return sendLearnerReadDenied(reply, decision);

    const body = request.body ?? {};
    const issues = validateMeasurementInput(body);
    if (issues.length > 0) {
      return reply.code(400).send({
        error: {
          code: "validation-failed",
          message: "request validation failed",
          retryable: false,
          details: { issues },
        },
      });
    }

    const occurredAt = body.occurredAt ? new Date(body.occurredAt) : new Date();
    if (Number.isNaN(occurredAt.getTime())) {
      return reply.code(400).send({
        error: {
          code: "validation-failed",
          message: "occurredAt must be a valid timestamp",
          retryable: false,
        },
      });
    }

    const [row] = await db
      .insert(goalProgressMeasurements)
      .values({
        tenantId: goal.tenantId,
        learnerId: goal.learnerId,
        goalId: goal.id,
        domain: body.domain!,
        measureKind: body.measureKind!,
        value: body.value!,
        unit: body.unit!,
        direction: body.direction!,
        evidenceChannel: body.evidenceChannel!,
        isBaseline: body.isBaseline === true,
        isTarget: body.isTarget === true,
        recordedBy: claims.sub,
        occurredAt,
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "GOAL_MEASUREMENT_RECORDED",
      tenantId: goal.tenantId,
      learnerId: goal.learnerId,
      resourceId: row!.id,
      details: {
        goalId: goal.id,
        domain: body.domain,
        measureKind: body.measureKind,
        evidenceChannel: body.evidenceChannel,
      },
    });

    return reply.code(201).send({ measurement: row });
  });

  /**
   * GL-A6-2 — the LearnerGoalProgressState producer. One contract state per
   * (goal, evidence channel) with observations; rows outside the closed
   * vocabularies are excluded AND reported. Free-text legacy progress is
   * never parsed — prose stays honestly absent from machine state.
   */
  app.get<{ Params: { learnerId: string } }>(
    "/api/family/goal-progress/:learnerId",
    { schema: getGoalProgressSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params;
      const decision = await authorizeLearnerRead(db, claims, learnerId, THERAPY_GOALS_READ);
      if (!decision.allow) return sendLearnerReadDenied(reply, decision);

      const rows = await db
        .select()
        .from(goalProgressMeasurements)
        .where(eq(goalProgressMeasurements.learnerId, learnerId))
        .orderBy(goalProgressMeasurements.occurredAt);

      const { states, excluded } = computeGoalProgressStates(
        rows as unknown as MeasurementRow[],
        new Date().toISOString(),
      );
      return { states, excluded };
    },
  );

  /**
   * GL-A6-3 — score one rubric dimension. The per-dimension VECTOR is the
   * state; nothing here means an average. Idempotent per
   * (artifact, dimension, channel) — a re-score updates in place.
   */
  app.post<{
    Params: { learnerId: string };
    Body: {
      rubricId?: string;
      artifactId?: string;
      dimensionId?: string;
      level?: number;
      levelMax?: number;
      scaleLabels?: unknown;
      evidenceChannel?: string;
    };
  }>("/api/family/rubric-assessments/:learnerId", { schema: postRubricAssessmentSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { learnerId } = request.params;
    // EXPLICIT write authority (lib/learner-read-access RUBRIC_ASSESSMENT_CONTRIBUTE).
    const decision = await authorizeLearnerRead(db, claims, learnerId, RUBRIC_ASSESSMENT_CONTRIBUTE);
    if (!decision.allow) return sendLearnerReadDenied(reply, decision);
    const body = request.body ?? {};
    const issues = validateDimensionInput(body);
    if (!body.rubricId) issues.push("rubricId: required");
    if (!body.artifactId) issues.push("artifactId: required");
    if (issues.length > 0) {
      return reply.code(400).send({
        error: {
          code: "validation-failed",
          message: "request validation failed",
          retryable: false,
          details: { issues },
        },
      });
    }

    const [learner] = await db
      .select({ tenantId: learners.tenantId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    const tenantId = learner?.tenantId ?? claims.tenantId;

    const [row] = await db
      .insert(rubricAssessmentDimensions)
      .values({
        tenantId,
        learnerId,
        rubricId: body.rubricId!,
        artifactId: body.artifactId!,
        dimensionId: body.dimensionId!,
        level: body.level!,
        levelMax: body.levelMax!,
        scaleLabels: body.scaleLabels as unknown[],
        evidenceChannel: body.evidenceChannel!,
        scoredBy: claims.sub,
      })
      .onConflictDoUpdate({
        target: [
          rubricAssessmentDimensions.artifactId,
          rubricAssessmentDimensions.dimensionId,
          rubricAssessmentDimensions.evidenceChannel,
        ],
        set: {
          level: body.level!,
          levelMax: body.levelMax!,
          scaleLabels: body.scaleLabels as unknown[],
          scoredBy: claims.sub,
          scoredAt: new Date(),
        },
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "RUBRIC_DIMENSION_SCORED",
      tenantId,
      learnerId,
      resourceId: row!.id,
      details: {
        rubricId: body.rubricId,
        dimensionId: body.dimensionId,
        evidenceChannel: body.evidenceChannel,
      },
    });
    return reply.code(201).send({ dimension: row });
  });

  /**
   * GL-A6-3 — the LearnerRubricState producer. One state per
   * (artifact, channel) with the reassembled dimension vector; internally
   * inconsistent rows are excluded AND reported.
   */
  app.get<{ Params: { learnerId: string } }>(
    "/api/family/rubric-state/:learnerId",
    { schema: getRubricStateSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId } = request.params;
      const decision = await authorizeLearnerRead(db, claims, learnerId, RUBRIC_STATE_READ);
      if (!decision.allow) return sendLearnerReadDenied(reply, decision);
      const rows = await db
        .select()
        .from(rubricAssessmentDimensions)
        .where(eq(rubricAssessmentDimensions.learnerId, learnerId))
        .orderBy(rubricAssessmentDimensions.scoredAt);
      const { states, excluded } = computeRubricStates(
        rows as unknown as RubricDimensionRow[],
        new Date().toISOString(),
      );
      return { states, excluded };
    },
  );
}
