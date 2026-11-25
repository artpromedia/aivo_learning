import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { and, eq } from "drizzle-orm";
import {
  adminAuditLog,
  classrooms,
  createDb,
  districtClassSetupPreferences,
  districtRosterDiscrepancies,
  schools,
  staffAssignments,
  tenants,
  users,
} from "@aivo/db";
import { initKeys, signJWT, verifyJWT } from "@aivo/security";
import {
  registerDistrictLaunchEnterpriseRoutes,
  registerDistrictLaunchPlatformRoutes,
} from "../src/routes/district-launch-ops.js";
import { registerStaffSchoolImportRoutes } from "../src/routes/staff-school-import.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => {
  await (db as any)?.$client?.end?.();
});
const dbOpts = { skip: !db };

async function makeApp() {
  await initKeys();
  const app = Fastify({ logger: false });
  app.addHook("preHandler", async (req: any) => {
    const auth = req.headers.authorization as string | undefined;
    if (auth?.startsWith("Bearer ")) {
      try {
        req.user = await verifyJWT(auth.slice(7).trim());
      } catch {
        /* route handles 401 */
      }
    }
  });
  registerDistrictLaunchPlatformRoutes(app, db);
  registerDistrictLaunchEnterpriseRoutes(app, db);
  registerStaffSchoolImportRoutes(app, db);
  await app.ready();
  return app;
}

