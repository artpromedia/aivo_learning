/**
 * DV2-12 (SE-03): GET /api/iep/goals/:goalId/lesson-context
 *
 * Read-only lesson practice context beside an IEP goal measured in a non-
 * probability unit (owner-approved Option A of `proposal-lesson-evidence-on-goals.md`).
 *
 * Invariants:
 * - Gated identically to goal progress reads: staff via `requireStaffOnLearner`
 *   (`iep_progress_read`, same as `routes/progress.ts:230`), and guardians via
 *   `requireGuardianOnLearner` (`routes/read-models.ts:294`) on an in-force
 *   version of the learner's plan.
 * - Writes NOTHING to `sped_observations` or any other `sped_` table; does not
 *   change progress status or progress reports.
 * - Emits `IEP_GOAL_LESSON_CONTEXT_READ` audit event.
 * - Decides `not_applicable` BEFORE calling `learning-svc` (no serving skill
 *   ref, or active measurement plan already in `mastery_probability`).
 * - Bounds the `learning-svc` call to 2 seconds max and returns HTTP 200
 *   `{ status: "unavailable", skills: [] }` when `learning-svc` is unreachable,
 *   slow, or declines (never an HTTP error for the screen).
 */
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  loadEffectiveIepVersion,
  spedGoals,
  spedMeasurementPlans,
  type Database,
} from "@aivo/db";
import { internalSenderSecret } from "@aivo/security";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { emitIepAudit } from "../lib/audit.js";
import { requireGuardianOnLearner, requireStaffOnLearner } from "../lib/authz.js";
import { isCompatibleMasteryMeasurement } from "../lib/evidence-ingestion.js";
import { resolveServingSkillRefs, type SkillRefInput } from "../lib/serving-skills.js";
import { inlineOperation } from "./schemas.js";

const LEARNING_SVC_TIMEOUT_MS = 2000;

const getGoalLessonContextSchema = {
  tags: ["Goals"],
  operationId: inlineOperation("getIepGoalLessonContext"),
  summary: "Read-only lesson practice context (estimate) beside an IEP goal measured in another unit",
  security: [{ bearerAuth: [] }],
  params: {
    type: "object",
    required: ["goalId"],
    properties: { goalId: { type: "string", format: "uuid" } },
  },
} as const;

export type GoalLessonContextReason =
  | "no_serving_skill_ref"
  | "already_measured_in_mastery_probability"
  | "consent_or_hold"
  | "service_unavailable";

export interface GoalLessonContextSkillWire {
  skillGraphId: string;
  skillId: string;
  title: string;
  /** BKT mastery probability in [0, 1], or null when unpracticed. */
  estimate: number | null;
  computedAt: string | null;
  independentCompletions30d: number;
  lastPracticedAt: string | null;
}

export interface GoalLessonContextResponseWire {
  status: "ready" | "not_applicable" | "no_lesson_data" | "unavailable";
  reason?: GoalLessonContextReason;
  skills: GoalLessonContextSkillWire[];
}

