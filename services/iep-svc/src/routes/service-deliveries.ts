/**
 * Service-delivery (fidelity ledger) routes — `sped_service_deliveries` had
 * NO write route anywhere in wave 1 (`routes/progress.ts`'s own prior doc
 * comment said so explicitly). A provider (or their supervising staff) logs
 * one session against a prescription here; the read side
 * (`GET /api/iep/providers/me/services`, `routes/read-models.ts`) already
 * existed and is unchanged.
 *
 * Provider-cancelled sessions ALWAYS create a make-up obligation — this is
 * enforced SERVER-SIDE (`makeupRequired` is forced `true` whenever
 * `outcome === "missed_provider_cancelled"`, regardless of what the caller
 * sent), never left to a client's honesty, matching the contract rule on
 * `sped_service_deliveries` (packages/db `sped-iep-supports.ts`).
 */
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedGoals, spedServiceDeliveries, spedServicePrescriptions, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { createIepServiceDeliverySchema, listIepLearnerServiceDeliveriesSchema } from "./schemas.js";

type ServiceSessionOutcome = "delivered" | "partial" | "missed_learner_absent" | "missed_provider_cancelled" | "missed_school_closed" | "missed_other";

interface ServiceDeliveryBody {
  servicePrescriptionId: string;
  scheduledFor: string;
  outcome: ServiceSessionOutcome;
  deliveredMinutes?: number;
  learnerAttended: boolean;
  providerAttended: boolean;
  cancellationReason?: string;
  makeupRequired?: boolean;
  makeupOfDeliveryId?: string;
  note?: string;
  goalIds?: string[];
  sourceEventId: string;
}

