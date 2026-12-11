/**
 * Private plan-less family IEP drafts (migration 0426).
 *
 * Allows an authorized family member (guardian, or eligible student after
 * transfer of rights) to capture strengths, concerns, questions, or meeting
 * notes BEFORE a school IEP exists — or privately alongside a plan — with:
 *   - strict owner isolation (`owner_person_id = claims.sub`): school staff
 *     can NEVER read a family member's private drafts;
 *   - explicit retention window (`retention_until`, default 365 days);
 *   - immediate owner deletion (`DELETE`, clearing body text);
 *   - separate explicit sharing (`POST .../share`), which creates an
 *     authoritative routed `sped_family_requests` row ONLY once an eligible
 *     school IEP plan and authorization exist.
 */
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  iepIngestionItems, iepIngestions, iepSourceDocuments,
  spedFamilyDrafts,
  spedFamilyRequestEvents,
  spedFamilyRequests,
  spedIepPlans,
  spedIepVersions,
  spedTeamMemberships,
  SPED_FAMILY_DRAFT_KINDS,
  SPED_FAMILY_REQUEST_TOPICS,
  type Database,
  type SpedFamilyDraftRow,
} from "@aivo/db";
import { authenticate } from "../lib/auth.js";
import { resolveIepLearnerAccess, type AuthClaims } from "../lib/authz.js";
import { resolveConsentDecisionAuthority } from "../lib/consent-binding.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { familySigningRelationship } from "../domain/signatures.js";
import { familyUploadReview } from "../lib/family-upload-review.js";
import { familyRequestReference } from "../domain/family-requests.js";

const CLIENT_ID = { type: "string", minLength: 8, maxLength: 100, pattern: "^[A-Za-z0-9._:-]+$" } as const;
const idParams = (key: string) => ({ type: "object", required: [key], properties: { [key]: { type: "string", minLength: 1 } } }) as const;

const createDraftSchema = {
  tags: ["FamilyDrafts"],
  params: idParams("learnerId"),
  body: {
    type: "object",
    required: ["clientDraftId", "kind", "body"],
    additionalProperties: false,
    properties: {
      clientDraftId: CLIENT_ID,
      kind: { type: "string", enum: [...SPED_FAMILY_DRAFT_KINDS] },
      topic: { type: "string", enum: [...SPED_FAMILY_REQUEST_TOPICS] },
      title: { type: "string", maxLength: 200 },
      body: { type: "string", minLength: 1, maxLength: 4000 },
    },
  },
} as const;

const updateDraftSchema = {
  tags: ["FamilyDrafts"],
  params: idParams("draftId"),
  body: {
    type: "object",
    required: ["expectedVersion"],
    additionalProperties: false,
    properties: {
      expectedVersion: { type: "integer", minimum: 1 },
      kind: { type: "string", enum: [...SPED_FAMILY_DRAFT_KINDS] },
      topic: { type: "string", enum: [...SPED_FAMILY_REQUEST_TOPICS] },
      title: { type: "string", maxLength: 200 },
      body: { type: "string", minLength: 1, maxLength: 4000 },
    },
  },
} as const;

const shareDraftSchema = {
  tags: ["FamilyDrafts"],
  params: idParams("draftId"),
  body: {
    type: "object",
    required: ["clientRequestId"],
    additionalProperties: false,
    properties: {
      clientRequestId: CLIENT_ID,
      topic: { type: "string", enum: [...SPED_FAMILY_REQUEST_TOPICS] },
      versionId: { type: "string", minLength: 1 },
    },
  },
} as const;

const noStore = async (_req: FastifyRequest, reply: FastifyReply) => {
  reply.header("cache-control", "private, no-store");
};

async function familyRelationship(db: Database, claims: AuthClaims, learnerId: string, tenantId: string) {
  const decision = await resolveIepLearnerAccess(db, claims, learnerId);
  if (!decision.allow) return null;
  const { rightsTransferred } = await resolveConsentDecisionAuthority(db, { tenantId, learnerId });
  return {
    relationship: familySigningRelationship(decision.relationships, rightsTransferred),
    learner: decision.learner,
  };
}

