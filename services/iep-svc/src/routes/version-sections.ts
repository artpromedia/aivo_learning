/**
 * Draft-version content-section routes: present levels (PLAAFP), placement/
 * LRE, assessment participation, and the five IDEA special factors — CRUD-
 * with-lineage on a DRAFT version ONLY, mirroring `routes/goals.ts` exactly:
 * once a version leaves `draft` its bound content is frozen (the activation
 * gate depends on that), so any mutation attempt on a non-draft version is a
 * 409, never a silent write, and every accepted mutation recomputes the
 * owning version's `contentHash` (`lib/version-content.ts`) so it always
 * reflects the live typed rows while the version is still mutable.
 *
 * FB-SEC-PLAAFP, FB-SEC-NONPARTICIPATION, and FB-SEC-ASSESS-ACCOM
 * (`domain/compliance/packs/federal-baseline.ts`) are BLOCKING activation-
 * gate checks that read present levels / placement / assessment
 * participation respectively — before this file, there was no route to
 * satisfy them on an initial (non-amendment) version. FB-SEC-FACTOR-* read
 * special factors but are `required` severity (non-blocking); the route is
 * shipped anyway for the same draft-content symmetry.
 */
import { checkSectionExpectedVersion, nextSectionUpdatedAt } from "../lib/section-version.js";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedAssessmentParticipation,
  spedIepVersions,
  spedPlacements,
  spedPresentLevels,
  spedSpecialFactors,
  type Database,
} from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { refreshDraftContentHash } from "../lib/draft-lock.js";
import {
  createIepAssessmentParticipationSchema,
  createIepPlacementSchema,
  createIepPresentLevelSchema,
  createIepSpecialFactorsSchema,
  listIepVersionAssessmentParticipationSchema,
  listIepVersionPlacementsSchema,
  listIepVersionPresentLevelsSchema,
  listIepVersionSpecialFactorsSchema,
  updateIepAssessmentParticipationSchema,
  updateIepPlacementSchema,
  updateIepPresentLevelSchema,
  updateIepSpecialFactorsSchema,
} from "./schemas.js";

interface PresentLevelBody {
  area: string;
  narrative: string;
  generalCurriculumImpact?: string;
  strengths?: string[];
  needs?: string[];
  parentInput?: string;
  learnerInput?: string;
  evidence?: unknown[];
}

interface PlacementBody {
  placementDescription: string;
  lreStatement: string;
  generalEducationPercent?: number;
  nonparticipationExplanation: string;
  optionsConsidered?: { option: string; rejectedReason?: string }[];
  decidedByMeetingId?: string;
}

interface AssessmentParticipationBody {
  assessmentProgram: string;
  participation: "standard" | "with_accommodations" | "alternate_assessment";
  accommodations?: string[];
  alternateAssessmentRationale?: string;
}

interface SpecialFactorsBody {
  behaviorConsidered?: boolean;
  behaviorAddressedBy?: string;
  lepConsidered?: boolean;
  lepAddressedBy?: string;
  brailleConsidered?: boolean;
  brailleAddressedBy?: string;
  communicationConsidered?: boolean;
  communicationAddressedBy?: string;
  assistiveTechnologyConsidered?: boolean;
  assistiveTechnologyAddressedBy?: string;
}

async function loadVersion(db: Database, tenantId: string, versionId: string) {
  const [version] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, tenantId)));
  return version ?? null;
}

