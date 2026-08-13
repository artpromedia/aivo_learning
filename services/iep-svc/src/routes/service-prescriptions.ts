/**
 * Service-prescription creation on a DRAFT version — mirrors
 * `routes/goals.ts`'s draft-only 409 discipline and content-hash re-stamp.
 *
 * `lib/apply-saga-executors.ts`'s `add_service_prescription` patch kind
 * already covers adding a service line to an AMENDMENT (an already-active
 * plan getting a new version through the recommendation → decision →
 * apply-saga chain); there was no route to add the FIRST service
 * prescription to an initial (non-amendment) draft version, yet
 * FB-SEC-SPECIAL-ED (`domain/compliance/packs/federal-baseline.ts`) is a
 * BLOCKING activation-gate check that requires at least one
 * `category: "special_education"` line to exist.
 */
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedIepVersions, spedServicePrescriptions, type Database } from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { computeVersionContentHash } from "../lib/version-content.js";
import { createIepServicePrescriptionSchema, listIepVersionServicePrescriptionsSchema } from "./schemas.js";

interface ServicePrescriptionBody {
  serviceType: string;
  category: "special_education" | "related_service" | "supplementary";
  providerRole: string;
  providerId?: string;
  frequencyCount: number;
  frequencyPeriod: "daily" | "weekly" | "biweekly" | "monthly";
  sessionMinutes: number;
  location: string;
  groupSize: "individual" | "small_group" | "class";
  startDate: string;
  endDate: string;
  goalIds?: string[];
  evidence?: unknown[];
}

async function loadVersion(db: Database, tenantId: string, versionId: string) {
  const [version] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, tenantId)));
  return version ?? null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function refreshContentHash(tx: any, versionId: string): Promise<void> {
  const hash = await computeVersionContentHash(tx, versionId);
  await tx.update(spedIepVersions).set({ contentHash: hash }).where(eq(spedIepVersions.id, versionId));
}

export function registerServicePrescriptionRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/versions/:versionId/service-prescriptions",
    { schema: createIepServicePrescriptionSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as ServicePrescriptionBody;

      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_service_prescription_create", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      if (version.state !== "draft") {
        return reply.status(409).send({
          error: `Version is "${version.state}" — service prescriptions may only be added on a draft version.`,
          code: "version_not_draft",
        });
      }

      const prescription = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(spedServicePrescriptions)
          .values({
            tenantId: version.tenantId,
            districtId: version.districtId,
            schoolId: version.schoolId,
            learnerId: version.learnerId,
            planId: version.planId,
            versionId: version.id,
            serviceType: body.serviceType,
            category: body.category,
            providerRole: body.providerRole,
            providerId: body.providerId,
            frequencyCount: body.frequencyCount,
            frequencyPeriod: body.frequencyPeriod,
            sessionMinutes: body.sessionMinutes,
            location: body.location,
            groupSize: body.groupSize,
            startDate: body.startDate,
            endDate: body.endDate,
            goalIds: body.goalIds ?? [],
            evidence: body.evidence ?? [],
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await refreshContentHash(tx, version.id);
        return row!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_SERVICE_PRESCRIPTION_CREATED",
        tenantId: version.tenantId,
        learnerId: version.learnerId,
        resourceId: prescription.id,
        resourceType: "sped_service_prescription",
        details: { category: body.category, serviceType: body.serviceType },
      });
      return reply.status(201).send(prescription);
    },
  );

  app.get(
    "/api/iep/versions/:versionId/service-prescriptions",
    { schema: listIepVersionServicePrescriptionsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_service_prescription_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db.select().from(spedServicePrescriptions).where(eq(spedServicePrescriptions.versionId, versionId));
      return reply.send(rows);
    },
  );
}