export function registerServiceDeliveryRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/service-deliveries",
    { schema: createIepServiceDeliverySchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const body = req.body as ServiceDeliveryBody;

      const [prescription] = await db
        .select()
        .from(spedServicePrescriptions)
        .where(and(eq(spedServicePrescriptions.id, body.servicePrescriptionId), eq(spedServicePrescriptions.tenantId, claims.tenantId ?? "")));
      if (!prescription) return reply.status(404).send({ error: "Not found" });

      // Authz (`service.record`): the CURRENTLY assigned provider on this
      // exact prescription (active version, inside the effective window —
      // a lapsed assignment records nothing, red-team P0-03), or the plan's
      // case manager acting as supervisor. Never "any staff".
      const access = await authorizeIepAction(req, reply, db, "service.record", { learnerId: prescription.learnerId, planId: prescription.planId });
      if (!access) return;
      const isAssignedProvider =
        !!claims.sub && claims.sub === prescription.providerId && (access.activePrescriptionIds ?? []).includes(prescription.id);
      let supervisorId: string | undefined;
      if (!isAssignedProvider) {
        if (!access.relationships.includes("case_manager")) {
          return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
        }
        supervisorId = claims.sub;
      }

      // Provider-cancelled ⇒ makeupRequired true, ALWAYS, never a
      // client-controlled false — see module doc comment.
      const makeupRequired = body.outcome === "missed_provider_cancelled" ? true : (body.makeupRequired ?? false);

      const missed = body.outcome.startsWith("missed_");
      const minutes = body.deliveredMinutes ?? 0;
      if (missed ? minutes !== 0 : minutes <= 0 || !body.learnerAttended || !body.providerAttended) {
        return reply.status(400).send({ error: "Attendance and delivered minutes must match the session outcome." });
      }
      if (body.outcome === "missed_other" && !body.cancellationReason?.trim()) {
        return reply.status(400).send({ error: "Enter the reason for the missed session." });
      }
      const delivery = await db.transaction(async (tx) => {
        const key = and(eq(spedServiceDeliveries.tenantId, prescription.tenantId), eq(spedServiceDeliveries.sourceEventId, body.sourceEventId));
        const replay = async () => {
          const [row] = await tx.select().from(spedServiceDeliveries).where(key);
          if (!row) return null;
          if (row.servicePrescriptionId !== prescription.id || row.createdBy !== claims.sub ||
              row.outcome !== body.outcome || row.deliveredMinutes !== minutes ||
              (row.makeupOfDeliveryId ?? null) !== (body.makeupOfDeliveryId ?? null)) {
            return { error: "That session reference is already in use." } as const;
          }
          return { row, created: false } as const;
        };
        const previous = await replay();
        if (previous) return previous;
        const goalIds = [...new Set(body.goalIds ?? [])];
        if (goalIds.length) {
          const goals = await tx.select({ id: spedGoals.id }).from(spedGoals).where(and(
            eq(spedGoals.tenantId, prescription.tenantId), eq(spedGoals.learnerId, prescription.learnerId),
            eq(spedGoals.versionId, prescription.versionId), inArray(spedGoals.id, goalIds),
          ));
          if (goals.length !== goalIds.length) return { error: "Select goals from this prescription's IEP version." } as const;
        }
        if (body.makeupOfDeliveryId) {
          const [original] = await tx.select().from(spedServiceDeliveries).where(and(
            eq(spedServiceDeliveries.id, body.makeupOfDeliveryId), eq(spedServiceDeliveries.tenantId, prescription.tenantId),
            eq(spedServiceDeliveries.servicePrescriptionId, prescription.id),
          )).for("update");
          if (!original?.makeupRequired || original.makeupOfDeliveryId || missed) {
            return { error: "Select an outstanding session for this prescription." } as const;
          }
          // The original row lock serializes two providers logging the same make-up.
          const concurrentReplay = await replay();
          if (concurrentReplay) return concurrentReplay;
          const [done] = await tx.select({ minutes: sql<number>`coalesce(sum(${spedServiceDeliveries.deliveredMinutes}), 0)`.mapWith(Number) })
            .from(spedServiceDeliveries).where(and(eq(spedServiceDeliveries.tenantId, prescription.tenantId),
              eq(spedServiceDeliveries.servicePrescriptionId, prescription.id), eq(spedServiceDeliveries.makeupOfDeliveryId, original.id)));
          if (original.deliveredMinutes + done.minutes >= prescription.sessionMinutes) {
            return { error: "This service session has already been made up." } as const;
          }
        }
        const inserted = await tx
          .insert(spedServiceDeliveries)
          .values({
            tenantId: prescription.tenantId,
            districtId: prescription.districtId,
            schoolId: prescription.schoolId,
            learnerId: prescription.learnerId,
            planId: prescription.planId,
            versionId: prescription.versionId,
            servicePrescriptionId: prescription.id,
            providerId: prescription.providerId ?? claims.sub,
            supervisorId,
            scheduledFor: new Date(body.scheduledFor),
            outcome: body.outcome,
            deliveredMinutes: body.deliveredMinutes ?? 0,
            learnerAttended: body.learnerAttended,
            providerAttended: body.providerAttended,
            cancellationReason: body.cancellationReason,
            makeupRequired,
            makeupOfDeliveryId: body.makeupOfDeliveryId,
            note: body.note,
            goalIds,
            sourceEventId: body.sourceEventId,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .onConflictDoNothing({ target: [spedServiceDeliveries.tenantId, spedServiceDeliveries.sourceEventId] })
          .returning();

        const [row] = inserted;
        if (!row) {
          const result = await replay();
          if (!result) throw new Error("Could not load existing service delivery");
          return result;
        }
        await enqueueOutboxEvent(tx, {
          eventType: missed ? EVENTS.IEP_SERVICE_SESSION_MISSED : EVENTS.IEP_SERVICE_SESSION_LOGGED,
          tenantId: prescription.tenantId,
          learnerId: prescription.learnerId,
          correlationId: req.id,
          payload: {
            serviceDeliveryId: row.id,
            servicePrescriptionId: prescription.id,
            outcome: body.outcome,
            makeupRequired,
            sourceEventId: body.sourceEventId,
          },
        });
        return { row, created: true } as const;
      });

      if ("error" in delivery) return reply.status(400).send({ error: delivery.error });
      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_SERVICE_DELIVERY_LOGGED",
        tenantId: prescription.tenantId,
        learnerId: prescription.learnerId,
        resourceId: delivery.row.id,
        resourceType: "sped_service_delivery",
        details: { outcome: body.outcome, makeupRequired, servicePrescriptionId: prescription.id },
      });
      return reply.status(delivery.created ? 201 : 200).send(delivery.row);
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/service-deliveries",
    { schema: listIepLearnerServiceDeliveriesSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const { servicePrescriptionId } = req.query as { servicePrescriptionId?: string };

      // Staff (including a provider whose OWN prescription qualifies them as
      // staff on this learner — see `resolveIepLearnerAccess`'s
      // service_provider relationship) get the full learner-scoped ledger.
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_service_delivery_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db
        .select()
        .from(spedServiceDeliveries)
        .where(
          and(
            eq(spedServiceDeliveries.tenantId, claims.tenantId ?? ""),
            eq(spedServiceDeliveries.learnerId, learnerId),
            ...(servicePrescriptionId ? [eq(spedServiceDeliveries.servicePrescriptionId, servicePrescriptionId)] : []),
          ),
        )
        .orderBy(desc(spedServiceDeliveries.scheduledFor));
      return reply.send(rows);
    },
  );
}
