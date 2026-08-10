/**
 * Legal-hold routes (Workstream A3, GL-A3-6).
 *
 * Placement and release of the first-class hold entity, plus the
 * server-side lookup deletion paths use. Release is the sensitive edge —
 * platform_admin only, and always with a reason (a hold never silently
 * disappears). District admins may place holds inside their own tenant.
 */
import type { FastifyInstance } from "fastify";
import { emitAuditEvent } from "@aivo/audit-svc";
import { audited } from "@aivo/audit-client";
import {
  InMemoryLegalHoldStore,
  selectLegalHoldStore,
  type HoldSubject,
  type LegalHoldRecord,
  type LegalHoldStore,
  type PlaceHoldInput,
} from "../services/legal-hold-store.js";
import { actorOf, isPlatformAdmin, isDistrictAdmin } from "./context.js";

let STORE: LegalHoldStore = new InMemoryLegalHoldStore();

export function initLegalHoldStoreFromDb(db: any | null | undefined): void {
  STORE = selectLegalHoldStore(db);
}

export function getLegalHoldStore(): LegalHoldStore {
  return STORE;
}

export function clearLegalHoldStoreForTest(): void {
  STORE = new InMemoryLegalHoldStore();
}

/** Server-side hold check used by the deletion workflow (GL-A3-6). */
export async function activeLegalHoldsFor(subject: HoldSubject): Promise<LegalHoldRecord[]> {
  return STORE.activeHoldsFor(subject);
}

const SCOPE_TYPES = new Set(["tenant", "district", "learner"]);

export function registerLegalHoldRoutes(app: FastifyInstance): void {
  app.post<{
    Body: Partial<PlaceHoldInput>;
  }>(
    "/api/legal-holds",
    {
      ...audited("governance.legal_hold.placed", {
        entityType: "legal_hold",
        entityId: () => "",
        detailsAllowlist: ["scopeType", "scopeId", "matterRef"],
        details: (req) => {
          const b = req.body as Partial<PlaceHoldInput>;
          return { scopeType: b?.scopeType, scopeId: b?.scopeId, matterRef: b?.matterRef };
        },
      }),
    },
    async (request, reply) => {
      const actor = actorOf(request);
      if (!isPlatformAdmin(actor) && !isDistrictAdmin(actor)) {
        return reply.code(403).send({ error: "platform_admin or district_admin required" });
      }
      const body = request.body ?? {};
      const issues: string[] = [];
      if (!body.scopeType || !SCOPE_TYPES.has(body.scopeType)) {
        issues.push("scopeType: must be tenant | district | learner");
      }
      if (!body.scopeId) issues.push("scopeId: required");
      if (!body.reason || body.reason.trim().length < 8) {
        issues.push("reason: required (min 8 chars — this text justifies retention)");
      }
      if (body.expiresAt !== undefined && Number.isNaN(Date.parse(body.expiresAt))) {
        issues.push("expiresAt: must be a valid timestamp");
      }
      const tenantId = actor.tenantId ?? body.tenantId;
      if (!tenantId) issues.push("tenantId: required (auth context or body)");
      if (issues.length > 0) {
        return reply.code(400).send({
          error: {
            code: "validation-failed",
            message: "request validation failed",
            retryable: false,
            details: { issues },
          },
        });
      }
      // District admins place holds only inside their own tenant.
      if (isDistrictAdmin(actor) && actor.tenantId && tenantId !== actor.tenantId) {
        return reply.code(403).send({ error: "out of scope" });
      }
      const record = await STORE.place({
        tenantId: tenantId!,
        scopeType: body.scopeType as PlaceHoldInput["scopeType"],
        scopeId: body.scopeId!,
        reason: body.reason!.trim(),
        matterRef: body.matterRef,
        custodian: actor.actorId ?? "unknown",
        expiresAt: body.expiresAt,
      });
      void emitAuditEvent({
        actorId: actor.actorId ?? undefined,
        actorRole: actor.actorRole ?? "platform_admin",
        tenantId,
        action: "legal_hold_placed",
        resourceType: "legal_hold",
        resourceId: record.id,
        metadata: { scopeType: record.scopeType, scopeId: record.scopeId },
      });
      return reply.code(201).send(record);
    },
  );

  app.post<{ Params: { id: string }; Body: { releaseReason?: string } }>(
    "/api/legal-holds/:id/release",
    {
      ...audited("governance.legal_hold.released", {
        entityType: "legal_hold",
        entityId: (req) => (req.params as { id: string }).id,
        detailsAllowlist: ["releaseReason"],
        details: (req) => ({ releaseReason: (req.body as any)?.releaseReason }),
      }),
    },
    async (request, reply) => {
      const actor = actorOf(request);
      if (!isPlatformAdmin(actor)) {
        return reply.code(403).send({ error: "platform_admin required to release a hold" });
      }
      const reason = request.body?.releaseReason?.trim();
      if (!reason || reason.length < 8) {
        return reply.code(400).send({
          error: {
            code: "validation-failed",
            message: "releaseReason is required (min 8 chars) — a hold never silently disappears",
            retryable: false,
          },
        });
      }
      try {
        const released = await STORE.release(request.params.id, {
          releasedBy: actor.actorId ?? "unknown",
          releaseReason: reason,
        });
        if (!released) return reply.code(404).send({ error: "Not found" });
        void emitAuditEvent({
          actorId: actor.actorId ?? undefined,
          actorRole: actor.actorRole ?? "platform_admin",
          tenantId: released.tenantId,
          action: "legal_hold_released",
          resourceType: "legal_hold",
          resourceId: released.id,
          metadata: { releaseReason: reason },
        });
        return released;
      } catch (error) {
        return reply.code(409).send({ error: (error as Error).message });
      }
    },
  );

  app.get<{ Querystring: { includeReleased?: string } }>(
    "/api/legal-holds",
    async (request, reply) => {
      const actor = actorOf(request);
      if (!isPlatformAdmin(actor) && !isDistrictAdmin(actor)) {
        return reply.code(403).send({ error: "platform_admin or district_admin required" });
      }
      if (!actor.tenantId) return reply.code(400).send({ error: "tenant context required" });
      const holds = await STORE.list(
        actor.tenantId,
        request.query?.includeReleased === "true",
      );
      return { holds };
    },
  );
}
