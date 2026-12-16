/**
 * Draft-version SUPPORT sections: accommodations, modifications,
 * supplementary aids, assistive technology, transition plan, behavior
 * supports, ESY decision and transportation.
 *
 * These eight typed sections are part of every version's content hash and
 * several feed the activation gate (accommodations need an implementer; the
 * transition plan decides age-of-majority applicability), yet none had an
 * authoring route: the only way a row ever reached them was an applied
 * amendment patch — or a direct database insert. A first plan could not be
 * authored through the service at all.
 *
 * Same rules as every other draft content route (`version-sections.ts`,
 * `goals.ts`): `section.author` authority, a DRAFT version only, and every
 * write closes inside its transaction with `refreshDraftContentHash` — the
 * version row lock that makes an edit and an activation mutually exclusive.
 * Removing an item that people were pre-assigned to implement closes those
 * assignments in the same transaction (history kept), so no duty is left
 * pointing at content that is no longer on the version.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { checkSectionExpectedVersion, nextSectionUpdatedAt } from "../lib/section-version.js";
import type { FastifyInstance } from "fastify";
import {
  spedAccommodations,
  spedAssistiveTechnology,
  spedBehaviorSupports,
  spedEsyDecisions,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedModifications,
  spedSupplementaryAids,
  spedTransitionPlans,
  spedTransportation,
  type Database,
} from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { holdDraftVersion, refreshDraftContentHash } from "../lib/draft-lock.js";
import { LIVE_RESPONSIBILITY_STATES } from "../lib/implementation.js";
import { supportOperationIds, type IepSupportNoun } from "./schemas.js";

const str = (max?: number) => ({ type: "string", minLength: 1, ...(max ? { maxLength: max } : {}) }) as const;
const optStr = { type: ["string", "null"] } as const;
const strArray = { type: "array", items: { type: "string" } } as const;
const objArray = { type: "array", items: { type: "object", additionalProperties: true } } as const;
const bool = { type: "boolean" } as const;
const isoDate = { type: ["string", "null"] } as const;
const uuid = { type: "string", minLength: 1 } as const;
const errorResponse = { type: "object", required: ["error"], additionalProperties: true, properties: { error: { type: "string" }, code: { type: "string" } } } as const;
const anyObject = { type: "object", additionalProperties: true } as const;
const security = [{ bearerAuth: [] }];

export interface SupportKind {
  /** URL segment and OpenAPI noun. */
  path: string;
  /** Names the section in its operation ids; must be on the list in `schemas.ts`. */
  noun: IepSupportNoun;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: any;
  /** JSON-schema properties of the writable fields (contract names). */
  fields: Record<string, unknown>;
  required: readonly string[];
  /** One row per version at most (a version has ONE transition plan, ONE ESY decision, ONE transportation decision). */
  singleton?: boolean;
  /** The responsibility `subject_kind` people are assigned to implement, if any. */
  subjectKind?: string;
  /** Contract field -> column, where they differ. */
  rename?: Record<string, string>;
  /** Columns holding timestamps (sent as ISO strings). */
  timestamps?: readonly string[];
}

