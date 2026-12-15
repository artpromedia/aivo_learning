/**
 * D18 Gate B Proposal 12 (CS-7, CS-8, CS-9): Customer consent decision route
 * for case-bound Support View requests.
 *
 * POST /api/family/support-consent/:requestId/decision
 *   - Requires authenticated subject user (JWT sub === request.subjectUserId).
 *   - Another user attempting to approve/deny someone else's request -> 403.
 *   - Expired request (expires_at <= now) -> 410 (and marks status = 'expired').
 *   - Valid decision ('approve' | 'deny' | 'revoke') updates status, logs timeline
 *     event on support_ticket_comments, and writes admin_audit_log.
 */
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import {
  supportConsentRequests,
  supportTicketComments,
  adminAuditLog,
  appendAudit,
} from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { supportConsentDecisionSchema } from "./schemas.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_DECISIONS = new Set(["approve", "deny", "revoke"]);

export async function registerSupportConsentRoutes(app: FastifyInstance, dbOverride?: any) {
  app.post(
    "/api/family/support-consent/:requestId/decision",
    { schema: supportConsentDecisionSchema },
    async (req, reply) => {
      const user = await authenticateRequest(req, reply);
      if (!user) return;
      (req as any).user = user;
      const caller = (req as any).user;
      const callerId = caller.sub;

    const { requestId } = req.params as { requestId: string };
    if (!UUID_RE.test(requestId)) {
      return reply.code(400).send({ error: "invalid_request_id" });
    }

    const body = (req.body as { decision?: string } | undefined) ?? {};
    const decision = typeof body.decision === "string" ? body.decision.trim().toLowerCase() : "";
    if (!VALID_DECISIONS.has(decision)) {
      return reply.code(400).send({
        error: "invalid_decision",
        allowed: [...VALID_DECISIONS],
      });
    }

    const db = dbOverride ?? (app as any).db;
    const [existing] = await db
      .select()
      .from(supportConsentRequests)
      .where(eq(supportConsentRequests.id, requestId))
      .limit(1);

    if (!existing) {
      return reply.code(404).send({ error: "consent_request_not_found" });
    }

    if (existing.subjectUserId !== callerId) {
      return reply.code(403).send({
        error: "forbidden",
        code: "consent_subject_mismatch",
      });
    }

    const now = new Date();
    const expiresAt = existing.expiresAt instanceof Date ? existing.expiresAt : new Date(existing.expiresAt);
    if (expiresAt.getTime() <= now.getTime()) {
      if (existing.status === "pending") {
        await db
          .update(supportConsentRequests)
          .set({ status: "expired" })
          .where(eq(supportConsentRequests.id, requestId));
      }
      return reply.code(410).send({
        error: "consent_request_expired",
        code: "consent_request_expired",
      });
    }

    const nextStatus =
      decision === "approve" ? "approved" : decision === "deny" ? "declined" : "revoked";

    const [updated] = await db.transaction(async (tx: any) => {
      const [row] = await tx
        .update(supportConsentRequests)
        .set({
          status: nextStatus,
          decidedAt: now,
          decidedBy: callerId,
          ...(nextStatus === "revoked" ? { revokedAt: now } : {}),
        })
        .where(eq(supportConsentRequests.id, requestId))
        .returning();

      await tx.insert(supportTicketComments).values({
        ticketId: existing.caseId,
        authorId: UUID_RE.test(callerId) ? callerId : null,
        kind: "event",
        visibility: "internal",
        body: `Customer ${nextStatus} Support View consent request (${requestId}).`,
      });

      await appendAudit(tx, "admin_audit_log", adminAuditLog, {
        action: "support_view_consent_decided",
        actorId: UUID_RE.test(callerId) ? callerId : "00000000-0000-0000-0000-000000000000",
        actorEmail: "",
        actorRole: caller?.role ?? "PARENT",
        onBehalfOfId: null,
        resourceType: "support_consent_request",
        resourceId: requestId,
        details: {
          caseId: existing.caseId,
          subjectUserId: existing.subjectUserId,
          decision,
          status: nextStatus,
          outcome: "ok",
        },
        ipAddress: null,
        userAgent: null,
        tenantId: existing.tenantId ?? null,
      });

      return [row];
    });

    reply.header("cache-control", "no-store, private");
    return reply.send({
      consentRequest: {
        id: updated.id,
        caseId: updated.caseId,
        tenantId: updated.tenantId ?? null,
        subjectUserId: updated.subjectUserId,
        status: updated.status,
        scopeSummary: updated.scopeSummary,
        expiresAt: updated.expiresAt?.toISOString?.() ?? updated.expiresAt,
        decidedAt: updated.decidedAt?.toISOString?.() ?? null,
        revokedAt: updated.revokedAt?.toISOString?.() ?? null,
      },
    });
  },
  );
}
