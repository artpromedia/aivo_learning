/**
 * DB-backed integration tests for the district curriculum LIBRARY console
 * (ADR 0013 — routes/district-curriculum-library.ts). They pin the domain
 * rules the routes exist to enforce:
 *
 *   * tenant isolation — tenant B's admin can neither read nor publish nor
 *     end tenant A's versions/assignments (404, never a leak);
 *   * two-step publish — the approving admin cannot also publish without an
 *     explicit second-approval acknowledgement; a different admin can;
 *   * standards gate — invalid codes block publish (422), pending codes
 *     require acceptUnverifiedStandards;
 *   * supersede on publish — prior live assignment for the same scope/subject
 *     is end-dated and the fully-replaced version becomes SUPERSEDED;
 *   * end/rollback — ending an assignment records endedBy/endedReason, dual
 *     audit rows, and returns the supersedes-chain previous version id
 *     WITHOUT auto-resurrecting it.
 *
 * Skipped when DATABASE_URL is unset (CI integration only); the DB-free
 * registration/auth invariants run everywhere.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP_DB = !process.env.DATABASE_URL;
const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

const today = () => new Date().toISOString().slice(0, 10);

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const {
    createDb,
    tenants,
    users,
    schools,
    learners,
    curriculumSources,
    curriculumDocuments,
    curriculumVersions,
    curriculumVersionUnits,
    curriculumUnitObjectives,
    curriculumObjectiveStandards,
    curriculumAssignments,
    adminAuditLog,
    districtActivityLog,
  } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictCurriculumLibraryRoutes } = await import(
    "../src/routes/district-curriculum-library.js"
  );

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictCurriculumLibraryRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenantA] = await db
    .insert(tenants)
    .values({ name: `CL Tenant A ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [tenantB] = await db
    .insert(tenants)
    .values({ name: `CL Tenant B ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();

  const mkAdmin = async (tenantId: string, suffix: string) => {
    const [u] = await db
      .insert(users)
      .values({
        email: `cl-admin-${suffix}-${stamp}@aivo.test`,
        name: `CL Admin ${suffix}`,
        role: "DISTRICT_ADMIN",
        tenantId,
        passwordHash: HASH,
      } as any)
      .returning();
    const token = await signJWT({
      sub: u.id,
      role: "DISTRICT_ADMIN",
      email: u.email,
      tenantId,
    } as any);
    return { user: u, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" } };
  };

  const adminA1 = await mkAdmin(tenantA.id, "a1");
  const adminA2 = await mkAdmin(tenantA.id, "a2");
  const adminB = await mkAdmin(tenantB.id, "b1");

  // A school + a learner (with district id) in tenant A so publish scopes
  // validate against real rows.
  const [school] = await db
    .insert(schools)
    .values({ tenantId: tenantA.id, name: `CL School ${stamp}` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      email: `cl-learner-${stamp}@aivo.test`,
      name: "CL Learner",
      role: "LEARNER",
      tenantId: tenantA.id,
      passwordHash: HASH,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenantA.id,
      userId: learnerUser.id,
      parentId: adminA1.user.id,
      name: "CL Learner",
      gradeLevel: "4",
      districtId: `nces-${stamp}`,
      schoolId: school.id,
    } as any)
    .returning();

  /** Insert a reviewable version (+1 unit +1 objective + standards). */
  const mkVersion = async (opts: {
    tenantId: string;
    createdBy: string;
    title: string;
    status?: string;
    standards?: Array<{ code: string; validationStatus: string }>;
  }) => {
    const [source] = await db
      .insert(curriculumSources)
      .values({
        tenantId: opts.tenantId,
        authorityType: "district",
        authorityName: `CL Source ${opts.title}`,
        sourceType: "official_publication",
        createdBy: opts.createdBy,
      } as any)
      .returning();
    const [version] = await db
      .insert(curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId: opts.tenantId,
        title: opts.title,
        subject: "math",
        gradeLevel: "4",
        status: opts.status ?? "NEEDS_REVIEW",
        createdBy: opts.createdBy,
      } as any)
      .returning();
    const [unit] = await db
      .insert(curriculumVersionUnits)
      .values({ versionId: version.id, orderIndex: 0, title: "Unit 1" } as any)
      .returning();
    const [objective] = await db
      .insert(curriculumUnitObjectives)
      .values({ unitId: unit.id, orderIndex: 0, objectiveText: "Understand fractions" } as any)
      .returning();
    for (const s of opts.standards ?? [{ code: "4.NF.A.1", validationStatus: "valid" }]) {
      await db.insert(curriculumObjectiveStandards).values({
        objectiveId: objective.id,
        standardCode: s.code,
        validationStatus: s.validationStatus,
      } as any);
    }
    return { source, version, unit, objective };
  };

  return {
    app,
    db,
    tenantA,
    tenantB,
    adminA1,
    adminA2,
    adminB,
    school,
    learner,
    mkVersion,
    tables: {
      curriculumVersions,
      curriculumAssignments,
      curriculumDocuments,
      adminAuditLog,
      districtActivityLog,
    },
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

// ---------------------------------------------------------------------------
// DB-free: registration + auth coverage for every new route.
// ---------------------------------------------------------------------------

test("library routes are registered and the district ones reject unauthenticated requests", async () => {
  const Fastify = (await import("fastify")).default;
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictCurriculumLibraryRoutes } = await import(
    "../src/routes/district-curriculum-library.js"
  );
  const app = Fastify();
  (app as any).db = {};
  registerDistrictTenantScope(app);
  await registerDistrictCurriculumLibraryRoutes(app);
  await app.ready();
  try {
    const ZERO = "00000000-0000-0000-0000-000000000000";
    const routes: Array<[string, string]> = [
      ["GET", "/api/district/curriculum/library"],
      ["GET", `/api/district/curriculum/library/versions/${ZERO}`],
      ["POST", `/api/district/curriculum/library/versions/${ZERO}/review`],
      ["POST", `/api/district/curriculum/library/versions/${ZERO}/publish`],
      ["POST", `/api/district/curriculum/library/assignments/${ZERO}/end`],
      ["GET", "/api/district/curriculum/library/coverage"],
      ["GET", "/api/district/curriculum/library/documents"],
      ["GET", `/api/district/curriculum/library/documents/${ZERO}/download`],
    ];
    for (const [method, url] of routes) {
      const res = await app.inject({
        method: method as any,
        url,
        headers: { "content-type": "application/json" },
        payload: method === "POST" ? "{}" : undefined,
      });
      assert.ok(
        res.statusCode === 401 || res.statusCode === 403,
        `${method} ${url} must be rejected without auth (got ${res.statusCode})`,
      );
    }
    // The platform ops feed is mounted and separately gated (401 unauth).
    const ops = await app.inject({ method: "GET", url: "/api/platform/curriculum-ops" });
    assert.equal(ops.statusCode, 401);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Tenant isolation.
// ---------------------------------------------------------------------------

test(
  "tenant isolation: tenant B admin cannot read, publish, review, or end tenant A resources",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, adminA1, adminB, mkVersion, tenantA, learner } = ctx;
    try {
      const { version } = await mkVersion({
        tenantId: tenantA.id,
        createdBy: adminA1.user.id,
        title: "Isolation math",
        status: "APPROVED",
      });

      // Foreign read → 404, never the row.
      const read = await app.inject({
        method: "GET",
        url: `/api/district/curriculum/library/versions/${version.id}`,
        headers: adminB.headers,
      });
      assert.equal(read.statusCode, 404, read.body);

      // Foreign review + publish → 404.
      const review = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/review`,
        headers: adminB.headers,
        payload: JSON.stringify({ action: "approve" }),
      });
      assert.equal(review.statusCode, 404);
      const publish = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/publish`,
        headers: adminB.headers,
        payload: JSON.stringify({
          scopeType: "DISTRICT",
          scopeId: learner.districtId,
          effectiveFrom: today(),
        }),
      });
      assert.equal(publish.statusCode, 404);

      // Own-tenant read works (sanity that 404 above is isolation, not a bug).
      const ownRead = await app.inject({
        method: "GET",
        url: `/api/district/curriculum/library/versions/${version.id}`,
        headers: adminA1.headers,
      });
      assert.equal(ownRead.statusCode, 200, ownRead.body);

      // Create an assignment in tenant A, then a foreign end → 404.
      const okPublish = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/publish`,
        headers: adminA1.headers,
        payload: JSON.stringify({
          scopeType: "DISTRICT",
          scopeId: learner.districtId,
          effectiveFrom: today(),
          secondApproval: true,
        }),
      });
      assert.equal(okPublish.statusCode, 200, okPublish.body);
      const assignmentId = JSON.parse(okPublish.body).assignmentId;
      const foreignEnd = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/assignments/${assignmentId}/end`,
        headers: adminB.headers,
        payload: JSON.stringify({ reason: "not yours" }),
      });
      assert.equal(foreignEnd.statusCode, 404);

      // Tenant B's library summary does not count tenant A's versions.
      const summary = await app.inject({
        method: "GET",
        url: "/api/district/curriculum/library",
        headers: adminB.headers,
      });
      assert.equal(summary.statusCode, 200);
      const body = JSON.parse(summary.body);
      assert.equal(body.summary.versions.total, 0, "tenant B must see zero of tenant A's versions");
      assert.equal(body.versions.items.length, 0);
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Approve → publish two-step.
// ---------------------------------------------------------------------------

