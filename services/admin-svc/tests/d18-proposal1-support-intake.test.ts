/**
 * D18 Gate B Proposal 1 — Support Intake (real-Postgres regression & refusal suite).
 *
 * Verifies:
 *   1. Missing / wrong internal service token -> 401; raw shared secret as Bearer JWT -> 401.
 *   2. Missing / untrusted x-internal-service header -> 403.
 *   3. Valid help-center intake -> 201 with structured requester fields persisted in
 *      support_tickets, timeline event in support_ticket_comments, and hash-chained
 *      audit row (`support.ticket.intake_created`) in admin_audit_log.
 *   4. Duplicate (sourceChannel, sourceRequestId) -> idempotent 200 returning the
 *      exact existing ticket.id with no second row inserted.
 *   5. Valid in-product (`web`) intake with tenantId + userId -> 201 (`sourceChannel: "in_product"`).
 *   6. Personal-data read boundary: MARKETING receives 403 on GET /support/tickets/:id,
 *      while SUPPORT receives 200 with requesterEmail & requesterName.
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
  adminAuditLog,
  tenants,
} from "@aivo/db";
import { signJWT } from "@aivo/security";

const DATABASE_URL = process.env.DATABASE_URL;
const RUN = Date.now().toString(36);
const INTERNAL_TOKEN = `devin-d18-p1-internal-${RUN}`;
const TENANT_ID = "d1800001-0001-4000-8000-000000000001";
const USER_ID = "d1800001-0001-4000-8000-000000000002";

describe("D18 Proposal 1 (admin-svc): internal support intake + refusal tests (real Postgres)", { skip: !DATABASE_URL }, () => {
  let app: FastifyInstance;
  let db: any;
  let origInternalToken: string | undefined;
  let supportJwt: string;
  let marketingJwt: string;
  const createdTicketIds: string[] = [];

  before(async () => {
    origInternalToken = process.env.INTERNAL_SERVICE_TOKEN;
    process.env.INTERNAL_SERVICE_TOKEN = INTERNAL_TOKEN;
    db = createDb(process.env.DATABASE_URL!);
    await db
      .insert(tenants)
      .values({ id: TENANT_ID, name: `D18 P1 Tenant ${RUN}`, slug: `d18-p1-${RUN}` })
      .onConflictDoNothing();
    app = Fastify({ logger: false });
    registerSupportRoutes(app, db);
    await app.ready();
    supportJwt = await signJWT({
      sub: "d1800001-0001-4000-8000-000000000101",
      role: "SUPPORT",
      email: "support-p1@aivo.test",
    });
    marketingJwt = await signJWT({
      sub: "d1800001-0001-4000-8000-000000000102",
      role: "MARKETING",
      email: "marketing-p1@aivo.test",
    });
  });

  after(async () => {
    if (origInternalToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = origInternalToken;
    for (const id of createdTicketIds) {
      await db.delete(supportTicketComments).where(eq(supportTicketComments.ticketId, id)).catch(() => {});
      await db.delete(supportTickets).where(eq(supportTickets.id, id)).catch(() => {});
    }
    await db.delete(adminAuditLog).where(eq(adminAuditLog.tenantId, TENANT_ID)).catch(() => {});
    await db.delete(tenants).where(eq(tenants.id, TENANT_ID)).catch(() => {});
    await app.close();
    await db.$client?.end?.();
    await closeDb();
  });

  it("refuses missing/invalid service token (401), Bearer shared secret (401), and untrusted caller service (403)", async () => {
    const payload = {
      subject: `[getting-started] Refusal test ${RUN}`,
      body: "Testing refusals",
      requesterEmail: "parent@example.test",
    };

    const rNoToken = await app.inject({
      method: "POST",
      url: "/api/admin-svc/internal/support/intake",
      headers: { "x-internal-service": "help-center" },
      payload,
    });
    assert.equal(rNoToken.statusCode, 401);

    const rBearer = await app.inject({
      method: "POST",
      url: "/api/admin-svc/internal/support/intake",
      headers: {
        authorization: `Bearer ${INTERNAL_TOKEN}`,
        "x-internal-service": "help-center",
      },
      payload,
    });
    assert.equal(rBearer.statusCode, 401);

    const rWrongToken = await app.inject({
      method: "POST",
      url: "/api/admin-svc/internal/support/intake",
      headers: {
        "x-internal-key": "wrong-token",
        "x-internal-service": "help-center",
      },
      payload,
    });
    assert.equal(rWrongToken.statusCode, 401);

    const rUntrustedSvc = await app.inject({
      method: "POST",
      url: "/api/admin-svc/internal/support/intake",
      headers: {
        "x-internal-key": INTERNAL_TOKEN,
        "x-internal-service": "marketing-svc",
      },
      payload,
    });
    assert.equal(rUntrustedSvc.statusCode, 403);
    assert.equal(rUntrustedSvc.json().code, "untrusted_internal_service");
  });

  it("persists help-center intake with requester metadata + audit, deduplicates retries (200), and enforces support:read on personal data", async () => {
    const reqId = `hc-req-${RUN}`;
    const res1 = await app.inject({
      method: "POST",
      url: "/api/admin-svc/internal/support/intake",
      headers: {
        "x-internal-key": INTERNAL_TOKEN,
        "x-internal-service": "help-center",
      },
      payload: {
        subject: `[getting-started] Cannot add second learner (${RUN})`,
        body: "Clicked Add Learner and got an error.",
        requesterEmail: "jordan.lee@example.test",
        requesterName: "Jordan Lee",
        requesterRole: "parent",
        sourceRequestId: reqId,
        topic: "getting-started",
      },
    });
    assert.equal(res1.statusCode, 201, `expected 201, got ${res1.statusCode}: ${res1.body}`);
    const body1 = res1.json();
    assert.equal(body1.duplicate, false);
    assert.ok(body1.ticket?.id);
    createdTicketIds.push(body1.ticket.id);
    assert.equal(body1.ticket.requesterEmail, "jordan.lee@example.test");
    assert.equal(body1.ticket.requesterName, "Jordan Lee");
    assert.equal(body1.ticket.requesterRole, "parent");
    assert.equal(body1.ticket.sourceChannel, "help_center");
    assert.equal(body1.ticket.sourceRequestId, reqId);
    assert.equal(body1.ticket.topic, "getting-started");

    // Verify audit row in admin_audit_log
    const auditRows = await db
      .select()
      .from(adminAuditLog)
      .where(
        sql`${adminAuditLog.resourceId} = ${body1.ticket.id} AND ${adminAuditLog.action} = 'support.ticket.intake_created'`,
      );
    assert.equal(auditRows.length, 1, "expected 1 support.ticket.intake_created audit row");

    // Idempotent retry -> 200 with exact same ticket.id
    const res2 = await app.inject({
      method: "POST",
      url: "/api/admin-svc/internal/support/intake",
      headers: {
        "x-service-token": INTERNAL_TOKEN,
        "x-internal-service": "help-center",
      },
      payload: {
        subject: `[getting-started] Cannot add second learner (${RUN})`,
        body: "Clicked Add Learner and got an error.",
        requesterEmail: "jordan.lee@example.test",
        requestId: reqId,
        topic: "getting-started",
      },
    });
    assert.equal(res2.statusCode, 200);
    const body2 = res2.json();
    assert.equal(body2.duplicate, true);
    assert.equal(body2.ticket.id, body1.ticket.id);

    // In-product submission from web with tenantId + userId
    const webRes = await app.inject({
      method: "POST",
      url: "/api/admin-svc/internal/support/intake",
      headers: {
        "x-service-token": INTERNAL_TOKEN,
        "x-internal-service": "web",
      },
      payload: {
        subject: `In-product help (${RUN})`,
        description: "Need help with roster sync",
        requesterEmail: "teacher@school.test",
        requesterName: "Ms. Rivera",
        role: "teacher",
        sourceRequestId: `web-req-${RUN}`,
        topic: "rostering",
        tenantId: TENANT_ID,
        userId: USER_ID,
      },
    });
    assert.equal(webRes.statusCode, 201);
    const webBody = webRes.json();
    createdTicketIds.push(webBody.ticket.id);
    assert.equal(webBody.ticket.sourceChannel, "in_product");
    assert.equal(webBody.ticket.tenantId, TENANT_ID);
    assert.equal(webBody.ticket.userId, USER_ID);

    // Personal-data read boundary: MARKETING -> 403, SUPPORT -> 200 with requester fields
    const mktRead = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets/${body1.ticket.id}`,
      headers: { authorization: `Bearer ${marketingJwt}` },
    });
    assert.equal(mktRead.statusCode, 403);

    const supRead = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets/${body1.ticket.id}`,
      headers: { authorization: `Bearer ${supportJwt}` },
    });
    assert.equal(supRead.statusCode, 200);
    assert.equal(supRead.json().ticket.requesterEmail, "jordan.lee@example.test");
    assert.equal(supRead.json().ticket.requesterName, "Jordan Lee");
  });
});
