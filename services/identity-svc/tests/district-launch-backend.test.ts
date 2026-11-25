import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { and, eq } from "drizzle-orm";
import {
  adminAuditLog,
  createDb,
  districtAdminInvites,
  districtLaunchPolicies,
  learners,
  schoolAdminAssignments,
  schools,
  staffAssignments,
  tenants,
  users,
} from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { registerDistrictLaunchRoutes } from "../src/routes/district-launch.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => {
  await (db as any)?.$client?.end?.();
});
const dbOpts = { skip: !db };

async function makeApp() {
  await initKeys();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerDistrictLaunchRoutes(app);
  await app.ready();
  return app;
}

async function seedDistrict() {
  const stamp = crypto.randomUUID().slice(0, 8);
  const [tenant] = await db!
    .insert(tenants)
    .values({ name: `District Launch ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [otherTenant] = await db!
    .insert(tenants)
    .values({ name: `Other District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [schoolA] = await db!
    .insert(schools)
    .values({ tenantId: tenant.id, name: `North Campus ${stamp}` } as any)
    .returning();
  const [schoolB] = await db!
    .insert(schools)
    .values({ tenantId: tenant.id, name: `South Campus ${stamp}` } as any)
    .returning();
  const [da1] = await db!
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Primary DA",
      email: `da1-${stamp}@district.test`,
      emailVerified: true,
      role: "DISTRICT_ADMIN",
    } as any)
    .returning();
  const [da2] = await db!
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Second DA",
      email: `da2-${stamp}@district.test`,
      emailVerified: true,
      role: "DISTRICT_ADMIN",
    } as any)
    .returning();
  const [sa] = await db!
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Campus Admin",
      email: `sa-${stamp}@district.test`,
      emailVerified: true,
      role: "SCHOOL_ADMIN",
    } as any)
    .returning();
  await db!.insert(staffAssignments).values({
    tenantId: tenant.id,
    userId: sa.id,
    schoolId: schoolA.id,
    role: "SCHOOL_ADMIN",
    assignedBy: da1.id,
  } as any);
  await db!.insert(schoolAdminAssignments).values({
    tenantId: tenant.id,
    userId: sa.id,
    schoolId: schoolA.id,
    role: "SCHOOL_ADMIN",
    assignedBy: da1.id,
  } as any);
  return { stamp, tenant, otherTenant, schoolA, schoolB, da1, da2, sa };
}

async function jwtFor(u: { id: string; tenantId: string; role: string; email: string }) {
  return signJWT({ sub: u.id, tenantId: u.tenantId, role: u.role, email: u.email } as any, "10m");
}

test("B02/B05/B06: policies read/write with optimistic lock, idempotency, and audit", dbOpts, async () => {
  const app = await makeApp();
  try {
    const { tenant, da1 } = await seedDistrict();
    const token = await jwtFor(da1 as any);

    const getRes = await app.inject({
      method: "GET",
      url: "/api/district/launch/policies",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(getRes.statusCode, 200);
    const initial = getRes.json().policies;
    assert.equal(initial.revision, "1");
    assert.equal(initial.values.parentRequests, "review");

    // Verify agreements & sign-in so policy update is allowed
    await db!
      .update(districtLaunchPolicies)
      .set({ signInVerified: true, agreementVerified: true })
      .where(eq(districtLaunchPolicies.tenantId, tenant.id));

    const opKey = crypto.randomUUID();
    const payload = {
      expectedRevision: "1",
      operationId: opKey,
      values: {
        signIn: "sso",
        roster: "oneroster",
        personalized: "enabled",
        homework: "socratic",
        parentRequests: "disabled",
      },
    };
    const put1 = await app.inject({
      method: "PUT",
      url: "/api/district/launch/policies",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": opKey },
      payload,
    });
    assert.equal(put1.statusCode, 200);
    assert.equal(put1.json().revision, "2");
    assert.equal(put1.json().policies.values.parentRequests, "disabled");

    // Idempotent replay returns same receipt without bumping revision
    const putReplay = await app.inject({
      method: "PUT",
      url: "/api/district/launch/policies",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": opKey },
      payload,
    });
    assert.equal(putReplay.statusCode, 200);
    assert.equal(putReplay.json().revision, "2");

    // Same idempotency key with different payload -> 409 conflict
    const putConflict = await app.inject({
      method: "PUT",
      url: "/api/district/launch/policies",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": opKey },
      payload: { ...payload, values: { ...payload.values, homework: "disabled" } },
    });
    assert.equal(putConflict.statusCode, 409);

    // Stale expectedRevision -> 409
    const putStale = await app.inject({
      method: "PUT",
      url: "/api/district/launch/policies",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": crypto.randomUUID() },
      payload: { ...payload, expectedRevision: "1", operationId: crypto.randomUUID() },
    });
    assert.equal(putStale.statusCode, 409);

    const audits = await db!
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.tenantId, tenant.id), eq(adminAuditLog.action, "district.launch_policies.updated")));
    assert.equal(audits.length, 1);
  } finally {
    await app.close();
  }
});