test(
  "two-step: approver cannot publish without secondApproval ack; a different admin can",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, adminA1, adminA2, mkVersion, tenantA, school, tables } = ctx;
    const { eq } = await import("drizzle-orm");
    try {
      const { version } = await mkVersion({
        tenantId: tenantA.id,
        createdBy: adminA1.user.id,
        title: "Two-step math",
      });

      // Publish before approval → 409 not_approved.
      const early = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/publish`,
        headers: adminA1.headers,
        payload: JSON.stringify({ scopeType: "SCHOOL", scopeId: school.id, effectiveFrom: today() }),
      });
      assert.equal(early.statusCode, 409);
      assert.equal(JSON.parse(early.body).code, "not_approved");

      // Approve (adminA1). Idempotent second approve is a no-op success.
      const approve = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/review`,
        headers: adminA1.headers,
        payload: JSON.stringify({ action: "approve" }),
      });
      assert.equal(approve.statusCode, 200, approve.body);
      const approveAgain = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/review`,
        headers: adminA1.headers,
        payload: JSON.stringify({ action: "approve" }),
      });
      assert.equal(approveAgain.statusCode, 200);
      assert.equal(JSON.parse(approveAgain.body).alreadyInState, true);

      // Same actor publish without ack → 409 second_approval_required.
      const samePublish = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/publish`,
        headers: adminA1.headers,
        payload: JSON.stringify({ scopeType: "SCHOOL", scopeId: school.id, effectiveFrom: today() }),
      });
      assert.equal(samePublish.statusCode, 409, samePublish.body);
      assert.equal(JSON.parse(samePublish.body).code, "second_approval_required");

      // A DIFFERENT admin publishes without any ack.
      const otherPublish = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/publish`,
        headers: adminA2.headers,
        payload: JSON.stringify({ scopeType: "SCHOOL", scopeId: school.id, effectiveFrom: today() }),
      });
      assert.equal(otherPublish.statusCode, 200, otherPublish.body);
      const pub = JSON.parse(otherPublish.body);
      assert.equal(pub.published, true);
      assert.equal(pub.assignmentStatus, "active");

      const [row] = await db
        .select()
        .from(tables.curriculumVersions)
        .where(eq(tables.curriculumVersions.id, version.id));
      assert.equal(row.status, "PUBLISHED");
      assert.equal(row.approvedBy, adminA1.user.id);
      assert.equal(row.publishedBy, adminA2.user.id);

      // Idempotent re-publish of the identical assignment.
      const republish = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/publish`,
        headers: adminA2.headers,
        payload: JSON.stringify({ scopeType: "SCHOOL", scopeId: school.id, effectiveFrom: today() }),
      });
      assert.equal(republish.statusCode, 200);
      assert.equal(JSON.parse(republish.body).alreadyAssigned, true);
      assert.equal(JSON.parse(republish.body).assignmentId, pub.assignmentId);

      // Same-actor path WITH the explicit ack (separate version).
      const v2 = await ctx.mkVersion({
        tenantId: tenantA.id,
        createdBy: adminA1.user.id,
        title: "Two-step ack math",
        standards: [{ code: "4.NF.A.2", validationStatus: "valid" }],
      });
      await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${v2.version.id}/review`,
        headers: adminA1.headers,
        payload: JSON.stringify({ action: "approve" }),
      });
      const ackPublish = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${v2.version.id}/publish`,
        headers: adminA1.headers,
        payload: JSON.stringify({
          scopeType: "SCHOOL",
          scopeId: school.id,
          effectiveFrom: today(),
          secondApproval: true,
        }),
      });
      assert.equal(ackPublish.statusCode, 200, ackPublish.body);
      // The single-actor publish is recorded in the compliance audit trail.
      const auditRows = await db
        .select()
        .from(tables.adminAuditLog)
        .where(eq(tables.adminAuditLog.resourceId, v2.version.id));
      const published = auditRows.find(
        (r: any) => r.action === "district.curriculum_version_published",
      );
      assert.ok(published, "publish audit row missing");
      assert.equal((published.details as any).sameActorApproveAndPublish, true);
      assert.equal((published.details as any).secondApprovalAcknowledged, true);
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Standards gate.
// ---------------------------------------------------------------------------

