/**
 * IDEA-event routes: staff-authorized human entry of discrete IDEA process
 * events (`IdeaEvent`, contracts domain-core.ts) plus the timeline read
 * model that evaluates them.
 *
 * `POST .../idea-events` is the ONLY write path onto `sped_idea_events` —
 * every other route that touches the IDEA timeline (staff caseload,
 * meetings, consent) only ever READS this table. The write is audited and
 * outboxed exactly like every other canonical-record write in this service
 * (`lib/audit.ts` / `lib/outbox.ts`), even though `iep.idea_event.recorded`
 * is a LOCAL event name (not yet promoted to the shared `@aivo/events`
 * catalog — see `IepLocalEventName`'s doc comment) — it flows through the
 * exact same transactional outbox / drain / dead-letter machinery as every
 * catalog event.
 *
 * `GET .../timeline` is the read model: it evaluates the pure engine
 * (`domain/compliance/timeline.ts`) over the learner's FULL event log under
 * the tenant's active compliance-pack rule set (`lib/active-compliance.ts`
 * — federal baseline alone unless the tenant has activated a state/district
 * overlay), producing open + satisfied deadlines with day counts. This is
 * the ONLY authoritative source of "what's due when" — the
 * `starts_timeline_rule_id` / `starts_due_date` columns stamped on each
 * event row (below) are a best-effort convenience trail for the ONE rule
 * instance that specific event started/satisfied, never a substitute for
 * recomputing the full timeline.
 */
import { and, asc, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedIdeaEvents, spedIepPlans, type Database } from "@aivo/db";
import type { IdeaEvent } from "@aivo/iep-contracts";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { evaluateTimeline } from "../domain/compliance/timeline.js";
import { resolveActiveTimelineRules } from "../lib/active-compliance.js";
import {
  createIepIdeaEventSchema,
  getIepLearnerTimelineSchema,
  listIepLearnerIdeaEventsSchema,
} from "./schemas.js";
import { iepRouteLog } from "../lib/route-log.js";

/**
 * Row -> pure-engine `IdeaEvent` shape (Date -> RFC3339 string). Exported so
 * other read models that also feed `evaluateTimeline` (school queues'
 * overdue-deadline count, the caseload next-action list) share the exact
 * same conversion rather than re-deriving it.
 */
export function toIdeaEvent(row: typeof spedIdeaEvents.$inferSelect): IdeaEvent {
  return {
    id: row.id,
    tenantId: row.tenantId,
    districtId: row.districtId,
    schoolId: row.schoolId,
    learnerId: row.learnerId,
    planId: row.planId ?? undefined,
    eventType: row.eventType as IdeaEvent["eventType"],
    occurredAt: row.occurredAt.toISOString(),
    note: row.note ?? undefined,
    compliancePackVersionId: row.compliancePackVersionId ?? undefined,
    dataClassification: row.dataClassification as IdeaEvent["dataClassification"],
    retentionClass: row.retentionClass as IdeaEvent["retentionClass"],
    createdAt: row.createdAt.toISOString(),
    // `createdBy` is a required Uuid on the contract but a nullable column
    // on the row (system-produced rows carry no actor) — the timeline
    // engine never reads this field, so a placeholder satisfies the type
    // without asserting a false actor identity anywhere observable.
    createdBy: row.createdBy ?? "system",
    source: row.source as IdeaEvent["source"],
  };
}

