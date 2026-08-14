/**
 * Compliance-pack routes: list/detail reads plus the legal-review approval
 * gate (wave-3 item 1e).
 *
 * The federal-baseline pack ships `state: "draft"` (`lib/compliance-pack-
 * seed.ts`) and reaches `approved` ONLY through `POST .../approve`, which
 * requires an authenticated human holding BOTH the DISTRICT_ADMIN role and
 * the `compliance:manage` permission (`lib/authz.ts`
 * `requireComplianceAuthority`) — a service token or an agent actor is
 * REJECTED outright (this route calls `authenticate`, the JWT-only
 * preHandler; there is no `x-service-token` branch here at all). The single
 * POST records the legal-review metadata and moves the pack straight to
 * `approved`, i.e. through `legal_review` in the same reviewed act — see
 * `COMPLIANCE_PACK_STATES` (contracts vocabulary.ts) for the full
 * draft -> legal_review -> approved -> scheduled -> active lifecycle this
 * is one step of.
 */
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedCompliancePacks, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate } from "../lib/auth.js";
import { requireComplianceAuthority } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import {
  approveIepCompliancePackSchema,
  getIepCompliancePackSchema,
  listIepCompliancePacksSchema,
} from "./schemas.js";

export function registerCompliancePacksRoutes(app: FastifyInstance, db: Database): void {
  app.get(
    "/api/iep/compliance-packs",
    { schema: listIepCompliancePacksSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { jurisdiction, layer, state } = (req.query as { jurisdiction?: string; layer?: string; state?: string }) ?? {};
      if (!claims.tenantId) return reply.status(403).send({ error: "Forbidden" });

      const conditions = [eq(spedCompliancePacks.tenantId, claims.tenantId)];
      if (jurisdiction) conditions.push(eq(spedCompliancePacks.jurisdiction, jurisdiction));
      if (layer) conditions.push(eq(spedCompliancePacks.layer, layer));
      if (state) conditions.push(eq(spedCompliancePacks.state, state));
      const rows = await db
        .select()
        .from(spedCompliancePacks)
        .where(and(...conditions));

      await emitIepAudit({ db, request: req, eventType: "IEP_COMPLIANCE_PACK_READ", tenantId: claims.tenantId, details: { route: "listIepCompliancePacks", count: rows.length } });
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/compliance-packs/:id",
    { schema: getIepCompliancePackSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [row] = await db.select().from(spedCompliancePacks).where(and(eq(spedCompliancePacks.id, id), eq(spedCompliancePacks.tenantId, claims.tenantId ?? "")));
      if (!row) return reply.status(404).send({ error: "Not found" });

      await emitIepAudit({ db, request: req, eventType: "IEP_COMPLIANCE_PACK_READ", tenantId: row.tenantId, resourceId: id, resourceType: "sped_compliance_pack" });
      return reply.send(row);
    },
  );

  app.post(
    "/api/iep/compliance-packs/:id/approve",
    { schema: approveIepCompliancePackSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as {
        approverName: string;
        approverRole: string;
        sourceDocuments: string[];
        effectivePeriod: { start: string; end?: string };
        limitations: string;
      };

      const access = requireComplianceAuthority(claims);
      if (!access.allow) {
        await emitIepAudit({ db, request: req, eventType: "IEP_COMPLIANCE_PACK_APPROVAL_DENIED", tenantId: claims.tenantId ?? null, resourceId: id, resourceType: "sped_compliance_pack", details: { reason: access.reason } });
        return reply.status(403).send({ error: "Approving a compliance pack requires DISTRICT_ADMIN with compliance authority.", code: access.reason });
      }

      const [pack] = await db.select().from(spedCompliancePacks).where(and(eq(spedCompliancePacks.id, id), eq(spedCompliancePacks.tenantId, claims.tenantId ?? "")));
      if (!pack) return reply.status(404).send({ error: "Not found" });
      if (pack.state !== "draft" && pack.state !== "legal_review") {
        return reply.status(409).send({ error: `Pack is "${pack.state}" — only draft or legal_review packs can be approved.`, code: "wrong_state" });
      }

      const approvedAt = new Date();
      const legalReview = {
        approverName: body.approverName,
        approverRole: body.approverRole,
        approvedAt: approvedAt.toISOString(),
        sourceDocuments: body.sourceDocuments,
        effectiveStart: body.effectivePeriod.start,
        effectiveEnd: body.effectivePeriod.end,
        limitations: body.limitations,
      };

      const approved = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(spedCompliancePacks)
          .set({
            state: "approved",
            approvedBy: claims.sub,
            approvedAt,
            effectiveStart: body.effectivePeriod.start,
            effectiveEnd: body.effectivePeriod.end,
            legalReview,
            updatedBy: claims.sub,
            updatedAt: approvedAt,
          })
          .where(and(eq(spedCompliancePacks.id, id), eq(spedCompliancePacks.tenantId, claims.tenantId ?? "")))
          .returning();
        if (row) {
          // Reuses IEP_COMPLIANCE_PACK_ACTIVATED — the closed @aivo/events
          // vocabulary has no dedicated "approved" member yet and this
          // wave does not extend packages/events; the payload's own
          // `state` field disambiguates for any future subscriber.
          await enqueueOutboxEvent(tx, {
            eventType: EVENTS.IEP_COMPLIANCE_PACK_ACTIVATED,
            tenantId: pack.tenantId,
            correlationId: req.id,
            payload: { compliancePackId: id, jurisdiction: pack.jurisdiction, layer: pack.layer, version: pack.version, state: "approved" },
          });
        }
        return row;
      });
      if (!approved) return reply.status(409).send({ error: "Pack state changed concurrently — retry.", code: "conflict" });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_COMPLIANCE_PACK_APPROVED",
        tenantId: pack.tenantId,
        resourceId: id,
        resourceType: "sped_compliance_pack",
        details: { approverName: body.approverName, approverRole: body.approverRole },
      });
      return reply.send(approved);
    },
  );
}
