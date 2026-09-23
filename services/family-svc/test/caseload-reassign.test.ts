/**
 * Round-2 caseload REBALANCE — POST /api/access/caseload/:id/reassign.
 *
 * Contract, against a real Postgres:
 *  - atomic end+create: the old row flips to `ended`, exactly ONE new
 *    ACTIVE row exists for the target therapist (uniq_caseload_active
 *    holds), and both are the server's rows — not an echo;
 *  - reason is REQUIRED (400 without one) — it is the audit's answer to
 *    "why did this caseload change";
 *  - therapists cannot call it (403 — school/district admins only);
 *  - a cross-tenant caller sees 404 (indistinguishable from missing);
 *  - reassigning to a therapist who ALREADY carries the learner rolls
 *    back cleanly with 409 and the original row stays active.
 *
 * Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerAccessGrantRoutes } = await import("../src/routes/access-grants.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAccessGrantRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let seq = 0;
async function seed(db: any) {
  const { tenants, users, learners, caseloadAssignments } = await import("@aivo/db");
  const n = ++seq;
  const stamp = `${Date.now()}-${n}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Rebalance School ${stamp}`, type: "B2B_SCHOOL" })
    .returning();
  const mkUser = async (role: string, label: string) => {
    const [u] = await db
      .insert(users)
      .values({
        email: `rebalance-${label}-${stamp}@aivo.dev`,
        name: `Rebalance ${label}`,
        role,
        tenantId: tenant.id,
      })
      .returning();
    return u;
  };
  const admin = await mkUser("SCHOOL_ADMIN", "admin");
  const therapistA = await mkUser("THERAPIST", "therapist-a");
  const therapistB = await mkUser("THERAPIST", "therapist-b");
  const parent = await mkUser("PARENT", "parent");
  const learnerUser = await mkUser("LEARNER", "learner");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: `Rebalance Learner ${n}`,
    })
    .returning();
  const [assignment] = await db
    .insert(caseloadAssignments)
    .values({
      tenantId: tenant.id,
      therapistUserId: therapistA.id,
      learnerId: learner.id,
      organizationId: tenant.id,
      status: "active",
      assignedBy: admin.id,
    })
    .returning();
  return { tenant, admin, therapistA, therapistB, parent, learner, assignment };
}

async function tokenFor(user: { id: string; email: string }, role: string, tenantId: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub: user.id, role, email: user.email, tenantId } as any);
}

test("reassign: atomic end+create with reason; audit-visible read-back", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const s = await seed(db);
  const token = await tokenFor(s.admin, "school_admin", s.tenant.id);

  const res = await app.inject({
    method: "POST",
    url: `/api/access/caseload/${s.assignment.id}/reassign`,
    headers: { Authorization: `Bearer ${token}` },
    payload: { toTherapistUserId: s.therapistB.id, reason: "Balancing caseloads for Q3" },
  });
  assert.equal(res.statusCode, 201, res.body);
  const body = res.json();
  assert.equal(body.ended, s.assignment.id);
  assert.equal(body.assignment.therapistUserId, s.therapistB.id);
  assert.equal(body.assignment.status, "active");

  const { caseloadAssignments } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const [oldRow] = await db
    .select()
    .from(caseloadAssignments)
    .where(eq(caseloadAssignments.id, s.assignment.id));
  assert.equal(oldRow.status, "ended");
  assert.ok(oldRow.endedAt, "old row carries endedAt");
  const activeRows = await db
    .select()
    .from(caseloadAssignments)
    .where(
      and(
        eq(caseloadAssignments.learnerId, s.learner.id),
        eq(caseloadAssignments.status, "active"),
      ),
    );
  assert.equal(activeRows.length, 1, "exactly one active assignment after rebalance");
  assert.equal(activeRows[0].therapistUserId, s.therapistB.id);
});

test("reassign: reason required; therapist forbidden; cross-tenant invisible", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const s = await seed(db);
  const adminToken = await tokenFor(s.admin, "school_admin", s.tenant.id);

  const noReason = await app.inject({
    method: "POST",
    url: `/api/access/caseload/${s.assignment.id}/reassign`,
    headers: { Authorization: `Bearer ${adminToken}` },
    payload: { toTherapistUserId: s.therapistB.id },
  });
  assert.equal(noReason.statusCode, 400);
  // The route ships a Fastify schema (openapi-coverage ratchet); the
  // validator's refusal serializes through the shared errorResponse
  // envelope — family-svc's convention keeps only the `error` word.
  assert.equal(noReason.json().error, "Bad Request");

  const therapistToken = await tokenFor(s.therapistA, "therapist", s.tenant.id);
  const forbidden = await app.inject({
    method: "POST",
    url: `/api/access/caseload/${s.assignment.id}/reassign`,
    headers: { Authorization: `Bearer ${therapistToken}` },
    payload: { toTherapistUserId: s.therapistB.id, reason: "self-serve" },
  });
  assert.equal(forbidden.statusCode, 403);

  // Same role, other tenant → 404 (cross-tenant rows are invisible).
  const { tenants } = await import("@aivo/db");
  const [otherTenant] = await db
    .insert(tenants)
    .values({ name: `Rebalance Other ${Date.now()}`, type: "B2B_SCHOOL" })
    .returning();
  const foreignToken = await tokenFor(s.admin, "school_admin", otherTenant.id);
  const invisible = await app.inject({
    method: "POST",
    url: `/api/access/caseload/${s.assignment.id}/reassign`,
    headers: { Authorization: `Bearer ${foreignToken}` },
    payload: { toTherapistUserId: s.therapistB.id, reason: "cross-tenant probe" },
  });
  assert.equal(invisible.statusCode, 404);

  // Nothing changed: the original row is still the one active assignment.
  const { caseloadAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(caseloadAssignments)
    .where(eq(caseloadAssignments.id, s.assignment.id));
  assert.equal(row.status, "active");
});

test("reassign: target must be a REAL active tenant therapist → 422 otherwise", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const s = await seed(db);
  const token = await tokenFor(s.admin, "school_admin", s.tenant.id);

  // A parent (same tenant, wrong role) cannot become a caseload holder.
  const wrongRole = await app.inject({
    method: "POST",
    url: `/api/access/caseload/${s.assignment.id}/reassign`,
    headers: { Authorization: `Bearer ${token}` },
    payload: { toTherapistUserId: s.parent.id, reason: "role confusion" },
  });
  assert.equal(wrongRole.statusCode, 422, wrongRole.body);
  assert.equal(wrongRole.json().error, "target_not_an_active_therapist");

  // A deactivated therapist is refused too.
  const { users, caseloadAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(users)
    .set({ deactivatedAt: new Date() })
    .where(eq(users.id, s.therapistB.id));
  const deactivated = await app.inject({
    method: "POST",
    url: `/api/access/caseload/${s.assignment.id}/reassign`,
    headers: { Authorization: `Bearer ${token}` },
    payload: { toTherapistUserId: s.therapistB.id, reason: "gone therapist" },
  });
  assert.equal(deactivated.statusCode, 422);

  // Nothing changed either way: the original assignment is still active.
  const [row] = await db
    .select()
    .from(caseloadAssignments)
    .where(eq(caseloadAssignments.id, s.assignment.id));
  assert.equal(row.status, "active");
});

test("reassign: target already carries the learner → 409, transaction rolled back", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const s = await seed(db);
  const { caseloadAssignments } = await import("@aivo/db");
  // Target therapist ALREADY has an active row for this learner+org.
  await db.insert(caseloadAssignments).values({
    tenantId: s.tenant.id,
    therapistUserId: s.therapistB.id,
    learnerId: s.learner.id,
    organizationId: s.tenant.id,
    status: "active",
    assignedBy: s.admin.id,
  });
  const token = await tokenFor(s.admin, "school_admin", s.tenant.id);
  const res = await app.inject({
    method: "POST",
    url: `/api/access/caseload/${s.assignment.id}/reassign`,
    headers: { Authorization: `Bearer ${token}` },
    payload: { toTherapistUserId: s.therapistB.id, reason: "duplicate move" },
  });
  assert.equal(res.statusCode, 409, res.body);
  assert.equal(res.json().error, "already_assigned_to_target");

  const { eq } = await import("drizzle-orm");
  const [original] = await db
    .select()
    .from(caseloadAssignments)
    .where(eq(caseloadAssignments.id, s.assignment.id));
  assert.equal(original.status, "active", "rollback left the original assignment active");
});
