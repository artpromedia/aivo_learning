/**
 * ADR 0014 Decision 4 — relationship lifecycle changes are mirrored into the
 * durable adaptive-event outbox so assessment-svc recomputes baseline
 * readiness even when the best-effort NATS bus drops the live event.
 *
 * Pins, against a real database:
 *   • invite-accept (collaboration accept-invite) enqueues ONE
 *     relationship.accepted row with audience "assessment-svc", the internal
 *     relationship-event target path, and the PII-safe payload
 *     {learnerId, relationshipId, role, userId, kind} — no emails/names;
 *   • member removal (learner-team DELETE) enqueues relationship.revoked
 *     with reason parent_removed; suspend enqueues relationship.suspended;
 *   • access-grant revocation enqueues relationship.revoked for the grant;
 *   • duplicate transitions dedupe on the idempotency key (no row growth);
 *   • the drain deliverer fails closed: unroutable audiences dead-letter,
 *     a missing ASSESSMENT_SVC_URL keeps rows retryable (never dropped).
 *
 * DB-gated: skipped without DATABASE_URL. Run: pnpm --filter @aivo/family-svc test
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
  const { registerCollaborationRoutes, resetInviteRateLimitsForTest } = await import(
    "../src/routes/collaboration.js"
  );
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  const { registerAccessGrantRoutes } = await import("../src/routes/access-grants.js");
  await initKeys();
  resetInviteRateLimitsForTest();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerLearnerTeamRoutes(app);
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

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

/** Tenant + verified parent + learner (B2C family). */
async function setupFamily(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: uniq("rel-outbox"), type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Outbox Parent",
      role: "PARENT",
      email: `${uniq("rel-parent")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Outbox LearnerUser",
      role: "LEARNER",
      email: `${uniq("rel-learner")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Outbox Learner",
      gradeLevel: "3",
    } as any)
    .returning();
  return { tenant, parent, learner };
}

