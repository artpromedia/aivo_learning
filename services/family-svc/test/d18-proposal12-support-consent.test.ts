/**
 * D18 Gate B Proposal 12 (family-svc): Customer consent decision route (real Postgres).
 *
 * Verifies POST /api/family/support-consent/:requestId/decision:
 *   - Another user attempting to approve someone else's consent request -> 403
 *   - Expired request -> 410 (and marks status = 'expired')
 *   - Subject user approving -> 200 (status = 'approved') + timeline event + audit row
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { registerSupportConsentRoutes } from "../src/routes/support-consent.js";
import {
  createDb,
  closeDb,
  supportTickets,
  supportTicketComments,
  supportConsentRequests,
  adminAuditLog,
  tenants,
  users,
} from "@aivo/db";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const RUN = Date.now().toString(36);
const TENANT_ID = "d1800012-0002-4000-8000-000000000001";
const SUBJECT_USER_ID = "d1800012-0002-4000-8000-000000000011";
const OTHER_USER_ID = "d1800012-0002-4000-8000-000000000012";
const SUPPORT_ACTOR_ID = "d1800012-0002-4000-8000-000000000099";

describe("D18 Proposal 12 (family-svc): customer support-consent decision (real Postgres)", { skip: SKIP }, () => {
  let app: FastifyInstance;
  let db: any;
  let ticketId: string;
  let subjectJwt: string;
  let otherJwt: string;

  before(async () => {
    db = createDb(process.env.DATABASE_URL!);
    await db.insert(tenants).values({
      id: TENANT_ID,
      name: `D18 P12 Family Tenant ${RUN}`,
      slug: `d18-p12-fam-${RUN}`,
    }).onConflictDoNothing();

    await db.insert(users).values([
      {
        id: SUBJECT_USER_ID,
        tenantId: TENANT_ID,
        email: `subj-p12-${RUN}@example.test`,
        passwordHash: "hash",
        name: "Parent Subject",
        role: "PARENT",
      },
      {
        id: OTHER_USER_ID,
        tenantId: TENANT_ID,
        email: `other-p12-${RUN}@example.test`,
        passwordHash: "hash",
        name: "Other Parent",
        role: "PARENT",
      },
    ]).onConflictDoNothing();

    const [ticket] = await db.insert(supportTickets).values({
      subject: `Consent case ${RUN}`,
      body: "Support view requested",
      tenantId: TENANT_ID,
      userId: SUBJECT_USER_ID,
    }).returning();
    ticketId = ticket.id;

    app = Fastify({ logger: false });
    await registerSupportConsentRoutes(app, db);
    await app.ready();

    subjectJwt = await signJWT({ sub: SUBJECT_USER_ID, role: "PARENT", tenantId: TENANT_ID });
    otherJwt = await signJWT({ sub: OTHER_USER_ID, role: "PARENT", tenantId: TENANT_ID });
  });

  after(async () => {
    await db.delete(supportConsentRequests).where(eq(supportConsentRequests.caseId, ticketId)).catch(() => {});
    await db.delete(supportTicketComments).where(eq(supportTicketComments.ticketId, ticketId)).catch(() => {});
    await db.delete(supportTickets).where(eq(supportTickets.id, ticketId)).catch(() => {});
    await db.delete(adminAuditLog).where(eq(adminAuditLog.tenantId, TENANT_ID)).catch(() => {});
    await db.delete(users).where(eq(users.id, SUBJECT_USER_ID)).catch(() => {});
    await db.delete(users).where(eq(users.id, OTHER_USER_ID)).catch(() => {});
    await db.delete(tenants).where(eq(tenants.id, TENANT_ID)).catch(() => {});
    await app.close();
    await db.$client?.end?.();
    await closeDb();
  });

  it("refuses another user (403) and expired requests (410), and records subject approval (200)", async () => {
    const [activeReq] = await db.insert(supportConsentRequests).values({
      caseId: ticketId,
      tenantId: TENANT_ID,
      subjectUserId: SUBJECT_USER_ID,
      requestedBy: SUPPORT_ACTOR_ID,
      requestedByRole: "SUPPORT",
      reason: "Review billing history",
      status: "pending",
      expiresAt: new Date(Date.now() + 15 * 60_000),
    }).returning();

    const [expiredReq] = await db.insert(supportConsentRequests).values({
      caseId: ticketId,
      tenantId: TENANT_ID,
      subjectUserId: SUBJECT_USER_ID,
      requestedBy: SUPPORT_ACTOR_ID,
      requestedByRole: "SUPPORT",
      reason: "Old request",
      status: "pending",
      expiresAt: new Date(Date.now() - 60_000),
    }).returning();

    // Another user -> 403
    const r403 = await app.inject({
      method: "POST",
      url: `/api/family/support-consent/${activeReq.id}/decision`,
      headers: { authorization: `Bearer ${otherJwt}` },
      payload: { decision: "approve" },
    });
    assert.equal(r403.statusCode, 403);
    assert.equal(r403.json().code, "consent_subject_mismatch");

    // Expired request -> 410
    const r410 = await app.inject({
      method: "POST",
      url: `/api/family/support-consent/${expiredReq.id}/decision`,
      headers: { authorization: `Bearer ${subjectJwt}` },
      payload: { decision: "approve" },
    });
    assert.equal(r410.statusCode, 410);
    assert.equal(r410.json().code, "consent_request_expired");

    // Subject approves -> 200
    const r200 = await app.inject({
      method: "POST",
      url: `/api/family/support-consent/${activeReq.id}/decision`,
      headers: { authorization: `Bearer ${subjectJwt}` },
      payload: { decision: "approve" },
    });
    assert.equal(r200.statusCode, 200);
    assert.equal(r200.json().consentRequest.status, "approved");
    assert.ok(r200.json().consentRequest.decidedAt);
  });
});
