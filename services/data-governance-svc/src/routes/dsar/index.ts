/**
 * DSAR intake + lifecycle routes (Sprint 5).
 *
 * Intake (`POST /dsar`) is open to anyone with a verified identity OR a
 * parent acting for a learner under 13 (COPPA). The queue and lifecycle
 * transitions require a DSAR processor (platform or district admin, the
 * latter scoped to their own district). Erasure-type fulfillment runs the
 * erasure fan-out; access/portability runs the export fan-out and attaches
 * the bundle as evidence.
 */
import { signReceipt, signingKeyringFromEnv } from "@aivo/security";
import { GOVERNANCE_RECEIPT_VERSION, findSensitiveFields } from "@aivo/enterprise-core";
import type { FastifyInstance } from "fastify";
import { emitAuditEvent } from "@aivo/audit-svc";
import {
  actorOf,
  requireDsarProcessor,
  tenantScopeFor,
  isPlatformAdmin,
  isDistrictAdmin,
} from "../context.js";
import { hasVerifiedStepUp } from "../../lib/step-up-internal.js";
import {
  createDsar,
  getDsar,
  getTimeline,
  listDsars,
  assignDsar,
  approveDsar,
  rejectDsar,
  startFulfillment,
  fulfillDsar,
  verifyIdentity,
  recordServiceResponse,
  slaStatusFor,
  computeKpis,
  pageDsarQueue,
  summarizeDsarQueue,
  type CreateDsarInput,
  type DsarEvent,
  type DsarRequest,
  type DsarStatus,
  type DsarType,
} from "../../services/dsar-store.js";
import { FamilyErasureHeld } from "../../services/family-erasure.js";
import { runErasureFanout } from "../../orchestrator/erasure.js";
import {
  exportCompleteness,
  runExportFanout,
  serializeExportArtifact,
  validateArt20Bundle,
} from "../../orchestrator/export.js";
import { deleteArtifact, putArtifact, readArtifact } from "../../lib/export-storage.js";
import { purgeSubjectExportArtifacts } from "../../lib/export-artifact-purge.js";
import {
  exportArtifactStore,
  hashToken,
  tokenMatches,
  mintDownloadToken,
} from "../../services/export-artifact-store.js";
import { dataGovernanceRouteLog } from "../../lib/route-log.js";

const DSAR_TYPES = new Set<DsarType>([
  "access",
  "erasure",
  "portability",
  "rectification",
  "restriction",
  "objection",
]);

const DSAR_STATUSES = new Set<DsarStatus>([
  "intake",
  "identity_verification",
  "assigned",
  "approved",
  "fulfilling",
  "fulfilled",
  "rejected",
]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Queue page cap; also the default page size. */
export const DSAR_QUEUE_MAX_LIMIT = 200;

function encodeQueueCursor(c: { t: string; i: string; s: string }): string {
  return Buffer.from(JSON.stringify(c), "utf8").toString("base64url");
}
function decodeQueueCursor(raw: string): { t: string; i: string; s: string } | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 400) return null;
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    const iso = (x: unknown) => typeof x === "string" && x.length <= 40 && !Number.isNaN(new Date(x).getTime());
    if (!v || !iso(v.t) || !iso(v.s) || typeof v.i !== "string" || !UUID_RE.test(v.i)) return null;
    return { t: new Date(v.t).toISOString(), i: v.i, s: new Date(v.s).toISOString() };
  } catch {
    return null;
  }
}

/** One operator read to record before a cross-tenant body leaves. */
export interface DsarReadAudit {
  actorId: string | null;
  tenantId: string | null;
  eventType: string;
  resourceId: string;
  details: Record<string, unknown>;
}

export interface DsarRouteOptions {
  /**
   * Durable audit sink for operator reads. Production wires the hash-chained
   * audit_events append (server.ts); a throw refuses the read with 503.
   * Without a database (local/test only — the DSAR store itself refuses to
   * run without one in production) reads are logged, not persisted.
   */
  auditRead?: (row: DsarReadAudit) => Promise<void>;
  erase?: typeof runErasureFanout;
  isFamilyRequest?: (dsarId:string) => Promise<boolean>;
}

