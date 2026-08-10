import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { emitAuditEvent } from "@aivo/audit-svc";
import { audited } from "@aivo/audit-client";
import {
  InMemoryDeletionStore,
  selectDeletionStore,
  type DeletionStore,
} from "../services/deletion-store.js";
import { actorOf, isPlatformAdmin, isDistrictAdmin } from "./context.js";
import type { DeletionWorkflowInput, RetentionHold } from "../services/deletion-workflow.js";
import { activeLegalHoldsFor } from "./legal-holds.js";
import type { LegalHoldRecord } from "../services/legal-hold-store.js";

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
      // Only platform/district admins approve deletions; reuse the existing
      // role helpers so the policy matrix stays in one place.
      const actor = actorOf(request);
      if (!isPlatformAdmin(actor) && !isDistrictAdmin(actor)) {
        return reply.code(403).send({ error: "platform_admin or district_admin required" });
      }
      const existing = await Promise.resolve(STORE.get(request.params.id));
      if (!existing) return reply.code(404).send({ error: "Not found" });
      try {
        const updated = await Promise.resolve(STORE.approve(existing.id));
        if (!updated) return reply.code(404).send({ error: "Not found" });
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "platform_admin",
          action: "deletion_approved",
          resourceType: "deletion_request",
          resourceId: updated.id,
          learnerId: updated.learnerId,
          metadata: { status: updated.status },
        });
        return updated;
      } catch (error) {
        return reply.code(409).send({ error: (error as Error).message });
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/deletion-requests/:id/ready-for-hard-delete",
    async (request, reply) => {
      const actor = actorOf(request);
      if (!isPlatformAdmin(actor) && !isDistrictAdmin(actor)) {
        return reply.code(403).send({ error: "platform_admin or district_admin required" });
      }
      const existing = await Promise.resolve(STORE.get(request.params.id));
      if (!existing) return reply.code(404).send({ error: "Not found" });
      try {
        const updated = await Promise.resolve(STORE.markReady(existing.id));
        if (!updated) return reply.code(404).send({ error: "Not found" });
        // Emit the audit event the workflow expects on the ready transition
        // — previously skipped, which left a hole in the deletion chain.
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "platform_admin",
          action: "deletion_ready_for_hard_delete",
          resourceType: "deletion_request",
          resourceId: updated.id,
          learnerId: updated.learnerId,
          metadata: { status: updated.status },
        });
        return updated;
      } catch (error) {
        return reply.code(409).send({ error: (error as Error).message });
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/deletion-requests/:id/finalize",
    async (request, reply) => {
      const actor = actorOf(request);
      if (!isPlatformAdmin(actor) && !isDistrictAdmin(actor)) {
        return reply.code(403).send({ error: "platform_admin or district_admin required" });
      }
      const existing = await Promise.resolve(STORE.get(request.params.id));
      if (!existing) return reply.code(404).send({ error: "Not found" });
      // GL-A3-6: a hold placed AFTER the request was filed must still block
      // the irreversible step — re-check at hard-delete time.
      const lateHolds = await activeLegalHoldsFor({
        tenantId: actor.tenantId,
        learnerId: existing.learnerId,
        districtId: null,
      });
      if (lateHolds.length > 0) {
        return reply.code(409).send({
          error: "blocked_by_legal_hold",
          holds: lateHolds.map((h) => ({ id: h.id, scopeType: h.scopeType, reason: h.reason })),
        });
      }
      try {
        const updated = await Promise.resolve(STORE.finalize(existing.id));
        if (!updated) return reply.code(404).send({ error: "Not found" });
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "platform_admin",
          action: "deletion_completed",
          resourceType: "deletion_request",
          resourceId: updated.id,
          learnerId: updated.learnerId,
          metadata: { status: updated.status },
        });
        return updated;
      } catch (error) {
        return reply.code(409).send({ error: (error as Error).message });
      }
    },
  );
}
