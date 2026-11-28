/**
 * B06 — family requests: what a guardian (or, after an age-of-majority rights
 * transfer, the eligible student) asks the school to change or discuss.
 *
 * A request is its own resource. It is not a staff recommendation, a consent
 * decision or a signature, and filing one changes nothing on the legal
 * record. It is routed at submission to the plan's active case manager and
 * keeps an append-only history (`sped_family_request_events`).
 *
 * Family (the current family decision holder, re-resolved on every call):
 *   POST /api/iep/learners/:learnerId/family-requests            create (idempotent on clientRequestId)
 *   GET  /api/iep/learners/:learnerId/family-requests            own requests
 *   GET  /api/iep/family-requests/:requestId                     detail + history
 *   POST /api/iep/family-requests/:requestId/{amend,reply,withdraw}
 * School (`family_request.read` / `family_request.respond`: case manager,
 * SPED lead, school admin on the learner):
 *   GET  /api/iep/learners/:learnerId/family-requests            every request on the learner
 *   GET  /api/iep/family-requests/queue                          open requests routed to me
 *   POST /api/iep/family-requests/:requestId/{acknowledge,start-review,respond,close}
 *
 * Every mutation presents `expectedVersion` (409 stale_version with
 * currentVersion when it lost a race) and may carry `clientRequestId`: a
 * retried id is answered from the recorded event (`replayed: true`) instead
 * of being applied twice. An illegal transition is 409 illegal_transition.
 * A request the caller may not see is 404 family_request_not_found, the same
 * answer as a request that does not exist. Every notification goes through
 * the transactional outbox with ids and states only.
 *
 * Attachments: a family message (the request, an amendment, a reply) may
 * carry `evidenceRefs` — ids of documents the sender uploaded through
 * assessment-svc's scanned upload (`POST /api/iep/documents`, purpose
 * `family_request_attachment`). A reference is accepted only when the
 * document is this learner's, in this tenant, uploaded by the sender for
 * that purpose, not deleted, and carries a clean malware verdict; anything
 * else refuses the whole message. This service stores a snapshot of each
 * reference (name, type, size, digest) and never the bytes: reading an
 * attachment goes through assessment-svc's authorised download route.
 */
import { and, asc, desc, eq, inArray, isNotNull, isNull, max } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  iepSourceDocuments,
  spedFamilyDrafts,
  spedFamilyRequestEvents,
  spedFamilyRequests,
  spedIepPlans,
  spedIepVersions,
  spedTeamMemberships,
  SPED_FAMILY_REQUEST_TOPICS,
  type Database,
  type SpedFamilyRequestEventRow,
  type SpedFamilyRequestEvidenceRef,
  type SpedFamilyRequestRow,
} from "@aivo/db";
import { authenticate } from "../lib/auth.js";
import { resolveIepLearnerAccess, type AuthClaims } from "../lib/authz.js";
import { assertIepAction } from "../lib/iep-actions.js";
import { resolveConsentDecisionAuthority } from "../lib/consent-binding.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent, type IepLocalEventName } from "../lib/outbox.js";
import { familySigningRelationship } from "../domain/signatures.js";
import {
  eventKindFor,
  familyRequestReference,
  isOpenFamilyRequest,
  nextFamilyRequestState,
  type FamilyRequestCommand,
} from "../domain/family-requests.js";

const CLIENT_ID = { type: "string", minLength: 8, maxLength: 100, pattern: "^[A-Za-z0-9._:-]+$" } as const;
const TEXT = (max: number, min = 0) => ({ type: "string", minLength: min, maxLength: max }) as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ATTACHMENTS = 5;
const EVIDENCE_REFS = { type: "array", maxItems: MAX_ATTACHMENTS, uniqueItems: true, items: { type: "string", minLength: 1, maxLength: 64 } } as const;
/** The retention mode assessment-svc stamps on an upload made as a family-request attachment. */
const ATTACHMENT_RETENTION = "record_attachment";
const idParams = (key: string) => ({ type: "object", required: [key], properties: { [key]: { type: "string", minLength: 1 } } }) as const;