export function registerIdeaEventRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/learners/:learnerId/idea-events",
    { schema: createIepIdeaEventSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as { eventType: string; occurredAt: string; note?: string; planId?: string };

      const access = await authorizeIepAction(req, reply, db, "timeline.record", { learnerId: learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      const learner = access.learner;
      if (!learner.schoolId) {
        return reply.status(400).send({ error: "Learner has no school assignment; an IDEA event requires one.", code: "no_school_assignment" });
      }

      // Default to the learner's most-recently-created plan when the caller
      // doesn't name one — a referral/evaluation-request event can legally
      // precede any plan head existing at all, so `planId` stays optional.
      let planId = body.planId;
      let compliancePackVersionId: string | undefined;
      if (planId) {
        const [plan] = await db
          .select({ id: spedIepPlans.id, compliancePackVersionId: spedIepPlans.compliancePackVersionId })
          .from(spedIepPlans)
          .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, learner.tenantId), eq(spedIepPlans.learnerId, learnerId)));
        if (!plan) return reply.status(400).send({ error: "planId does not reference a plan for this learner.", code: "plan_not_found" });
        compliancePackVersionId = plan.compliancePackVersionId ?? undefined;
      } else {
        const [plan] = await db
          .select({ id: spedIepPlans.id, compliancePackVersionId: spedIepPlans.compliancePackVersionId })
          .from(spedIepPlans)
          .where(and(eq(spedIepPlans.tenantId, learner.tenantId), eq(spedIepPlans.learnerId, learnerId)))
          .orderBy(desc(spedIepPlans.createdAt))
          .limit(1);
        planId = plan?.id;
        compliancePackVersionId = plan?.compliancePackVersionId ?? undefined;
      }

      // Best-effort convenience stamp, computed BEFORE the write: recompute
      // the FULL timeline over every event this learner already has PLUS
      // the candidate new event (id generated up front so the engine's
      // startedByEventId/satisfiedByEventId can reference it), and record
      // which single open deadline it started and which single satisfied
      // deadline it closed, if any. A start/due event that matches more
      // than one rule keeps only the first match — `GET .../timeline` below
      // is the authoritative, always-fresh source of truth; these columns
      // are an audit convenience, never re-derived from at read time.
      const newEventId = crypto.randomUUID();
      const existingRows = await db
        .select()
        .from(spedIdeaEvents)
        .where(and(eq(spedIdeaEvents.tenantId, learner.tenantId), eq(spedIdeaEvents.learnerId, learnerId)));
      const rules = await resolveActiveTimelineRules(db, learner.tenantId, { log: iepRouteLog.logger as never });
      const candidateEvent: IdeaEvent = {
        id: newEventId,
        tenantId: learner.tenantId,
        districtId: learner.tenantId,
        schoolId: learner.schoolId,
        learnerId,
        planId,
        eventType: body.eventType as IdeaEvent["eventType"],
        occurredAt: body.occurredAt,
        note: body.note,
        compliancePackVersionId,
        dataClassification: "iep_legal_record",
        retentionClass: "legal_record_retention",
        createdAt: new Date().toISOString(),
        createdBy: claims.sub,
        source: "human_entry",
      };
      const evaluation = evaluateTimeline(rules, [...existingRows.map(toIdeaEvent), candidateEvent], body.occurredAt);
      const startedDeadline = evaluation.open.find((d) => d.startedByEventId === newEventId);
      const satisfiedDeadline = evaluation.satisfied.find((d) => d.satisfiedByEventId === newEventId);

      const newEvent = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(spedIdeaEvents)
          .values({
            id: newEventId,
            tenantId: learner.tenantId,
            districtId: learner.tenantId,
            schoolId: learner.schoolId!,
            learnerId,
            planId,
            eventType: body.eventType,
            occurredAt: new Date(body.occurredAt),
            note: body.note,
            compliancePackVersionId,
            startsTimelineRuleId: startedDeadline?.ruleId,
            startsDueDate: startedDeadline?.dueDate,
            satisfiesTimelineRuleId: satisfiedDeadline?.ruleId,
            satisfiesIdeaEventId: satisfiedDeadline ? newEventId : undefined,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: "iep.idea_event.recorded",
          tenantId: learner.tenantId,
          learnerId,
          correlationId: req.id,
          payload: {
            ideaEventId: newEventId,
            eventType: body.eventType,
            occurredAt: body.occurredAt,
            planId: planId ?? null,
            startsTimelineRuleId: startedDeadline?.ruleId ?? null,
            satisfiesTimelineRuleId: satisfiedDeadline?.ruleId ?? null,
          },
        });
        return inserted!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_IDEA_EVENT_RECORDED",
        tenantId: learner.tenantId,
        learnerId,
        resourceId: newEvent.id,
        resourceType: "sped_idea_event",
        details: { eventType: body.eventType, planId: planId ?? null },
      });

      return reply.status(201).send(newEvent);
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/idea-events",
    { schema: listIepLearnerIdeaEventsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_idea_event_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow || !access.learner) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db
        .select()
        .from(spedIdeaEvents)
        .where(and(eq(spedIdeaEvents.tenantId, access.learner.tenantId), eq(spedIdeaEvents.learnerId, learnerId)))
        .orderBy(desc(spedIdeaEvents.occurredAt));

      if (access.reason === "granted_support_access") {
        await emitIepAudit({ db, request: req, eventType: "IEP_IDEA_EVENTS_READ", tenantId: access.learner.tenantId, learnerId, details: { route: "listIepLearnerIdeaEvents", count: rows.length } });
      }
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/timeline",
    { schema: getIepLearnerTimelineSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const { asOf } = (req.query as { asOf?: string }) ?? {};
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_timeline_read", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow || !access.learner) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db
        .select()
        .from(spedIdeaEvents)
        .where(and(eq(spedIdeaEvents.tenantId, access.learner.tenantId), eq(spedIdeaEvents.learnerId, learnerId)))
        .orderBy(asc(spedIdeaEvents.occurredAt));

      const rules = await resolveActiveTimelineRules(db, access.learner.tenantId, { log: iepRouteLog.logger as never });
      const asOfIso = asOf ?? new Date().toISOString();
      const evaluation = evaluateTimeline(rules, rows.map(toIdeaEvent), asOfIso);

      if (access.reason === "granted_support_access") {
        await emitIepAudit({ db, request: req, eventType: "IEP_TIMELINE_READ", tenantId: access.learner.tenantId, learnerId, details: { route: "getIepLearnerTimeline", asOf: asOfIso } });
      }
      return reply.send({ learnerId, asOf: asOfIso, ...evaluation });
    },
  );
}