export const SUPPORT_KINDS: readonly SupportKind[] = [
  {
    path: "accommodations",
    noun: "Accommodation",
    table: spedAccommodations,
    fields: { name: str(200), description: str(), context: strArray, frequency: optStr, settings: strArray, evidence: objArray },
    required: ["name", "description"],
    subjectKind: "accommodation",
    // The contract calls it `context`; the column is `contexts`.
    rename: { context: "contexts" },
  },
  {
    path: "modifications",
    noun: "Modification",
    table: spedModifications,
    fields: { name: str(200), description: str(), curriculumImpact: str(), settings: strArray, evidence: objArray },
    required: ["name", "description", "curriculumImpact"],
    subjectKind: "modification",
  },
  {
    path: "supplementary-aids",
    noun: "SupplementaryAid",
    table: spedSupplementaryAids,
    fields: { name: str(200), description: str(), kind: str(30), frequency: optStr, settings: strArray, evidence: objArray },
    required: ["name", "description", "kind"],
    subjectKind: "supplementary_aid",
  },
  {
    path: "assistive-technology",
    noun: "AssistiveTechnology",
    table: spedAssistiveTechnology,
    fields: { device: str(200), purpose: str(), kind: str(12), settings: strArray, trainingRequired: optStr, evidence: objArray },
    required: ["device", "purpose", "kind"],
    subjectKind: "assistive_technology",
  },
  {
    path: "transition-plans",
    noun: "TransitionPlan",
    table: spedTransitionPlans,
    fields: {
      transitionAssessments: objArray,
      postsecondaryGoals: objArray,
      transitionServices: objArray,
      coursesOfStudy: { type: "array", items: {} },
      learnerVoiceText: optStr,
      learnerVoiceRecordedAt: isoDate,
      agencyInvitations: objArray,
      ageOfMajorityRequiredBy: isoDate,
    },
    required: [],
    singleton: true,
    timestamps: ["learnerVoiceRecordedAt"],
  },
  {
    path: "behavior-supports",
    noun: "BehaviorSupport",
    table: spedBehaviorSupports,
    fields: { kind: str(40), description: str(), fbaEvidence: objArray, strategies: { type: "array", items: {} }, crisisPlanReference: optStr },
    required: ["kind", "description"],
    subjectKind: "behavior_support",
  },
  {
    path: "esy-decisions",
    noun: "EsyDecision",
    table: spedEsyDecisions,
    fields: { eligible: bool, rationale: str(), regressionEvidence: objArray, services: { type: ["array", "object", "null"] }, decidedByMeetingId: { type: ["string", "null"] } },
    required: ["eligible", "rationale"],
    singleton: true,
  },
  {
    path: "transportation",
    noun: "Transportation",
    table: spedTransportation,
    fields: { required: bool, kind: optStr, details: optStr, equipmentNeeds: { type: "array", items: {} } },
    required: ["required"],
    singleton: true,
    subjectKind: "transportation",
  },
];

/** Contract body -> column values: only declared fields, renamed, timestamps parsed. Unknown keys never reach the row. */
export function toSupportColumns(kind: SupportKind, body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of Object.keys(kind.fields)) {
    let value = body[field];
    // Accept the column spelling too, so a row read back can be sent back.
    const column = kind.rename?.[field] ?? field;
    if (value === undefined && column !== field) value = body[column];
    if (value === undefined) continue;
    if (kind.timestamps?.includes(field) && typeof value === "string") value = new Date(value);
    out[column] = value;
  }
  return out;
}

async function loadVersion(db: Database, tenantId: string, versionId: string) {
  const [version] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, tenantId)));
  return version ?? null;
}

const notDraft = (state: string, noun: string) => ({ error: `Version is "${state}" — ${noun} may only change on a draft version.`, code: "version_not_draft" });