function draftView(row: SpedFamilyDraftRow) {
  return {
    id: row.id,
    learnerId: row.learnerId,
    ownerRelationship: row.ownerRelationship,
    kind: row.kind,
    topic: row.topic,
    title: row.title,
    body: row.body,
    version: row.version,
    visibility: "private_family" as const,
    sharedRequestId: row.sharedRequestId,
    sharedAt: row.sharedAt?.toISOString() ?? null,
    retentionUntil: row.retentionUntil.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function registerFamilyDraftRoutes(app: FastifyInstance, db: Database): void {
  /* ------------------------------------------------------------ list own */
  app.get(
    "/api/iep/learners/:learnerId/family-drafts",
    { schema: { tags: ["FamilyDrafts"], params: idParams("learnerId") }, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const tenantId = claims.tenantId ?? "";

      const resolved = await familyRelationship(db, claims, learnerId, tenantId);
      if (!resolved?.relationship) {
        return reply.status(403).send({ error: "Only an authorized family member can read private family drafts.", code: "family_draft_owner_required" });
      }

      const rows = await db
        .select()
        .from(spedFamilyDrafts)
        .where(
          and(
            eq(spedFamilyDrafts.tenantId, tenantId),
            eq(spedFamilyDrafts.learnerId, learnerId),
            eq(spedFamilyDrafts.ownerPersonId, claims.sub),
            isNull(spedFamilyDrafts.deletedAt),
          ),
        )
        .orderBy(desc(spedFamilyDrafts.updatedAt));

      return reply.send({ drafts: rows.map(draftView) });
    },
  );

  app.post("/api/iep/learners/:learnerId/family-drafts/import", {
    preHandler: authenticate, onRequest: noStore,
    schema: { tags: ["FamilyDrafts"], params: idParams("learnerId"), body: {
      type: "object", additionalProperties: false, required: ["ingestionId"],
      properties: { ingestionId: { type: "string", format: "uuid" } },
    } },
  }, async (req, reply) => {
    const claims = req.auth!;
    const tenantId = claims.tenantId ?? "";
    const { learnerId } = req.params as { learnerId: string };
    const { ingestionId } = req.body as { ingestionId: string };
    const family = await familyRelationship(db, claims, learnerId, tenantId);
    if (!family?.relationship) return reply.code(403).send({ code: "family_draft_owner_required", error: "Family access required" });
    const result = await db.transaction(async (tx) => {
      // Match the assessment service's lock order. Re-read the source and
      // decisions only after any concurrent reviewer has finished.
      const [ingestion] = await tx.select({
        sourceId: iepIngestions.sourceDocumentId, title: iepIngestions.sourceFileName,
      }).from(iepIngestions)
        .where(and(eq(iepIngestions.id, ingestionId), eq(iepIngestions.tenantId, tenantId),
          eq(iepIngestions.learnerId, learnerId), eq(iepIngestions.createdBy, claims.sub)))
        .for("update");
      if (!ingestion) return { code: "not_found" } as const;
      const [source] = await tx.select({
        scan: iepSourceDocuments.scanStatus, deleted: iepSourceDocuments.deletedAt,
      }).from(iepSourceDocuments)
        .where(and(eq(iepSourceDocuments.id, ingestion.sourceId), eq(iepSourceDocuments.uploadedBy, claims.sub),
          eq(iepSourceDocuments.tenantId, tenantId), eq(iepSourceDocuments.learnerId, learnerId),
          eq(iepSourceDocuments.privateFamily, true), eq(iepSourceDocuments.extractionStatus, "complete")));
      if (!source) return { code: "not_found" } as const;
      const items = await tx.select().from(iepIngestionItems)
        .where(and(eq(iepIngestionItems.tenantId, tenantId), eq(iepIngestionItems.ingestionId, ingestionId)))
        .orderBy(asc(iepIngestionItems.id)).for("update");
      const review = familyUploadReview(items);
      if (!review) return { code: "review_incomplete" } as const;
      const clientDraftId = `import:${ingestionId}:${review.hash.slice(0, 48)}`;
      const [existing] = await tx.select().from(spedFamilyDrafts).where(and(eq(spedFamilyDrafts.tenantId, tenantId),
        eq(spedFamilyDrafts.learnerId, learnerId), eq(spedFamilyDrafts.ownerPersonId, claims.sub), eq(spedFamilyDrafts.clientDraftId, clientDraftId)));
      if (existing) return { row: !existing.deletedAt && existing.sourceReviewHash === review.hash ? existing : null, created: false };
      if (source.deleted || source.scan !== "clean") return { row: null, created: false };
      const [row] = await tx.insert(spedFamilyDrafts).values({
        tenantId, learnerId, ownerPersonId: claims.sub, ownerRelationship: family.relationship!,
        kind: "meeting_note", topic: "child", title: ingestion.title.slice(0, 200), body: review.body,
        sourceIngestionId: ingestionId, sourceReviewHash: review.hash, clientDraftId,
        retentionUntil: new Date(Date.now() + 365 * 86_400_000),
      }).onConflictDoNothing().returning();
      if (row) await tx.update(iepIngestions).set({ status: "done", updatedAt: new Date() }).where(eq(iepIngestions.id, ingestionId));
      return { row, created: Boolean(row) };
    });
    if ("code" in result) {
      if (result.code === "not_found") return reply.code(404).send({ error: "Upload not found" });
      return reply.code(409).send({ code: result.code, error: "Review each item and accept at least one." });
    }
    const { row, created } = result;
    if (!row) return reply.code(409).send({ code: "draft_changed", error: "This copy was edited or deleted. Review the upload again." });
    if (created) await emitIepAudit({ db, request: req, eventType: "IEP_FAMILY_DRAFT_SAVED", tenantId, learnerId,
      resourceId: row.id, resourceType: "sped_family_draft", details: { ingestionId, version: row.version } });
    return reply.code(created ? 201 : 200).send({ draft: draftView(row), replayed: !created });
  });

  /* ------------------------------------------------------------ create */
  app.post(
    "/api/iep/learners/:learnerId/family-drafts",
    { schema: createDraftSchema, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        clientDraftId: string;
        kind: string;
        topic?: string;
        title?: string;
        body: string;
      };
      const tenantId = claims.tenantId ?? "";

      const resolved = await familyRelationship(db, claims, learnerId, tenantId);
      if (!resolved?.relationship) {
        return reply.status(403).send({ error: "Only an authorized family member can save private family drafts.", code: "family_draft_owner_required" });
      }

      const [existing] = await db
        .select()
        .from(spedFamilyDrafts)
        .where(
          and(
            eq(spedFamilyDrafts.tenantId, tenantId),
            eq(spedFamilyDrafts.ownerPersonId, claims.sub),
            eq(spedFamilyDrafts.clientDraftId, body.clientDraftId),
          ),
        );
      if (existing && (existing.deletedAt || existing.learnerId !== learnerId)) return reply.status(409).send({ code: "draft_id_conflict", error: "Use a new draft identifier." });
      if (existing) {
        return reply.status(200).send({ draft: draftView(existing), replayed: true });
      }

      const retentionUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
      const [created] = await db
        .insert(spedFamilyDrafts)
        .values({
          tenantId,
          learnerId,
          ownerPersonId: claims.sub,
          ownerRelationship: resolved.relationship,
          kind: body.kind,
          topic: body.topic ?? "child",
          title: (body.title ?? "").trim(),
          body: body.body.trim(),
          version: 1,
          clientDraftId: body.clientDraftId,
          retentionUntil,
        })
        .returning();

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_FAMILY_DRAFT_SAVED",
        tenantId,
        learnerId,
        resourceId: created!.id,
        resourceType: "sped_family_draft",
        details: { kind: created!.kind, topic: created!.topic, version: created!.version },
      });

      return reply.status(201).send({ draft: draftView(created!), replayed: false });
    },
  );

  /* ------------------------------------------------------------ update */
  app.patch(
    "/api/iep/family-drafts/:draftId",
    { schema: updateDraftSchema, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const { draftId } = req.params as { draftId: string };
      const body = req.body as {
        expectedVersion: number;
        kind?: string;
        topic?: string;
        title?: string;
        body?: string;
      };
      const tenantId = claims.tenantId ?? "";

      const [row] = await db
        .select()
        .from(spedFamilyDrafts)
        .where(
          and(
            eq(spedFamilyDrafts.id, draftId),
            eq(spedFamilyDrafts.tenantId, tenantId),
            eq(spedFamilyDrafts.ownerPersonId, claims.sub),
            isNull(spedFamilyDrafts.deletedAt),
          ),
        );
      if (!row) return reply.status(404).send({ error: "Family draft not found.", code: "family_draft_not_found" });

      const resolved = await familyRelationship(db, claims, row.learnerId, tenantId);
      if (!resolved?.relationship) return reply.status(403).send({ error: "Forbidden", code: "family_draft_owner_required" });

      if (row.version !== body.expectedVersion) {
        return reply.status(409).send({ error: "This draft changed in another session.", code: "stale_version", currentVersion: row.version });
      }

      const [updated] = await db
        .update(spedFamilyDrafts)
        .set({
          kind: body.kind ?? row.kind,
          topic: body.topic ?? row.topic,
          title: body.title !== undefined ? body.title.trim() : row.title,
          body: body.body !== undefined ? body.body.trim() : row.body,
          ...(body.body !== undefined && body.body.trim() !== row.body ? { sourceReviewHash: null } : {}),
          version: row.version + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(spedFamilyDrafts.id, row.id), eq(spedFamilyDrafts.version, row.version)))
        .returning();

      if (!updated) {
        return reply.status(409).send({ error: "This draft changed in another session.", code: "stale_version" });
      }

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_FAMILY_DRAFT_SAVED",
        tenantId,
        learnerId: row.learnerId,
        resourceId: updated.id,
        resourceType: "sped_family_draft",
        details: { kind: updated.kind, topic: updated.topic, version: updated.version },
      });

      return reply.send({ draft: draftView(updated) });
    },
  );

  /* ------------------------------------------------------------ delete */
  app.delete(
    "/api/iep/family-drafts/:draftId",
    { schema: { tags: ["FamilyDrafts"], params: idParams("draftId") }, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const { draftId } = req.params as { draftId: string };
      const tenantId = claims.tenantId ?? "";

      const [row] = await db
        .select()
        .from(spedFamilyDrafts)
        .where(
          and(
            eq(spedFamilyDrafts.id, draftId),
            eq(spedFamilyDrafts.tenantId, tenantId),
            eq(spedFamilyDrafts.ownerPersonId, claims.sub),
            isNull(spedFamilyDrafts.deletedAt),
          ),
        );
      if (!row) return reply.status(404).send({ error: "Family draft not found.", code: "family_draft_not_found" });

      const now = new Date();
      await db
        .update(spedFamilyDrafts)
        .set({ deletedAt: now, body: "", title: "", updatedAt: now })
        .where(eq(spedFamilyDrafts.id, row.id));

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_FAMILY_DRAFT_DELETED",
        tenantId,
        learnerId: row.learnerId,
        resourceId: row.id,
        resourceType: "sped_family_draft",
        details: { kind: row.kind },
      });

      return reply.send({ deleted: true, id: row.id });
    },
  );

  /* ------------------------------------------------------------ explicit share */
  app.post(
    "/api/iep/family-drafts/:draftId/share",
    { schema: shareDraftSchema, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const { draftId } = req.params as { draftId: string };
      const body = req.body as { clientRequestId: string; topic?: string; versionId?: string };
      const tenantId = claims.tenantId ?? "";

      const [draft] = await db
        .select()
        .from(spedFamilyDrafts)
        .where(
          and(
            eq(spedFamilyDrafts.id, draftId),
            eq(spedFamilyDrafts.tenantId, tenantId),
            eq(spedFamilyDrafts.ownerPersonId, claims.sub),
            isNull(spedFamilyDrafts.deletedAt),
          ),
        );
      if (!draft) return reply.status(404).send({ error: "Family draft not found.", code: "family_draft_not_found" });

      const resolved = await familyRelationship(db, claims, draft.learnerId, tenantId);
      if (!resolved?.relationship) return reply.status(403).send({ error: "Forbidden", code: "family_draft_owner_required" });

      const [plan] = await db
        .select({ id: spedIepPlans.id, districtId: spedIepPlans.districtId, schoolId: spedIepPlans.schoolId })
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.learnerId, draft.learnerId)))
        .orderBy(desc(spedIepPlans.createdAt))
        .limit(1);

      if (!plan) {
        return reply.status(409).send({
          error: "No school IEP plan exists for this learner yet. Your private draft remains saved and unshared.",
          code: "no_iep_plan",
        });
      }

      const [cm] = await db
        .select({ personId: spedTeamMemberships.personId })
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, plan.id), eq(spedTeamMemberships.role, "case_manager"), eq(spedTeamMemberships.state, "active")))
        .limit(1);

      const now = new Date();
      const reference = familyRequestReference(randomBytes(6));
      const shared = await db.transaction(async (tx) => {
        const [current] = await tx.select().from(spedFamilyDrafts).where(and(eq(spedFamilyDrafts.id, draft.id),
          eq(spedFamilyDrafts.tenantId, tenantId), eq(spedFamilyDrafts.ownerPersonId, claims.sub), isNull(spedFamilyDrafts.deletedAt))).for("update");
        if (!current || current.retentionUntil <= now) return null;
        if (current.sharedRequestId) {
          const [existing] = await tx.select().from(spedFamilyRequests).where(and(eq(spedFamilyRequests.id, current.sharedRequestId),
            eq(spedFamilyRequests.tenantId, tenantId), eq(spedFamilyRequests.learnerId, current.learnerId), eq(spedFamilyRequests.requesterPersonId, claims.sub)));
          return existing ? { request: existing, replayed: true } : null;
        }
        if (body.versionId) {
          const [version] = await tx.select({ id: spedIepVersions.id }).from(spedIepVersions)
            .where(and(eq(spedIepVersions.id, body.versionId), eq(spedIepVersions.planId, plan.id), eq(spedIepVersions.tenantId, tenantId)));
          if (!version) return null;
        }
        const [createdReq] = await tx
          .insert(spedFamilyRequests)
          .values({
            tenantId,
            districtId: plan.districtId,
            schoolId: plan.schoolId,
            learnerId: draft.learnerId,
            planId: plan.id,
            versionId: body.versionId ?? null,
            reference,
            requesterPersonId: claims.sub,
            requesterRelationship: resolved.relationship!,
            topic: body.topic ?? current.topic ?? "other",
            concern: current.title ? `${current.title}: ${current.body}` : current.body,
            evidence: "",
            state: "submitted",
            version: 1,
            clientRequestId: body.clientRequestId,
            routedToPersonId: cm?.personId ?? null,
          })
          .onConflictDoNothing().returning();
        if (!createdReq) return null;

        await tx.insert(spedFamilyRequestEvents).values({
          tenantId,
          requestId: createdReq!.id,
          seq: 1,
          kind: "submitted",
          actorPersonId: claims.sub,
          actorSide: "family",
          body: createdReq!.concern,
          evidenceRefs: [],
          fromState: null,
          toState: "submitted",
          clientRequestId: body.clientRequestId,
        });

        await tx
          .update(spedFamilyDrafts)
          .set({ sharedRequestId: createdReq!.id, sharedAt: now, updatedAt: now })
          .where(eq(spedFamilyDrafts.id, draft.id));

        return { request: createdReq!, replayed: false };
      });

      if (!shared) return reply.code(409).send({ code: "share_conflict", error: "Reload this private draft and check the selected plan." });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_FAMILY_DRAFT_SHARED",
        tenantId,
        learnerId: draft.learnerId,
        resourceId: draft.id,
        resourceType: "sped_family_draft",
        details: { sharedRequestId: shared.request.id, routed: shared.request.routedToPersonId !== null, replayed: shared.replayed },
      });

      if (!shared.replayed) {
        await enqueueOutboxEvent(db, {
          eventType: "iep.family_request.submitted",
          tenantId,
          learnerId: draft.learnerId,
          correlationId: req.id,
          payload: {
            requestId: shared.request.id,
            reference: shared.request.reference,
            topic: shared.request.topic,
            routedToPersonId: shared.request.routedToPersonId,
          },
        });
      }

      return reply.status(shared.replayed ? 200 : 201).send({
        sharedRequestId: shared.request.id,
        reference: shared.request.reference,
        routed: shared.request.routedToPersonId !== null,
        state: shared.request.state,
        replayed: shared.replayed,
      });
    },
  );
}
