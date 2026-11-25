import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { appendStaffAuditEvent } from "@aivo/db";
import { verifiedWorkforceBearer, type WorkforceContext } from "@aivo/security";
import {
  marketingRows,
  type MarketingDb,
  type MarketingTx,
} from "./marketing-authority.js";

export function registerWorkforcePrivacy(
  app: FastifyInstance,
  db: MarketingDb | null,
  verify = verifiedWorkforceBearer,
) {
  app.get("/api/staff/v1/privacy/cases", async (req, reply) => {
    reply.header("cache-control", "private, no-store");
    if (!db)
      return reply.code(503).send({ error: "privacy_store_unavailable" });
    const who = await verify(req.headers.authorization);
    const event = (
      tx: MarketingTx,
      outcome: "allowed" | "denied",
      reason: string,
      assignment?: string,
    ) =>
      appendStaffAuditEvent(tx, {
        producerId: "data-governance-svc",
        eventId: randomUUID(),
        occurredAt: new Date().toISOString(),
        requestId: randomUUID(),
        actorRef: who?.staffId ?? "unverified",
        activeRole: assignment ? "privacy" : "unverified",
        resourceType: "privacy-case",
        resourceRef: "assigned-case-list",
        scopeRef: assignment ? "assignment:" + assignment : "unresolved",
        action: "privacyCases.view",
        outcome,
        reasonCode: reason,
        sourceContext: "staff-governance",
        policyVersion: "workforce.v1",
        retentionClass: "workforce-disclosure",
        assignmentRef: assignment,
      });
    try {
      const result = await db.transaction(async (tx) => {
        const [r] = who
          ? await marketingRows<{ c: WorkforceContext }>(
              tx,
              sql`SELECT workforce_context(${who.staffId},${who.sessionId}) AS c`,
            )
          : [];
        const c = r?.c;
        if (
          !c ||
          c.assignment.kind === "emergency" ||
          c.assignment.role !== "privacy" ||
          !c.assignment.permissions.includes("privacyCases.view")
        ) {
          await event(tx, "denied", "case_mandate_required");
          return {
            status: who ? 403 : 401,
            body: { error: "case_mandate_required" },
          };
        }
        const q = req.query as { cursor?: string };
        if (
          Object.keys(q).some((k) => k !== "cursor") ||
          (q.cursor &&
            !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(q.cursor))
        )
          return { status: 422, body: { error: "invalid_cursor" } };
        const rows = await marketingRows<{
          id: string;
          due: string | Date | null;
        }>(
          tx,
          sql`SELECT id,type,status,fulfillment_due_at AS due,identity_verified AS verified
          FROM dsar_requests WHERE assignee_id=${who!.staffId} AND wf_grant_live(${who!.staffId},${c.assignment.id},${c.principal.epoch},'privacyCases.view','case:'||id::text)
          AND (${q.cursor ?? null}::uuid IS NULL OR id>${q.cursor ?? null}::uuid) ORDER BY id LIMIT 51`,
        );
        await event(tx, "allowed", "assigned-cases", c.assignment.id);
        return {
          status: 200,
          body: {
            items: rows
              .slice(0, 50)
              .map((row) => ({
                ...row,
                due: row.due ? new Date(row.due).toISOString() : null,
              })),
            nextCursor: rows.length > 50 ? rows[49].id : null,
          },
        };
      });
      return reply.code(result.status).send(result.body);
    } catch {
      return reply.code(503).send({ error: "privacy_store_unavailable" });
    }
  });
}