export function registerLessonContextRoutes(app: FastifyInstance, db: Database): void {
  app.get(
    "/api/iep/goals/:goalId/lesson-context",
    { schema: getGoalLessonContextSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { goalId } = req.params as { goalId: string };

      const [goal] = await db
        .select()
        .from(spedGoals)
        .where(and(eq(spedGoals.id, goalId), eq(spedGoals.tenantId, claims.tenantId ?? "")))
        .limit(1);
      if (!goal) return reply.status(404).send({ error: "Not found" });

      const reason = supportReasonFrom(req);
      const staffAccess = await requireStaffOnLearner(db, claims, goal.learnerId, "iep_progress_read", {
        supportReason: reason,
      });
      let allowed = staffAccess.allow;
      if (!allowed) {
        const guardianAccess = await requireGuardianOnLearner(db, claims, goal.learnerId, {
          supportReason: reason,
        });
        if (guardianAccess.allow && guardianAccess.learner) {
          // Parents reach goal progress through the family overview, which shows
          // only the plan version currently in force (`loadEffectiveIepVersion`).
          const selection = await loadEffectiveIepVersion(db, {
            tenantId: guardianAccess.learner.tenantId,
            learnerId: goal.learnerId,
          });
          if (selection.version && selection.version.id === goal.versionId) {
            allowed = true;
          }
        }
      }
      if (!allowed) return reply.status(403).send({ error: "Forbidden" });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_GOAL_LESSON_CONTEXT_READ",
        tenantId: goal.tenantId,
        learnerId: goal.learnerId,
        resourceId: goal.id,
        resourceType: "sped_goal",
      });

      const rawRefs = Array.isArray(goal.skillRefs) ? (goal.skillRefs as SkillRefInput[]) : [];
      const resolvedServing = resolveServingSkillRefs(rawRefs).filter((r) => r.valid && r.title !== null);
      if (resolvedServing.length === 0) {
        return reply.send({
          status: "not_applicable",
          reason: "no_serving_skill_ref",
          skills: [],
        } satisfies GoalLessonContextResponseWire);
      }

      if (goal.measurementPlanId) {
        const [planRow] = await db
          .select({ unit: spedMeasurementPlans.unit })
          .from(spedMeasurementPlans)
          .where(eq(spedMeasurementPlans.id, goal.measurementPlanId))
          .limit(1);
        if (
          planRow &&
          isCompatibleMasteryMeasurement(
            {
              sourceKind: "mastery_evidence",
              measurementUnit: "mastery_probability",
              measurementScale: "probability_0_1",
            },
            { unit: planRow.unit },
          )
        ) {
          return reply.send({
            status: "not_applicable",
            reason: "already_measured_in_mastery_probability",
            skills: [],
          } satisfies GoalLessonContextResponseWire);
        }
      }

      const learningBaseUrl = (process.env.LEARNING_SVC_URL ?? "").trim().replace(/\/+$/, "");
      const serviceToken = internalSenderSecret("INTERNAL_SERVICE_TOKEN");
      if (!learningBaseUrl || !serviceToken) {
        return reply.send({
          status: "unavailable",
          reason: "service_unavailable",
          skills: [],
        } satisfies GoalLessonContextResponseWire);
      }

      const refsParam = resolvedServing.map((r) => `${r.skillGraphId}::${r.skillId}`).join(",");
      const url =
        `${learningBaseUrl}/api/learning/internal/lesson-context` +
        `?tenantId=${encodeURIComponent(goal.tenantId)}` +
        `&learnerId=${encodeURIComponent(goal.learnerId)}` +
        `&refs=${encodeURIComponent(refsParam)}`;

      try {
        const res = await fetch(url, {
          method: "GET",
          headers: {
            accept: "application/json",
            "x-service-token": serviceToken,
            "x-internal-service": "iep-svc",
          },
          signal: AbortSignal.timeout(LEARNING_SVC_TIMEOUT_MS),
        });
        if (res.status === 409) {
          return reply.send({
            status: "not_applicable",
            reason: "consent_or_hold",
            skills: [],
          } satisfies GoalLessonContextResponseWire);
        }
        if (!res.ok) {
          return reply.send({
            status: "unavailable",
            reason: "service_unavailable",
            skills: [],
          } satisfies GoalLessonContextResponseWire);
        }
        const body = (await res.json()) as {
          skills?: Array<{
            skillGraphId: string;
            skillId: string;
            hasPractice?: boolean;
            estimate?: number | null;
            computedAt?: string | null;
            independentCompletions30d?: number;
            lastPracticedAt?: string | null;
          }>;
        };
        const returned = Array.isArray(body.skills) ? body.skills : [];
        const byKey = new Map(returned.map((s) => [`${s.skillGraphId}\0${s.skillId}`, s]));

        let anyPractice = false;
        const skills: GoalLessonContextSkillWire[] = resolvedServing.map((ref) => {
          const item = byKey.get(`${ref.skillGraphId}\0${ref.skillId}`);
          const hasPractice = Boolean(item?.hasPractice);
          if (hasPractice) anyPractice = true;
          return {
            skillGraphId: ref.skillGraphId,
            skillId: ref.skillId,
            title: ref.title!,
            estimate: hasPractice && typeof item?.estimate === "number" ? item.estimate : null,
            computedAt: hasPractice && typeof item?.computedAt === "string" ? item.computedAt : null,
            independentCompletions30d:
              hasPractice && typeof item?.independentCompletions30d === "number"
                ? item.independentCompletions30d
                : 0,
            lastPracticedAt:
              hasPractice && typeof item?.lastPracticedAt === "string" ? item.lastPracticedAt : null,
          };
        });

        return reply.send({
          status: anyPractice ? "ready" : "no_lesson_data",
          skills,
        } satisfies GoalLessonContextResponseWire);
      } catch {
        return reply.send({
          status: "unavailable",
          reason: "service_unavailable",
          skills: [],
        } satisfies GoalLessonContextResponseWire);
      }
    },
  );
}