/** Hold the version, require it to still be a draft, restamp its hash (`lib/draft-lock.ts`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function refreshContentHash(tx: any, versionId: string): Promise<void> {
  await refreshDraftContentHash(tx, versionId);
}

function draftRequiredError(state: string, noun: string) {
  return { error: `Version is "${state}" — ${noun} may only change on a draft version.`, code: "version_not_draft" };
}

export function registerVersionSectionRoutes(app: FastifyInstance, db: Database): void {
  /* ------------------------------ Present levels ----------------------------- */

  app.post(
    "/api/iep/versions/:versionId/present-levels",
    { schema: createIepPresentLevelSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as PresentLevelBody;

      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;
      if (version.state !== "draft") return reply.status(409).send(draftRequiredError(version.state, "present levels"));

      const row = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(spedPresentLevels)
          .values({
            tenantId: version.tenantId,
            districtId: version.districtId,
            schoolId: version.schoolId,
            learnerId: version.learnerId,
            planId: version.planId,
            versionId: version.id,
            area: body.area,
            narrative: body.narrative,
            generalCurriculumImpact: body.generalCurriculumImpact,
            strengths: body.strengths ?? [],
            needs: body.needs ?? [],
            parentInput: body.parentInput,
            learnerInput: body.learnerInput,
            evidence: body.evidence ?? [],
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await refreshContentHash(tx, version.id);
        return inserted!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_PRESENT_LEVEL_CREATED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: row.id, resourceType: "sped_present_level" });
      return reply.status(201).send(row);
    },
  );

  app.get(
    "/api/iep/versions/:versionId/present-levels",
    { schema: listIepVersionPresentLevelsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_present_level_list", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const rows = await db.select().from(spedPresentLevels).where(eq(spedPresentLevels.versionId, versionId));
      return reply.send(rows);
    },
  );

  app.patch(
    "/api/iep/present-levels/:id",
    { schema: updateIepPresentLevelSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as Partial<PresentLevelBody>;

      const [row] = await db.select().from(spedPresentLevels).where(and(eq(spedPresentLevels.id, id), eq(spedPresentLevels.tenantId, claims.tenantId ?? "")));
      if (!row) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: row.learnerId, planId: row.planId });
      if (!access) return;
      const version = await loadVersion(db, claims.tenantId ?? "", row.versionId);
      if (!version || version.state !== "draft") return reply.status(409).send(draftRequiredError(version?.state ?? "unknown", "present levels"));

      const outcome = await db.transaction(async (tx) => {
        const [lockedVersion] = await tx
          .select()
          .from(spedIepVersions)
          .where(eq(spedIepVersions.id, version.id))
          .for("update");
        if (!lockedVersion || lockedVersion.state !== "draft") {
          return { kind: "not_draft" as const, state: lockedVersion?.state ?? "unknown" };
        }
        const [lockedRow] = await tx
          .select()
          .from(spedPresentLevels)
          .where(eq(spedPresentLevels.id, id))
          .for("update");
        if (!lockedRow) return { kind: "not_found" as const };

        const stale = checkSectionExpectedVersion(req, lockedRow, lockedVersion.contentHash);
        if (stale) return { kind: "stale" as const, stale };

        const [next] = await tx
          .update(spedPresentLevels)
          .set({
            ...(body.area !== undefined ? { area: body.area } : {}),
            ...(body.narrative !== undefined ? { narrative: body.narrative } : {}),
            ...(body.generalCurriculumImpact !== undefined ? { generalCurriculumImpact: body.generalCurriculumImpact } : {}),
            ...(body.strengths !== undefined ? { strengths: body.strengths } : {}),
            ...(body.needs !== undefined ? { needs: body.needs } : {}),
            ...(body.parentInput !== undefined ? { parentInput: body.parentInput } : {}),
            ...(body.learnerInput !== undefined ? { learnerInput: body.learnerInput } : {}),
            ...(body.evidence !== undefined ? { evidence: body.evidence } : {}),
            updatedBy: claims.sub,
            updatedAt: nextSectionUpdatedAt(lockedRow.updatedAt),
          })
          .where(eq(spedPresentLevels.id, id))
          .returning();
        await refreshContentHash(tx, version.id);
        return { kind: "ok" as const, row: next! };
      });

      if (outcome.kind === "not_found") return reply.status(404).send({ error: "Not found" });
      if (outcome.kind === "not_draft") return reply.status(409).send(draftRequiredError(outcome.state, "present levels"));
      if (outcome.kind === "stale") return reply.status(409).send(outcome.stale);
      const updated = outcome.row;

      await emitIepAudit({ db, request: req, eventType: "IEP_PRESENT_LEVEL_UPDATED", tenantId: row.tenantId, learnerId: row.learnerId, resourceId: id, resourceType: "sped_present_level" });
      return reply.send(updated);
    },
  );

  /* -------------------------------- Placement --------------------------------- */

  app.post(
    "/api/iep/versions/:versionId/placements",
    { schema: createIepPlacementSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as PlacementBody;

      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;
      if (version.state !== "draft") return reply.status(409).send(draftRequiredError(version.state, "the placement decision"));

      const row = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(spedPlacements)
          .values({
            tenantId: version.tenantId,
            districtId: version.districtId,
            schoolId: version.schoolId,
            learnerId: version.learnerId,
            planId: version.planId,
            versionId: version.id,
            placementDescription: body.placementDescription,
            lreStatement: body.lreStatement,
            generalEducationPercent: body.generalEducationPercent,
            nonparticipationExplanation: body.nonparticipationExplanation,
            optionsConsidered: body.optionsConsidered ?? [],
            decidedByMeetingId: body.decidedByMeetingId,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await refreshContentHash(tx, version.id);
        return inserted!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_PLACEMENT_CREATED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: row.id, resourceType: "sped_placement" });
      return reply.status(201).send(row);
    },
  );

  app.get(
    "/api/iep/versions/:versionId/placements",
    { schema: listIepVersionPlacementsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_placement_list", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const rows = await db.select().from(spedPlacements).where(eq(spedPlacements.versionId, versionId));
      return reply.send(rows);
    },
  );

  app.patch(
    "/api/iep/placements/:id",
    { schema: updateIepPlacementSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as Partial<PlacementBody>;

      const [row] = await db.select().from(spedPlacements).where(and(eq(spedPlacements.id, id), eq(spedPlacements.tenantId, claims.tenantId ?? "")));
      if (!row) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: row.learnerId, planId: row.planId });
      if (!access) return;
      const version = await loadVersion(db, claims.tenantId ?? "", row.versionId);
      if (!version || version.state !== "draft") return reply.status(409).send(draftRequiredError(version?.state ?? "unknown", "the placement decision"));

      const updated = await db.transaction(async (tx) => {
        const [next] = await tx
          .update(spedPlacements)
          .set({
            ...(body.placementDescription !== undefined ? { placementDescription: body.placementDescription } : {}),
            ...(body.lreStatement !== undefined ? { lreStatement: body.lreStatement } : {}),
            ...(body.generalEducationPercent !== undefined ? { generalEducationPercent: body.generalEducationPercent } : {}),
            ...(body.nonparticipationExplanation !== undefined ? { nonparticipationExplanation: body.nonparticipationExplanation } : {}),
            ...(body.optionsConsidered !== undefined ? { optionsConsidered: body.optionsConsidered } : {}),
            ...(body.decidedByMeetingId !== undefined ? { decidedByMeetingId: body.decidedByMeetingId } : {}),
            updatedBy: claims.sub,
            updatedAt: new Date(),
          })
          .where(eq(spedPlacements.id, id))
          .returning();
        await refreshContentHash(tx, version.id);
        return next!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_PLACEMENT_UPDATED", tenantId: row.tenantId, learnerId: row.learnerId, resourceId: id, resourceType: "sped_placement" });
      return reply.send(updated);
    },
  );

  /* --------------------------- Assessment participation ------------------------ */

  app.post(
    "/api/iep/versions/:versionId/assessment-participation",
    { schema: createIepAssessmentParticipationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as AssessmentParticipationBody;

      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;
      if (version.state !== "draft") return reply.status(409).send(draftRequiredError(version.state, "assessment participation"));
      if (body.participation === "alternate_assessment" && !body.alternateAssessmentRationale?.trim()) {
        return reply.status(400).send({ error: "alternateAssessmentRationale is required when participation is alternate_assessment.", code: "missing_rationale" });
      }

      const row = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(spedAssessmentParticipation)
          .values({
            tenantId: version.tenantId,
            districtId: version.districtId,
            schoolId: version.schoolId,
            learnerId: version.learnerId,
            planId: version.planId,
            versionId: version.id,
            assessmentProgram: body.assessmentProgram,
            participation: body.participation,
            accommodations: body.accommodations ?? [],
            alternateAssessmentRationale: body.alternateAssessmentRationale,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await refreshContentHash(tx, version.id);
        return inserted!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_ASSESSMENT_PARTICIPATION_CREATED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: row.id, resourceType: "sped_assessment_participation" });
      return reply.status(201).send(row);
    },
  );

  app.get(
    "/api/iep/versions/:versionId/assessment-participation",
    { schema: listIepVersionAssessmentParticipationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_assessment_participation_list", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const rows = await db.select().from(spedAssessmentParticipation).where(eq(spedAssessmentParticipation.versionId, versionId));
      return reply.send(rows);
    },
  );

  app.patch(
    "/api/iep/assessment-participation/:id",
    { schema: updateIepAssessmentParticipationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as Partial<AssessmentParticipationBody>;

      const [row] = await db.select().from(spedAssessmentParticipation).where(and(eq(spedAssessmentParticipation.id, id), eq(spedAssessmentParticipation.tenantId, claims.tenantId ?? "")));
      if (!row) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: row.learnerId, planId: row.planId });
      if (!access) return;
      const version = await loadVersion(db, claims.tenantId ?? "", row.versionId);
      if (!version || version.state !== "draft") return reply.status(409).send(draftRequiredError(version?.state ?? "unknown", "assessment participation"));
      const nextParticipation = body.participation ?? row.participation;
      const nextRationale = body.alternateAssessmentRationale ?? row.alternateAssessmentRationale;
      if (nextParticipation === "alternate_assessment" && !nextRationale?.trim()) {
        return reply.status(400).send({ error: "alternateAssessmentRationale is required when participation is alternate_assessment.", code: "missing_rationale" });
      }

      const updated = await db.transaction(async (tx) => {
        const [next] = await tx
          .update(spedAssessmentParticipation)
          .set({
            ...(body.assessmentProgram !== undefined ? { assessmentProgram: body.assessmentProgram } : {}),
            ...(body.participation !== undefined ? { participation: body.participation } : {}),
            ...(body.accommodations !== undefined ? { accommodations: body.accommodations } : {}),
            ...(body.alternateAssessmentRationale !== undefined ? { alternateAssessmentRationale: body.alternateAssessmentRationale } : {}),
            updatedBy: claims.sub,
            updatedAt: new Date(),
          })
          .where(eq(spedAssessmentParticipation.id, id))
          .returning();
        await refreshContentHash(tx, version.id);
        return next!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_ASSESSMENT_PARTICIPATION_UPDATED", tenantId: row.tenantId, learnerId: row.learnerId, resourceId: id, resourceType: "sped_assessment_participation" });
      return reply.send(updated);
    },
  );

  /* ------------------------------- Special factors ------------------------------ */

  app.post(
    "/api/iep/versions/:versionId/special-factors",
    { schema: createIepSpecialFactorsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as SpecialFactorsBody;

      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;
      if (version.state !== "draft") return reply.status(409).send(draftRequiredError(version.state, "special factors"));

      const row = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(spedSpecialFactors)
          .values({
            tenantId: version.tenantId,
            districtId: version.districtId,
            schoolId: version.schoolId,
            learnerId: version.learnerId,
            planId: version.planId,
            versionId: version.id,
            behaviorConsidered: body.behaviorConsidered ?? false,
            behaviorAddressedBy: body.behaviorAddressedBy,
            lepConsidered: body.lepConsidered ?? false,
            lepAddressedBy: body.lepAddressedBy,
            brailleConsidered: body.brailleConsidered ?? false,
            brailleAddressedBy: body.brailleAddressedBy,
            communicationConsidered: body.communicationConsidered ?? false,
            communicationAddressedBy: body.communicationAddressedBy,
            assistiveTechnologyConsidered: body.assistiveTechnologyConsidered ?? false,
            assistiveTechnologyAddressedBy: body.assistiveTechnologyAddressedBy,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await refreshContentHash(tx, version.id);
        return inserted!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_SPECIAL_FACTORS_CREATED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: row.id, resourceType: "sped_special_factors" });
      return reply.status(201).send(row);
    },
  );

  app.get(
    "/api/iep/versions/:versionId/special-factors",
    { schema: listIepVersionSpecialFactorsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_special_factors_list", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const rows = await db.select().from(spedSpecialFactors).where(eq(spedSpecialFactors.versionId, versionId));
      return reply.send(rows);
    },
  );

  app.patch(
    "/api/iep/special-factors/:id",
    { schema: updateIepSpecialFactorsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as Partial<SpecialFactorsBody>;

      const [row] = await db.select().from(spedSpecialFactors).where(and(eq(spedSpecialFactors.id, id), eq(spedSpecialFactors.tenantId, claims.tenantId ?? "")));
      if (!row) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: row.learnerId, planId: row.planId });
      if (!access) return;
      const version = await loadVersion(db, claims.tenantId ?? "", row.versionId);
      if (!version || version.state !== "draft") return reply.status(409).send(draftRequiredError(version?.state ?? "unknown", "special factors"));

      const updated = await db.transaction(async (tx) => {
        const [next] = await tx
          .update(spedSpecialFactors)
          .set({
            ...(body.behaviorConsidered !== undefined ? { behaviorConsidered: body.behaviorConsidered } : {}),
            ...(body.behaviorAddressedBy !== undefined ? { behaviorAddressedBy: body.behaviorAddressedBy } : {}),
            ...(body.lepConsidered !== undefined ? { lepConsidered: body.lepConsidered } : {}),
            ...(body.lepAddressedBy !== undefined ? { lepAddressedBy: body.lepAddressedBy } : {}),
            ...(body.brailleConsidered !== undefined ? { brailleConsidered: body.brailleConsidered } : {}),
            ...(body.brailleAddressedBy !== undefined ? { brailleAddressedBy: body.brailleAddressedBy } : {}),
            ...(body.communicationConsidered !== undefined ? { communicationConsidered: body.communicationConsidered } : {}),
            ...(body.communicationAddressedBy !== undefined ? { communicationAddressedBy: body.communicationAddressedBy } : {}),
            ...(body.assistiveTechnologyConsidered !== undefined ? { assistiveTechnologyConsidered: body.assistiveTechnologyConsidered } : {}),
            ...(body.assistiveTechnologyAddressedBy !== undefined ? { assistiveTechnologyAddressedBy: body.assistiveTechnologyAddressedBy } : {}),
            updatedBy: claims.sub,
            updatedAt: new Date(),
          })
          .where(eq(spedSpecialFactors.id, id))
          .returning();
        await refreshContentHash(tx, version.id);
        return next!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_SPECIAL_FACTORS_UPDATED", tenantId: row.tenantId, learnerId: row.learnerId, resourceId: id, resourceType: "sped_special_factors" });
      return reply.send(updated);
    },
  );
}