const createSchema = {
  tags: ["FamilyRequests"],
  params: idParams("learnerId"),
  body: {
    type: "object",
    required: ["clientRequestId", "topic", "concern"],
    additionalProperties: false,
    properties: {
      clientRequestId: CLIENT_ID,
      topic: { type: "string", enum: [...SPED_FAMILY_REQUEST_TOPICS] },
      concern: TEXT(4000, 1),
      evidence: TEXT(4000),
      evidenceRefs: EVIDENCE_REFS,
      versionId: { type: "string", minLength: 1 },
    },
  },
} as const;

const mutationSchema = (bodyProps: Record<string, unknown>, required: string[] = []) =>
  ({
    tags: ["FamilyRequests"],
    params: idParams("requestId"),
    body: {
      type: "object",
      required: ["expectedVersion", ...required],
      additionalProperties: false,
      properties: { expectedVersion: { type: "integer", minimum: 1 }, clientRequestId: CLIENT_ID, ...bodyProps },
    },
  }) as const;

type Side = "family" | "staff";
type Viewer = { side: "family"; relationship: "guardian" | "self" } | { side: "staff" };

const notFound = (reply: FastifyReply) =>
  reply.status(404).send({ error: "Family request not found.", code: "family_request_not_found" });

/** The caller's current family decision right on a learner (guardian before transfer, self after). */
async function familyRelationship(db: Database, claims: AuthClaims, learnerId: string, tenantId: string) {
  const decision = await resolveIepLearnerAccess(db, claims, learnerId);
  if (!decision.allow) return null;
  const { rightsTransferred } = await resolveConsentDecisionAuthority(db, { tenantId, learnerId });
  return familySigningRelationship(decision.relationships, rightsTransferred);
}

/** How the caller may see an existing request, or null (→ 404). Re-resolved on every call. */
async function viewerFor(db: Database, claims: AuthClaims, row: SpedFamilyRequestRow, needRespond: boolean): Promise<Viewer | null> {
  if (row.requesterPersonId === claims.sub) {
    const rel = await familyRelationship(db, claims, row.learnerId, row.tenantId);
    if (rel) return { side: "family", relationship: rel };
  }
  const action = needRespond ? "family_request.respond" : "family_request.read";
  const staff = await assertIepAction(db, claims, action, { learnerId: row.learnerId, planId: row.planId ?? undefined });
  return staff.allow ? { side: "staff" } : null;
}

