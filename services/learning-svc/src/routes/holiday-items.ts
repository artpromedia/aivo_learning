/**
 * Learner-runtime holiday-plan surface (syllabus-sync WS11):
 *
 *   GET  /api/learning/learners/:learnerId/holiday-today   — today's card
 *   POST /api/learning/holiday-plans/:planId/items/:itemId/start
 *   POST /api/learning/holiday-plans/:planId/items/:itemId/complete
 *   POST /api/learning/holiday-plans/:planId/items/:itemId/skip
 *
 * These ride the SAME transactional, idempotent domain helper the parent
 * surface uses (markHolidayPlanItem in @aivo/db) — a learner mark and a
 * parent mark are the same durable progress event, never two truths. The
 * activity itself launches through the canonical Lesson Shell (prepare with
 * holidayPlanItemId); item `start` here is the pre-launch marker the holiday
 * card fires, and the shell's complete path auto-completes the item so no
 * celebration renders before the completion write commits.
 */
import { FastifyInstance } from "fastify";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  HOLIDAY_PLAN_READ,
  appendAudit,
  auditEvents,
  authorizeLearnerRead,
  holidayLearningPlanItems,
  holidayLearningPlans,
  markHolidayPlanItem,
} from "@aivo/db";
import { extractAuth, requireLearnerAccess } from "../lib/tenant.js";
import { isTenantFlagEnabled } from "../lib/tenant-flags.js";
import {
  holidayPlanTimezone,
  isHolidayItemQuarantined,
  learnerPlanningTimezone,
  todayInTimezone,
} from "../services/holiday-target.js";
import { learningRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

const SUBJECT_TO_TUTOR: Record<string, string> = {
  math: "nova",
  reading: "sage",
  writing: "sage",
  science: "spark",
  "social-studies": "chrono",
  social_studies: "chrono",
};

function tutorForSubject(subject: string): string | null {
  return SUBJECT_TO_TUTOR[subject.trim().toLowerCase()] ?? null;
}

/**
 * FX08 / LS-A (§20): `/holiday-today` is narrowed to family plan readers +
 * learner self + named internal services. Teachers, therapists (including
 * caseload), case managers, and school/district admins receive 404.
 */
async function canReadHolidayToday(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  request: any,
  learnerId: string,
  access: { tenantId: string; relationship: string },
): Promise<boolean> {
  if (access.relationship === "self" || access.relationship === "service") {
    return true;
  }
  const allowedRelationships = new Set(["guardian", "caregiver", "platform_support"]);
  if (!allowedRelationships.has(access.relationship)) {
    return false;
  }
  const jwt = await extractAuth(request);
  if (!jwt?.sub) return false;
  const decision = await authorizeLearnerRead(
    db,
    {
      sub: jwt.sub,
      role: String(jwt.role ?? ""),
      tenantId: String(jwt.tenantId || access.tenantId),
      learnerId: typeof (jwt as { learnerId?: unknown }).learnerId === "string" ? (jwt as { learnerId: string }).learnerId : undefined,
    },
    learnerId,
    HOLIDAY_PLAN_READ,
  );
  if (!decision.allow) return false;
  return (
    decision.via === "platform_admin" ||
    decision.via === "self" ||
    decision.via === "owner" ||
    (decision.via === "grant" && decision.relationship === "caregiver")
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function registerHolidayItemRoutes(app: FastifyInstance, db: any) {
  /** Today's holiday-plan card: the ACTIVE plan's items for today (or the
   *  earliest unfinished day), server truth only. Absent plan → {plan:null}
   *  — the surface is absent, never a dead button. */
  app.get("/api/learning/learners/:learnerId/holiday-today", {
    schema: {
      tags: ["HolidayLearning"],
      operationId: "getHolidayToday",
      summary: "Today's holiday-plan activities for the learner home card",
      response: { 200: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    if (!(await canReadHolidayToday(db, request, learnerId, access))) {
      return reply.code(404).send({ error: "not_found" });
    }
    // Discovery release: the learner home's holiday activities are learning;
    // none is offered before discovery is complete (parents still manage the
    // plan itself through family-svc).
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId)) return;
    // holidayPlans flag off → the card is simply absent (plan:null) — the
    // learner home stays calm; never an error, never a dead button.
    if (!(await isTenantFlagEnabled(db, access.tenantId, "holidayPlans"))) {
      return { learnerId, plan: null };
    }
    const [plan] = await db
      .select()
      .from(holidayLearningPlans)
      .where(
        and(
          eq(holidayLearningPlans.learnerId, learnerId),
          inArray(holidayLearningPlans.status, ["ACTIVE", "PAUSED"]),
        ),
      )
      .limit(1);
    if (!plan) return { learnerId, plan: null };
    // BX08: "today" is the learner's local day — the plan's timezone, then
    // its calendar's, then the learner's planning zone, then America/Chicago
    // (the implicit plan-item lookup's order) — never UTC: at 17:00 in Los
    // Angeles on the last break day UTC is already tomorrow.
    const timezone = await holidayPlanTimezone(db, plan, () => learnerPlanningTimezone(db, learnerId));
    const today = todayInTimezone(timezone);
    // FX08 §20: once today (in the plan's timezone) is past plan.endDate,
    // the card disappears immediately without waiting for the hourly job.
    if (plan.endDate && today > String(plan.endDate)) {
      return { learnerId, plan: null };
    }
    const rawItems = await db
      .select()
      .from(holidayLearningPlanItems)
      .where(eq(holidayLearningPlanItems.planId, plan.id))
      .orderBy(asc(holidayLearningPlanItems.plannedDate), asc(holidayLearningPlanItems.orderIndex));
    const items = rawItems.filter((i: any) => !isHolidayItemQuarantined(i.adaptationPlan));
    const dates = [...new Set(items.map((i: any) => String(i.plannedDate)))].sort();
    const todayItems = items.filter((i: any) => String(i.plannedDate) === today);
    const planDay = dates.indexOf(today) + 1;
    return {
      learnerId,
      plan: {
        id: plan.id,
        status: plan.status,
        version: plan.planVersion,
        startDate: plan.startDate,
        endDate: plan.endDate,
        planDay: planDay > 0 ? planDay : null,
        planLength: dates.length,
      },
      today: todayItems.map((i: any) => ({
        id: i.id,
        subject: i.subject,
        tutorSlug: tutorForSubject(String(i.subject)),
        activityType: i.activityType,
        minutes: i.minutes,
        status: i.status,
        objectiveText:
          typeof (i.adaptationPlan as Record<string, unknown> | null)?.objectiveText === "string"
            ? String((i.adaptationPlan as Record<string, unknown>).objectiveText)
            : null,
        optional: i.requiredOrOptional === "optional",
      })),
    };
  });

  const markRoute = (action: "start" | "complete" | "skip") =>
    app.post(`/api/learning/holiday-plans/:planId/items/:itemId/${action}`, {
      schema: {
        tags: ["HolidayLearning"],
        operationId: `holidayItem${action[0].toUpperCase()}${action.slice(1)}`,
        summary: `Mark a holiday-plan item ${action}ed (idempotent, learner runtime)`,
        body: LOOSE,
        response: { 200: LOOSE, 400: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE },
      },
    }, async (request, reply) => {
      const { planId, itemId } = request.params as { planId: string; itemId: string };
      const callerJwt = await extractAuth(request);
      if (!(await isTenantFlagEnabled(db, callerJwt?.tenantId ?? null, "holidayPlans"))) {
        return reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans" });
      }
      const [plan] = await db
        .select()
        .from(holidayLearningPlans)
        .where(eq(holidayLearningPlans.id, planId));
      if (!plan) return reply.code(404).send({ error: "Plan not found" });
      const access = await requireLearnerAccess(request, reply, db, plan.learnerId, "write");
      if (!access) return;
      // Discovery release, before the mark, its progress event and replay.
      if (await holdUntilDiscoveryReleased(db, reply, plan.tenantId ?? access.tenantId, plan.learnerId)) return;
      if (!(await isTenantFlagEnabled(db, plan.tenantId ?? access.tenantId, "holidayPlans"))) {
        return reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans" });
      }
      if (action === "start") {
        const [itemRow] = await db
          .select({ adaptationPlan: holidayLearningPlanItems.adaptationPlan })
          .from(holidayLearningPlanItems)
          .where(and(eq(holidayLearningPlanItems.id, itemId), eq(holidayLearningPlanItems.planId, planId)))
          .limit(1);
        if (itemRow && isHolidayItemQuarantined(itemRow.adaptationPlan)) {
          return reply.code(409).send({
            error: "This holiday plan activity is unavailable",
            code: "holiday_item_quarantined",
          });
        }
      }
      const body = (request.body ?? {}) as { idempotencyKey?: unknown; sessionId?: unknown };
      const idempotencyKey = (
        typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()
          ? body.idempotencyKey.trim()
          : `holiday-${action}|${itemId}${typeof body.sessionId === "string" ? `|${body.sessionId}` : ""}`
      ).slice(0, 160);
      const outcome = await markHolidayPlanItem(db, {
        itemId,
        planId,
        learnerId: plan.learnerId,
        tenantId: plan.tenantId ?? null,
        action,
        movedToDate: null,
        idempotencyKey,
        actorKind: "learner",
      });
      if (!outcome.ok) {
        const status =
          outcome.code === "plan_not_found" || outcome.code === "item_not_found" ? 404 : 409;
        return reply.code(status).send({ error: outcome.message, code: outcome.code });
      }
      if (!outcome.replay) {
        // Hash-chained audit row for the durable mark (replays are no-ops —
        // the original mark already carries the trail). Audit failure must
        // not break the learner flow; the progress event IS the durable
        // record and committed transactionally inside markHolidayPlanItem.
        const auth = (request as any).auth ?? {};
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: plan.tenantId ?? null,
            userId: typeof auth.sub === "string" && auth.sub !== "service" ? auth.sub : null,
            onBehalfOfId: null,
            eventType: "HOLIDAY_PLAN_ITEM_MARKED",
            resourceType: "holiday_plan_item",
            resourceId: itemId,
            details: {
              learnerId: plan.learnerId,
              planId,
              action,
              itemStatus: outcome.itemStatus,
              callerRole: auth.role ?? null,
              actorKind: "learner",
            },
            ipAddress:
              (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
              request.ip ||
              null,
            userAgent: request.headers["user-agent"] ?? null,
          });
        } catch (err) {
          learningRouteLog.logger.warn(
            { itemId, action, err },
            "holiday item mark audit append failed",
          );
        }
      }
      return {
        marked: true,
        itemId: outcome.itemId,
        itemStatus: outcome.itemStatus,
        replay: outcome.replay,
      };
    });
  markRoute("start");
  markRoute("complete");
  markRoute("skip");
}
