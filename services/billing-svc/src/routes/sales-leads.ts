/**
 * Enterprise Contact-Sales workflow (§14).
 *
 *   POST /api/sales/enterprise-leads
 *
 * Persists a sales lead, notifies sales + confirms to the requester via the
 * outbox, and dedupes by (email|organization). It NEVER mints an enterprise
 * entitlement — submitting the form only creates a lead.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { createLogger } from "@aivo/observability";
import { enterpriseSalesLeads } from "@aivo/db";
import { emitBillingAudit } from "../lib/audit.js";
import { enqueueOutbox } from "../lib/outbox.js";

const log = createLogger("billing-svc.sales-leads");

interface LeadBody {
  organization?: string;
  contactName?: string;
  role?: string;
  email?: string;
  phone?: string;
  learnerCount?: number;
  schoolCount?: number;
  district?: string;
  notes?: string;
  requestedPackage?: string;
  attribution?: Record<string, unknown>;
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function registerSalesLeadRoutes(app: FastifyInstance, db: any): void {
  app.post(
    "/api/sales/enterprise-leads",
    async (req: FastifyRequest<{ Body: LeadBody }>, reply: FastifyReply) => {
      const body = req.body ?? {};
      const organization = (body.organization ?? "").trim();
      const email = (body.email ?? "").trim().toLowerCase();
      if (!organization || !email || !EMAIL_RE.test(email)) {
        return reply
          .status(400)
          .send({ error: "organization and a valid email are required" });
      }
      const dedupeKey = `${email}|${organization.toLowerCase()}`;

      const inserted = await db
        .insert(enterpriseSalesLeads)
        .values({
          organization,
          contactName: body.contactName ?? null,
          role: body.role ?? null,
          email,
          phone: body.phone ?? null,
          learnerCount: Number.isFinite(body.learnerCount) ? Number(body.learnerCount) : null,
          schoolCount: Number.isFinite(body.schoolCount) ? Number(body.schoolCount) : null,
          district: body.district ?? null,
          notes: body.notes ?? null,
          requestedPackage: body.requestedPackage ?? null,
          attribution: body.attribution ?? {},
          status: "new",
          dedupeKey,
        })
        .onConflictDoNothing()
        .returning({ id: enterpriseSalesLeads.id });

      if (!inserted[0]) {
        // A lead with this email+org already exists — idempotent ack.
        return reply.send({ ok: true, duplicate: true });
      }

      const leadId = inserted[0].id;
      await emitBillingAudit(db, log, {
        eventType: "enterprise.lead_created",
        resourceId: leadId,
        details: { organization, requestedPackage: body.requestedPackage ?? null },
      });
      // Notify the sales team + confirm to the requester (idempotent).
      await enqueueOutbox(db, {
        aggregateType: "enterprise_sales_lead",
        aggregateId: leadId,
        eventType: "enterprise.lead_notify_sales",
        idempotencyKey: `sales_notify:${leadId}`,
        payload: { leadId, organization, email, district: body.district ?? null },
      });
      await enqueueOutbox(db, {
        aggregateType: "enterprise_sales_lead",
        aggregateId: leadId,
        eventType: "enterprise.lead_confirm_requester",
        idempotencyKey: `sales_confirm:${leadId}`,
        payload: { leadId, organization, email },
      });

      return reply.status(201).send({ ok: true, leadId, duplicate: false });
    },
  );
}
