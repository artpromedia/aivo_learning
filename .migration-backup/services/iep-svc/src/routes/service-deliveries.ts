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
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedServiceDeliveries, spedServicePrescriptions, type Database } from "@aivo/db";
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

      const delivery = await db.transaction(async (tx) => {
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
            goalIds: body.goalIds ?? [],
            sourceEventId: body.sourceEventId,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .onConflictDoNothing({ target: [spedServiceDeliveries.tenantId, spedServiceDeliveries.sourceEventId] })
          .returning();

        let row = inserted[0];
        let created = true;
        if (!row) {
          created = false;
          const [existing] = await tx
            .select()
            .from(spedServiceDeliveries)
            .where(and(eq(spedServiceDeliveries.tenantId, prescription.tenantId), eq(spedServiceDeliveries.sourceEventId, body.sourceEventId)));
          row = existing;
        }
        if (created && row) {
          const missed = body.outcome.startsWith("missed_");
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
        }
        return { row: row!, created };
      });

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