export function registerVersionSupportRoutes(app: FastifyInstance, db: Database): void {
  for (const kind of SUPPORT_KINDS) {
    const t = kind.table;
    const bodyProps = { ...kind.fields, ...Object.fromEntries(Object.entries(kind.rename ?? {}).map(([field, column]) => [column, kind.fields[field]])) };

    /* -------------------------------- Create -------------------------------- */
    app.post(
      `/api/iep/versions/:versionId/${kind.path}`,
      {
        schema: {
          tags: ["Supports"],
          operationId: supportOperationIds(kind.noun).create,
          summary: `Add ${kind.noun} to a DRAFT version`,
          security,
          params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuid } },
          body: { type: "object", required: [...kind.required], additionalProperties: false, properties: bodyProps },
          response: { 201: anyObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
        },
        preHandler: authenticate,
      },
      async (req, reply) => {
        const claims = req.auth!;
        const { versionId } = req.params as { versionId: string };
        const version = await loadVersion(db, claims.tenantId ?? "", versionId);
        if (!version) return reply.status(404).send({ error: "Not found" });
        const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
        if (!access) return;
        if (version.state !== "draft") return reply.status(409).send(notDraft(version.state, kind.noun));

        const outcome = await db.transaction(async (tx) => {
          if (kind.singleton) {
            // Serialize two creators on the version row before looking.
            await tx.select({ id: spedIepVersions.id }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId)).for("update");
            const [existing] = await tx.select({ id: t.id }).from(t).where(eq(t.versionId, versionId)).limit(1);
            if (existing) return { existing: existing.id as string };
          }
          const [inserted] = await tx
            .insert(t)
            .values({ tenantId: version.tenantId, districtId: version.districtId, schoolId: version.schoolId, learnerId: version.learnerId, planId: version.planId, versionId, ...toSupportColumns(kind, req.body as Record<string, unknown>), createdBy: claims.sub, source: "human_entry" })
            .returning();
          const contentHash = await refreshDraftContentHash(tx, versionId);
          return { row: inserted as Record<string, unknown>, contentHash };
        });
        if ("existing" in outcome) {
          return reply.status(409).send({ error: `This version already has its ${kind.noun}; update it instead.`, code: "already_exists", id: outcome.existing });
        }
        await emitIepAudit({ db, request: req, eventType: "IEP_SUPPORT_SECTION_CREATED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: outcome.row.id as string, resourceType: kind.path, details: { versionId } });
        reply.header("x-iep-content-hash", outcome.contentHash);
        return reply.status(201).send(outcome.row);
      },
    );

    /* --------------------------------- List --------------------------------- */
    app.get(
      `/api/iep/versions/:versionId/${kind.path}`,
      {
        schema: {
          tags: ["Supports"],
          operationId: supportOperationIds(kind.noun).list,
          summary: `List ${kind.noun} rows of a version`,
          security,
          params: { type: "object", required: ["versionId"], additionalProperties: true, properties: { versionId: uuid } },
          response: { 200: { type: "array", items: anyObject }, 403: errorResponse, 404: errorResponse },
        },
        preHandler: authenticate,
      },
      async (req, reply) => {
        const claims = req.auth!;
        const { versionId } = req.params as { versionId: string };
        const version = await loadVersion(db, claims.tenantId ?? "", versionId);
        if (!version) return reply.status(404).send({ error: "Not found" });
        const access = await requireStaffOnLearner(db, claims, version.learnerId, `iep_${kind.path}_list`, { supportReason: supportReasonFrom(req) });
        if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
        return reply.send(await db.select().from(t).where(eq(t.versionId, versionId)).orderBy(asc(t.createdAt)));
      },
    );

    /* -------------------------------- Update -------------------------------- */
    app.patch(
      `/api/iep/${kind.path}/:id`,
      {
        schema: {
          tags: ["Supports"],
          operationId: supportOperationIds(kind.noun).update,
          summary: `Update ${kind.noun} on a DRAFT version`,
          security,
          params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuid } },
          body: {
            type: "object",
            additionalProperties: false,
            minProperties: 1,
            properties: {
              ...bodyProps,
              expectedVersion: { anyOf: [{ type: "string" }, { type: "number" }] },
            },
          },
          response: { 200: anyObject, 400: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
        },
        preHandler: authenticate,
      },
      async (req, reply) => {
        const claims = req.auth!;
        const { id } = req.params as { id: string };
        const [row] = await db.select().from(t).where(and(eq(t.id, id), eq(t.tenantId, claims.tenantId ?? "")));
        if (!row) return reply.status(404).send({ error: "Not found" });
        const version = await loadVersion(db, claims.tenantId ?? "", row.versionId);
        if (!version) return reply.status(404).send({ error: "Not found" });
        const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
        if (!access) return;
        if (version.state !== "draft") return reply.status(409).send(notDraft(version.state, kind.noun));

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
            .from(t)
            .where(eq(t.id, id))
            .for("update");
          if (!lockedRow) return { kind: "not_found" as const };

          const typedLockedRow = lockedRow as { updatedAt: Date | string; updatedBy?: string | null };
          const stale = checkSectionExpectedVersion(req, typedLockedRow, lockedVersion.contentHash);
          if (stale) return { kind: "stale" as const, stale };

          const [updated] = await tx
            .update(t)
            .set({
              ...toSupportColumns(kind, req.body as Record<string, unknown>),
              updatedBy: claims.sub,
              updatedAt: nextSectionUpdatedAt(typedLockedRow.updatedAt),
            })
            .where(eq(t.id, id))
            .returning();
          const contentHash = await refreshDraftContentHash(tx, version.id);
          return { kind: "ok" as const, row: updated as Record<string, unknown>, contentHash };
        });

        if (outcome.kind === "not_found") return reply.status(404).send({ error: "Not found" });
        if (outcome.kind === "not_draft") return reply.status(409).send(notDraft(outcome.state, kind.noun));
        if (outcome.kind === "stale") return reply.status(409).send(outcome.stale);

        await emitIepAudit({ db, request: req, eventType: "IEP_SUPPORT_SECTION_UPDATED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: id, resourceType: kind.path, details: { versionId: version.id, fields: Object.keys(req.body as object) } });
        reply.header("x-iep-content-hash", outcome.contentHash);
        return reply.send(outcome.row);
      },
    );

    /* -------------------------------- Remove -------------------------------- */
    app.delete(
      `/api/iep/${kind.path}/:id`,
      {
        schema: {
          tags: ["Supports"],
          operationId: supportOperationIds(kind.noun).remove,
          summary: `Remove ${kind.noun} from a DRAFT version (closes any pre-assigned responsibilities for it)`,
          security,
          params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuid } },
          response: { 200: anyObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
        },
        preHandler: authenticate,
      },
      async (req, reply) => {
        const claims = req.auth!;
        const { id } = req.params as { id: string };
        const [row] = await db.select().from(t).where(and(eq(t.id, id), eq(t.tenantId, claims.tenantId ?? "")));
        if (!row) return reply.status(404).send({ error: "Not found" });
        const version = await loadVersion(db, claims.tenantId ?? "", row.versionId);
        if (!version) return reply.status(404).send({ error: "Not found" });
        const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
        if (!access) return;
        if (version.state !== "draft") return reply.status(409).send(notDraft(version.state, kind.noun));

        const outcome = await db.transaction(async (tx) => {
          // Lock order: the version row, then the section row, as the PATCH
          // above and the draft save do. Deleting the row first and locking the
          // version afterwards (in refreshDraftContentHash) could deadlock with
          // a concurrent PATCH of the same support (#607 review).
          await holdDraftVersion(tx, version.id);
          let closed: { id: string; personId: string }[] = [];
          if (kind.subjectKind) {
            const now = new Date();
            closed = await tx
              .update(spedImplementationResponsibilities)
              .set({ state: "superseded", supersededAt: now, updatedBy: claims.sub, updatedAt: now })
              .where(
                and(
                  eq(spedImplementationResponsibilities.versionId, version.id),
                  eq(spedImplementationResponsibilities.subjectKind, kind.subjectKind),
                  eq(spedImplementationResponsibilities.subjectId, id),
                  inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES]),
                ),
              )
              .returning({ id: spedImplementationResponsibilities.id, personId: spedImplementationResponsibilities.personId });
            if (closed.length > 0) {
              await enqueueOutboxEvent(tx, {
                eventType: "iep.responsibility.superseded",
                tenantId: version.tenantId,
                learnerId: version.learnerId,
                correlationId: req.id,
                payload: { versionId: version.id, supersededByVersionId: null, causeCode: "subject_removed", responsibilityIds: closed.map((r) => r.id), assigneeIds: [...new Set(closed.map((r) => r.personId))] },
              });
            }
          }
          await tx.delete(t).where(eq(t.id, id));
          const contentHash = await refreshDraftContentHash(tx, version.id);
          return { contentHash, closed: closed.length };
        });
        await emitIepAudit({ db, request: req, eventType: "IEP_SUPPORT_SECTION_REMOVED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: id, resourceType: kind.path, details: { versionId: version.id, responsibilitiesClosed: outcome.closed } });
        reply.header("x-iep-content-hash", outcome.contentHash);
        return reply.send({ removed: true, id, versionId: version.id, contentHash: outcome.contentHash, responsibilitiesClosed: outcome.closed });
      },
    );
  }
}
