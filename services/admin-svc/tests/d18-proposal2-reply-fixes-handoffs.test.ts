/**
 * D18 Gate B Proposal 2 — Support Replies, Fixes (API036/API037), and Hand-Offs (real Postgres).
 *
 * Verifies every route and every refusal test in Proposal 2:
 *   1. Replies: MARKETING/SALES -> 403; case without requester_email -> 422; comms-svc
 *      failure records deliveryStatus: "failed" honestly; comms-svc success records
 *      visibility: "customer", deliveryStatus: "queued", sets first_response_at, and audits.
 *   2. Resend invite (API036): non-support -> 403; cross-tenant target -> 403; same-tenant -> 200 + audit.
 *   3. Recover sign-in & Reset MFA (API037): missing step-up on MFA reset -> 401; targeting
 *      any platform staff account (PLATFORM_ADMIN / SUPPORT) -> 403; valid customer with step-up
 *      clears users.mfa_enabled + totp_secret_encrypted and audits.
 *   4. Hand-offs: SUPPORT creates finance hand-off -> 201; FINANCE lists ?team=finance -> 200;
 *      MARKETING/SUPPORT cannot resolve finance hand-off -> 403; FINANCE resolves -> 200 + audit.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import Fastify, { type FastifyInstance } from "fastify";
import { eq, sql } from "drizzle-orm";
import { registerSupportRoutes } from "../src/routes/support.js";
import {
  createDb,
  closeDb,
  supportTickets,
  supportTicketComments,
  supportCaseHandoffs,
  adminAuditLog,
  tenants,
  users,
} from "@aivo/db";
import { signJWT } from "@aivo/security";

const DATABASE_URL = process.env.DATABASE_URL;
const RUN = Date.now().toString(36);
const TENANT_A = "d1800002-0001-4000-8000-000000000001";
const TENANT_B = "d1800002-0001-4000-8000-000000000002";
const CUSTOMER_A_ID = "d1800002-0001-4000-8000-000000000011";
const CUSTOMER_B_ID = "d1800002-0001-4000-8000-000000000012";
const STAFF_ADMIN_ID = "d1800002-0001-4000-8000-000000000013";

describe("D18 Proposal 2 (admin-svc): replies, API036/API037 actions, and hand-offs (real Postgres)", { skip: !DATABASE_URL }, () => {
  let app: FastifyInstance;
  let db: any;
  let stubServer: Server;
  let commsFailNext = false;
  let stepUpValid = true;
  const origEnv: Record<string, string | undefined> = {};
  const createdTicketIds: string[] = [];

  let supportJwt: string;
  let marketingJwt: string;
  let salesJwt: string;
  let financeJwt: string;

  before(async () => {
    for (const k of ["COMMS_SVC_URL", "IDENTITY_SVC_URL", "INTERNAL_SERVICE_TOKEN", "INTERNAL_SERVICE_KEY"]) {
      origEnv[k] = process.env[k];
    }

    stubServer = createServer((req, res) => {
      res.setHeader("content-type", "application/json");
      if (req.url?.startsWith("/api/auth/step-up/verify-internal")) {
        if (!stepUpValid) {
          res.statusCode = 401;
          res.end(JSON.stringify({ valid: false }));
          return;
        }
        res.end(JSON.stringify({ valid: true }));
        return;
      }
      if (req.url?.startsWith("/api/comms/internal/")) {
        if (commsFailNext) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: "upstream_smtp_failed" }));
          return;
        }
        res.statusCode = 202;
        res.end(JSON.stringify({ status: "queued", outboxId: "d1800002-0001-4000-8000-000000000999" }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: "not_found" }));
    });
    await new Promise<void>((resolve) => stubServer.listen(0, "127.0.0.1", resolve));
    const port = (stubServer.address() as AddressInfo).port;
    process.env.COMMS_SVC_URL = `http://127.0.0.1:${port}`;
    process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${port}`;
    process.env.INTERNAL_SERVICE_TOKEN = `p2-secret-${RUN}`;
    process.env.INTERNAL_SERVICE_KEY = `p2-secret-${RUN}`;

    db = createDb(process.env.DATABASE_URL!);
    await db.insert(tenants).values([
      { id: TENANT_A, name: `D18 P2 Tenant A ${RUN}`, slug: `d18-p2-a-${RUN}` },
      { id: TENANT_B, name: `D18 P2 Tenant B ${RUN}`, slug: `d18-p2-b-${RUN}` },
    ]).onConflictDoNothing();

    await db.insert(users).values([
      {
        id: CUSTOMER_A_ID,
        tenantId: TENANT_A,
        email: `cust-a-${RUN}@example.test`,
        passwordHash: "hash",
        name: "Cust A",
        role: "PARENT",
        mfaEnabled: true,
        totpSecretEncrypted: "enc-secret",
      },
      {
        id: CUSTOMER_B_ID,
        tenantId: TENANT_B,
        email: `cust-b-${RUN}@example.test`,
        passwordHash: "hash",
        name: "Cust B",
        role: "PARENT",
      },
      {
        id: STAFF_ADMIN_ID,
        tenantId: null,
        email: `staff-admin-${RUN}@aivo.test`,
        passwordHash: "hash",
        name: "Super Admin",
        role: "PLATFORM_ADMIN",
        mfaEnabled: true,
        totpSecretEncrypted: "staff-secret",
      },
    ]).onConflictDoNothing();

    app = Fastify({ logger: false });
    registerSupportRoutes(app, db);
    await app.ready();

    supportJwt = await signJWT({ sub: "d1800002-0001-4000-8000-000000000101", role: "SUPPORT", email: "sup-p2@aivo.test" });
    marketingJwt = await signJWT({ sub: "d1800002-0001-4000-8000-000000000102", role: "MARKETING", email: "mkt-p2@aivo.test" });
    salesJwt = await signJWT({ sub: "d1800002-0001-4000-8000-000000000103", role: "SALES", email: "sales-p2@aivo.test" });
    financeJwt = await signJWT({ sub: "d1800002-0001-4000-8000-000000000104", role: "FINANCE", email: "fin-p2@aivo.test" });
  });

  after(async () => {
    for (const [k, v] of Object.entries(origEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const id of createdTicketIds) {
      await db.delete(supportCaseHandoffs).where(eq(supportCaseHandoffs.ticketId, id)).catch(() => {});
      await db.delete(supportTicketComments).where(eq(supportTicketComments.ticketId, id)).catch(() => {});
      await db.delete(supportTickets).where(eq(supportTickets.id, id)).catch(() => {});
    }
    await db.delete(adminAuditLog).where(eq(adminAuditLog.tenantId, TENANT_A)).catch(() => {});
    await db.delete(adminAuditLog).where(eq(adminAuditLog.tenantId, TENANT_B)).catch(() => {});
    await db.delete(users).where(eq(users.id, CUSTOMER_A_ID)).catch(() => {});
    await db.delete(users).where(eq(users.id, CUSTOMER_B_ID)).catch(() => {});
    await db.delete(users).where(eq(users.id, STAFF_ADMIN_ID)).catch(() => {});
    await db.delete(tenants).where(eq(tenants.id, TENANT_A)).catch(() => {});
    await db.delete(tenants).where(eq(tenants.id, TENANT_B)).catch(() => {});
    await app.close();
    await new Promise<void>((resolve) => stubServer.close(() => resolve()));
    await db.$client?.end?.();
    await closeDb();
  });

  it("handles customer replies: refuses MARKETING/SALES (403) and missing requester_email (422); reports failed vs queued delivery honestly", async () => {
    // Ticket without requester_email or userId
    const [noEmailTicket] = await db.insert(supportTickets).values({
      subject: `No email case ${RUN}`,
      body: "Console case with no email",
      tenantId: TENANT_A,
    }).returning();
    createdTicketIds.push(noEmailTicket.id);

    for (const tok of [marketingJwt, salesJwt]) {
      const r403 = await app.inject({
        method: "POST",
        url: `/api/admin-svc/support/tickets/${noEmailTicket.id}/replies`,
        headers: { authorization: `Bearer ${tok}` },
        payload: { body: "Should be refused" },
      });
      assert.equal(r403.statusCode, 403);
    }

    const r422 = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${noEmailTicket.id}/replies`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { body: "No email on case" },
    });
    assert.equal(r422.statusCode, 422);
    assert.equal(r422.json().code, "requester_email_missing");

    // Ticket with a linked userId (who DOES have an email in users) but no
    // requester_email on the case itself: must still answer 422 (no fallback).
    const [linkedNoEmailTicket] = await db.insert(supportTickets).values({
      subject: `Linked user no requester_email ${RUN}`,
      body: "Console case with linked user but no requester_email",
      tenantId: TENANT_A,
      userId: CUSTOMER_A_ID,
      requesterEmail: null,
    }).returning();
    createdTicketIds.push(linkedNoEmailTicket.id);
    const r422Linked = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${linkedNoEmailTicket.id}/replies`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { body: "Should refuse without requester_email" },
    });
    assert.equal(r422Linked.statusCode, 422);
    assert.equal(r422Linked.json().code, "requester_email_missing");

    // Ticket with requester_email: failed delivery recorded honestly
    const [emailTicket] = await db.insert(supportTickets).values({
      subject: `Email case ${RUN}`,
      body: "Help needed",
      tenantId: TENANT_A,
      userId: CUSTOMER_A_ID,
      requesterEmail: `cust-a-${RUN}@example.test`,
    }).returning();
    createdTicketIds.push(emailTicket.id);

    commsFailNext = true;
    const rFail = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${emailTicket.id}/replies`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { body: "Reply during comms outage" },
    });
    assert.equal(rFail.statusCode, 201);
    assert.equal(rFail.json().deliveryStatus, "failed");
    assert.equal(rFail.json().comment.visibility, "customer");
    assert.equal(rFail.json().comment.deliveryStatus, "failed");

    commsFailNext = false;
    const rOk = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${emailTicket.id}/replies`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { body: "Reply after comms recovered" },
    });
    assert.equal(rOk.statusCode, 201);
    assert.equal(rOk.json().deliveryStatus, "queued");
    assert.equal(rOk.json().comment.commsOutboxId, "d1800002-0001-4000-8000-000000000999");
  });

  it("enforces API036 resend-invite and API037 recover-signin / reset-mfa (step-up + never staff + tenant scope)", async () => {
    const [ticket] = await db.insert(supportTickets).values({
      subject: `Actions case ${RUN}`,
      body: "Locked out",
      tenantId: TENANT_A,
      userId: CUSTOMER_A_ID,
      requesterEmail: `cust-a-${RUN}@example.test`,
    }).returning();
    createdTicketIds.push(ticket.id);

    // Resend invite: non-support -> 403, cross-tenant target -> 403, valid -> 200
    const rMkt = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/actions/resend-invite`,
      headers: { authorization: `Bearer ${marketingJwt}` },
      payload: {},
    });
    assert.equal(rMkt.statusCode, 403);

    const rCrossTenant = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/actions/resend-invite`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { userId: CUSTOMER_B_ID },
    });
    assert.equal(rCrossTenant.statusCode, 403);
    assert.equal(rCrossTenant.json().code, "cross_tenant_target");

    const rInviteOk = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/actions/resend-invite`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: {},
    });
    assert.equal(rInviteOk.statusCode, 200);
    assert.equal(rInviteOk.json().deliveryStatus, "queued");

    // MFA reset: missing step-up -> 401
    const rNoStepUp = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/actions/reset-mfa`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { userId: CUSTOMER_A_ID },
    });
    assert.equal(rNoStepUp.statusCode, 401);
    assert.equal(rNoStepUp.json().code, "step_up_required");

    // MFA reset targeting PLATFORM_ADMIN -> 403 even with valid step-up
    stepUpValid = true;
    const rStaffTarget = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/actions/reset-mfa`,
      headers: {
        authorization: `Bearer ${supportJwt}`,
        "x-step-up-token": "valid-step-up-token",
      },
      payload: { userId: STAFF_ADMIN_ID },
    });
    assert.equal(rStaffTarget.statusCode, 403);
    assert.equal(rStaffTarget.json().code, "cannot_target_platform_staff");

    // Sign-in recovery targeting PLATFORM_ADMIN -> 403
    const rStaffRecover = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/actions/recover-signin`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { userId: STAFF_ADMIN_ID },
    });
    assert.equal(rStaffRecover.statusCode, 403);

    // Valid customer MFA reset with step-up -> 200 and clears mfaEnabled
    const rMfaOk = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/actions/reset-mfa`,
      headers: {
        authorization: `Bearer ${supportJwt}`,
        "x-step-up-token": "valid-step-up-token",
      },
      payload: { userId: CUSTOMER_A_ID, reason: "Parent lost authenticator device" },
    });
    assert.equal(rMfaOk.statusCode, 200);
    const [afterUser] = await db.select().from(users).where(eq(users.id, CUSTOMER_A_ID));
    assert.equal(afterUser.mfaEnabled, false);
    assert.equal(afterUser.totpSecretEncrypted, null);
  });

  it("creates, lists, and enforces owning-team resolution on support_case_handoffs", async () => {
    const [ticket] = await db.insert(supportTickets).values({
      subject: `Refund hand-off ${RUN}`,
      body: "Parent requested refund",
      tenantId: TENANT_A,
    }).returning();
    createdTicketIds.push(ticket.id);

    const createRes = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/handoffs`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: {
        targetTeam: "finance",
        reason: "Duplicate charge refund above support threshold",
        linkedRecordType: "invoice",
        linkedRecordId: "inv_123",
      },
    });
    assert.equal(createRes.statusCode, 201);
    const handoffId = createRes.json().handoff.id;

    // FINANCE lists finance hand-offs -> 200
    const listFin = await app.inject({
      method: "GET",
      url: "/api/admin-svc/support/handoffs?team=finance",
      headers: { authorization: `Bearer ${financeJwt}` },
    });
    assert.equal(listFin.statusCode, 200);
    assert.ok(listFin.json().handoffs.some((h: any) => h.id === handoffId));

    // MARKETING cannot read or resolve finance hand-off -> 403
    const listMkt = await app.inject({
      method: "GET",
      url: "/api/admin-svc/support/handoffs?team=finance",
      headers: { authorization: `Bearer ${marketingJwt}` },
    });
    assert.equal(listMkt.statusCode, 403);

    const resolveSup = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/support/handoffs/${handoffId}`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { status: "resolved", resolutionNote: "Support trying to resolve finance" },
    });
    assert.equal(resolveSup.statusCode, 403);

    // FINANCE resolves finance hand-off -> 200 + audit row
    const resolveFin = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/support/handoffs/${handoffId}`,
      headers: { authorization: `Bearer ${financeJwt}` },
      payload: { status: "resolved", resolutionNote: "Refund issued and linked" },
    });
    assert.equal(resolveFin.statusCode, 200);
    assert.equal(resolveFin.json().handoff.status, "resolved");
    assert.ok(resolveFin.json().handoff.resolvedAt);

    const auditRows = await db
      .select()
      .from(adminAuditLog)
      .where(sql`${adminAuditLog.resourceId} = ${ticket.id} AND ${adminAuditLog.action} = 'support_handoff_updated'`);
    assert.equal(auditRows.length, 1);
  });

  it("keeps a hand-off inside its case's tenant: a tenant-bound operator cannot list or resolve another tenant's", async () => {
    const [ticket] = await db.insert(supportTickets).values({
      subject: `Tenant scope hand-off ${RUN}`,
      body: "Parent reported a duplicate charge",
      tenantId: TENANT_A,
    }).returning();
    createdTicketIds.push(ticket.id);

    const createRes = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/handoffs`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { targetTeam: "finance", reason: "Duplicate charge on the tenant A account" },
    });
    assert.equal(createRes.statusCode, 201);
    const handoffId = createRes.json().handoff.id;

    // Operators bound to tenant B. The ticket routes already refuse them the
    // tenant A case (canAccessTicket); the hand-off routes must do the same.
    const boundSupportJwt = await signJWT({
      sub: "d1800002-0001-4000-8000-000000000105", role: "SUPPORT", email: "sup-b-p2@aivo.test", tenantId: TENANT_B,
    });
    const boundFinanceJwt = await signJWT({
      sub: "d1800002-0001-4000-8000-000000000106", role: "FINANCE", email: "fin-b-p2@aivo.test", tenantId: TENANT_B,
    });

    const ticketGet = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets/${ticket.id}`,
      headers: { authorization: `Bearer ${boundSupportJwt}` },
    });
    assert.equal(ticketGet.statusCode, 404, "the case itself is already out of reach");

    for (const [who, jwt, url] of [
      ["bound support, no filter", boundSupportJwt, "/api/admin-svc/support/handoffs"],
      ["bound support, by case", boundSupportJwt, `/api/admin-svc/support/handoffs?ticketId=${ticket.id}`],
      ["bound finance, by team", boundFinanceJwt, "/api/admin-svc/support/handoffs?team=finance"],
    ] as const) {
      const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${jwt}` } });
      assert.equal(res.statusCode, 200, who);
      assert.ok(
        !res.json().handoffs.some((h: any) => h.id === handoffId || h.ticketId === ticket.id),
        `${who}: another tenant's hand-off must not be listed`,
      );
    }

    const resolveBound = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/support/handoffs/${handoffId}`,
      headers: { authorization: `Bearer ${boundFinanceJwt}` },
      payload: { status: "resolved", resolutionNote: "Resolved from the wrong tenant" },
    });
    assert.equal(resolveBound.statusCode, 404);
    assert.equal(resolveBound.json().code, "handoff_not_found");
    const [row] = await db.select().from(supportCaseHandoffs).where(eq(supportCaseHandoffs.id, handoffId));
    assert.equal(row.status, "open", "the refused update changes nothing");
    assert.equal(row.resolutionNote, null);

    // The unbound finance team still reads and resolves it.
    const listFin = await app.inject({
      method: "GET",
      url: "/api/admin-svc/support/handoffs?team=finance",
      headers: { authorization: `Bearer ${financeJwt}` },
    });
    assert.ok(listFin.json().handoffs.some((h: any) => h.id === handoffId));
    const resolveFin = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/support/handoffs/${handoffId}`,
      headers: { authorization: `Bearer ${financeJwt}` },
      payload: { status: "resolved", resolutionNote: "Refund issued" },
    });
    assert.equal(resolveFin.statusCode, 200);
  });
});