async function mkUser(db: any, tenantId: string, role: string) {
  const { users } = await import("@aivo/db");
  const [u] = await db
    .insert(users)
    .values({
      tenantId,
      name: `Outbox ${role}`,
      role,
      email: `${uniq(`rel-${role.toLowerCase()}`)}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  return u;
}

async function outboxRowsFor(db: any, relationshipId: string) {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db
    .select()
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.aggregateId, relationshipId));
}

test("invite-accept enqueues relationship.accepted with the exact contract", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerTeachers } = await import("@aivo/db");
  const { tenant, parent, learner } = await setupFamily(db);
  const teacher = await mkUser(db, tenant.id, "TEACHER");

  const [invite] = await db
    .insert(learnerTeachers)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      teacherEmail: teacher.email,
      invitedBy: parent.id,
      status: "PENDING",
      source: "parent_invited",
      expiresAt: new Date(Date.now() + 3600_000),
    } as any)
    .returning();

  const res = await app.inject({
    method: "POST",
    url: "/api/family/collaboration/accept-invite",
    headers: {
      authorization: `Bearer ${await tokenFor({
        sub: teacher.id,
        tenantId: tenant.id,
        role: "TEACHER",
        email: teacher.email,
      })}`,
    },
    payload: { role: "teacher", learnerId: learner.id },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().count, 1);

  const rows = await outboxRowsFor(db, invite.id);
  assert.equal(rows.length, 1, "exactly one outbox row for the acceptance");
  const row = rows[0];
  assert.equal(row.eventType, "relationship.accepted");
  assert.equal(row.audience, "assessment-svc");
  assert.equal(row.targetPath, "/api/assessments/baseline/internal/relationship-event");
  assert.equal(row.sourceService, "family-svc");
  assert.equal(row.status, "pending");
  assert.equal(row.learnerId, learner.id);
  assert.equal(row.tenantId, tenant.id);
  assert.ok(row.idempotencyKey.startsWith(`rel:${invite.id}:accepted:`));
  const payload = row.payload as Record<string, unknown>;
  assert.equal(payload.learnerId, learner.id);
  assert.equal(payload.relationshipId, invite.id);
  assert.equal(payload.role, "teacher");
  assert.equal(payload.userId, teacher.id);
  assert.equal(payload.kind, "accepted");
  // PII-safe: ids only, never the invitee's email or a display name.
  const serialized = JSON.stringify(payload);
  assert.ok(!serialized.includes(teacher.email), "payload must not carry emails");
  assert.ok(!serialized.includes("Outbox Learner"), "payload must not carry names");
});

test("member removal enqueues relationship.revoked; suspend enqueues relationship.suspended", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerCaregivers } = await import("@aivo/db");
  const { tenant, parent, learner } = await setupFamily(db);
  const caregiver = await mkUser(db, tenant.id, "CAREGIVER");
  const parentToken = await tokenFor({
    sub: parent.id,
    tenantId: tenant.id,
    role: "PARENT",
    email: parent.email,
  });

  // One account per seat. The suspended seat below is still a live seat, and
  // the database allows an account one live seat per learner (migration 0414;
  // staging and production always did), so the member that is removed is a
  // second caregiver, not the suspended one seated twice.
  const mkMember = async (caregiver: { id: string; email: string }) => {
    const [m] = await db
      .insert(learnerCaregivers)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        caregiverEmail: caregiver.email,
        caregiverUserId: caregiver.id,
        invitedBy: parent.id,
        status: "ACCEPTED",
        source: "parent_invited",
        acceptedAt: new Date(),
      } as any)
      .returning();
    return m;
  };

  // Suspend.
  const suspended = await mkMember(caregiver);
  const sres = await app.inject({
    method: "POST",
    url: `/api/learners/${learner.id}/team/members/${suspended.id}/suspend`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(sres.statusCode, 200);
  const srows = await outboxRowsFor(db, suspended.id);
  assert.equal(srows.length, 1);
  assert.equal(srows[0].eventType, "relationship.suspended");
  assert.equal((srows[0].payload as any).kind, "suspended");
  assert.equal((srows[0].payload as any).reason, "parent_suspended");
  assert.equal((srows[0].payload as any).role, "caregiver");

  // Remove (soft delete → REVOKED).
  const secondCaregiver = await mkUser(db, tenant.id, "CAREGIVER");
  const removed = await mkMember(secondCaregiver);
  const rres = await app.inject({
    method: "DELETE",
    url: `/api/learners/${learner.id}/team/members/${removed.id}`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(rres.statusCode, 200);
  const rrows = await outboxRowsFor(db, removed.id);
  assert.equal(rrows.length, 1);
  const row = rrows[0];
  assert.equal(row.eventType, "relationship.revoked");
  assert.equal(row.audience, "assessment-svc");
  assert.equal(row.targetPath, "/api/assessments/baseline/internal/relationship-event");
  assert.ok(row.idempotencyKey.startsWith(`rel:${removed.id}:revoked:`));
  assert.equal((row.payload as any).kind, "revoked");
  assert.equal((row.payload as any).reason, "parent_removed");
  assert.equal((row.payload as any).userId, secondCaregiver.id);
});

test("decline-invite enqueues relationship.declined", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerTherapists } = await import("@aivo/db");
  const { tenant, parent, learner } = await setupFamily(db);
  const therapist = await mkUser(db, tenant.id, "THERAPIST");

  const [invite] = await db
    .insert(learnerTherapists)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      therapistEmail: therapist.email,
      invitedBy: parent.id,
      status: "PENDING",
      source: "parent_invited",
      expiresAt: new Date(Date.now() + 3600_000),
    } as any)
    .returning();

  const res = await app.inject({
    method: "POST",
    url: "/api/family/collaboration/decline-invite",
    headers: {
      authorization: `Bearer ${await tokenFor({
        sub: therapist.id,
        tenantId: tenant.id,
        role: "THERAPIST",
        email: therapist.email,
      })}`,
    },
    payload: { role: "therapist", learnerId: learner.id },
  });
  assert.equal(res.statusCode, 200);

  const rows = await outboxRowsFor(db, invite.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].eventType, "relationship.declined");
  assert.equal((rows[0].payload as any).role, "therapist");
  assert.equal((rows[0].payload as any).kind, "declined");
});

test("access-grant revoke enqueues relationship.revoked for the grant", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerAccessGrants } = await import("@aivo/db");
  const { tenant, parent, learner } = await setupFamily(db);
  const caregiver = await mkUser(db, tenant.id, "CAREGIVER");

  const [grant] = await db
    .insert(learnerAccessGrants)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      grantedBy: parent.id,
      userId: caregiver.id,
      relationship: "caregiver",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
      effectiveAt: new Date(),
    } as any)
    .returning();

  const res = await app.inject({
    method: "POST",
    url: `/api/access/grants/${grant.id}/revoke`,
    headers: {
      authorization: `Bearer ${await tokenFor({
        sub: parent.id,
        tenantId: tenant.id,
        role: "PARENT",
        email: parent.email,
      })}`,
    },
    payload: { reason: "no_longer_needed" },
  });
  assert.equal(res.statusCode, 200);

  const rows = await outboxRowsFor(db, grant.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].eventType, "relationship.revoked");
  assert.equal(rows[0].audience, "assessment-svc");
  assert.equal((rows[0].payload as any).role, "caregiver");
  assert.equal((rows[0].payload as any).kind, "revoked");
  assert.equal((rows[0].payload as any).userId, caregiver.id);
});

test("duplicate transitions dedupe on the idempotency key", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { randomUUID } = await import("node:crypto");
  const { mirrorRelationshipLifecycle } = await import("../src/lib/relationship-outbox.js");
  const relationshipId = randomUUID();
  const learnerId = randomUUID();

  // The bucket is per wall-clock minute: pin the clock so the two calls can
  // never straddle a minute boundary (CI run 36328271917 did, and the
  // "same-minute" duplicate enqueued a second row).
  const at = Date.UTC(2026, 0, 15, 12, 30, 15);
  const args = {
    learnerId,
    relationshipId,
    role: "teacher" as const,
    userId: randomUUID(),
    kind: "suspended" as const,
    reason: "parent_suspended",
    at,
  };
  const first = await mirrorRelationshipLifecycle(db, args);
  const second = await mirrorRelationshipLifecycle(db, args);
  assert.equal(first.enqueued, true);
  assert.equal(second.enqueued, false, "same-minute duplicate must be a no-op");

  const rows = await outboxRowsFor(db, relationshipId);
  assert.equal(rows.length, 1, "duplicate transition must not duplicate rows");

  // A DIFFERENT transition for the same relationship is a new row.
  const third = await mirrorRelationshipLifecycle(db, { ...args, kind: "reactivated" as const });
  assert.equal(third.enqueued, true);
  assert.equal((await outboxRowsFor(db, relationshipId)).length, 2);
});

test("drain deliverer fails closed (unroutable → dead-letter, missing URL → retryable)", { skip: SKIP }, async () => {
  const { deliverFamilyOutboxRow } = await import("../src/lib/relationship-outbox.js");
  const base = {
    id: "row-1",
    tenantId: null,
    learnerId: null,
    eventType: "relationship.revoked",
    payload: { learnerId: "l", relationshipId: "r", role: "teacher", kind: "revoked" },
    targetPath: "/api/assessments/baseline/internal/relationship-event",
    correlationId: null,
    causationId: null,
    idempotencyKey: "rel:r:revoked:1",
    attempts: 0,
  };

  const unroutable = await deliverFamilyOutboxRow({ ...base, audience: "somewhere-else" } as any);
  assert.deepEqual(unroutable, {
    ok: false,
    error: "unroutable_audience:somewhere-else",
    retryable: false,
  });

  const savedUrl = process.env.ASSESSMENT_SVC_URL;
  delete process.env.ASSESSMENT_SVC_URL;
  try {
    const noUrl = await deliverFamilyOutboxRow({ ...base, audience: "assessment-svc" } as any);
    assert.deepEqual(noUrl, { ok: false, error: "assessment_svc_url_unset", retryable: true });
  } finally {
    if (savedUrl !== undefined) process.env.ASSESSMENT_SVC_URL = savedUrl;
  }
});