export function registerDsarRoutes(app: FastifyInstance, options: DsarRouteOptions = {}): void {
  const auditRead =
    options.auditRead ??
    (async (row: DsarReadAudit) => {
      // Ids and the event only: `details` carries the caller's query filters.
      dataGovernanceRouteLog.logger.info(
        { event: "dsar_operator_read", actorId: row.actorId, tenantId: row.tenantId, eventType: row.eventType, resourceId: row.resourceId },
        "DSAR operator read (no durable audit sink)",
      );
    });
  const unavailable = (reply: any, reason?: string) =>
    reply.code(503).send({
      error: "temporarily_unavailable",
      code: "temporarily_unavailable",
      retryable: true,
      ...(reason ? { reason } : {}),
    });

  // ── Intake ─────────────────────────────────────────────────────────────────
  app.post<{ Body: Partial<CreateDsarInput> & { type?: string } }>(
    "/dsar",
    async (request, reply) => {
      const body = request.body ?? {};
      const actor = actorOf(request);
      if (!body.type || !DSAR_TYPES.has(body.type as DsarType)) {
        return reply.code(400).send({ error: "valid 'type' is required", types: [...DSAR_TYPES] });
      }
      if (!body.subjectId) {
        return reply.code(400).send({ error: "subjectId is required" });
      }
      // Open intake requires EITHER an authenticated requester OR a
      // parent-on-behalf-of-minor declaration (COPPA path).
      const hasVerifiedIdentity = Boolean(actor.actorId);
      if (!hasVerifiedIdentity && !body.onBehalfOfMinor) {
        return reply
          .code(401)
          .send({ error: "intake requires a verified identity or an on-behalf-of-minor request" });
      }

      const record = await createDsar({
        tenantId: body.tenantId ?? actor.tenantId,
        type: body.type as DsarType,
        regulations: body.regulations,
        subjectId: body.subjectId,
        subjectType: body.subjectType,
        subjectEmail: body.subjectEmail ?? null,
        requesterId: body.requesterId ?? actor.actorId,
        requesterRole: body.requesterRole ?? actor.actorRole,
        onBehalfOfMinor: body.onBehalfOfMinor,
        slaOverride: body.slaOverride,
      });
      void emitAuditEvent({
        actorId: record.requesterId ?? undefined,
        actorRole: record.requesterRole ?? "system",
        action: "dsar_requested",
        resourceType: "dsar_request",
        resourceId: record.id,
        metadata: { type: record.type, subjectId: record.subjectId },
      });
      return reply.code(201).send(record);
    },
  );

  // ── Admin queue ──────────────────────────────────────────────────────────────
  // C6 (WS3): search + cursor + KPI summary, additive over the legacy
  // `{ requests, kpis }` body (both unchanged in meaning: `kpis` still
  // covers the status-filtered scope). Added: `summary` (the whole scope),
  // `nextCursor`, `total` (matches at the snapshot), `readAt`, `sourceAsOf`.
  // Without `limit` the page size is 200. A platform admin's read spans
  // tenants and is audited before the body leaves; a store or audit
  // failure is 503 temporarily_unavailable, never an empty queue.
  app.get<{
    Querystring: { status?: string; type?: string; q?: string; cursor?: string; limit?: string };
  }>("/dsar", async (request, reply) => {
    const actor = requireDsarProcessor(request, reply);
    if (!actor) return;
    const query = request.query ?? {};
    const invalid = (code: string) => reply.code(422).send({ error: code, code });
    if (query.status !== undefined && !DSAR_STATUSES.has(query.status as DsarStatus)) {
      return invalid("invalid_status");
    }
    if (query.type !== undefined && !DSAR_TYPES.has(query.type as DsarType)) {
      return invalid("invalid_type");
    }
    if (query.q !== undefined && query.q.length > 200) return invalid("invalid_query");
    let limit = DSAR_QUEUE_MAX_LIMIT;
    if (query.limit !== undefined) {
      const n = Number(query.limit);
      if (!Number.isInteger(n) || n < 1 || n > DSAR_QUEUE_MAX_LIMIT) return invalid("invalid_limit");
      limit = n;
    }
    const now = new Date();
    let snapshotAt = now.toISOString();
    let after: { createdAt: string; id: string } | undefined;
    if (query.cursor !== undefined) {
      const decoded = decodeQueueCursor(query.cursor);
      if (!decoded) return invalid("invalid_cursor");
      snapshotAt = decoded.s;
      after = { createdAt: decoded.t, id: decoded.i };
    }
    const status = query.status as DsarStatus | undefined;
    let body: Record<string, unknown>;
    try {
      const scope = tenantScopeFor(actor);
      const scoped = await listDsars({ tenantScope: scope });
      const filtered = status ? scoped.filter((r) => r.status === status) : scoped;
      const page = pageDsarQueue(filtered, {
        q: query.q,
        type: query.type as DsarType | undefined,
        limit,
        snapshotAt,
        after,
      });
      const summary = summarizeDsarQueue(scoped, now);
      const last = page.items[page.items.length - 1];
      body = {
        requests: page.items.map((r) => ({ ...r, sla: slaStatusFor(r, now) })),
        kpis: computeKpis(filtered, now),
        summary,
        nextCursor:
          page.hasMore && last ? encodeQueueCursor({ t: last.createdAt, i: last.id, s: snapshotAt }) : null,
        total: page.total,
        readAt: now.toISOString(),
        sourceAsOf: summary.sourceAsOf,
      };
    } catch {
      dataGovernanceRouteLog.logger.error({ event: "dsar_queue_unavailable" }, "DSAR queue read failed");
      return unavailable(reply);
    }
    if (isPlatformAdmin(actor)) {
      try {
        await auditRead({
          actorId: actor.actorId,
          tenantId: null,
          eventType: "privacy.request.queue_read",
          resourceId: "all_tenants",
          details: {
            statusFilter: status ?? null,
            typeFilter: query.type ?? null,
            searched: Boolean(query.q),
            returned: (body.requests as unknown[]).length,
          },
        });
      } catch {
        return unavailable(reply, "audit_unavailable");
      }
    }
    return body;
  });

  // ── Detail + timeline + evidence ─────────────────────────────────────────────
  // C6 (WS3): typed outcomes. An unknown or malformed id is
  // 404 { code: "privacy_request_not_found" }; a store failure is
  // 503 { code: "temporarily_unavailable" } — the console can tell "this
  // request does not exist" from "we could not look". Out-of-scope stays a
  // 403, now typed. readAt is added; a platform admin's read is audited.
  app.get<{ Params: { id: string } }>("/dsar/:id", async (request, reply) => {
    const actor = requireDsarProcessor(request, reply);
    if (!actor) return;
    const notFound = () =>
      reply.code(404).send({ error: "Not found", code: "privacy_request_not_found" });
    if (!UUID_RE.test(request.params.id)) return notFound();
    let record: DsarRequest | undefined;
    let timeline: DsarEvent[] = [];
    try {
      record = await getDsar(request.params.id);
      if (record && canAccess(actor, record.tenantId)) timeline = await getTimeline(record.id);
    } catch {
      dataGovernanceRouteLog.logger.error({ event: "dsar_detail_unavailable" }, "DSAR detail read failed");
      return unavailable(reply);
    }
    if (!record) return notFound();
    if (!canAccess(actor, record.tenantId)) {
      return reply.code(403).send({ error: "Out of scope", code: "privacy_request_out_of_scope" });
    }
    if (isPlatformAdmin(actor)) {
      try {
        await auditRead({
          actorId: actor.actorId,
          tenantId: record.tenantId,
          eventType: "privacy.request.detail_read",
          resourceId: record.id,
          details: { type: record.type, status: record.status },
        });
      } catch {
        return unavailable(reply, "audit_unavailable");
      }
    }
    return {
      request: record,
      timeline,
      sla: slaStatusFor(record),
      readAt: new Date().toISOString(),
    };
  });

  app.post<{ Params: { id: string }; Body: { method?: string } }>(
    "/dsar/:id/verify-identity",
    async (request, reply) => {
      const actor = requireDsarProcessor(request, reply);
      if (!actor) return;
      const record = await getDsar(request.params.id);
      if (!record) return reply.code(404).send({ error: "Not found" });
      if (!canAccess(actor, record.tenantId))
        return reply.code(403).send({ error: "Out of scope" });
      const updated = await verifyIdentity(record.id, request.body?.method ?? "manual", actor);
      void emitAuditEvent({
        actorId: actor.actorId ?? undefined,
        actorRole: actor.actorRole ?? "system",
        action: "dsar_identity_verified",
        resourceType: "dsar_request",
        resourceId: record.id,
      });
      return updated;
    },
  );

  app.post<{ Params: { id: string }; Body: { assigneeId?: string } }>(
    "/dsar/:id/assign",
    async (request, reply) => {
      const actor = requireDsarProcessor(request, reply);
      if (!actor) return;
      const record = await getDsar(request.params.id);
      if (!record) return reply.code(404).send({ error: "Not found" });
      if (!canAccess(actor, record.tenantId))
        return reply.code(403).send({ error: "Out of scope" });
      const assigneeId = request.body?.assigneeId ?? actor.actorId ?? "unassigned";
      return assignDsar(record.id, assigneeId, actor);
    },
  );

  app.post<{ Params: { id: string } }>("/dsar/:id/approve", async (request, reply) => {
    const actor = requireDsarProcessor(request, reply);
    if (!actor) return;
    const record = await getDsar(request.params.id);
    if (!record) return reply.code(404).send({ error: "Not found" });
    if (!canAccess(actor, record.tenantId)) return reply.code(403).send({ error: "Out of scope" });
    if (!record.identityVerified) {
      return reply.code(409).send({ error: "identity must be verified before approval" });
    }
    const updated = await approveDsar(record.id, actor);
    void emitAuditEvent({
      actorId: actor.actorId ?? undefined,
      actorRole: actor.actorRole ?? "system",
      action: "dsar_approved",
      resourceType: "dsar_request",
      resourceId: record.id,
    });
    return updated;
  });

  app.post<{ Params: { id: string }; Body: { reason?: string } }>(
    "/dsar/:id/reject",
    async (request, reply) => {
      const actor = requireDsarProcessor(request, reply);
      if (!actor) return;
      const record = await getDsar(request.params.id);
      if (!record) return reply.code(404).send({ error: "Not found" });
      if (!canAccess(actor, record.tenantId))
        return reply.code(403).send({ error: "Out of scope" });
      const updated = await rejectDsar(record.id, request.body?.reason ?? "not specified", actor);
      void emitAuditEvent({
        actorId: actor.actorId ?? undefined,
        actorRole: actor.actorRole ?? "system",
        action: "dsar_rejected",
        resourceType: "dsar_request",
        resourceId: record.id,
      });
      return updated;
    },
  );

  // ── Fulfill: runs the erasure or export fan-out ──────────────────────────────
  app.post<{ Params: { id: string } }>("/dsar/:id/fulfill", async (request, reply) => {
    const actor = requireDsarProcessor(request, reply);
    if (!actor) return;
    const record = await getDsar(request.params.id);
    if (!record) return reply.code(404).send({ error: "Not found" });
    if (!canAccess(actor, record.tenantId)) return reply.code(403).send({ error: "Out of scope" });
    if (record.status !== "approved" && record.status !== "fulfilling") {
      return reply.code(409).send({ error: "request must be approved before fulfillment" });
    }
    // Irreversible erasure requires a FRESH, VERIFIED `data:erase` step-up
    // grant for EVERY operator — platform admins included (round 10). The
    // old gate checked header PRESENCE only (any string passed) and
    // exempted platform operators entirely; identity-svc's verify-internal
    // now does the real verify: signature + step_up family + exact scope +
    // sub/sid/stepUpCtx binding against this caller + single-use jti
    // consumption. Fails closed when identity-svc is unreachable.
    if (record.type === "erasure" && !(await hasVerifiedStepUp(request, "data:erase", await options.isFamilyRequest?.(record.id)))) {
      return reply
        .code(403)
        .send({ error: "step-up required for erasure", code: "STEP_UP_REQUIRED" });
    }

    await startFulfillment(record.id, actor);

    if (record.type === "erasure") {
      let outcome;
      try {
        outcome = await (options.erase ?? runErasureFanout)({
        subjectId: record.subjectId,
        subjectType: record.subjectType,
        tenantId: record.tenantId,
        dsarId: record.id,
        });
      } catch (error) {
        if (error instanceof FamilyErasureHeld) return reply.code(409).send({error:error.message});
        throw error;
      }
      await recordServiceResponse(record.id, {
        kind: "erasure",
        checksum: outcome.checksum,
        totalErased: outcome.totalErased,
        totalAnonymized: outcome.totalAnonymized,
        failedServices: outcome.failedServices,
      });
      if (!outcome.allConfirmed) {
        // GL-F02: an owner that failed AND an owner that was never reached
        // both block the receipt. Never let `failedServices: []` with an
        // empty fan-out read as a completed erasure.
        return reply.code(502).send({
          error: "partial erasure fan-out — not all required data owners confirmed",
          failedServices: outcome.failedServices,
          missingServices: outcome.missingServices,
          retryableServices: outcome.retryableServices,
          requiredServices: outcome.requiredServices,
          checksum: outcome.checksum,
        });
      }
      // Erasure linkage (PR3-P1-08): no export bundle may outlive the
      // subject's erasure — purge stored artifacts and mark the rows.
      // R14: the purge is the SHARED coordinator both finalization entry
      // points (this one and the legacy deletion finalizer) call.
      const purge = await purgeSubjectExportArtifacts(record.subjectId);
      const failedArtifactDeletes = purge.failedArtifactIds;
      const exportArtifactsErased = purge.erasedCount;
      if (failedArtifactDeletes.length > 0) {
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "system",
          action: "dsar_export_erasure_failed",
          resourceType: "dsar_request",
          resourceId: record.id,
          metadata: {
            checksum: outcome.checksum,
            failedArtifactIds: failedArtifactDeletes,
            erasedArtifactCount: exportArtifactsErased,
          },
        });
        return reply.code(502).send({
          error: "export artifact deletion could not be verified",
          failedArtifactIds: failedArtifactDeletes,
          checksum: outcome.checksum,
        });
      }
      // GL-A3-4: the erasure receipt is SIGNED when the signing keyring is
      // configured — algorithm, key version, signer and signing time are all
      // covered by the MAC, so the receipt cannot be fabricated or
      // re-attributed with table access alone. Absent keyring: the receipt
      // is still issued (DSAR fulfilment is legally time-bound) but says so
      // honestly and logs loudly.
      const receiptPayload = {
        kind: "erasure_receipt",
        receiptVersion: GOVERNANCE_RECEIPT_VERSION,
        checksum: outcome.checksum,
        totalErased: outcome.totalErased,
        totalAnonymized: outcome.totalAnonymized,
        services: outcome.results.map((r) => r.service),
        // The manifest this erasure was measured COMPLETE against — an
        // auditor can re-derive the verdict from the receipt alone.
        requiredServices: outcome.requiredServices,
        exportArtifactsErased,
      };
      const signingKeyring = signingKeyringFromEnv();
      const signature = signingKeyring
        ? signReceipt(receiptPayload, signingKeyring, "data-governance-svc")
        : null;
      if (!signature) {
        dataGovernanceRouteLog.logger.warn(
          { dsarId: record.id },
          "erasure receipt issued UNSIGNED — AIVO_RECEIPT_SIGNING_KEY_V1 not configured",
        );
      }
      const updated = await fulfillDsar(record.id, { ...receiptPayload, signature }, actor);
      void emitAuditEvent({
        actorId: actor.actorId ?? undefined,
        actorRole: actor.actorRole ?? "system",
        action: "dsar_fulfilled",
        resourceType: "dsar_request",
        resourceId: record.id,
        metadata: { type: "erasure", checksum: outcome.checksum },
      });
      return { request: updated, erasure: outcome };
    }

    // access / portability / others → durable export artifact (PR3-P1-08):
    // build → checksum → encrypted private storage → persist the job row.
    // The response returns metadata; bytes leave only through the one-time
    // download route below.
    const regulation = (record as { regulation?: string }).regulation ?? "gdpr";
    const scope = { services: "all-subscribed", subjectId: record.subjectId, subjectType: record.subjectType };
    // B14: no new export intake while the subject's erasure fence is active.
    const fence = await exportArtifactStore.getErasureFence(record.subjectId);
    if (fence?.active) {
      return reply.code(409).send({
        error: "subject erasure fence is active — export intake refused",
        subjectId: record.subjectId,
      });
    }
    const artifact = await exportArtifactStore.create({
      dsarId: record.id,
      tenantId: record.tenantId,
      subjectId: record.subjectId,
      subjectType: record.subjectType,
      regulation,
      scope,
    });
    await exportArtifactStore.update(artifact.id, { status: "building" });
    let bundle;
    try {
      bundle = await runExportFanout({
        subjectId: record.subjectId,
        subjectType: record.subjectType,
        tenantId: record.tenantId,
        subjectEmail: record.subjectEmail,
        dsarId: record.id,
        regulation,
        scope,
      });
    } catch (err: any) {
      // B14: CAS from the live build states — if the purge already settled
      // this row to `erased`, it stays erased.
      await exportArtifactStore.updateIf(artifact.id, ["queued", "building"], { status: "failed", error: String(err?.message ?? err), completedAt: new Date() });
      throw err;
    }
    const check = validateArt20Bundle(bundle);
    const completeness = exportCompleteness(bundle);
    // GL-F03 last line of defense. Each owner already projects an
    // allowlisted DTO and the shared subscriber refuses a credential-bearing
    // bundle, but the bytes about to be written to durable storage and
    // handed to a requester get one more name-shaped scan. Only the offending
    // PATHS are recorded — never the values.
    const sensitive = findSensitiveFields(bundle.data);
    if (sensitive.length > 0) {
      await exportArtifactStore.updateIf(artifact.id, ["queued", "building"], {
        status: "failed",
        error: `refused: credential-shaped fields in bundle (${sensitive
          .map((f) => f.path)
          .join(", ")})`,
        completedAt: new Date(),
      });
      void emitAuditEvent({
        actorId: actor.actorId ?? undefined,
        actorRole: actor.actorRole ?? "system",
        action: "dsar_export_refused_sensitive_fields",
        resourceType: "dsar_export_artifact",
        resourceId: artifact.id,
        metadata: { dsarId: record.id, paths: sensitive.map((f) => f.path) },
      });
      dataGovernanceRouteLog.logger.error(
        { dsarId: record.id, paths: sensitive.map((f) => f.path) },
        "DSAR export REFUSED — bundle carried credential-shaped fields",
      );
      return reply.code(500).send({
        error: "export refused: credential-shaped fields in bundle",
        jobId: artifact.id,
        // Paths only. The values are exactly what must not be echoed.
        paths: sensitive.map((f) => f.path),
      });
    }
    // GL-F02: the pre-fix route recorded failedServices and art20Valid but
    // stored a `ready` artifact and called fulfillDsar() regardless — so an
    // export missing whole data owners, or valid against nothing at all,
    // closed the request. A portability request is satisfied only by a
    // COMPLETE, VALID bundle; anything else is persisted as an explicitly
    // labelled `partial` artifact and the DSAR stays open.
    if (!completeness.complete || !check.valid) {
      await exportArtifactStore.updateIf(artifact.id, ["queued", "building"], {
        status: "partial",
        manifest: bundle.manifest as unknown as Record<string, unknown>,
        error: [...completeness.reasons, ...check.errors].join("; "),
        completedAt: new Date(),
      });
      await recordServiceResponse(record.id, {
        kind: "export_incomplete",
        jobId: artifact.id,
        failedServices: completeness.failedServices,
        missingServices: completeness.missingServices,
        art20Valid: check.valid,
        art20Errors: check.errors,
      });
      void emitAuditEvent({
        actorId: actor.actorId ?? undefined,
        actorRole: actor.actorRole ?? "system",
        action: "dsar_export_incomplete",
        resourceType: "dsar_export_artifact",
        resourceId: artifact.id,
        metadata: {
          dsarId: record.id,
          failedServices: completeness.failedServices,
          missingServices: completeness.missingServices,
          art20Valid: check.valid,
        },
      });
      return reply.code(502).send({
        error: "incomplete export fan-out — request NOT fulfilled",
        jobId: artifact.id,
        status: "partial",
        failedServices: completeness.failedServices,
        missingServices: completeness.missingServices,
        requiredServices: bundle.manifest.requiredServices,
        art20Valid: check.valid,
        art20Errors: check.errors,
        reasons: completeness.reasons,
      });
    }
    const serialized = serializeExportArtifact(bundle, {
      generatedBy: `${actor.actorRole ?? "system"}:${actor.actorId ?? "system"}`,
      scope,
      dsarId: record.id,
    });
    let stored;
    try {
      stored = await putArtifact(`dsar/${record.id}/${artifact.id}.json`, serialized.body);
    } catch (err: any) {
      await exportArtifactStore.updateIf(artifact.id, ["queued", "building"], { status: "failed", error: String(err?.message ?? err), completedAt: new Date() });
      return reply.code(502).send({ error: "export artifact storage failed", detail: String(err?.message ?? err) });
    }
    // B14: publication is a single atomic compare-and-set that BOTH requires
    // the row to still be `building` AND requires no active erasure fence
    // for the subject. A purge that raised the fence (or settled this row)
    // strictly wins: this exporter loses publication rights, the bytes it
    // just wrote are deleted as orphans, and nothing becomes retrievable.
    const published = await exportArtifactStore.updateIf(
      artifact.id,
      ["building"],
      {
        status: "ready",
        manifest: serialized.manifest as unknown as Record<string, unknown>,
        checksum: serialized.checksum,
        storageRef: stored.storageRef,
        sizeBytes: stored.sizeBytes,
        completedAt: new Date(),
      },
      { requireNoActiveFence: true },
    );
    if (!published) {
      try {
        await deleteArtifact(stored.storageRef);
      } catch (cleanupErr: any) {
        dataGovernanceRouteLog.logger.error(
          { artifactId: artifact.id, storageRef: stored.storageRef, err: cleanupErr },
          "orphan export bytes could not be deleted after fenced publish — manual cleanup required",
        );
      }
      void emitAuditEvent({
        actorId: actor.actorId ?? undefined,
        actorRole: actor.actorRole ?? "system",
        action: "dsar_export_publish_fenced",
        resourceType: "dsar_export_artifact",
        resourceId: artifact.id,
        metadata: { dsarId: record.id, subjectId: record.subjectId },
      });
      return reply.code(409).send({
        error:
          "export publication refused — the subject was erased (or the artifact settled) while this export was building",
        jobId: artifact.id,
      });
    }
    await recordServiceResponse(record.id, {
      kind: "export_built",
      jobId: artifact.id,
      checksum: serialized.checksum,
      sizeBytes: stored.sizeBytes,
      failedServices: bundle.manifest.failedServices,
      missingServices: bundle.manifest.missingServices,
      requiredServices: bundle.manifest.requiredServices,
    });
    const updated = await fulfillDsar(
      record.id,
      {
        kind: "export_bundle",
        jobId: artifact.id,
        checksum: serialized.checksum,
        manifest: serialized.manifest,
        art20Valid: check.valid,
      },
      actor,
    );
    void emitAuditEvent({
      actorId: actor.actorId ?? undefined,
      actorRole: actor.actorRole ?? "system",
      action: "dsar_export_built",
      resourceType: "dsar_export_artifact",
      resourceId: artifact.id,
      metadata: { dsarId: record.id, checksum: serialized.checksum, sizeBytes: stored.sizeBytes, art20Valid: check.valid },
    });
    void emitAuditEvent({
      actorId: actor.actorId ?? undefined,
      actorRole: actor.actorRole ?? "system",
      action: "dsar_fulfilled",
      resourceType: "dsar_request",
      resourceId: record.id,
      metadata: { type: record.type, art20Valid: check.valid, jobId: artifact.id },
    });
    return { request: updated, artifact: { jobId: artifact.id, checksum: serialized.checksum, sizeBytes: stored.sizeBytes, manifest: serialized.manifest } };
  });

  // ── Export artifact metadata (replaces the old rebuild-on-GET download) ────
  app.get<{ Params: { id: string } }>("/dsar/:id/export", async (request, reply) => {
    const actor = requireDsarProcessor(request, reply);
    if (!actor) return;
    const record = await getDsar(request.params.id);
    if (!record) return reply.code(404).send({ error: "Not found" });
    if (!canAccess(actor, record.tenantId)) return reply.code(403).send({ error: "Out of scope" });
    const artifact = await exportArtifactStore.latestReadyForDsar(record.id);
    if (!artifact) {
      return reply.code(404).send({ error: "No built export artifact — fulfill the request first, then mint a download link via POST /dsar/:id/export-link" });
    }
    return {
      jobId: artifact.id,
      status: artifact.status,
      checksum: artifact.checksum,
      sizeBytes: artifact.sizeBytes,
      manifest: artifact.manifest,
      createdAt: artifact.createdAt,
    };
  });

  // ── Expiring ONE-TIME download authorization (PR3-P1-08) ───────────────────
  app.post<{ Params: { id: string } }>("/dsar/:id/export-link", async (request, reply) => {
    const actor = requireDsarProcessor(request, reply);
    if (!actor) return;
    const record = await getDsar(request.params.id);
    if (!record) return reply.code(404).send({ error: "Not found" });
    if (!canAccess(actor, record.tenantId)) return reply.code(403).send({ error: "Out of scope" });
    const artifact = await exportArtifactStore.latestReadyForDsar(record.id);
    if (!artifact) return reply.code(404).send({ error: "No ready export artifact for this request" });

    const token = mintDownloadToken();
    const expiresAt = new Date(Date.now() + 15 * 60_000);
    const issued = await exportArtifactStore.updateIf(artifact.id, ["ready"], {
      downloadTokenHash: hashToken(token),
      downloadExpiresAt: expiresAt,
      downloadedAt: null,
    }, { requireNoActiveFence: true, expectedTokenHash: artifact.downloadTokenHash });
    if (!issued) return reply.code(409).send({ error: "export changed — request a new download link" });
    void emitAuditEvent({
      actorId: actor.actorId ?? undefined,
      actorRole: actor.actorRole ?? "system",
      action: "dsar_export_download_link_issued",
      resourceType: "dsar_export_artifact",
      resourceId: artifact.id,
      metadata: { dsarId: record.id, expiresAt: expiresAt.toISOString() },
    });
    return {
      jobId: artifact.id,
      downloadUrl: `/exports/download?job=${encodeURIComponent(artifact.id)}&token=${token}`,
      expiresAt: expiresAt.toISOString(),
      checksum: artifact.checksum,
    };
  });

  // ── Token-authorized single-use download (the "scoped signed URL") ─────────
  app.get<{ Querystring: { job?: string; token?: string } }>(
    "/exports/download",
    async (request, reply) => {
      reply.header("Cache-Control", "private, no-store");
      reply.header("Referrer-Policy", "no-referrer");
      reply.header("X-Content-Type-Options", "nosniff");
      const { job, token } = request.query;
      if (!job || !token) return reply.code(400).send({ error: "job and token are required" });
      // Consumed at claim, including storage failures and process death. Only an
      // authorized link remint creates a new generation; this token never reopens.
      const tokenHash = hashToken(token);
      const artifact = await exportArtifactStore.claimDownload(job, tokenHash, new Date());
      if (!artifact?.storageRef) {
        // Preserve the public contract for a valid, consumed generation while
        // keeping wrong/expired/replaced bearer tokens indistinguishable.
        const current = await exportArtifactStore.getById(job);
        if (current?.status === "ready" && tokenMatches(token, current.downloadTokenHash) && current.downloadedAt && current.downloadExpiresAt && current.downloadExpiresAt > new Date()) {
          return reply.code(410).send({ error: "download already used — request a new link" });
        }
        return reply.code(403).send({ error: "download unavailable — request a new link" });
      }
      let body: Buffer;
      try {
        body = await readArtifact(artifact.storageRef);
      } catch {
        return reply.code(502).send({ error: "artifact storage unavailable — request a new link", code: "EXPORT_REMINT_REQUIRED" });
      }
      if (!(await exportArtifactStore.downloadClaimCurrent(artifact.id, tokenHash, new Date()))) {
        return reply.code(410).send({ error: "download revoked or replaced before delivery" });
      }
      void emitAuditEvent({
        actorRole: "system",
        action: "dsar_export_downloaded",
        resourceType: "dsar_export_artifact",
        resourceId: artifact.id,
        metadata: { dsarId: artifact.dsarId, subjectId: artifact.subjectId, checksum: artifact.checksum },
      });
      reply.header("content-type", "application/json");
      reply.header("content-disposition", `attachment; filename="dsar-${artifact.dsarId ?? artifact.subjectId}-export.json"`);
      return reply.send(body);
    },
  );
}

function canAccess(
  actor: { actorRole: string | null; tenantId: string | null },
  recordTenantId: string | null,
): boolean {
  if (isPlatformAdmin(actor as any)) return true;
  if (isDistrictAdmin(actor as any))
    return recordTenantId !== null && recordTenantId === actor.tenantId;
  return false;
}