test("B03: existing verified non-DA accepts/declines invite preserving existing school assignments", dbOpts, async () => {
  const app = await makeApp();
  try {
    const { tenant, schoolA, da1, sa } = await seedDistrict();
    const rawToken = crypto.randomBytes(24).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await db!.insert(districtAdminInvites).values({
      tenantId: tenant.id,
      name: sa.name,
      email: sa.email,
      role: "DISTRICT_ADMIN",
      tokenHash,
      invitedBy: da1.id,
      expiresAt: new Date(Date.now() + 3600_000),
    } as any);

    // Wrong email cannot claim invite
    const wrongJwt = await jwtFor(da1 as any);
    const wrongRes = await app.inject({
      method: "POST",
      url: "/api/staff/district-invitations/decide",
      headers: { authorization: `Bearer ${wrongJwt}` },
      payload: { token: rawToken, decision: "accept", operationId: crypto.randomUUID() },
    });
    assert.equal(wrongRes.statusCode, 403);

    // Existing SCHOOL_ADMIN accepts DISTRICT_ADMIN invite
    const saJwt = await jwtFor(sa as any);
    const acceptRes = await app.inject({
      method: "POST",
      url: "/api/staff/district-invitations/decide",
      headers: { authorization: `Bearer ${saJwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { token: rawToken, decision: "accept" },
    });
    assert.equal(acceptRes.statusCode, 200);
    assert.equal(acceptRes.json().state, "accepted");

    const [updatedSa] = await db!.select().from(users).where(eq(users.id, sa.id));
    assert.equal(updatedSa.role, "DISTRICT_ADMIN");
    const assignments = await db!
      .select()
      .from(staffAssignments)
      .where(and(eq(staffAssignments.userId, sa.id), eq(staffAssignments.schoolId, schoolA.id)));
    assert.equal(assignments.length, 1, "Existing school assignment must be preserved");

    // Second invite: decline marks declined_at and blocks later accept
    const rawToken2 = crypto.randomBytes(24).toString("base64url");
    await db!.insert(districtAdminInvites).values({
      tenantId: tenant.id,
      name: sa.name,
      email: sa.email,
      role: "DISTRICT_ADMIN",
      tokenHash: crypto.createHash("sha256").update(rawToken2).digest("hex"),
      invitedBy: da1.id,
      expiresAt: new Date(Date.now() + 3600_000),
    } as any);
    const declineRes = await app.inject({
      method: "POST",
      url: "/api/staff/district-invitations/decide",
      headers: { authorization: `Bearer ${saJwt}` },
      payload: { token: rawToken2, decision: "decline" },
    });
    assert.equal(declineRes.statusCode, 200);
    assert.equal(declineRes.json().state, "declined");
    const afterDecline = await app.inject({
      method: "POST",
      url: "/api/staff/district-invitations/decide",
      headers: { authorization: `Bearer ${saJwt}` },
      payload: { token: rawToken2, decision: "accept" },
    });
    assert.equal(afterDecline.statusCode, 409);
  } finally {
    await app.close();
  }
});

test("B04/B18: school setup confirm checks campus scope and optimistic revision", dbOpts, async () => {
  const app = await makeApp();
  try {
    const { schoolA, schoolB, sa } = await seedDistrict();
    const saJwt = await jwtFor(sa as any);

    // Cross-campus access denied (sa is assigned only to schoolA)
    const denied = await app.inject({
      method: "GET",
      url: `/api/school/launch/setup?schoolId=${schoolB.id}`,
      headers: { authorization: `Bearer ${saJwt}` },
    });
    assert.equal(denied.statusCode, 403);

    const getRes = await app.inject({
      method: "GET",
      url: `/api/school/launch/setup?schoolId=${schoolA.id}`,
      headers: { authorization: `Bearer ${saJwt}` },
    });
    assert.equal(getRes.statusCode, 200);
    assert.equal(getRes.json().confirmed, false);
    assert.equal(getRes.json().revision, "1");

    const confirmRes = await app.inject({
      method: "POST",
      url: `/api/school/launch/setup/confirm?schoolId=${schoolA.id}`,
      headers: { authorization: `Bearer ${saJwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { expectedRevision: "1" },
    });
    assert.equal(confirmRes.statusCode, 200);
    assert.equal(confirmRes.json().confirmed, true);
    assert.equal(confirmRes.json().revision, "2");

    const stale = await app.inject({
      method: "POST",
      url: `/api/school/launch/setup/confirm?schoolId=${schoolA.id}`,
      headers: { authorization: `Bearer ${saJwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { expectedRevision: "1" },
    });
    assert.equal(stale.statusCode, 409);
  } finally {
    await app.close();
  }
});

test("B08: school-admin import validate/commit enforces contentHash and single-use preview", dbOpts, async () => {
  const app = await makeApp();
  try {
    const { tenant, schoolA, da1 } = await seedDistrict();
    const token = await jwtFor(da1 as any);

    const valRes = await app.inject({
      method: "POST",
      url: "/api/district/admins/import/validate",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        rows: [
          { row: 1, name: "New Principal", email: `principal-${crypto.randomUUID().slice(0, 6)}@district.test`, schoolId: schoolA.id },
          { row: 2, name: "Bad Email", email: "not-an-email", schoolId: schoolA.id },
        ],
      },
    });
    assert.equal(valRes.statusCode, 200);
    const preview = valRes.json();
    assert.ok(preview.previewId);
    assert.ok(preview.contentHash);
    const validLines = preview.rows.filter((r: any) => r.status === "valid").map((r: any) => r.line);
    const invalidLines = preview.rows.filter((r: any) => r.status === "error").map((r: any) => r.line);
    assert.equal(validLines.length, 1);
    assert.equal(invalidLines.length, 1);

    // Tampered hash fails closed
    const badHash = await app.inject({
      method: "POST",
      url: "/api/district/admins/import/commit",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": crypto.randomUUID() },
      payload: {
        previewId: preview.previewId,
        contentHash: "0".repeat(64),
        expectedRevision: preview.revision,
        selectedRows: validLines,
      },
    });
    assert.equal(badHash.statusCode, 409);

    // Valid commit invites 1 school admin
    const commitKey = crypto.randomUUID();
    const commitRes = await app.inject({
      method: "POST",
      url: "/api/district/admins/import/commit",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": commitKey },
      payload: {
        previewId: preview.previewId,
        contentHash: preview.contentHash,
        expectedRevision: preview.revision,
        selectedRows: validLines,
      },
    });
    assert.equal(commitRes.statusCode, 200);
    assert.equal(commitRes.json().invited, 1);

    // Re-committing same preview with new key -> 409 already committed
    const reCommit = await app.inject({
      method: "POST",
      url: "/api/district/admins/import/commit",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": crypto.randomUUID() },
      payload: {
        previewId: preview.previewId,
        contentHash: preview.contentHash,
        expectedRevision: preview.revision,
        selectedRows: validLines,
      },
    });
    assert.equal(reCommit.statusCode, 409);

    // Readiness reflects school + invite evidence
    const readyRes = await app.inject({
      method: "GET",
      url: "/api/district/launch/readiness",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(readyRes.statusCode, 200);
    assert.equal(readyRes.json().schoolCount, 2);
    assert.equal(readyRes.json().evidence.school.status, "confirmed");
  } finally {
    await app.close();
  }
});

test("B17 & B19: atomic last-admin handoff blocks second proposer and exit preserves family records", dbOpts, async () => {
  const app = await makeApp();
  try {
    const { tenant, da1, da2 } = await seedDistrict();
    const da1Jwt = await jwtFor(da1 as any);
    const da2Jwt = await jwtFor(da2 as any);

    // Seed a family/learner record in this tenant to prove B19 preserves it
    const [parent] = await db!
      .insert(users)
      .values({ tenantId: tenant.id, name: "Family Parent", email: `fam-${crypto.randomUUID().slice(0, 6)}@home.test`, role: "PARENT" } as any)
      .returning();
    const [learnerUser] = await db!
      .insert(users)
      .values({ tenantId: tenant.id, name: "Family Child", role: "LEARNER" } as any)
      .returning();
    const [learnerRow] = await db!
      .insert(learners)
      .values({ tenantId: tenant.id, parentId: parent.id, userId: learnerUser.id, name: "Family Child" } as any)
      .returning();

    // DA1 proposes DA2 as successor
    const prop1 = await app.inject({
      method: "POST",
      url: "/api/district/launch/handoffs",
      headers: { authorization: `Bearer ${da1Jwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { successorEmail: da2.email, expectedRevision: "1" },
    });
    assert.equal(prop1.statusCode, 200);
    const handoffId = prop1.json().id;

    // B17: Second inviter cannot displace active handoff
    const prop2 = await app.inject({
      method: "POST",
      url: "/api/district/launch/handoffs",
      headers: { authorization: `Bearer ${da2Jwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { successorEmail: "someone-else@district.test", expectedRevision: "1" },
    });
    assert.equal(prop2.statusCode, 409);

    // Proposer cannot accept on successor's behalf
    const wrongAccept = await app.inject({
      method: "POST",
      url: `/api/district/launch/handoffs/${handoffId}/decide`,
      headers: { authorization: `Bearer ${da1Jwt}` },
      payload: { decision: "accept", expectedRevision: "1" },
    });
    assert.equal(wrongAccept.statusCode, 403);

    // Named successor accepts atomically
    const accept = await app.inject({
      method: "POST",
      url: `/api/district/launch/handoffs/${handoffId}/decide`,
      headers: { authorization: `Bearer ${da2Jwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { decision: "accept", expectedRevision: "1" },
    });
    assert.equal(accept.statusCode, 200);
    assert.equal(accept.json().state, "accepted");

    // B19: Open exit case -> recordNonrenewal -> requestArchive
    const openExit = await app.inject({
      method: "POST",
      url: "/api/district/launch/exit-cases",
      headers: { authorization: `Bearer ${da1Jwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { reason: "District switching contract term" },
    });
    assert.equal(openExit.statusCode, 200);
    const exitId = openExit.json().id;

    const nonrenew = await app.inject({
      method: "POST",
      url: `/api/district/launch/exit-cases/${exitId}/decide`,
      headers: { authorization: `Bearer ${da1Jwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { decision: "recordNonrenewal", expectedRevision: "1" },
    });
    assert.equal(nonrenew.statusCode, 200);
    assert.equal(nonrenew.json().state, "nonrenewal_recorded");

    const archive = await app.inject({
      method: "POST",
      url: `/api/district/launch/exit-cases/${exitId}/decide`,
      headers: { authorization: `Bearer ${da1Jwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { decision: "requestArchive", expectedRevision: "2" },
    });
    assert.equal(archive.statusCode, 200);
    assert.equal(archive.json().state, "archive_requested");

    // Family learner record remains completely untouched
    const [preserved] = await db!.select().from(learners).where(eq(learners.id, learnerRow.id));
    assert.ok(preserved);
    assert.equal(preserved.parentId, parent.id);
  } finally {
    await app.close();
  }
});
