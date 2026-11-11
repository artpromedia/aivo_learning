/**
 * Goal-observation ingestion + exclusion/correction/link-assignment routes.
 *
 * Linkage/persistence is shared with the internal event consumer via
 * `lib/evidence-ingestion.ts` — see that module's doc comment for the
 * schema-driven design notes (nullable unlinked-observation links,
 * multi-goal source-event-id suffixing) this route follows. The assign-goal
 * route below is the human resolution path for a row `ingestEvidence` left
 * unlinked: it runs the SAME `resolveGoalLinks` validation an automatic
 * explicit-goal-id match would (goal must exist and have an active
 * measurement plan) rather than writing an unvalidated link.
 */
import { and, eq, isNull, or } from "drizzle-orm";
import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { spedGoalObservations, spedGoals, spedMeasurementPlans, spedTasks, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import type { IepGoal, IepGoalMeasurementPlan } from "@aivo/iep-contracts";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import {
  ingestEvidenceAtomically,
  EvidenceOwnershipError,
  EvidenceReplayConflictError,
  type EvidenceInput,
} from "../lib/evidence-ingestion.js";
import { resolveGoalLinks } from "../domain/progress/linkage.js";
import {
  assignIepObservationGoalSchema,
  correctIepObservationSchema,
  createIepObservationSchema,
  excludeIepObservationSchema,
  inlineOperation,
  listIepGoalObservationsSchema,
} from "./schemas.js";

type ObservationBody = Omit<EvidenceInput, "tenantId" | "actorId" | "recordSource" | "correlationId">;

/** A stable UUID-shaped token derived from `seed` (the correction row-key suffix must be a uuid — see `source_event_root`). */
function deterministicUuid(seed: string): string {
  const h = createHash("sha256").update(seed, "utf8").digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export function registerObservationsRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/observations",
    { schema: createIepObservationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const body = req.body as ObservationBody;

      const access = await authorizeIepAction(req, reply, db, "observation.create", { learnerId: body.learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });

      // The observer is WHO IS SIGNED IN — a fact the server holds, not a
      // field the client asserts. A person's observation is recorded as
      // theirs (so "recorded by me" readbacks find it), and a body naming
      // someone else is refused: nobody records evidence in a colleague's
      // name. A service principal (integration sync) has no personal
      // identity and keeps the observer its payload names.
      const humanActor = !!claims.sub && claims.sub !== "service";
      if (humanActor && body.observerId && body.observerId !== claims.sub) {
        await emitIepAudit({ db, request: req, eventType: "IEP_ACCESS_DENIED", tenantId: access.learner.tenantId, learnerId: body.learnerId, details: { action: "observation.create", reason: "observer_identity_mismatch" } });
        return reply.status(403).send({ error: "An observation is recorded under the signed-in observer; observerId cannot name someone else.", code: "observer_identity_mismatch" });
      }

      let result;
      try {
        // C06: this route is the transaction OWNER for a human observation.
        // `ingestEvidenceAtomically` commits the observation row(s), every
        // goal link, the unlinked-evidence task and the recorded outbox
        // event as one unit; any throw below rolls all of it back, so a
        // retry after a failure (or a lost response) finds either nothing
        // or the complete original write — never an observation without
        // its event. Audit rows are written AFTER commit, outside the unit.
        result = await ingestEvidenceAtomically(db, {
          ...body,
          // The body's observerId (already proven to be the caller, or
          // absent) adds nothing for a person and is kept out of the replay
          // identity; the row is stamped with the signed-in observer.
          observerId: humanActor ? undefined : body.observerId,
          recordObserverId: humanActor ? claims.sub : undefined,
          tenantId: access.learner.tenantId,
          actorId: claims.sub,
          recordSource: "human_entry",
          correlationId: req.id,
        });
      } catch (err) {
        if (err instanceof EvidenceOwnershipError) {
          // A supplied plan/goal or replay key belongs to a different child.
          // Audit the attempt and refuse WITHOUT echoing any private row.
          await emitIepAudit({
            db,
            request: req,
            eventType: "IEP_OBSERVATION_OWNERSHIP_DENIED",
            tenantId: access.learner.tenantId,
            learnerId: body.learnerId,
            resourceType: "sped_goal_observation",
            details: { code: err.code, sourceEventId: body.sourceEventId, planId: body.planId },
          });
          return reply.status(403).send({ error: "Evidence does not belong to this learner", code: err.code });
        }
        if (err instanceof EvidenceReplayConflictError) {
          // Same child, same sourceEventId, DIFFERENT observation payload:
          // refuse rather than answer with the original row as if the new
          // values had been accepted. Nothing was written (rolled back).
          await emitIepAudit({
            db,
            request: req,
            eventType: "IEP_OBSERVATION_REPLAY_CONFLICT",
            tenantId: access.learner.tenantId,
            learnerId: body.learnerId,
            resourceType: "sped_goal_observation",
            details: { code: err.code, sourceEventId: body.sourceEventId, planId: body.planId },
          });
          return reply
            .status(409)
            .send({ error: "sourceEventId is already recorded with a different observation payload", code: err.code });
        }
        throw err;
      }

      if (!result.linked && result.reason === "no_active_plan") {
        // Nothing was written: the learner has no active IEP plan for this
        // evidence to belong to. That is a refusal the client must see, not
        // a 200 "unlinked" that silently drops a human observation.
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_OBSERVATION_UNLINKED",
          tenantId: access.learner.tenantId,
          learnerId: body.learnerId,
          resourceType: "sped_goal_observation",
          details: { sourceEventId: body.sourceEventId, reason: result.reason, persisted: false },
        });
        return reply
          .status(422)
          .send({ error: "The learner has no active IEP plan; the observation was not recorded.", code: "no_active_plan" });
      }

      if (!result.linked) {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_OBSERVATION_UNLINKED",
          tenantId: access.learner.tenantId,
          learnerId: body.learnerId,
          resourceId: result.taskId ?? undefined,
          resourceType: "sped_task",
          details: { sourceEventId: body.sourceEventId, reason: result.reason },
        });
        if (result.taskId) {
          await emitIepAudit({
            db,
            request: req,
            eventType: "IEP_UNLINKED_EVIDENCE_TASK_CREATED",
            tenantId: access.learner.tenantId,
            learnerId: body.learnerId,
            resourceId: result.taskId,
            resourceType: "sped_task",
          });
        }
        return reply.status(200).send(result);
      }

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_OBSERVATION_RECORDED",
        tenantId: access.learner.tenantId,
        learnerId: body.learnerId,
        resourceType: "sped_goal_observation",
        details: { sourceEventId: body.sourceEventId, observationCount: result.observations.length },
      });
      return reply.status(200).send(result);
    },
  );

  /**
   * Readback by the caller's own `sourceEventId` — what a client that was
   * told "held for review" (`{ linked: false, taskId }`) polls to learn the
   * persisted id(s), whether the evidence has been linked to a goal since,
   * and which revision is in force. Staff on the learner only; an unknown
   * key and another tenant's key are the same 404.
   */
  app.get(
    "/api/iep/observations/:sourceEventId",
    {
      schema: {
        tags: ["Observations"],
        operationId: inlineOperation("getIepObservationBySourceEvent"),
        summary: "Read back the observation(s) recorded under one sourceEventId, with link state and review task",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["sourceEventId"], additionalProperties: true, properties: { sourceEventId: { type: "string", minLength: 1, maxLength: 160 } } },
        response: { 200: { type: "object", additionalProperties: true }, 403: { type: "object", additionalProperties: true }, 404: { type: "object", additionalProperties: true } },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { sourceEventId } = req.params as { sourceEventId: string };
      const rows = await db
        .select()
        .from(spedGoalObservations)
        .where(and(eq(spedGoalObservations.tenantId, claims.tenantId ?? ""), or(eq(spedGoalObservations.sourceEventRoot, sourceEventId), eq(spedGoalObservations.sourceEventId, sourceEventId))));
      if (rows.length === 0) return reply.status(404).send({ error: "Not found" });
      const learnerIds = [...new Set(rows.map((r) => r.learnerId))];
      // One producer key belongs to one learner; anything else is refused.
      if (learnerIds.length !== 1) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, learnerIds[0]!, "iep_observation_readback", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const tasks = await db
        .select({ id: spedTasks.id, state: spedTasks.state, payload: spedTasks.payload })
        .from(spedTasks)
        .where(and(eq(spedTasks.tenantId, claims.tenantId ?? ""), eq(spedTasks.learnerId, learnerIds[0]!), eq(spedTasks.kind, "unlinked_evidence_assignment")));
      const ids = new Set(rows.map((r) => r.id));
      const task = tasks.find((t) => ids.has(String((t.payload as { observationId?: string } | null)?.observationId ?? "")) || (t.payload as { sourceEventId?: string } | null)?.sourceEventId === sourceEventId) ?? null;
      return reply.send({
        sourceEventId,
        learnerId: learnerIds[0],
        linked: rows.some((r) => r.goalId !== null),
        observations: rows.map((r) => ({
          id: r.id,
          goalId: r.goalId,
          measurementPlanId: r.measurementPlanId,
          observerId: r.observerId,
          observedAt: r.observedAt.toISOString(),
          channel: r.channel,
          quality: r.quality,
          /** In force = not corrected and not excluded. */
          current: !r.supersededById && !r.excludedAt,
          supersededById: r.supersededById,
          correctionOfId: r.correctionOfId,
          excluded: !!r.excludedAt,
        })),
        reviewTask: task ? { id: task.id, state: task.state } : null,
        asOf: new Date().toISOString(),
      });
    },
  );

  app.get(
    "/api/iep/goals/:goalId/observations",
    { schema: listIepGoalObservationsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { goalId } = req.params as { goalId: string };
      const { includeExcluded } = (req.query as { includeExcluded?: boolean }) ?? {};
      const [goal] = await db.select().from(spedGoals).where(and(eq(spedGoals.id, goalId), eq(spedGoals.tenantId, claims.tenantId ?? "")));
      if (!goal) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, goal.learnerId, "iep_observation_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db.select().from(spedGoalObservations).where(eq(spedGoalObservations.goalId, goalId));
      return reply.send(includeExcluded ? rows : rows.filter((r) => !r.excludedAt));
    },
  );

  app.patch(
    "/api/iep/observations/:id/exclude",
    { schema: excludeIepObservationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const { reason } = req.body as { reason: string };

      const [obs] = await db
        .select()
        .from(spedGoalObservations)
        .where(and(eq(spedGoalObservations.id, id), eq(spedGoalObservations.tenantId, claims.tenantId ?? "")));
      if (!obs) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "observation.exclude", { learnerId: obs.learnerId, planId: obs.planId ?? undefined });
      if (!access) return;

      const [updated] = await db
        .update(spedGoalObservations)
        .set({ excludedReason: reason, excludedBy: claims.sub, excludedAt: new Date(), updatedBy: claims.sub, updatedAt: new Date() })
        .where(eq(spedGoalObservations.id, id))
        .returning();

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_OBSERVATION_EXCLUDED",
        tenantId: obs.tenantId,
        learnerId: obs.learnerId,
        resourceId: id,
        resourceType: "sped_goal_observation",
        details: { reason },
      });
      return reply.send(updated);
    },
  );

  app.post(
    "/api/iep/observations/:id/correct",
    { schema: correctIepObservationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as {
        reason: string;
        value: { raw: number; numerator?: number; denominator?: number };
        normalizedValue?: number;
        quality?: "high" | "medium" | "low";
        observedAt?: string;
        idempotencyKey?: string;
      };

      const [original] = await db
        .select()
        .from(spedGoalObservations)
        .where(and(eq(spedGoalObservations.id, id), eq(spedGoalObservations.tenantId, claims.tenantId ?? "")));
      if (!original) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "observation.correct", { learnerId: original.learnerId, planId: original.planId ?? undefined });
      if (!access) return;
      // Corrections are the observer's own, or the case manager's — a
      // colleague on the same roster never rewrites someone else's evidence.
      if (original.observerId !== claims.sub && !access.relationships.includes("case_manager")) {
        return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      }

      // The original is preserved untouched except for the supersession
      // pointer; a correction NEVER overwrites. C06: the correction row is
      // bound to its own announcing envelope (`iep.goal_observation.corrected`)
      // exactly like an ingested row is bound to its `recorded` event — the
      // envelope id is minted first, stored as `recorded_event_id`, and reused
      // for the outbox row in the same transaction, so a correction is never
      // a goal-linked row without an event (and never a reconciliation gap).
      //
      // Exactly ONE effective revision per logical observation: the original
      // is held `FOR UPDATE` and re-read inside the transaction, so two
      // corrections of the same row serialize. The second finds the row
      // already superseded and is refused (409, with the id of the current
      // revision to correct instead) — it can never fork the chain into two
      // live revisions that would both count. A retried request carrying the
      // same `idempotencyKey` gets the row its first attempt created.
      const correctedEventId = crypto.randomUUID();
      const correctionSuffix = body.idempotencyKey ? deterministicUuid(`${original.id}:${body.idempotencyKey}`) : crypto.randomUUID();
      const correctionSourceEventId = `${original.sourceEventId}:correction:${correctionSuffix}`;
      const outcome = await db.transaction(async (tx) => {
        const [held] = await tx
          .select({ supersededById: spedGoalObservations.supersededById })
          .from(spedGoalObservations)
          .where(eq(spedGoalObservations.id, original.id))
          .for("update");
        if (held?.supersededById) {
          const [successor] = await tx.select().from(spedGoalObservations).where(eq(spedGoalObservations.id, held.supersededById));
          if (successor && body.idempotencyKey && successor.sourceEventId === correctionSourceEventId) {
            return { replay: successor } as const;
          }
          // Walk to the tip so the caller is pointed at the revision in force.
          let tip = successor;
          for (let hops = 0; tip?.supersededById && hops < 64; hops += 1) {
            const [next] = await tx.select().from(spedGoalObservations).where(eq(spedGoalObservations.id, tip.supersededById));
            if (!next) break;
            tip = next;
          }
          return { alreadyCorrected: tip?.id ?? held.supersededById } as const;
        }
        const [row] = await tx
          .insert(spedGoalObservations)
          .values({
            tenantId: original.tenantId,
            districtId: original.districtId,
            schoolId: original.schoolId,
            learnerId: original.learnerId,
            planId: original.planId,
            versionId: original.versionId,
            goalId: original.goalId,
            objectiveId: original.objectiveId,
            measurementPlanId: original.measurementPlanId,
            measurementPlanVersion: original.measurementPlanVersion,
            sourceKind: original.sourceKind,
            instrument: original.instrument,
            skillRefs: original.skillRefs,
            observerId: original.observerId,
            observerRole: original.observerRole,
            setting: original.setting,
            channel: original.channel,
            supportDetail: original.supportDetail,
            accessBarriers: original.accessBarriers,
            valueRaw: body.value.raw,
            valueNumerator: body.value.numerator,
            valueDenominator: body.value.denominator,
            normalizedValue: body.normalizedValue,
            quality: body.quality ?? original.quality,
            observedAt: body.observedAt ? new Date(body.observedAt) : original.observedAt,
            evidenceArtifact: original.evidenceArtifact,
            // Row-key convention (see `source_event_root` in the schema): the
            // original ROW key plus a `:correction:<uuid>` suffix.
            sourceEventId: correctionSourceEventId,
            correctionOfId: original.id,
            correctionReason: body.reason,
            recordedEventId: correctedEventId,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await tx.update(spedGoalObservations).set({ supersededById: row!.id }).where(eq(spedGoalObservations.id, original.id));
        await enqueueOutboxEvent(tx, {
          id: correctedEventId,
          eventType: EVENTS.IEP_GOAL_OBSERVATION_CORRECTED,
          tenantId: original.tenantId,
          learnerId: original.learnerId,
          correlationId: req.id,
          payload: { observationId: row!.id, correctionOfId: original.id, goalId: original.goalId, reason: body.reason },
        });
        return { created: row! } as const;
      });
      if ("replay" in outcome) return reply.status(200).send(outcome.replay);
      if ("alreadyCorrected" in outcome) {
        return reply.status(409).send({
          error: "This observation has already been corrected — correct its current revision instead.",
          code: "observation_already_corrected",
          currentObservationId: outcome.alreadyCorrected,
        });
      }
      const correction = outcome.created;

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_OBSERVATION_CORRECTED",
        tenantId: original.tenantId,
        learnerId: original.learnerId,
        resourceId: correction.id,
        resourceType: "sped_goal_observation",
        details: { correctionOfId: original.id, reason: body.reason },
      });
      return reply.status(201).send(correction);
    },
  );

  app.patch(
    "/api/iep/observations/:id/assign-goal",
    { schema: assignIepObservationGoalSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { goalId: string; objectiveId?: string };

      const [obs] = await db
        .select()
        .from(spedGoalObservations)
        .where(and(eq(spedGoalObservations.id, id), eq(spedGoalObservations.tenantId, claims.tenantId ?? "")));
      if (!obs) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "evidence.link", { learnerId: obs.learnerId, planId: obs.planId ?? undefined });
      if (!access) return;

      if (obs.goalId) {
        return reply.status(409).send({ error: "Observation is already linked to a goal.", code: "already_linked" });
      }

      const [goal] = await db
        .select()
        .from(spedGoals)
        .where(and(eq(spedGoals.id, body.goalId), eq(spedGoals.tenantId, claims.tenantId ?? "")));
      if (!goal || goal.learnerId !== obs.learnerId) {
        return reply.status(400).send({ error: "goalId does not reference a goal for this learner.", code: "goal_not_found" });
      }

      const activePlansByGoal = new Map<string, IepGoalMeasurementPlan>();
      if (goal.measurementPlanId) {
        const [mp] = await db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.id, goal.measurementPlanId));
        if (mp) activePlansByGoal.set(goal.id, mp as unknown as IepGoalMeasurementPlan);
      }

      // Same explicit-goal-id validation path `resolveGoalLinks` runs for a
      // producer-supplied goalId — a goal with no active measurement plan
      // is refused here exactly as it would be at ingestion time.
      const resolution = resolveGoalLinks(
        { sourceEventId: obs.sourceEventId, skillRefs: [], explicitGoalId: body.goalId, explicitObjectiveId: body.objectiveId },
        [goal as unknown as IepGoal],
        activePlansByGoal,
      );
      if (resolution.outcome !== "linked") {
        return reply.status(409).send({ error: "Goal has no active team-approved measurement plan.", code: resolution.reason });
      }
      const link = resolution.links[0]!;
      const measurementPlan = activePlansByGoal.get(link.goalId)!;

      // C06: the goal link and its recorded event commit together. The link
      // update is guarded on `goal_id IS NULL` so a concurrent assignment of
      // the same unlinked row cannot link it twice or enqueue two events.
      // The goal may belong to a NEWER plan of the same learner than the one
      // the row was recorded under: `plan_id` / `version_id` are re-scoped to
      // the goal's plan, while `input_fingerprint_plan_id` (0292) is left
      // untouched so an identical retry of the ORIGINAL request still
      // replays this row instead of being refused as a payload mismatch.
      const recordedEventId = crypto.randomUUID();
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(spedGoalObservations)
          .set({
            goalId: link.goalId,
            objectiveId: link.objectiveId,
            measurementPlanId: link.measurementPlanId,
            measurementPlanVersion: measurementPlan.planVersion,
            planId: goal.planId,
            versionId: goal.versionId,
            recordedEventId,
            updatedBy: claims.sub,
            updatedAt: new Date(),
          })
          .where(and(eq(spedGoalObservations.id, id), isNull(spedGoalObservations.goalId)))
          .returning();
        if (!row) return null;
        await enqueueOutboxEvent(tx, {
          id: recordedEventId,
          eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
          tenantId: obs.tenantId,
          learnerId: obs.learnerId,
          correlationId: req.id,
          payload: { observationId: id, goalId: link.goalId, planId: goal.planId, sourceEventId: obs.sourceEventId, assigned: true },
        });
        return row;
      });
      if (!updated) {
        return reply.status(409).send({ error: "Observation is already linked to a goal.", code: "already_linked" });
      }
      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_OBSERVATION_GOAL_ASSIGNED",
        tenantId: obs.tenantId,
        learnerId: obs.learnerId,
        resourceId: id,
        resourceType: "sped_goal_observation",
        details: { goalId: link.goalId, measurementPlanId: link.measurementPlanId },
      });
      return reply.send(updated);
    },
  );
}