test(
  "publish is blocked by invalid standards and by unacknowledged pending standards",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, adminA1, adminA2, mkVersion, tenantA, school } = ctx;
    try {
      const bad = await mkVersion({
        tenantId: tenantA.id,
        createdBy: adminA1.user.id,
        title: "Invalid standards math",
        status: "APPROVED",
        standards: [
          { code: "4.NF.A.1", validationStatus: "valid" },
          { code: "BOGUS-99", validationStatus: "invalid" },
        ],
      });
      const invalidPub = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${bad.version.id}/publish`,
        headers: adminA2.headers,
        payload: JSON.stringify({ scopeType: "SCHOOL", scopeId: school.id, effectiveFrom: today() }),
      });
      assert.equal(invalidPub.statusCode, 422, invalidPub.body);
      const invalidBody = JSON.parse(invalidPub.body);
      assert.equal(invalidBody.code, "invalid_standards");
      assert.deepEqual(invalidBody.invalidCodes, ["BOGUS-99"]);

      const pending = await mkVersion({
        tenantId: tenantA.id,
        createdBy: adminA1.user.id,
        title: "Pending standards math",
        status: "APPROVED",
        standards: [{ code: "4.NF.B.3", validationStatus: "pending" }],
      });
      const pendingPub = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${pending.version.id}/publish`,
        headers: adminA2.headers,
        payload: JSON.stringify({ scopeType: "SCHOOL", scopeId: school.id, effectiveFrom: today() }),
      });
      assert.equal(pendingPub.statusCode, 422, pendingPub.body);
      assert.equal(JSON.parse(pendingPub.body).code, "unverified_standards");

      // Explicit acknowledgement unblocks the pending case only.
      const acked = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${pending.version.id}/publish`,
        headers: adminA2.headers,
        payload: JSON.stringify({
          scopeType: "SCHOOL",
          scopeId: school.id,
          effectiveFrom: today(),
          acceptUnverifiedStandards: true,
        }),
      });
      assert.equal(acked.statusCode, 200, acked.body);
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Supersede + end/rollback + audit.
// ---------------------------------------------------------------------------

test(
  "publish supersedes the prior scope assignment; end returns the previous version id and dual-audits",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, adminA1, adminA2, mkVersion, tenantA, school, tables } = ctx;
    const { and, eq } = await import("drizzle-orm");
    try {
      // v1 published to the school...
      const v1 = await mkVersion({
        tenantId: tenantA.id,
        createdBy: adminA1.user.id,
        title: "Rollback math v1",
        status: "APPROVED",
      });
      const pub1 = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${v1.version.id}/publish`,
        headers: adminA2.headers,
        payload: JSON.stringify({ scopeType: "SCHOOL", scopeId: school.id, effectiveFrom: today() }),
      });
      assert.equal(pub1.statusCode, 200, pub1.body);
      const assignment1 = JSON.parse(pub1.body).assignmentId;

      // ...then v2 replaces it for the same (scope, subject).
      const v2 = await mkVersion({
        tenantId: tenantA.id,
        createdBy: adminA1.user.id,
        title: "Rollback math v2",
        status: "APPROVED",
      });
      const pub2 = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${v2.version.id}/publish`,
        headers: adminA2.headers,
        payload: JSON.stringify({ scopeType: "SCHOOL", scopeId: school.id, effectiveFrom: today() }),
      });
      assert.equal(pub2.statusCode, 200, pub2.body);
      const pub2Body = JSON.parse(pub2.body);
      assert.deepEqual(pub2Body.supersededVersionIds, [v1.version.id]);
      const assignment2 = pub2Body.assignmentId;

      // v1's assignment is ended, v1 is SUPERSEDED, v2 carries the lineage.
      const [a1] = await db
        .select()
        .from(tables.curriculumAssignments)
        .where(eq(tables.curriculumAssignments.id, assignment1));
      assert.equal(a1.status, "ended");
      assert.equal(a1.endedReason, "superseded_by_new_version");
      const [v1Row] = await db
        .select()
        .from(tables.curriculumVersions)
        .where(eq(tables.curriculumVersions.id, v1.version.id));
      assert.equal(v1Row.status, "SUPERSEDED");
      const [v2Row] = await db
        .select()
        .from(tables.curriculumVersions)
        .where(eq(tables.curriculumVersions.id, v2.version.id));
      assert.equal(v2Row.supersedesVersionId, v1.version.id);

      // End requires a reason.
      const noReason = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/assignments/${assignment2}/end`,
        headers: adminA2.headers,
        payload: "{}",
      });
      assert.equal(noReason.statusCode, 400);

      // End v2's assignment: rollback offer names v1, nothing auto-resurrects.
      const end = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/assignments/${assignment2}/end`,
        headers: adminA2.headers,
        payload: JSON.stringify({ reason: "New version regressed pacing" }),
      });
      assert.equal(end.statusCode, 200, end.body);
      const endBody = JSON.parse(end.body);
      assert.equal(endBody.ended, true);
      assert.equal(endBody.previousVersionId, v1.version.id);
      assert.equal(endBody.previousVersionHasLiveAssignment, false);

      const [a2] = await db
        .select()
        .from(tables.curriculumAssignments)
        .where(eq(tables.curriculumAssignments.id, assignment2));
      assert.equal(a2.status, "ended");
      assert.equal(a2.endedBy, adminA2.user.id);
      assert.equal(a2.endedReason, "New version regressed pacing");
      // v1 stays SUPERSEDED — re-publish is the caller's explicit act.
      const [v1After] = await db
        .select()
        .from(tables.curriculumVersions)
        .where(eq(tables.curriculumVersions.id, v1.version.id));
      assert.equal(v1After.status, "SUPERSEDED");

      // Dual audit: hash-chained compliance log + district activity feed.
      const compliance = await db
        .select()
        .from(tables.adminAuditLog)
        .where(
          and(
            eq(tables.adminAuditLog.resourceId, assignment2),
            eq(tables.adminAuditLog.action, "district.curriculum_assignment_ended"),
          ),
        );
      assert.equal(compliance.length, 1, "admin_audit_log end row missing");
      assert.equal((compliance[0].details as any).previousVersionId, v1.version.id);
      const activity = await db
        .select()
        .from(tables.districtActivityLog)
        .where(
          and(
            eq(tables.districtActivityLog.resourceId, assignment2),
            eq(tables.districtActivityLog.action, "district.curriculum_assignment_ended"),
          ),
        );
      assert.equal(activity.length, 1, "district_activity_log end row missing");

      // Ending again is idempotent.
      const endAgain = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/assignments/${assignment2}/end`,
        headers: adminA2.headers,
        payload: JSON.stringify({ reason: "again" }),
      });
      assert.equal(endAgain.statusCode, 200);
      assert.equal(JSON.parse(endAgain.body).alreadyEnded, true);
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Reject flow + coverage sanity.
// ---------------------------------------------------------------------------

