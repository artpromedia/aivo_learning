/**
 * Learner deletion-request lifecycle (the COPPA/FERPA RTBF surface that
 * predates the canonical DSAR workflow in routes/dsar/).
 *
 * GL-F01 — this file was the weakest authorization path in the service:
 *
 *   1. `approve` / `ready-for-hard-delete` / `finalize` looked the record up
 *      by ID and checked only that the CALLER held an admin role. Nothing
 *      tied the record to the caller's tenant, so a district admin holding a
 *      foreign request ID could advance another district's deletion.
 *   2. `finalize` evaluated legal holds against `actor.tenantId` with a null
 *      districtId — the OPERATOR's scope, not the SUBJECT's — so a hold
 *      attached to the learner's own district did not block it.
 *   3. `finalize` flipped the row to HARD_DELETED without running the
 *      canonical erasure fan-out and without a fresh step-up, so a status
 *      could claim hard deletion while every owner still held the rows.
 *
 * All three are closed below: every read and mutation resolves the SUBJECT's
 * scope from the learners table and authorizes against it, finalization
 * requires a verified fresh `data:erase` grant, holds are evaluated against
 * the subject, and HARD_DELETED is reachable only from a fully confirmed
 * erasure fan-out with valid per-owner receipts. Request IDs and audit rows
 * are untouched, so historical records survive the change.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { emitAuditEvent } from "@aivo/audit-svc";
import { audited } from "@aivo/audit-client";
import { signReceipt, signingKeyringFromEnv } from "@aivo/security";
import { GOVERNANCE_RECEIPT_VERSION } from "@aivo/enterprise-core";
import {
  DeletionConcurrencyError,
  InMemoryDeletionStore,
  selectDeletionStore,
  type DeletionStore,
} from "../services/deletion-store.js";
import { actorOf, isPlatformAdmin, isDistrictAdmin, type Actor } from "./context.js";
import type {
  DeletionRequest,
  DeletionWorkflowInput,
  RetentionHold,
} from "../services/deletion-workflow.js";
import { activeLegalHoldsFor } from "./legal-holds.js";
import type { LegalHoldRecord } from "../services/legal-hold-store.js";
import { hasVerifiedStepUp } from "../lib/step-up-internal.js";
import { runErasureFanout, type ErasureOutcome } from "../orchestrator/erasure.js";
import { reviewRequiredTables } from "../orchestrator/subscribers.js";
import { purgeSubjectExportArtifacts } from "../lib/export-artifact-purge.js";

/** LegalHoldRecord → the workflow's RetentionHold shape. */
function toRetentionHold(hold: LegalHoldRecord): RetentionHold {
  return {
    districtId: hold.scopeId,
    reason: hold.reason,
    ...(hold.expiresAt ? { expiresAt: hold.expiresAt } : {}),
  };
}