function requestView(row: SpedFamilyRequestRow, viewer: Viewer) {
  return {
    id: row.id,
    reference: row.reference,
    learnerId: row.learnerId,
    planId: row.planId,
    versionId: row.versionId,
    topic: row.topic,
    concern: row.concern,
    evidence: row.evidence,
    state: row.state,
    version: row.version,
    requesterRelationship: row.requesterRelationship,
    // Which staff member it was routed to is staff-side information.
    ...(viewer.side === "staff" ? { requesterPersonId: row.requesterPersonId, routedToPersonId: row.routedToPersonId } : {}),
    routed: row.routedToPersonId !== null,
    acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
    respondedAt: row.respondedAt?.toISOString() ?? null,
    withdrawnAt: row.withdrawnAt?.toISOString() ?? null,
    closedAt: row.closedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

type EvidenceRefCheck = { ok: true; refs: SpedFamilyRequestEvidenceRef[] } | { ok: false; issues: { documentId: string; reason: string }[] };

/**
 * Turn the ids a family member sent into verified reference snapshots, or
 * name what is wrong with each. "Not found" covers a document that does not
 * exist, was deleted, or belongs to another learner or tenant — one answer,
 * so an id cannot be probed.
 */
async function resolveEvidenceRefs(db: Database, scope: { tenantId: string; learnerId: string; senderId: string }, ids: readonly string[] | undefined): Promise<EvidenceRefCheck> {
  if (!ids || ids.length === 0) return { ok: true, refs: [] };
  const issues: { documentId: string; reason: string }[] = [];
  const valid = ids.filter((id) => UUID_RE.test(id));
  for (const id of ids) if (!UUID_RE.test(id)) issues.push({ documentId: id, reason: "not_found" });
  const docs = valid.length ? await db.select().from(iepSourceDocuments).where(inArray(iepSourceDocuments.id, valid)) : [];
  const byId = new Map(docs.map((d) => [d.id, d]));
  const refs: SpedFamilyRequestEvidenceRef[] = [];
  for (const id of valid) {
    const doc = byId.get(id);
    if (!doc || doc.deletedAt || doc.learnerId !== scope.learnerId || doc.tenantId !== scope.tenantId) issues.push({ documentId: id, reason: "not_found" });
    else if (doc.uploadedBy !== scope.senderId) issues.push({ documentId: id, reason: "not_uploaded_by_you" });
    else if (doc.retentionMode !== ATTACHMENT_RETENTION) issues.push({ documentId: id, reason: "not_an_attachment_upload" });
    else if (doc.scanStatus !== "clean") issues.push({ documentId: id, reason: "not_scanned_clean" });
    else refs.push({ documentId: doc.id, fileName: doc.fileName, mimeType: doc.mimeType, sizeBytes: doc.sizeBytes, sha256: doc.sha256 });
  }
  return issues.length ? { ok: false, issues } : { ok: true, refs };
}

const refIds = (refs: readonly SpedFamilyRequestEvidenceRef[] | null | undefined) => (refs ?? []).map((r) => r.documentId).sort().join(",");

/** Which of the referenced documents can still be read (clean and not deleted). */
async function availableDocuments(db: Database, events: readonly SpedFamilyRequestEventRow[]): Promise<Set<string>> {
  const ids = [...new Set(events.flatMap((e) => (e.evidenceRefs ?? []).map((r) => r.documentId)))];
  if (ids.length === 0) return new Set();
  const rows = await db.select({ id: iepSourceDocuments.id, deletedAt: iepSourceDocuments.deletedAt, scanStatus: iepSourceDocuments.scanStatus }).from(iepSourceDocuments).where(inArray(iepSourceDocuments.id, ids));
  return new Set(rows.filter((r) => !r.deletedAt && r.scanStatus === "clean").map((r) => r.id));
}

function eventView(e: SpedFamilyRequestEventRow, available: ReadonlySet<string>) {
  return {
    seq: e.seq,
    kind: e.kind,
    actorSide: e.actorSide,
    body: e.body,
    /**
     * What was attached with this message. `available: false` means the
     * document has since been deleted — the record of it stays. The bytes
     * are served by assessment-svc at `downloadPath`, under its own check
     * of the reader's access to this learner.
     */
    attachments: (e.evidenceRefs ?? []).map((r) => ({
      documentId: r.documentId,
      fileName: r.fileName,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      sha256: r.sha256,
      available: available.has(r.documentId),
      downloadPath: available.has(r.documentId) ? `/api/iep/documents/${r.documentId}/download` : null,
    })),
    fromState: e.fromState,
    toState: e.toState,
    createdAt: e.createdAt.toISOString(),
  };
}

/** History with attachment availability resolved once for the whole thread. */
async function historyView(db: Database, events: readonly SpedFamilyRequestEventRow[]) {
  const available = await availableDocuments(db, events);
  return events.map((e) => eventView(e, available));
}

const refusedAttachments = (reply: FastifyReply, issues: { documentId: string; reason: string }[]) =>
  reply.status(400).send({ error: "One or more attachments cannot be sent with this message.", code: "evidence_ref_invalid", issues });

async function loadHistory(db: Database, requestId: string) {
  return db.select().from(spedFamilyRequestEvents).where(eq(spedFamilyRequestEvents.requestId, requestId)).orderBy(asc(spedFamilyRequestEvents.seq));
}

const noStore = async (_req: FastifyRequest, reply: FastifyReply) => {
  reply.header("cache-control", "private, no-store");
};

export function registerFamilyRequestRoutes(app: FastifyInstance, db: Database): void {
  /* ------------------------------------------------------------ create */
  app.post(
    "/api/iep/learners/:learnerId/family-requests",
    { schema: createSchema, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as { clientRequestId: string; topic: string; concern: string; evidence?: string; evidenceRefs?: string[]; versionId?: string };
      const tenantId = claims.tenantId ?? "";

      const relationship = await familyRelationship(db, claims, learnerId, tenantId);
      if (!relationship) {
        await emitIepAudit({ db, request: req, eventType: "IEP_ACCESS_DENIED", tenantId, learnerId, details: { action: "family_request.create" } });
        return reply.status(403).send({ error: "You do not have access to this IEP action.", code: "IEP_CAPABILITY_REQUIRED" });
      }

      const replay = async () => {
        const [existing] = await db
          .select()
          .from(spedFamilyRequests)
          .where(and(eq(spedFamilyRequests.tenantId, tenantId), eq(spedFamilyRequests.requesterPersonId, claims.sub), eq(spedFamilyRequests.clientRequestId, body.clientRequestId)));
        if (!existing) return null;
        const [first] = await db.select().from(spedFamilyRequestEvents).where(and(eq(spedFamilyRequestEvents.requestId, existing.id), eq(spedFamilyRequestEvents.seq, 1)));
        const same =
          refIds(first?.evidenceRefs) === [...(body.evidenceRefs ?? [])].sort().join(",") &&
          existing.learnerId === learnerId &&
          existing.topic === body.topic &&
          existing.concern === body.concern &&
          existing.evidence === (body.evidence ?? "") &&
          (existing.versionId ?? null) === (body.versionId ?? null);
        if (!same) return reply.status(409).send({ error: "This request id was already used for a different request.", code: "idempotency_key_conflict" });
        const viewer: Viewer = { side: "family", relationship };
        return reply.status(200).send({ request: requestView(existing, viewer), history: await historyView(db, await loadHistory(db, existing.id)), replayed: true });
      };
      const replayed = await replay();
      if (replayed) return replayed;

      const [plan] = await db
        .select()
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.learnerId, learnerId)))
        .orderBy(desc(spedIepPlans.createdAt))
        .limit(1);
      if (!plan) return reply.status(409).send({ error: "There is no IEP plan to send this request to yet.", code: "no_iep_plan" });
      if (body.versionId) {
        const [v] = await db
          .select({ id: spedIepVersions.id })
          .from(spedIepVersions)
          .where(and(eq(spedIepVersions.id, body.versionId), eq(spedIepVersions.tenantId, tenantId), eq(spedIepVersions.learnerId, learnerId)));
        if (!v) return reply.status(400).send({ error: "That plan version is not this learner's.", code: "version_not_found" });
      }
      const evidence = await resolveEvidenceRefs(db, { tenantId, learnerId, senderId: claims.sub }, body.evidenceRefs);
      if (!evidence.ok) return refusedAttachments(reply, evidence.issues);
      const [caseManager] = await db
        .select({ personId: spedTeamMemberships.personId })
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, plan.id), eq(spedTeamMemberships.role, "case_manager"), eq(spedTeamMemberships.state, "active")))
        .limit(1);

      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(spedFamilyRequests)
          .values({
            tenantId,
            districtId: plan.districtId,
            schoolId: plan.schoolId,
            learnerId,
            planId: plan.id,
            versionId: body.versionId ?? null,
            reference: familyRequestReference(crypto.getRandomValues(new Uint8Array(8))),
            requesterPersonId: claims.sub,
            requesterRelationship: relationship,
            topic: body.topic,
            concern: body.concern,
            evidence: body.evidence ?? "",
            clientRequestId: body.clientRequestId,
            routedToPersonId: caseManager?.personId ?? null,
          })
          .onConflictDoNothing({ target: [spedFamilyRequests.tenantId, spedFamilyRequests.requesterPersonId, spedFamilyRequests.clientRequestId] })
          .returning();
        if (!row) return null; // a concurrent submit with the same id won
        await tx.insert(spedFamilyRequestEvents).values({
          tenantId,
          requestId: row.id,
          seq: 1,
          kind: "submitted",
          actorPersonId: claims.sub,
          actorSide: "family",
          body: null,
          evidenceRefs: evidence.refs,
          fromState: null,
          toState: "submitted",
          clientRequestId: body.clientRequestId,
        });
        await enqueueOutboxEvent(tx, {
          eventType: "iep.family_request.submitted",
          tenantId,
          learnerId,
          correlationId: req.id,
          payload: { requestId: row.id, reference: row.reference, planId: plan.id, state: "submitted", routedToPersonId: row.routedToPersonId },
        });
        return row;
      });
      if (!created) {
        const raced = await replay();
        if (raced) return raced;
        return reply.status(409).send({ error: "Please retry.", code: "stale_version", retryable: true });
      }
      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_FAMILY_REQUEST_CREATED",
        tenantId,
        learnerId,
        resourceId: created.id,
        resourceType: "sped_family_request",
        details: { reference: created.reference, topic: created.topic, routed: created.routedToPersonId !== null, relationship, attachments: evidence.refs.length },
      });
      return reply.status(201).send({
        request: requestView(created, { side: "family", relationship }),
        history: await historyView(db, await loadHistory(db, created.id)),
        replayed: false,
      });
    },
  );

  /* ------------------------------------------------------------ reads */
  app.get(
    "/api/iep/learners/:learnerId/family-requests",
    { schema: { tags: ["FamilyRequests"], params: idParams("learnerId") }, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const tenantId = claims.tenantId ?? "";
      const base = and(eq(spedFamilyRequests.tenantId, tenantId), eq(spedFamilyRequests.learnerId, learnerId));

      const staff = await assertIepAction(db, claims, "family_request.read", { learnerId });
      if (staff.allow) {
        const rows = await db.select().from(spedFamilyRequests).where(base).orderBy(desc(spedFamilyRequests.createdAt)).limit(200);
        return reply.send({ requests: rows.map((r) => requestView(r, { side: "staff" })) });
      }
      const relationship = await familyRelationship(db, claims, learnerId, tenantId);
      if (!relationship) {
        await emitIepAudit({ db, request: req, eventType: "IEP_ACCESS_DENIED", tenantId, learnerId, details: { action: "family_request.list" } });
        return reply.status(403).send({ error: "You do not have access to this IEP action.", code: "IEP_CAPABILITY_REQUIRED" });
      }
      const rows = await db
        .select()
        .from(spedFamilyRequests)
        .where(and(base, eq(spedFamilyRequests.requesterPersonId, claims.sub)))
        .orderBy(desc(spedFamilyRequests.createdAt))
        .limit(200);
      return reply.send({ requests: rows.map((r) => requestView(r, { side: "family", relationship })) });
    },
  );

  // Registered before /:requestId so "queue" is never read as an id.
  app.get(
    "/api/iep/family-requests/queue",
    { schema: { tags: ["FamilyRequests"] }, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const tenantId = claims.tenantId ?? "";
      const candidates = await db
        .select()
        .from(spedFamilyRequests)
        .where(
          and(
            eq(spedFamilyRequests.tenantId, tenantId),
            eq(spedFamilyRequests.routedToPersonId, claims.sub),
            inArray(spedFamilyRequests.state, ["submitted", "acknowledged", "in_review", "responded"]),
          ),
        )
        .orderBy(asc(spedFamilyRequests.createdAt))
        .limit(200);
      // Routing is a hint, not a grant: each row is re-authorized, so a case
      // manager who has since left the plan stops seeing its requests.
      const visible: SpedFamilyRequestRow[] = [];
      for (const row of candidates) {
        const d = await assertIepAction(db, claims, "family_request.read", { learnerId: row.learnerId, planId: row.planId ?? undefined });
        if (d.allow) visible.push(row);
      }
      return reply.send({ requests: visible.map((r) => requestView(r, { side: "staff" })) });
    },
  );

  app.get(
    "/api/iep/family-requests/:requestId",
    { schema: { tags: ["FamilyRequests"], params: idParams("requestId") }, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const { requestId } = req.params as { requestId: string };
      const [row] = await db.select().from(spedFamilyRequests).where(and(eq(spedFamilyRequests.id, requestId), eq(spedFamilyRequests.tenantId, claims.tenantId ?? "")));
      if (!row) return notFound(reply);
      const viewer = await viewerFor(db, claims, row, false);
      if (!viewer) return notFound(reply);
      const [shared] = viewer.side === "staff" && row.state !== "withdrawn"
        ? await db.select({ ingestionId: spedFamilyDrafts.sourceIngestionId }).from(spedFamilyDrafts)
          .where(and(eq(spedFamilyDrafts.sharedRequestId, row.id), eq(spedFamilyDrafts.tenantId, row.tenantId),
            eq(spedFamilyDrafts.ownerPersonId, row.requesterPersonId), eq(spedFamilyDrafts.learnerId, row.learnerId),
            isNotNull(spedFamilyDrafts.sourceReviewHash), isNull(spedFamilyDrafts.deletedAt))).limit(1) : [];
      return reply.send({ request: requestView(row, viewer), history: await historyView(db, await loadHistory(db, row.id)),
        ...(shared?.ingestionId ? { sharedIngestionId: shared.ingestionId } : {}) });
    },
  );

  /* ------------------------------------------------------------ transitions */
  const transition = (path: string, command: FamilyRequestCommand, side: Side, schema: unknown) =>
    app.post(path, { schema: schema as never, preHandler: authenticate, onRequest: noStore }, async (req, reply) => {
      const claims = req.auth!;
      const { requestId } = req.params as { requestId: string };
      const body = req.body as { expectedVersion: number; clientRequestId?: string; body?: string; concern?: string; evidence?: string; evidenceRefs?: string[]; reason?: string };
      const [row] = await db.select().from(spedFamilyRequests).where(and(eq(spedFamilyRequests.id, requestId), eq(spedFamilyRequests.tenantId, claims.tenantId ?? "")));
      if (!row) return notFound(reply);

      // Authorization is re-resolved for THIS call. Family commands need the
      // requester's current decision right; staff commands need respond.
      let viewer: Viewer | null = null;
      if (side === "family") {
        if (row.requesterPersonId === claims.sub) {
          const rel = await familyRelationship(db, claims, row.learnerId, row.tenantId);
          if (rel) viewer = { side: "family", relationship: rel };
        }
      } else {
        const d = await assertIepAction(db, claims, "family_request.respond", { learnerId: row.learnerId, planId: row.planId ?? undefined });
        if (d.allow) viewer = { side: "staff" };
      }
      if (!viewer) {
        // Visible but not yours to act on → 403; invisible → the same 404 as missing.
        const canSee = await viewerFor(db, claims, row, false);
        if (!canSee) return notFound(reply);
        return reply.status(403).send({ error: "You cannot take this action on the request.", code: "IEP_CAPABILITY_REQUIRED" });
      }

      // Only a family message carries attachments, and only the sender's own.
      const evidence = side === "family" ? await resolveEvidenceRefs(db, { tenantId: row.tenantId, learnerId: row.learnerId, senderId: claims.sub }, body.evidenceRefs) : ({ ok: true, refs: [] } satisfies EvidenceRefCheck);
      if (!evidence.ok) return refusedAttachments(reply, evidence.issues);

      type Outcome =
        | { kind: "ok"; row: SpedFamilyRequestRow; event: SpedFamilyRequestEventRow; replayed: boolean }
        | { kind: "stale"; currentVersion: number }
        | { kind: "illegal"; state: string }
        | { kind: "conflict" };
      const outcome: Outcome = await db.transaction(async (tx) => {
        const [locked] = await tx.select().from(spedFamilyRequests).where(eq(spedFamilyRequests.id, row.id)).for("update");
        if (body.clientRequestId) {
          const [prior] = await tx
            .select()
            .from(spedFamilyRequestEvents)
            .where(and(eq(spedFamilyRequestEvents.requestId, row.id), eq(spedFamilyRequestEvents.clientRequestId, body.clientRequestId)));
          if (prior) {
            if (prior.kind !== eventKindFor(command) || prior.actorPersonId !== claims.sub) return { kind: "conflict" } as const;
            return { kind: "ok", row: locked!, event: prior, replayed: true } as const;
          }
        }
        const next = nextFamilyRequestState(locked!.state, command);
        if (!next) return { kind: "illegal", state: locked!.state } as const;
        if (locked!.version !== body.expectedVersion) return { kind: "stale", currentVersion: locked!.version } as const;

        const now = new Date();
        const patch: Partial<SpedFamilyRequestRow> = { state: next, version: locked!.version + 1, updatedAt: now };
        if (command === "amend") {
          if (body.concern !== undefined) patch.concern = body.concern;
          if (body.evidence !== undefined) patch.evidence = body.evidence;
        }
        if (command === "acknowledge" || (command === "start_review" && !locked!.acknowledgedAt) || (command === "respond" && !locked!.acknowledgedAt)) patch.acknowledgedAt = now;
        if (command === "respond") patch.respondedAt = now;
        if (command === "withdraw") patch.withdrawnAt = now;
        if (command === "close") patch.closedAt = now;
        const [updated] = await tx.update(spedFamilyRequests).set(patch).where(eq(spedFamilyRequests.id, row.id)).returning();

        const [{ seq } = { seq: 0 }] = await tx
          .select({ seq: max(spedFamilyRequestEvents.seq) })
          .from(spedFamilyRequestEvents)
          .where(eq(spedFamilyRequestEvents.requestId, row.id));
        const eventBody =
          command === "amend"
            ? null // the amended text lives on the request; history records that it changed
            : (body.body ?? body.reason ?? null);
        const [event] = await tx
          .insert(spedFamilyRequestEvents)
          .values({
            tenantId: row.tenantId,
            requestId: row.id,
            seq: Number(seq ?? 0) + 1,
            kind: eventKindFor(command),
            actorPersonId: claims.sub,
            actorSide: side,
            body: eventBody,
            evidenceRefs: evidence.refs,
            fromState: locked!.state,
            toState: next,
            clientRequestId: body.clientRequestId ?? null,
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: `iep.family_request.${eventKindFor(command)}` as IepLocalEventName,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          correlationId: req.id,
          payload: { requestId: row.id, reference: row.reference, seq: event!.seq, state: next, requesterPersonId: row.requesterPersonId, routedToPersonId: row.routedToPersonId },
        });
        return { kind: "ok", row: updated!, event: event!, replayed: false } as const;
      });

      if (outcome.kind === "conflict") {
        return reply.status(409).send({ error: "This request id was already used for a different action.", code: "idempotency_key_conflict" });
      }
      if (outcome.kind === "illegal") {
        return reply.status(409).send({ error: "That action is not available in the request's current state.", code: "illegal_transition", state: outcome.state });
      }
      if (outcome.kind === "stale") {
        return reply.status(409).send({ error: "The request changed. Reload it and try again.", code: "stale_version", currentVersion: outcome.currentVersion, retryable: true });
      }
      if (!outcome.replayed) {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_FAMILY_REQUEST_TRANSITIONED",
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          resourceId: row.id,
          resourceType: "sped_family_request",
          details: { command, from: outcome.event.fromState, to: outcome.event.toState, seq: outcome.event.seq, side, attachments: (outcome.event.evidenceRefs ?? []).length },
        });
      }
      return reply.send({
        request: requestView(outcome.row, viewer),
        event: eventView(outcome.event, await availableDocuments(db, [outcome.event])),
        replayed: outcome.replayed,
      });
    });

  transition("/api/iep/family-requests/:requestId/amend", "amend", "family", mutationSchema({ concern: TEXT(4000, 1), evidence: TEXT(4000), evidenceRefs: EVIDENCE_REFS }));
  transition("/api/iep/family-requests/:requestId/reply", "family_reply", "family", mutationSchema({ body: TEXT(4000, 1), evidenceRefs: EVIDENCE_REFS }, ["body"]));
  transition("/api/iep/family-requests/:requestId/withdraw", "withdraw", "family", mutationSchema({ reason: TEXT(1000) }));
  transition("/api/iep/family-requests/:requestId/acknowledge", "acknowledge", "staff", mutationSchema({}));
  transition("/api/iep/family-requests/:requestId/start-review", "start_review", "staff", mutationSchema({}));
  transition("/api/iep/family-requests/:requestId/respond", "respond", "staff", mutationSchema({ body: TEXT(4000, 1) }, ["body"]));
  transition("/api/iep/family-requests/:requestId/close", "close", "staff", mutationSchema({ body: TEXT(4000) }));
}

export { isOpenFamilyRequest };