test(
  "reject requires a reason and records it; coverage reports per-school assigned/override/unmapped",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, adminA1, adminA2, mkVersion, tenantA, school, learner, tables } = ctx;
    const { eq } = await import("drizzle-orm");
    try {
      const { version } = await mkVersion({
        tenantId: tenantA.id,
        createdBy: adminA1.user.id,
        title: "Rejected science",
      });
      const noReason = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/review`,
        headers: adminA1.headers,
        payload: JSON.stringify({ action: "reject" }),
      });
      assert.equal(noReason.statusCode, 400);
      const reject = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${version.id}/review`,
        headers: adminA1.headers,
        payload: JSON.stringify({ action: "reject", reason: "Wrong grade band" }),
      });
      assert.equal(reject.statusCode, 200, reject.body);
      const [row] = await db
        .select()
        .from(tables.curriculumVersions)
        .where(eq(tables.curriculumVersions.id, version.id));
      assert.equal(row.status, "REJECTED");
      assert.equal(row.rejectedReason, "Wrong grade band");

      // Coverage before any live assignment: learner is unmapped.
      let cov = JSON.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/district/curriculum/library/coverage",
            headers: adminA1.headers,
          })
        ).body,
      );
      const schoolRowBefore = cov.schools.find((s: any) => s.schoolId === school.id);
      assert.ok(schoolRowBefore, "school bucket missing from coverage");
      assert.equal(schoolRowBefore.learners, 1);
      assert.equal(schoolRowBefore.covered, 0);
      assert.equal(schoolRowBefore.unmapped, 1);

      // Publish to the DISTRICT scope (validated against the learner's real
      // district id) — the learner becomes covered.
      const v2 = await mkVersion({
        tenantId: tenantA.id,
        createdBy: adminA1.user.id,
        title: "Coverage math",
        status: "APPROVED",
      });
      const badScope = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${v2.version.id}/publish`,
        headers: adminA2.headers,
        payload: JSON.stringify({
          scopeType: "DISTRICT",
          scopeId: "not-a-district-of-this-tenant",
          effectiveFrom: today(),
        }),
      });
      assert.equal(badScope.statusCode, 400, badScope.body);
      assert.equal(JSON.parse(badScope.body).code, "unknown_district_scope");

      const pub = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/versions/${v2.version.id}/publish`,
        headers: adminA2.headers,
        payload: JSON.stringify({
          scopeType: "DISTRICT",
          scopeId: learner.districtId,
          effectiveFrom: today(),
        }),
      });
      assert.equal(pub.statusCode, 200, pub.body);

      cov = JSON.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/district/curriculum/library/coverage",
            headers: adminA1.headers,
          })
        ).body,
      );
      const schoolRowAfter = cov.schools.find((s: any) => s.schoolId === school.id);
      assert.equal(schoolRowAfter.covered, 1);
      assert.equal(schoolRowAfter.unmapped, 0);
      assert.equal(schoolRowAfter.overridden, 0);
      assert.deepEqual(cov.districtSubjects, ["math"]);
    } finally {
      await teardown(app, db);
    }
  },
);