function isUuid(s: string | undefined | null): s is string {
  if (!s) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

// Default store: in-memory for tests / local dev. Production replaces this
// via `initDeletionStoreFromDb(...)` at boot with a PostgresDeletionStore so
// in-flight COPPA/FERPA approvals survive restart.
let STORE: DeletionStore = new InMemoryDeletionStore();

export function setDeletionStore(store: DeletionStore): void {
  STORE = store;
}

export function initDeletionStoreFromDb(db: any | null | undefined): void {
  STORE = selectDeletionStore(db);
}

export function getDeletionStoreForTest(): DeletionStore {
  return STORE;
}

export function clearDeletionStoreForTest(): void {
  if (STORE instanceof InMemoryDeletionStore) {
    STORE.clear();
  } else {
    STORE = new InMemoryDeletionStore();
  }
}

/** The SUBJECT's own scope, resolved from the learners table. */
export interface SubjectScope {
  learnerId: string;
  tenantId: string | null;
  districtId: string | null;
}

/**
 * Resolve the subject's real tenant/district. Every authorization and hold
 * decision below is made against THIS, never against the operator's own
 * context — that substitution is what F01 exploited.
 */
async function resolveSubjectScope(db: any, learnerId: string): Promise<SubjectScope | null> {
  if (!db || !isUuid(learnerId)) return null;
  const rows = await db
    .select({ id: learners.id, tenantId: learners.tenantId, districtId: learners.districtId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (rows.length === 0) return null;
  return { learnerId: rows[0].id, tenantId: rows[0].tenantId, districtId: rows[0].districtId };
}

interface AuthorizedSubject {
  actor: Actor;
  record: DeletionRequest;
  subject: SubjectScope;
}

/**
 * Load a deletion request and authorize the caller against the SUBJECT's
 * scope. Replies and returns null when the caller may not act.
 *
 * A district admin out of scope gets 404, not 403: a scope-shaped 403 on a
 * by-ID lookup confirms that some other district holds that request id.
 */
async function authorizeSubjectMutation(
  request: FastifyRequest,
  reply: FastifyReply,
  db: any,
  id: string,
): Promise<AuthorizedSubject | null> {
  const actor = actorOf(request);
  if (!isPlatformAdmin(actor) && !isDistrictAdmin(actor)) {
    reply.code(403).send({ error: "platform_admin or district_admin required" });
    return null;
  }
  const record = await Promise.resolve(STORE.get(id));
  if (!record) {
    reply.code(404).send({ error: "Not found" });
    return null;
  }
  // Scope cannot be established without the learners table, and an
  // unscoped mutation on an irreversible lifecycle must fail closed.
  if (!db) {
    reply.code(503).send({
      error: "subject scope check unavailable",
      detail: "deletion mutations require the learners table to authorize against the subject",
    });
    return null;
  }
  const subject = await resolveSubjectScope(db, record.learnerId);
  if (!subject) {
    reply.code(409).send({
      error: "subject_not_resolvable",
      detail: "the learner this request refers to could not be resolved; scope cannot be verified",
    });
    return null;
  }
  if (!isPlatformAdmin(actor)) {
    if (!actor.tenantId || subject.tenantId !== actor.tenantId) {
      reply.code(404).send({ error: "Not found" });
      return null;
    }
  }
  return { actor, record, subject };
}

/** Map a store-level conflict onto an HTTP status without leaking internals. */
function sendTransitionError(reply: FastifyReply, error: unknown) {
  if (error instanceof DeletionConcurrencyError) {
    return reply.code(409).send({ error: "concurrent_transition", detail: error.message });
  }
  return reply.code(409).send({ error: (error as Error).message });
}

/**
 * An erasure receipt for the legacy finalize path, signed with the same
 * keyring the canonical DSAR receipts use so the two surfaces are equally
 * auditable.
 */
function buildErasureReceipt(
  outcome: ErasureOutcome,
  record: DeletionRequest,
  exportArtifactsErased: number,
) {
  const payload = {
    kind: "deletion_request_erasure_receipt",
    receiptVersion: GOVERNANCE_RECEIPT_VERSION,
    deletionRequestId: record.id,
    learnerId: record.learnerId,
    checksum: outcome.checksum,
    totalErased: outcome.totalErased,
    totalAnonymized: outcome.totalAnonymized,
    services: outcome.results.map((r) => r.service),
    requiredServices: outcome.requiredServices,
    // R14: a receipt asserts the subject's retained exports are gone too.
    exportArtifactsErased,
  };
  const keyring = signingKeyringFromEnv();
  const signature = keyring ? signReceipt(payload, keyring, "data-governance-svc") : null;
  return { ...payload, signature };
}

export function registerDeletionRoutes(app: FastifyInstance, db?: any): void {
  app.post<{ Body: DeletionWorkflowInput }>(
    "/api/deletion-requests",
    {
      ...audited("governance.deletion.requested", {
        entityType: "deletion_request",
        entityId: (req) => (req.body as DeletionWorkflowInput)?.learnerId ?? "",
        detailsAllowlist: ["learnerId", "requesterRole", "exportBeforeDelete"],
        details: (req) => {
          const b = req.body as DeletionWorkflowInput;
          return {
            learnerId: b?.learnerId,
            requesterRole: b?.requesterRole,
            exportBeforeDelete: b?.exportBeforeDelete,
          };
        },
      }),
    },
    async (request, reply) => {
      if (!request.body?.learnerId) {
        return reply.code(400).send({ error: "learnerId is required" });
      }
      // Pull requester identity from the verified auth context — never trust
      // the body. The prior code accepted body.requesterId/requesterRole
      // verbatim, letting any authenticated principal file a hard-delete
      // against any learner under a forged identity (rbac-p1-7).
      const actor = actorOf(request);
      if (!actor.actorId || !actor.actorRole) {
        return reply.code(401).send({ error: "authentication required" });
      }
      let learnerRow: { id: string; tenantId: string | null; districtId: string | null } | null =
        null;
      // Body-supplied learnerId must belong to the caller's authority before
      // a deletion is filed. Platform admins may file against any learner;
      // tenant admins file within their tenant; parents must own the row.
      if (!isPlatformAdmin(actor)) {
        if (!db) {
          return reply.code(403).send({ error: "ownership check unavailable" });
        }
        if (!isUuid(request.body.learnerId)) {
          return reply.code(400).send({ error: "learnerId must be a uuid" });
        }
        if (isDistrictAdmin(actor)) {
          if (!actor.tenantId) {
            return reply.code(403).send({ error: "out of scope" });
          }
          const rows = await db
            .select({
              id: learners.id,
              tenantId: learners.tenantId,
              districtId: learners.districtId,
            })
            .from(learners)
            .where(
              and(eq(learners.id, request.body.learnerId), eq(learners.tenantId, actor.tenantId)),
            )
            .limit(1);
          if (rows.length === 0) return reply.code(403).send({ error: "out of scope" });
          learnerRow = rows[0];
        } else {
          // Parent (or other actor) must own the learner row directly.
          if (!isUuid(actor.actorId)) {
            return reply.code(403).send({ error: "out of scope" });
          }
          const rows = await db
            .select({
              id: learners.id,
              tenantId: learners.tenantId,
              districtId: learners.districtId,
            })
            .from(learners)
            .where(
              and(eq(learners.id, request.body.learnerId), eq(learners.parentId, actor.actorId)),
            )
            .limit(1);
          if (rows.length === 0) return reply.code(403).send({ error: "out of scope" });
          learnerRow = rows[0];
        }
      }
      // GL-A3-6: holds come from the SERVER-SIDE legal_holds entity — a
      // caller-supplied retentionHolds field is ignored (a requester could
      // otherwise un-hold a learner by omission).
      const serverHolds = await activeLegalHoldsFor({
        tenantId: learnerRow?.tenantId ?? actor.tenantId,
        learnerId: request.body.learnerId,
        districtId: learnerRow?.districtId ?? null,
      });
      const record = await Promise.resolve(
        STORE.create({
          learnerId: request.body.learnerId,
          requesterId: actor.actorId,
          requesterRole: actor.actorRole,
          exportBeforeDelete: request.body.exportBeforeDelete,
          retentionHolds: serverHolds.map(toRetentionHold),
        }),
      );
      void emitAuditEvent({
        actorId: actor.actorId,
        actorRole: actor.actorRole,
        tenantId: actor.tenantId ?? undefined,
        action: "deletion_requested",
        resourceType: "deletion_request",
        resourceId: record.id,
        learnerId: record.learnerId,
        metadata: { status: record.status },
      });
      return reply.code(201).send(record);
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/deletion-requests/:id/approve",
    async (request, reply) => {
      // Role AND subject scope: an admin role alone never authorizes a
      // mutation on a record belonging to another district.
      const auth = await authorizeSubjectMutation(request, reply, db, request.params.id);
      if (!auth) return;
      const { actor, record, subject } = auth;
      // A hold that landed after intake must block approval too, evaluated
      // against the SUBJECT's tenant/district.
      const holds = await activeLegalHoldsFor({
        tenantId: subject.tenantId,
        learnerId: subject.learnerId,
        districtId: subject.districtId,
      });
      if (holds.length > 0) {
        return reply.code(409).send({
          error: "blocked_by_legal_hold",
          holds: holds.map((h) => ({ id: h.id, scopeType: h.scopeType, reason: h.reason })),
        });
      }
      try {
        const updated = await Promise.resolve(STORE.approve(record.id));
        if (!updated) return reply.code(404).send({ error: "Not found" });
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "platform_admin",
          tenantId: subject.tenantId ?? undefined,
          action: "deletion_approved",
          resourceType: "deletion_request",
          resourceId: updated.id,
          learnerId: updated.learnerId,
          metadata: { status: updated.status },
        });
        return updated;
      } catch (error) {
        return sendTransitionError(reply, error);
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/deletion-requests/:id/ready-for-hard-delete",
    async (request, reply) => {
      const auth = await authorizeSubjectMutation(request, reply, db, request.params.id);
      if (!auth) return;
      const { actor, record, subject } = auth;
      const holds = await activeLegalHoldsFor({
        tenantId: subject.tenantId,
        learnerId: subject.learnerId,
        districtId: subject.districtId,
      });
      if (holds.length > 0) {
        return reply.code(409).send({
          error: "blocked_by_legal_hold",
          holds: holds.map((h) => ({ id: h.id, scopeType: h.scopeType, reason: h.reason })),
        });
      }
      try {
        const updated = await Promise.resolve(STORE.markReady(record.id));
        if (!updated) return reply.code(404).send({ error: "Not found" });
        // Emit the audit event the workflow expects on the ready transition
        // — previously skipped, which left a hole in the deletion chain.
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "platform_admin",
          tenantId: subject.tenantId ?? undefined,
          action: "deletion_ready_for_hard_delete",
          resourceType: "deletion_request",
          resourceId: updated.id,
          learnerId: updated.learnerId,
          metadata: { status: updated.status },
        });
        return updated;
      } catch (error) {
        return sendTransitionError(reply, error);
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/deletion-requests/:id/finalize",
    async (request, reply) => {
      const auth = await authorizeSubjectMutation(request, reply, db, request.params.id);
      if (!auth) return;
      const { actor, record, subject } = auth;

      // Irreversible: the same FRESH, VERIFIED `data:erase` step-up the
      // canonical DSAR erasure demands, for every operator including
      // platform admins. The pre-fix legacy path had no step-up at all,
      // which made it the cheapest route to a hard delete in the fleet.
      if (!(await hasVerifiedStepUp(request, "data:erase"))) {
        return reply
          .code(403)
          .send({ error: "step-up required for hard deletion", code: "STEP_UP_REQUIRED" });
      }

      // GL-A3-6: a hold placed AFTER the request was filed must still block
      // the irreversible step — re-check at hard-delete time, against the
      // SUBJECT's tenant AND district. The pre-fix check passed the
      // operator's tenant with a null districtId, so a hold attached to the
      // learner's own district never matched and a platform operator was
      // effectively unblockable.
      const lateHolds = await activeLegalHoldsFor({
        tenantId: subject.tenantId,
        learnerId: subject.learnerId,
        districtId: subject.districtId,
      });
      if (lateHolds.length > 0) {
        return reply.code(409).send({
          error: "blocked_by_legal_hold",
          holds: lateHolds.map((h) => ({ id: h.id, scopeType: h.scopeType, reason: h.reason })),
        });
      }

      // The record must already be READY_FOR_HARD_DELETE before any owner is
      // asked to erase; checking it here avoids fanning out an irreversible
      // operation for a request that the workflow would then refuse.
      if (record.status !== "READY_FOR_HARD_DELETE") {
        return reply
          .code(409)
          .send({ error: `Cannot hard-delete from status ${record.status}` });
      }

      // Do the WORK, then record the status. The pre-fix path transitioned
      // straight to HARD_DELETED with no fan-out, so the row asserted an
      // erasure that had never been requested of a single data owner.
      let outcome: ErasureOutcome;
      try {
        outcome = await runErasureFanout({
          subjectId: record.learnerId,
          subjectType: "learner",
          tenantId: subject.tenantId,
          dsarId: record.id,
        });
      } catch (error) {
        // An unconfigured owner manifest (GovernanceConfigError) lands here:
        // no erasure was attempted, so the record must not advance.
        request.log?.error?.(
          { err: String(error), deletionRequestId: record.id },
          "legacy deletion finalize could not run the erasure fan-out",
        );
        return reply.code(503).send({
          error: "erasure_fanout_unavailable",
          detail: (error as Error).message,
        });
      }

      if (!outcome.allConfirmed) {
        // B07: when an owner refused over unclassified lifecycle tables,
        // surface the exact table list so the blocked deletion is actionable.
        const blockedTables = [
          ...new Set(outcome.results.flatMap((r) => reviewRequiredTables(r.error))),
        ].sort();
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "platform_admin",
          tenantId: subject.tenantId ?? undefined,
          action: "deletion_erasure_incomplete",
          resourceType: "deletion_request",
          resourceId: record.id,
          learnerId: record.learnerId,
          metadata: {
            checksum: outcome.checksum,
            failedServices: outcome.failedServices,
            missingServices: outcome.missingServices,
            blockedTables,
          },
        });
        return reply.code(502).send({
          error: "partial erasure fan-out — request NOT hard-deleted",
          status: record.status,
          failedServices: outcome.failedServices,
          missingServices: outcome.missingServices,
          retryableServices: outcome.retryableServices,
          requiredServices: outcome.requiredServices,
          blockedTables,
          checksum: outcome.checksum,
        });
      }

      // R14: the remote fan-out cannot clean up the export artifacts this
      // service itself retains — data-governance-svc is not one of its own
      // downstream owners. Purge stored subject exports and revoke their
      // download authority through the SAME coordinator canonical DSAR
      // finalization uses, and refuse HARD_DELETED while any artifact's
      // deletion is unproven: the request stays READY_FOR_HARD_DELETE so
      // the finalize can be retried once storage recovers.
      const purge = await purgeSubjectExportArtifacts(record.learnerId);
      if (!purge.complete) {
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "platform_admin",
          tenantId: subject.tenantId ?? undefined,
          action: "deletion_export_erasure_failed",
          resourceType: "deletion_request",
          resourceId: record.id,
          learnerId: record.learnerId,
          metadata: {
            checksum: outcome.checksum,
            failedArtifactIds: purge.failedArtifactIds,
            erasedArtifactCount: purge.erasedCount,
          },
        });
        return reply.code(502).send({
          error: "export artifact deletion could not be verified — request NOT hard-deleted",
          status: record.status,
          failedArtifactIds: purge.failedArtifactIds,
          checksum: outcome.checksum,
        });
      }

      const receipt = buildErasureReceipt(outcome, record, purge.erasedCount);
      if (!receipt.signature) {
        request.log?.warn?.(
          { deletionRequestId: record.id },
          "deletion erasure receipt issued UNSIGNED — AIVO_RECEIPT_SIGNING_KEY_V1 not configured",
        );
      }

      try {
        const updated = await Promise.resolve(STORE.finalize(record.id));
        if (!updated) return reply.code(404).send({ error: "Not found" });
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "platform_admin",
          tenantId: subject.tenantId ?? undefined,
          action: "deletion_completed",
          resourceType: "deletion_request",
          resourceId: updated.id,
          learnerId: updated.learnerId,
          metadata: {
            status: updated.status,
            checksum: outcome.checksum,
            totalErased: outcome.totalErased,
            totalAnonymized: outcome.totalAnonymized,
          },
        });
        return { ...updated, erasure: outcome, receipt };
      } catch (error) {
        // The owners HAVE erased. Surface the conflict with the receipt so an
        // operator can reconcile rather than re-run the fan-out blindly.
        request.log?.error?.(
          { err: String(error), deletionRequestId: record.id, checksum: outcome.checksum },
          "erasure confirmed but the deletion record could not be finalized",
        );
        return reply.code(409).send({
          error: "erasure_confirmed_but_record_not_finalized",
          detail: (error as Error).message,
          receipt,
        });
      }
    },
  );
}
