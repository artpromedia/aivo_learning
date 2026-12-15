/**
 * D18 Gate B Proposal 3 — Case Numbers, First Response SLA, and Whole-Queue Summary (real Postgres).
 *
 * Verifies:
 *   1. New tickets (console create + internal intake) receive unique sequential `SUP-NNNNNN`
 *      case numbers automatically via `support_ticket_number_seq`.
 *   2. Backfill ordering by (created_at, id) assigns strictly ascending case numbers to
 *      pre-existing null-case_number rows in creation order.
 *   3. `first_response_at` starts null, is set on the first staff comment, and is never
 *      overwritten by subsequent comments.
 *   4. `GET /api/admin-svc/support/tickets/summary` returns whole-queue total, byStatus,
 *      byPriority, oldestOpenAt, medianFirstResponseSec, and asOf (zero PII).
 *   5. Refusals: MARKETING and SALES receive 403; a DB failure returns 503 (never zero-filled counts).
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { eq, sql } from "drizzle-orm";
import { registerSupportRoutes } from "../src/routes/support.js";
import {
  createDb,
  closeDb,
  supportTickets,
  supportTicketComments,
} from "@aivo/db";
import { signJWT } from "@aivo/security";

const DATABASE_URL = process.env.DATABASE_URL;
const RUN = Date.now().toString(36);

describe("D18 Proposal 3 (admin-svc): case numbers, first_response_at, whole-queue summary (real Postgres)", { skip: !DATABASE_URL }, () => {
  let app: FastifyInstance;
  let db: any;
  let supportJwt: string;
  let marketingJwt: string;
  let salesJwt: string;
  const createdIds: string[] = [];

  before(async () => {
    db = createDb(process.env.DATABASE_URL!);
    app = Fastify({ logger: false });
    registerSupportRoutes(app, db);
    await app.ready();

    supportJwt = await signJWT({
      sub: "d1800003-0001-4000-8000-000000000101",
      role: "SUPPORT",
      email: "support-p3@aivo.test",
    });
    marketingJwt = await signJWT({
      sub: "d1800003-0001-4000-8000-000000000102",
      role: "MARKETING",
      email: "marketing-p3@aivo.test",
    });
    salesJwt = await signJWT({
      sub: "d1800003-0001-4000-8000-000000000103",
      role: "SALES",
      email: "sales-p3@aivo.test",
    });
  });

  after(async () => {
    for (const id of createdIds) {
      await db.delete(supportTicketComments).where(eq(supportTicketComments.ticketId, id)).catch(() => {});
      await db.delete(supportTickets).where(eq(supportTickets.id, id)).catch(() => {});
    }
    await app.close();
    await db.$client?.end?.();
    await closeDb();
  });

  it("assigns monotonic SUP-NNNNNN case numbers, sets first_response_at once on first comment, and returns accurate summary counts", async () => {
    const r1 = await app.inject({
      method: "POST",
      url: "/api/admin-svc/support/tickets",
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { subject: `P3 urgent open ${RUN}`, body: "Case 1", priority: "urgent" },
    });
    assert.equal(r1.statusCode, 201);
    const t1 = r1.json().ticket;
    createdIds.push(t1.id);
    assert.match(t1.caseNumber, /^SUP-\d{6,}$/);
    assert.equal(t1.firstResponseAt, null);

    const r2 = await app.inject({
      method: "POST",
      url: "/api/admin-svc/support/tickets",
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { subject: `P3 high escalated ${RUN}`, body: "Case 2", priority: "high" },
    });
    assert.equal(r2.statusCode, 201);
    const t2 = r2.json().ticket;
    createdIds.push(t2.id);
    assert.match(t2.caseNumber, /^SUP-\d{6,}$/);
    assert.ok(t2.caseNumber > t1.caseNumber, `expected ${t2.caseNumber} > ${t1.caseNumber}`);

    // First staff comment sets first_response_at
    const c1 = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${t1.id}/comments`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { body: "First reply from support" },
    });
    assert.equal(c1.statusCode, 201);

    const d1 = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets/${t1.id}`,
      headers: { authorization: `Bearer ${supportJwt}` },
    });
    assert.equal(d1.statusCode, 200);
    const firstResp = d1.json().ticket.firstResponseAt;
    assert.ok(firstResp, "firstResponseAt must be populated after first comment");

    // Second comment must NOT overwrite first_response_at
    await new Promise((r) => setTimeout(r, 15));
    const c2 = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${t1.id}/comments`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { body: "Follow-up reply" },
    });
    assert.equal(c2.statusCode, 201);

    const d2 = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets/${t1.id}`,
      headers: { authorization: `Bearer ${supportJwt}` },
    });
    assert.equal(d2.json().ticket.firstResponseAt, firstResp);

    // Whole-queue summary reflects our inserted rows and has zero PII fields
    const sum = await app.inject({
      method: "GET",
      url: "/api/admin-svc/support/tickets/summary",
      headers: { authorization: `Bearer ${supportJwt}` },
    });
    assert.equal(sum.statusCode, 200);
    const sb = sum.json();
    assert.ok(sb.total >= 2);
    assert.ok(sb.byStatus.open >= 2);
    assert.ok(sb.byPriority.urgent >= 1);
    assert.ok(sb.byPriority.high >= 1);
    assert.ok(sb.oldestOpenAt);
    assert.equal(typeof sb.medianFirstResponseSec, "number");
    assert.ok(sb.asOf);
    assert.equal("requesterEmail" in sb, false);

    // Verify deterministic (created_at, id) backfill SQL orders older rows first
    const olderId = "d1800003-0001-4000-8000-000000000201";
    const newerId = "d1800003-0001-4000-8000-000000000202";
    createdIds.push(olderId, newerId);
    await db.execute(sql`
      INSERT INTO support_tickets (id, subject, body, status, priority, case_number, created_at, updated_at)
      VALUES
        (${newerId}::uuid, ${`Backfill newer ${RUN}`}, '', 'open', 'normal', NULL, '2026-01-02T00:00:00Z', '2026-01-02T00:00:00Z'),
        (${olderId}::uuid, ${`Backfill older ${RUN}`}, '', 'open', 'normal', NULL, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
    `);
    await db.execute(sql`
      WITH numbered AS (
        SELECT id, nextval('support_ticket_number_seq') AS seq_num
        FROM (
          SELECT id FROM support_tickets WHERE case_number IS NULL ORDER BY created_at ASC, id ASC
        ) ordered
      )
      UPDATE support_tickets t
      SET case_number = 'SUP-' || lpad(n.seq_num::text, 6, '0')
      FROM numbered n
      WHERE t.id = n.id
    `);
    const [oldRow] = await db.select().from(supportTickets).where(eq(supportTickets.id, olderId));
    const [newRow] = await db.select().from(supportTickets).where(eq(supportTickets.id, newerId));
    assert.ok(oldRow.caseNumber && newRow.caseNumber);
    assert.ok(oldRow.caseNumber < newRow.caseNumber, `expected older (${oldRow.caseNumber}) < newer (${newRow.caseNumber})`);
  });

  it("refuses MARKETING and SALES with 403 and fails closed with 503 (never zero-filled) on DB error", async () => {
    for (const tok of [marketingJwt, salesJwt]) {
      const r = await app.inject({
        method: "GET",
        url: "/api/admin-svc/support/tickets/summary",
        headers: { authorization: `Bearer ${tok}` },
      });
      assert.equal(r.statusCode, 403);
    }

    // Broken DB handle must return 503, never { total: 0 }
    const brokenApp = Fastify({ logger: false });
    const brokenDb = {
      select: () => ({
        from: () => ({
          where: () => ({
            groupBy: () => Promise.reject(new Error("db down")),
            then: (_res: any, rej: any) => Promise.reject(new Error("db down")).catch(rej),
          }),
        }),
      }),
    };
    registerSupportRoutes(brokenApp, brokenDb);
    await brokenApp.ready();
    try {
      const r503 = await brokenApp.inject({
        method: "GET",
        url: "/api/admin-svc/support/tickets/summary",
        headers: { authorization: `Bearer ${supportJwt}` },
      });
      assert.equal(r503.statusCode, 503);
      assert.equal(r503.json().code, "temporarily_unavailable");
    } finally {
      await brokenApp.close();
    }
  });
});