async function seedFixture() {
  const stamp = crypto.randomUUID().slice(0, 8);
  const [tenant] = await db!
    .insert(tenants)
    .values({ name: `Admin Ops ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [schoolA] = await db!
    .insert(schools)
    .values({ tenantId: tenant.id, name: `Alpha School ${stamp}` } as any)
    .returning();
  const [schoolB] = await db!
    .insert(schools)
    .values({ tenantId: tenant.id, name: `Beta School ${stamp}` } as any)
    .returning();
  const [platformAdmin] = await db!
    .insert(users)
    .values({ tenantId: tenant.id, name: "Platform Ops", email: `ops-${stamp}@aivo.test`, role: "PLATFORM_ADMIN" } as any)
    .returning();
  const [schoolAdmin] = await db!
    .insert(users)
    .values({ tenantId: tenant.id, name: "School Admin", email: `sa-${stamp}@district.test`, role: "SCHOOL_ADMIN" } as any)
    .returning();
  const [teacher] = await db!
    .insert(users)
    .values({ tenantId: tenant.id, name: "Teacher", email: `t-${stamp}@district.test`, role: "TEACHER" } as any)
    .returning();
  await db!.insert(staffAssignments).values({
    tenantId: tenant.id,
    userId: schoolAdmin.id,
    schoolId: schoolA.id,
    role: "SCHOOL_ADMIN",
    assignedBy: platformAdmin.id,
  } as any);
  const [classroom] = await db!
    .insert(classrooms)
    .values({
      tenantId: tenant.id,
      schoolId: schoolA.id,
      teacherId: teacher.id,
      name: `Room 101 ${stamp}`,
    } as any)
    .returning();
  const [pref] = await db!
    .insert(districtClassSetupPreferences)
    .values({
      tenantId: tenant.id,
      schoolId: schoolA.id,
      classroomId: classroom.id,
      termId: "term-current",
      rosterRevision: 1,
      preferenceRevision: 1,
    } as any)
    .returning();
  const [issue] = await db!
    .insert(districtRosterDiscrepancies)
    .values({
      tenantId: tenant.id,
      schoolId: schoolA.id,
      classroomId: classroom.id,
      termId: "term-current",
      category: "missing_enrollment",
      status: "open",
      observedRosterRevision: "1",
      reportedBy: teacher.id,
    } as any)
    .returning();
  return { tenant, schoolA, schoolB, platformAdmin, schoolAdmin, teacher, classroom, pref, issue };
}

test("B01/B04 (OPS3): platform readiness projection returns DB milestones and denies non-platform callers", dbOpts, async () => {
  const app = await makeApp();
  try {
    const { tenant, platformAdmin, schoolAdmin } = await seedFixture();
    const opsJwt = await signJWT({ sub: platformAdmin.id, tenantId: tenant.id, role: "PLATFORM_ADMIN", email: platformAdmin.email } as any, "10m");
    const saJwt = await signJWT({ sub: schoolAdmin.id, tenantId: tenant.id, role: "SCHOOL_ADMIN", email: schoolAdmin.email } as any, "10m");

    const denied = await app.inject({
      method: "GET",
      url: `/api/admin-svc/deployments/${tenant.id}/readiness`,
      headers: { authorization: `Bearer ${saJwt}` },
    });
    assert.equal(denied.statusCode, 403);

    const ok = await app.inject({
      method: "GET",
      url: `/api/admin-svc/deployments/${tenant.id}/readiness`,
      headers: { authorization: `Bearer ${opsJwt}` },
    });
    assert.equal(ok.statusCode, 200);
    const body = ok.json();
    assert.equal(body.districtId, tenant.id);
    assert.ok(String(body.currentRevision).startsWith("rev-"));
    const provision = body.milestones.find((m: any) => m.id === "provision");
    assert.equal(provision?.status, "confirmed");
  } finally {
    await app.close();
  }
});

test("B08 (SA2): structured teacher import enforces campus scope, contentHash, and idempotent commit", dbOpts, async () => {
  const app = await makeApp();
  try {
    const { tenant, schoolA, schoolB, schoolAdmin } = await seedFixture();
    const saJwt = await signJWT({ sub: schoolAdmin.id, tenantId: tenant.id, role: "SCHOOL_ADMIN", email: schoolAdmin.email } as any, "10m");

    // Cross-campus validate denied
    const wrongCampus = await app.inject({
      method: "POST",
      url: "/api/admin-svc/teachers/import/validate",
      headers: { authorization: `Bearer ${saJwt}` },
      payload: {
        scopeId: schoolB.id,
        rows: [{ row: 1, name: "Ms Ada", email: `ada-${crypto.randomUUID().slice(0, 6)}@district.test`, schoolId: schoolB.id }],
      },
    });
    assert.equal(wrongCampus.statusCode, 403);

    // Valid campus preview
    const valRes = await app.inject({
      method: "POST",
      url: "/api/admin-svc/teachers/import/validate",
      headers: { authorization: `Bearer ${saJwt}` },
      payload: {
        scopeId: schoolA.id,
        rows: [
          { row: 1, name: "Ms Ada", email: `ada-${crypto.randomUUID().slice(0, 6)}@district.test`, schoolId: schoolA.id },
          { row: 2, name: "Bad Row", email: "invalid", schoolId: schoolA.id },
        ],
      },
    });
    assert.equal(valRes.statusCode, 200);
    const preview = valRes.json();
    assert.ok(preview.previewId);
    const validLines = preview.rows.filter((r: any) => r.status === "valid").map((r: any) => r.line);
    assert.equal(validLines.length, 1);

    // Tampered hash rejected
    const badHash = await app.inject({
      method: "POST",
      url: "/api/admin-svc/teachers/import/run",
      headers: { authorization: `Bearer ${saJwt}`, "idempotency-key": crypto.randomUUID() },
      payload: {
        previewId: preview.previewId,
        contentHash: "f".repeat(64),
        expectedRevision: preview.revision,
        selectedRows: validLines,
      },
    });
    assert.equal(badHash.statusCode, 409);

    // Valid commit
    const runKey = crypto.randomUUID();
    const runRes = await app.inject({
      method: "POST",
      url: "/api/admin-svc/teachers/import/run",
      headers: { authorization: `Bearer ${saJwt}`, "idempotency-key": runKey },
      payload: {
        previewId: preview.previewId,
        contentHash: preview.contentHash,
        expectedRevision: preview.revision,
        selectedRows: validLines,
      },
    });
    assert.equal(runRes.statusCode, 200);
    assert.equal(runRes.json().invited, 1);
  } finally {
    await app.close();
  }
});

test("B10/B12 (SA3): school roster discrepancy queue enforces campus scope, optimistic lock, and bumps rosterRevision", dbOpts, async () => {
  const app = await makeApp();
  try {
    const { tenant, schoolA, schoolB, schoolAdmin, classroom, issue } = await seedFixture();
    const saJwt = await signJWT({ sub: schoolAdmin.id, tenantId: tenant.id, role: "SCHOOL_ADMIN", email: schoolAdmin.email } as any, "10m");

    // Cross-campus denied
    const denied = await app.inject({
      method: "GET",
      url: `/admin/schools/${schoolB.id}/roster-discrepancies`,
      headers: { authorization: `Bearer ${saJwt}` },
    });
    assert.equal(denied.statusCode, 403);

    const listRes = await app.inject({
      method: "GET",
      url: `/admin/schools/${schoolA.id}/roster-discrepancies`,
      headers: { authorization: `Bearer ${saJwt}` },
    });
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.json().items.length, 1);
    assert.equal(listRes.json().items[0].id, issue.id);

    // Resolve discrepancy
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/admin/schools/${schoolA.id}/roster-discrepancies/${issue.id}`,
      headers: { authorization: `Bearer ${saJwt}`, "idempotency-key": crypto.randomUUID() },
      payload: {
        state: "resolved",
        expectedRevision: "1",
        readbackRef: "sis-sync-2026-11",
        reasonCode: "roster_reconciled",
      },
    });
    assert.equal(patchRes.statusCode, 200);
    assert.equal(patchRes.json().status, "resolved");

    // Verify class setup rosterRevision bumped
    const [updatedPref] = await db!
      .select()
      .from(districtClassSetupPreferences)
      .where(eq(districtClassSetupPreferences.classroomId, classroom.id));
    assert.equal(updatedPref.rosterRevision, 2);

    // Stale revision rejected
    const stale = await app.inject({
      method: "PATCH",
      url: `/admin/schools/${schoolA.id}/roster-discrepancies/${issue.id}`,
      headers: { authorization: `Bearer ${saJwt}`, "idempotency-key": crypto.randomUUID() },
      payload: {
        state: "resolved",
        expectedRevision: "1",
        readbackRef: "sis-sync-2026-11",
        reasonCode: "roster_reconciled",
      },
    });
    assert.equal(stale.statusCode, 409);

    const audits = await db!
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.tenantId, tenant.id), eq(adminAuditLog.action, "school.roster_discrepancy.resolved")));
    assert.equal(audits.length, 1);
  } finally {
    await app.close();
  }
});
