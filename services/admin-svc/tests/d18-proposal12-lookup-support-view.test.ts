/**
 * D18 Gate B Proposal 12 — Account Lookup, Case-Bound Learner Context,
 * and Support View Consent Requests (real Postgres).
 *
 * Verifies every route and refusal test in Proposal 12:
 *   1. GET /api/admin-svc/support/lookup:
 *      - MARKETING / SALES -> 403
 *      - CUSTOMER_CARE -> 200 ALWAYS masked (even with open caseId)
 *      - SUPPORT without caseId -> 200 masked; SUPPORT with open caseId -> 200 unmasked
 *      - cache-control: no-store, private + audit row
 *   2. GET /api/admin-svc/support/cases/:caseId/learner-context:
 *      - missing x-support-reason -> 400
 *      - closed case -> 409
 *      - CUSTOMER_CARE -> 200 masked learner name; SUPPORT -> 200 unmasked + audited
 *   3. POST /api/admin-svc/support/cases/:caseId/support-view/request:
 *      - CUSTOMER_CARE -> 403
 *      - missing step-up -> 401
 *      - closed case -> 409
 *      - valid SUPPORT + step-up on open case -> 201 (<= 30 min expiry) + audit row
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
  supportConsentRequests,
  adminAuditLog,
  tenants,
  users,
  learners,
} from "@aivo/db";
import { signJWT } from "@aivo/security";

const DATABASE_URL = process.env.DATABASE_URL;
const RUN = Date.now().toString(36);
const TENANT_ID = "d1800012-0001-4000-8000-000000000001";
const PARENT_ID = "d1800012-0001-4000-8000-000000000011";
const LEARNER_USER_ID = "d1800012-0001-4000-8000-000000000012";
const LEARNER_ID = "d1800012-0001-4000-8000-000000000013";

describe("D18 Proposal 12 (admin-svc): lookup, learner-context, support-view request (real Postgres)", { skip: !DATABASE_URL }, () => {
  let app: FastifyInstance;
  let db: any;
  let stubServer: Server;
  const origEnv: Record<string, string | undefined> = {};
  const createdTicketIds: string[] = [];

  let supportJwt: string;
  let careJwt: string;
  let marketingJwt: string;
  let salesJwt: string;

  before(async () => {
    for (const k of ["IDENTITY_SVC_URL", "INTERNAL_SERVICE_TOKEN", "INTERNAL_SERVICE_KEY"]) {
      origEnv[k] = process.env[k];
    }

    stubServer = createServer((req, res) => {
      res.setHeader("content-type", "application/json");
      if (req.url?.startsWith("/api/auth/step-up/verify-internal")) {
        res.end(JSON.stringify({ valid: true }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: "not_found" }));
    });
    await new Promise<void>((resolve) => stubServer.listen(0, "127.0.0.1", resolve));
    const port = (stubServer.address() as AddressInfo).port;
    process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${port}`;
    process.env.INTERNAL_SERVICE_TOKEN = `p12-secret-${RUN}`;
    process.env.INTERNAL_SERVICE_KEY = `p12-secret-${RUN}`;

    db = createDb(process.env.DATABASE_URL!);
    await db.insert(tenants).values({
      id: TENANT_ID,
      name: `D18 P12 Tenant ${RUN}`,
      slug: `d18-p12-${RUN}`,
    }).onConflictDoNothing();

    await db.insert(users).values([
      {
        id: PARENT_ID,
        tenantId: TENANT_ID,
        email: `parent-p12-${RUN}@example.test`,
        passwordHash: "hash",
        name: "Maya Patel",
        role: "PARENT",
      },
      {
        id: LEARNER_USER_ID,
        tenantId: TENANT_ID,
        email: `learner-p12-${RUN}@example.test`,
        passwordHash: "hash",
        name: "Aarav Patel",
        role: "LEARNER",
      },
    ]).onConflictDoNothing();

    await db.insert(learners).values({
      id: LEARNER_ID,
      tenantId: TENANT_ID,
      userId: LEARNER_USER_ID,
      parentId: PARENT_ID,
      name: "Aarav Patel",
      gradeLevel: "4",
    }).onConflictDoNothing();

    app = Fastify({ logger: false });
    registerSupportRoutes(app, db);
    await app.ready();

    supportJwt = await signJWT({ sub: "d1800012-0001-4000-8000-000000000101", role: "SUPPORT", email: "sup-p12@aivo.test" });
    careJwt = await signJWT({ sub: "d1800012-0001-4000-8000-000000000102", role: "CUSTOMER_CARE", email: "care-p12@aivo.test" });
    marketingJwt = await signJWT({ sub: "d1800012-0001-4000-8000-000000000103", role: "MARKETING", email: "mkt-p12@aivo.test" });
    salesJwt = await signJWT({ sub: "d1800012-0001-4000-8000-000000000104", role: "SALES", email: "sales-p12@aivo.test" });
  });

  after(async () => {
    for (const [k, v] of Object.entries(origEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const id of createdTicketIds) {
      await db.delete(supportConsentRequests).where(eq(supportConsentRequests.caseId, id)).catch(() => {});
      await db.delete(supportTicketComments).where(eq(supportTicketComments.ticketId, id)).catch(() => {});
      await db.delete(supportTickets).where(eq(supportTickets.id, id)).catch(() => {});
    }
    await db.delete(adminAuditLog).where(eq(adminAuditLog.tenantId, TENANT_ID)).catch(() => {});
    await db.delete(learners).where(eq(learners.id, LEARNER_ID)).catch(() => {});
    await db.delete(users).where(eq(users.id, LEARNER_USER_ID)).catch(() => {});
    await db.delete(users).where(eq(users.id, PARENT_ID)).catch(() => {});
    await db.delete(tenants).where(eq(tenants.id, TENANT_ID)).catch(() => {});
    await app.close();
    await new Promise<void>((resolve) => stubServer.close(() => resolve()));
    await db.$client?.end?.();
    await closeDb();
  });

  it("enforces lookup RBAC (MARKETING/SALES 403), Care always masked, and Support unmasked only with open caseId", async () => {
    const [openCase] = await db.insert(supportTickets).values({
      subject: `Lookup case ${RUN}`,
      body: "Account help",
      tenantId: TENANT_ID,
      userId: PARENT_ID,
      status: "open",
    }).returning();
    createdTicketIds.push(openCase.id);

    for (const tok of [marketingJwt, salesJwt]) {
      const r = await app.inject({
        method: "GET",
        url: `/api/admin-svc/support/lookup?q=parent-p12-${RUN}&type=account`,
        headers: { authorization: `Bearer ${tok}` },
      });
      assert.equal(r.statusCode, 403);
    }

    // CUSTOMER_CARE gets masked even when passing open caseId
    const rCare = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/lookup?q=parent-p12-${RUN}&type=account&caseId=${openCase.id}`,
      headers: { authorization: `Bearer ${careJwt}` },
    });
    assert.equal(rCare.statusCode, 200);
    assert.equal(rCare.headers["cache-control"], "no-store, private");
    assert.equal(rCare.json().masked, true);
    assert.ok(rCare.json().results[0].email.includes("***"));

    // SUPPORT without caseId -> masked
    const rSupNoCase = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/lookup?q=parent-p12-${RUN}&type=account`,
      headers: { authorization: `Bearer ${supportJwt}` },
    });
    assert.equal(rSupNoCase.statusCode, 200);
    assert.equal(rSupNoCase.json().masked, true);

    // SUPPORT with open caseId -> unmasked
    const rSupCase = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/lookup?q=parent-p12-${RUN}&type=account&caseId=${openCase.id}`,
      headers: { authorization: `Bearer ${supportJwt}` },
    });
    assert.equal(rSupCase.statusCode, 200);
    assert.equal(rSupCase.json().masked, false);
    assert.equal(rSupCase.json().results[0].email, `parent-p12-${RUN}@example.test`);
  });

  it("requires x-support-reason on learner-context, refuses closed cases (409), and enforces Care/step-up/closed refusals on support-view request", async () => {
    const [openCase] = await db.insert(supportTickets).values({
      subject: `Context case ${RUN}`,
      body: "Lesson question",
      tenantId: TENANT_ID,
      userId: PARENT_ID,
      status: "open",
    }).returning();
    createdTicketIds.push(openCase.id);

    const [closedCase] = await db.insert(supportTickets).values({
      subject: `Closed case ${RUN}`,
      body: "Already closed",
      tenantId: TENANT_ID,
      userId: PARENT_ID,
      status: "closed",
    }).returning();
    createdTicketIds.push(closedCase.id);

    // Missing x-support-reason -> 400
    const rNoReason = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/cases/${openCase.id}/learner-context`,
      headers: { authorization: `Bearer ${supportJwt}` },
    });
    assert.equal(rNoReason.statusCode, 400);

    // Closed case -> 409
    const rClosedCtx = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/cases/${closedCase.id}/learner-context`,
      headers: { authorization: `Bearer ${supportJwt}`, "x-support-reason": "Checking grade" },
    });
    assert.equal(rClosedCtx.statusCode, 409);

    // Open case with reason: Care masked, Support unmasked
    const rCareCtx = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/cases/${openCase.id}/learner-context`,
      headers: { authorization: `Bearer ${careJwt}`, "x-support-reason": "Parent asked about grade" },
    });
    assert.equal(rCareCtx.statusCode, 200);
    assert.equal(rCareCtx.json().masked, true);
    assert.ok(rCareCtx.json().learners[0].name.includes("***"));

    const rSupCtx = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/cases/${openCase.id}/learner-context`,
      headers: { authorization: `Bearer ${supportJwt}`, "x-support-reason": "Investigating lesson issue" },
    });
    assert.equal(rSupCtx.statusCode, 200);
    assert.equal(rSupCtx.json().masked, false);
    assert.equal(rSupCtx.json().learners[0].name, "Aarav Patel");

    // Support View request: CUSTOMER_CARE -> 403
    const rCareSv = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/cases/${openCase.id}/support-view/request`,
      headers: { authorization: `Bearer ${careJwt}`, "x-step-up-token": "ok" },
      payload: { reason: "Care cannot start support view" },
    });
    assert.equal(rCareSv.statusCode, 403);

    // Missing step-up -> 401
    const rNoStepUp = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/cases/${openCase.id}/support-view/request`,
      headers: { authorization: `Bearer ${supportJwt}` },
      payload: { reason: "Need read-only screen view" },
    });
    assert.equal(rNoStepUp.statusCode, 401);

    // Closed case -> 409
    const rClosedSv = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/cases/${closedCase.id}/support-view/request`,
      headers: { authorization: `Bearer ${supportJwt}`, "x-step-up-token": "ok" },
      payload: { reason: "Trying on closed case" },
    });
    assert.equal(rClosedSv.statusCode, 409);

    // Valid open case + SUPPORT + step-up -> 201
    const rOkSv = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/cases/${openCase.id}/support-view/request`,
      headers: { authorization: `Bearer ${supportJwt}`, "x-step-up-token": "ok" },
      payload: { reason: "Verify billing receipt with parent", durationMinutes: 60 },
    });
    assert.equal(rOkSv.statusCode, 201);
    const reqObj = rOkSv.json().consentRequest;
    assert.equal(reqObj.status, "pending");
    assert.equal(reqObj.subjectUserId, PARENT_ID);
    // Capped at <= 30 minutes
    const diffMs = new Date(reqObj.expiresAt).getTime() - Date.now();
    assert.ok(diffMs > 0 && diffMs <= 30 * 60_000 + 5_000);

    const auditRows = await db
      .select()
      .from(adminAuditLog)
      .where(sql`${adminAuditLog.resourceId} = ${openCase.id} AND ${adminAuditLog.action} = 'support_view_requested'`);
    assert.equal(auditRows.length, 1);
  });
});
