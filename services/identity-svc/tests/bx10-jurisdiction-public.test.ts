/**
 * BX10 item 6 — a district admin's published curriculum can be marked
 * `jurisdiction_public` (contract §F), so consumer learners whose ZIP resolves
 * to that district (NCES LEAID) follow its unit order too.
 *
 * Pinned here (routes/district-curriculum-library.ts):
 *   * default OFF — the library GETs expose `jurisdictionPublic: false` until
 *     a district admin turns it on;
 *   * the toggle merges ONLY `provenance.jurisdictionPublic.<assignmentId>`
 *     (other assignments' entries and the rest of the provenance survive);
 *   * idempotent (a repeat writes nothing and audits nothing), audited on
 *     every change in BOTH the district feed and the hash-chained admin log;
 *   * only a DISTRICT_ADMIN of that tenant, only a live DISTRICT assignment
 *     whose scope is a 7-digit LEAID — everything else is refused;
 *   * the tenant must BE that district: a B2B_DISTRICT tenant whose
 *     `settings.ncesLeaid` is the assignment's LEAID (a tenant that merely
 *     has learners carrying the LEAID cannot steer the ZIP's public order),
 *     and no other tenant may already be public for the same LEAID;
 *   * a superseding publish creates a new assignment that starts OFF.
 *
 * DB tests skip when DATABASE_URL is unset; the DB-free auth invariant runs
 * everywhere.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP_DB = !process.env.DATABASE_URL;
const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const LEAID = "4823640"; // Houston ISD (NCES)
const today = () => new Date().toISOString().slice(0, 10);
const route = (assignmentId: string) =>
  `/api/district/curriculum/library/assignments/${assignmentId}/jurisdiction-public`;

test("the jurisdiction-public toggle is mounted and rejects unauthenticated requests", async () => {
  const Fastify = (await import("fastify")).default;
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictCurriculumLibraryRoutes, jurisdictionPublicOf } = await import(
    "../src/routes/district-curriculum-library.js"
  );
  const app = Fastify();
  (app as any).db = {};
  registerDistrictTenantScope(app);
  await registerDistrictCurriculumLibraryRoutes(app);
  await app.ready();
  try {
    const res = await app.inject({
      method: "POST",
      url: route("00000000-0000-0000-0000-000000000000"),
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({ enabled: true }),
    });
    assert.ok(res.statusCode === 401 || res.statusCode === 403, `got ${res.statusCode}`);
  } finally {
    await app.close();
  }
  // Absent / malformed = OFF; only an explicit enabled:true is ON.
  const id = "11111111-1111-1111-1111-111111111111";
  assert.equal(jurisdictionPublicOf(null, id), false);
  assert.equal(jurisdictionPublicOf({}, id), false);
  assert.equal(jurisdictionPublicOf({ jurisdictionPublic: { [id]: { enabled: "true" } } }, id), false);
  assert.equal(jurisdictionPublicOf({ jurisdictionPublic: { [id]: { enabled: false } } }, id), false);
  assert.equal(jurisdictionPublicOf({ jurisdictionPublic: { [id]: { enabled: true } } }, id), true);
});

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const db_ = await import("@aivo/db");
  const {
    createDb,
    tenants,
    users,
    schools,
    learners,
    curriculumSources,
    curriculumVersions,
    curriculumVersionUnits,
    curriculumUnitObjectives,
    curriculumObjectiveStandards,
  } = db_;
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

  // The fixture uses a real, fixed LEAID, and the route refuses a second
  // tenant sharing that LEAID publicly (409 jurisdiction_public_owned_elsewhere).
  // Retire live DISTRICT assignments a previous run left on this LEAID so the
  // suite can run more than once against the same database.
  const { curriculumAssignments } = db_;
  const { and: andOp, eq: eqOp, inArray: inArrayOp } = await import("drizzle-orm");
  await db
    .update(curriculumAssignments)
    .set({ status: "superseded" } as never)
    .where(
      andOp(
        eqOp(curriculumAssignments.scopeType, "DISTRICT"),
        eqOp(curriculumAssignments.scopeId, LEAID),
        inArrayOp(curriculumAssignments.status, ["active", "scheduled"]),
      ),
    );

  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenantA] = await db
    .insert(tenants)
    // The platform operator recorded this district tenant's own NCES id.
    .values({
      name: `JP Tenant A ${stamp}`,
      type: "B2B_DISTRICT",
      settings: { ncesLeaid: LEAID },
    } as any)
    .returning();
  const [tenantB] = await db
    .insert(tenants)
    .values({ name: `JP Tenant B ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();

  const mkUser = async (tenantId: string, suffix: string, role: string) => {
    const [u] = await db
      .insert(users)
      .values({
        email: `jp-${suffix}-${stamp}@aivo.test`,
        name: `JP ${suffix}`,
        role,
        tenantId,
        passwordHash: HASH,
      } as any)
      .returning();
    const token = await signJWT({ sub: u.id, role, email: u.email, tenantId } as any);
    return {
      user: u,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    };
  };
  const adminA = await mkUser(tenantA.id, "admin-a", "DISTRICT_ADMIN");
  const nonprofitA = await mkUser(tenantA.id, "np-a", "NONPROFIT_ADMIN");
  const adminB = await mkUser(tenantB.id, "admin-b", "DISTRICT_ADMIN");

  const [school] = await db
    .insert(schools)
    .values({ tenantId: tenantA.id, name: `JP School ${stamp}` } as any)
    .returning();
  // Learners carry the scopes the publish route validates against: the
  // canonical LEAID, and a legacy non-LEAID id.
  const legacyDistrictId = `legacy-${stamp}`;
  for (const [i, districtId] of [LEAID, legacyDistrictId].entries()) {
    const [lu] = await db
      .insert(users)
      .values({
        email: `jp-learner-${i}-${stamp}@aivo.test`,
        name: "JP Learner",
        role: "LEARNER",
        tenantId: tenantA.id,
        passwordHash: HASH,
      } as any)
      .returning();
    await db.insert(learners).values({
      tenantId: tenantA.id,
      userId: lu.id,
      parentId: adminA.user.id,
      name: "JP Learner",
      gradeLevel: "4",
      districtId,
      schoolId: school.id,
    } as any);
  }

  const mkVersion = async (title: string, provenance: Record<string, unknown> = {}) => {
    const [source] = await db
      .insert(curriculumSources)
      .values({
        tenantId: tenantA.id,
        authorityType: "district",
        authorityName: `JP Source ${title}`,
        sourceType: "official_publication",
        createdBy: adminA.user.id,
      } as any)
      .returning();
    const [version] = await db
      .insert(curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId: tenantA.id,
        title,
        subject: "math",
        gradeLevel: "4",
        status: "APPROVED",
        createdBy: adminA.user.id,
        provenance,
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
    await db.insert(curriculumObjectiveStandards).values({
      objectiveId: objective.id,
      standardCode: "4.NF.A.1",
      validationStatus: "valid",
    } as any);
    return version;
  };

  const publish = async (versionId: string, scopeType: string, scopeId: string) => {
    const res = await app.inject({
      method: "POST",
      url: `/api/district/curriculum/library/versions/${versionId}/publish`,
      headers: adminA.headers,
      payload: JSON.stringify({ scopeType, scopeId, effectiveFrom: today(), secondApproval: true }),
    });
    assert.equal(res.statusCode, 200, res.body);
    return JSON.parse(res.body).assignmentId as string;
  };

  return {
    app,
    db,
    db_,
    stamp,
    tenantA,
    mkUser,
    adminA,
    nonprofitA,
    adminB,
    school,
    legacyDistrictId,
    mkVersion,
    publish,
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test(
  "a district admin opens a live LEAID-scoped assignment to its ZIP area: default off, merged, idempotent, audited, superseded → off",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, db_, adminA, mkVersion, publish } = ctx;
    const { curriculumVersions, adminAuditLog, districtActivityLog } = db_;
    const { and, eq } = await import("drizzle-orm");
    try {
      const OTHER = "22222222-2222-2222-2222-222222222222";
      const version = await mkVersion("JP math", {
        parser: { confidence: 0.9 },
        jurisdictionPublic: { [OTHER]: { enabled: true, districtLeaid: LEAID } },
      });
      const assignmentId = await publish(version.id, "DISTRICT", LEAID);

      // Default OFF in the library GET.
      const before = await app.inject({
        method: "GET",
        url: `/api/district/curriculum/library/versions/${version.id}`,
        headers: adminA.headers,
      });
      assert.equal(before.statusCode, 200, before.body);
      const row0 = JSON.parse(before.body).assignments.find((a: any) => a.id === assignmentId);
      assert.equal(row0.jurisdictionPublic, false);

      // Enable.
      const on = await app.inject({
        method: "POST",
        url: route(assignmentId),
        headers: adminA.headers,
        payload: JSON.stringify({ enabled: true, reason: "Open our order to Houston families" }),
      });
      assert.equal(on.statusCode, 200, on.body);
      const onBody = JSON.parse(on.body);
      assert.equal(onBody.jurisdictionPublic, true);
      assert.equal(onBody.changed, true);
      assert.equal(onBody.districtLeaid, LEAID);
      assert.equal(onBody.versionId, version.id);

      const [stored] = await db
        .select({ provenance: curriculumVersions.provenance })
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, version.id));
      const prov = stored.provenance as any;
      assert.deepEqual(prov.parser, { confidence: 0.9 }, "the rest of provenance is preserved");
      assert.equal(prov.jurisdictionPublic[OTHER].enabled, true, "other assignments' entries survive");
      const entry = prov.jurisdictionPublic[assignmentId];
      assert.equal(entry.enabled, true);
      assert.equal(entry.districtLeaid, LEAID);
      assert.equal(entry.setBy, adminA.user.id);
      assert.equal(entry.reason, "Open our order to Houston families");
      assert.ok(!Number.isNaN(Date.parse(entry.setAt)));

      const auditCount = async () => {
        const admin = await db
          .select({ id: adminAuditLog.id, details: adminAuditLog.details })
          .from(adminAuditLog)
          .where(
            and(
              eq(adminAuditLog.resourceId, assignmentId),
              eq(adminAuditLog.action, "district.curriculum_jurisdiction_public_set"),
            ),
          );
        const feed = await db
          .select({ id: districtActivityLog.id })
          .from(districtActivityLog)
          .where(
            and(
              eq(districtActivityLog.resourceId, assignmentId),
              eq(districtActivityLog.action, "district.curriculum_jurisdiction_public_set"),
            ),
          );
        return { admin, feed: feed.length };
      };
      const a1 = await auditCount();
      assert.equal(a1.admin.length, 1);
      assert.equal(a1.feed, 1);
      assert.deepEqual(
        { ...(a1.admin[0].details as any) },
        {
          enabled: true,
          versionId: version.id,
          districtLeaid: LEAID,
          reason: "Open our order to Houston families",
        },
      );

      // GET now shows it on.
      const after = await app.inject({
        method: "GET",
        url: `/api/district/curriculum/library/versions/${version.id}`,
        headers: adminA.headers,
      });
      const row1 = JSON.parse(after.body).assignments.find((a: any) => a.id === assignmentId);
      assert.equal(row1.jurisdictionPublic, true);

      // Idempotent repeat: no write, no audit.
      const again = await app.inject({
        method: "POST",
        url: route(assignmentId),
        headers: adminA.headers,
        payload: JSON.stringify({ enabled: true }),
      });
      assert.equal(again.statusCode, 200, again.body);
      assert.equal(JSON.parse(again.body).changed, false);
      assert.equal((await auditCount()).admin.length, 1);

      // Disable: recorded and audited.
      const off = await app.inject({
        method: "POST",
        url: route(assignmentId),
        headers: adminA.headers,
        payload: JSON.stringify({ enabled: false }),
      });
      assert.equal(off.statusCode, 200, off.body);
      assert.equal(JSON.parse(off.body).jurisdictionPublic, false);
      assert.equal((await auditCount()).admin.length, 2);
      const [stored2] = await db
        .select({ provenance: curriculumVersions.provenance })
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, version.id));
      assert.equal((stored2.provenance as any).jurisdictionPublic[assignmentId].enabled, false);
      assert.equal((stored2.provenance as any).jurisdictionPublic[OTHER].enabled, true);

      // Re-enable, then a superseding publish to the same scope: the NEW
      // assignment starts OFF; the old one is no longer live.
      await app.inject({
        method: "POST",
        url: route(assignmentId),
        headers: adminA.headers,
        payload: JSON.stringify({ enabled: true }),
      });
      const next = await mkVersion("JP math v2");
      const nextAssignmentId = await publish(next.id, "DISTRICT", LEAID);
      assert.notEqual(nextAssignmentId, assignmentId);
      const nextRead = await app.inject({
        method: "GET",
        url: `/api/district/curriculum/library/versions/${next.id}`,
        headers: adminA.headers,
      });
      const nextRow = JSON.parse(nextRead.body).assignments.find(
        (a: any) => a.id === nextAssignmentId,
      );
      assert.equal(nextRow.jurisdictionPublic, false, "a superseding publish starts off");
      const stale = await app.inject({
        method: "POST",
        url: route(assignmentId),
        headers: adminA.headers,
        payload: JSON.stringify({ enabled: true }),
      });
      assert.equal(stale.statusCode, 409, stale.body);
      assert.equal(JSON.parse(stale.body).code, "assignment_not_live");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "only a district admin of that tenant, only a live DISTRICT assignment scoped to an LEAID",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, adminA, nonprofitA, adminB, school, legacyDistrictId, mkVersion, publish } =
      ctx;
    try {
      const v1 = await mkVersion("JP gate district");
      const districtAssignment = await publish(v1.id, "DISTRICT", LEAID);

      // Another tenant's admin: 404 (no leak).
      const foreign = await app.inject({
        method: "POST",
        url: route(districtAssignment),
        headers: adminB.headers,
        payload: JSON.stringify({ enabled: true }),
      });
      assert.equal(foreign.statusCode, 404, foreign.body);

      // A non-district console role in the same tenant: 403.
      const np = await app.inject({
        method: "POST",
        url: route(districtAssignment),
        headers: nonprofitA.headers,
        payload: JSON.stringify({ enabled: true }),
      });
      assert.equal(np.statusCode, 403, np.body);
      assert.equal(JSON.parse(np.body).code, "district_admin_required");

      // Body validation.
      for (const payload of [{}, { enabled: "yes" }, { enabled: true, reason: 7 }]) {
        const bad = await app.inject({
          method: "POST",
          url: route(districtAssignment),
          headers: adminA.headers,
          payload: JSON.stringify(payload),
        });
        assert.equal(bad.statusCode, 400, JSON.stringify(payload));
      }
      const badId = await app.inject({
        method: "POST",
        url: route("not-a-uuid"),
        headers: adminA.headers,
        payload: JSON.stringify({ enabled: true }),
      });
      assert.equal(badId.statusCode, 400);

      // A SCHOOL-scope assignment is not a district's public order.
      const v2 = await mkVersion("JP gate school");
      const schoolAssignment = await publish(v2.id, "SCHOOL", school.id);
      const sch = await app.inject({
        method: "POST",
        url: route(schoolAssignment),
        headers: adminA.headers,
        payload: JSON.stringify({ enabled: true }),
      });
      assert.equal(sch.statusCode, 409, sch.body);
      assert.equal(JSON.parse(sch.body).code, "not_district_scope");

      // A district scope that is not an NCES LEAID: no ZIP can reach it.
      const v3 = await mkVersion("JP gate legacy");
      const legacyAssignment = await publish(v3.id, "DISTRICT", legacyDistrictId);
      const legacy = await app.inject({
        method: "POST",
        url: route(legacyAssignment),
        headers: adminA.headers,
        payload: JSON.stringify({ enabled: true }),
      });
      assert.equal(legacy.statusCode, 409, legacy.body);
      assert.equal(JSON.parse(legacy.body).code, "district_scope_not_leaid");

      // An ended assignment cannot be opened.
      const end = await app.inject({
        method: "POST",
        url: `/api/district/curriculum/library/assignments/${districtAssignment}/end`,
        headers: adminA.headers,
        payload: JSON.stringify({ reason: "term over" }),
      });
      assert.equal(end.statusCode, 200, end.body);
      const ended = await app.inject({
        method: "POST",
        url: route(districtAssignment),
        headers: adminA.headers,
        payload: JSON.stringify({ enabled: true }),
      });
      assert.equal(ended.statusCode, 409, ended.body);
      assert.equal(JSON.parse(ended.body).code, "assignment_not_live");

      // Nothing above wrote the key.
      const { curriculumVersions } = ctx.db_;
      const { eq } = await import("drizzle-orm");
      const [stored] = await db
        .select({ provenance: curriculumVersions.provenance })
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, v1.id));
      assert.equal((stored.provenance as any)?.jurisdictionPublic, undefined);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "the tenant must own the LEAID: unbound or non-district tenants are refused, and a second public owner is refused",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, db_, stamp, tenantA, mkUser, adminA, mkVersion, publish } = ctx;
    const { tenants, curriculumSources, curriculumVersions, curriculumAssignments } = db_;
    const { eq } = await import("drizzle-orm");
    try {
      const version = await mkVersion("JP bind");
      const assignmentId = await publish(version.id, "DISTRICT", LEAID);
      const toggle = (enabled: boolean, headers = adminA.headers) =>
        app.inject({
          method: "POST",
          url: route(assignmentId),
          headers,
          payload: JSON.stringify({ enabled }),
        });

      // 1. Tenant has learners carrying the LEAID but no recorded binding.
      await db.update(tenants).set({ settings: {} } as any).where(eq(tenants.id, tenantA.id));
      const unbound = await toggle(true);
      assert.equal(unbound.statusCode, 409, unbound.body);
      assert.equal(JSON.parse(unbound.body).code, "district_not_bound_to_leaid");

      // 2. Bound to a DIFFERENT LEAID.
      await db
        .update(tenants)
        .set({ settings: { ncesLeaid: "4800001" } } as any)
        .where(eq(tenants.id, tenantA.id));
      const other = await toggle(true);
      assert.equal(other.statusCode, 409, other.body);
      assert.equal(JSON.parse(other.body).code, "district_not_bound_to_leaid");

      // 3. Bound to the LEAID but not a district tenant.
      await db
        .update(tenants)
        .set({ type: "B2B_SCHOOL", settings: { ncesLeaid: LEAID } } as any)
        .where(eq(tenants.id, tenantA.id));
      const school = await toggle(true);
      assert.equal(school.statusCode, 409, school.body);
      assert.equal(JSON.parse(school.body).code, "district_not_bound_to_leaid");

      // 4. A DIFFERENT tenant is already public for the same LEAID → refused,
      //    with nothing about that tenant leaked.
      await db
        .update(tenants)
        .set({ type: "B2B_DISTRICT", settings: { ncesLeaid: LEAID } } as any)
        .where(eq(tenants.id, tenantA.id));
      const [tenantC] = await db
        .insert(tenants)
        .values({
          name: `JP Tenant C ${stamp}`,
          type: "B2B_DISTRICT",
          settings: { ncesLeaid: LEAID },
        } as any)
        .returning();
      const adminC = await mkUser(tenantC.id, "admin-c", "DISTRICT_ADMIN");
      const [sourceC] = await db
        .insert(curriculumSources)
        .values({
          tenantId: tenantC.id,
          authorityType: "district",
          authorityName: `JP Source C ${stamp}`,
          sourceType: "official_publication",
          createdBy: adminC.user.id,
        } as any)
        .returning();
      const [versionC] = await db
        .insert(curriculumVersions)
        .values({
          sourceId: sourceC.id,
          tenantId: tenantC.id,
          title: "JP C math",
          subject: "math",
          gradeLevel: "4",
          status: "PUBLISHED",
          createdBy: adminC.user.id,
        } as any)
        .returning();
      const [assignmentC] = await db
        .insert(curriculumAssignments)
        .values({
          curriculumVersionId: versionC.id,
          tenantId: tenantC.id,
          scopeType: "DISTRICT",
          scopeId: LEAID,
          subject: "math",
          gradeLevel: "4",
          effectiveFrom: today(),
          status: "active",
          assignedBy: adminC.user.id,
        } as any)
        .returning();
      await db
        .update(curriculumVersions)
        .set({
          provenance: {
            jurisdictionPublic: { [assignmentC.id]: { enabled: true, districtLeaid: LEAID } },
          },
        } as any)
        .where(eq(curriculumVersions.id, versionC.id));

      const conflict = await toggle(true);
      assert.equal(conflict.statusCode, 409, conflict.body);
      const conflictBody = JSON.parse(conflict.body);
      assert.equal(conflictBody.code, "jurisdiction_public_owned_elsewhere");
      assert.ok(!conflict.body.includes(tenantC.id), "no foreign tenant id leaks");
      assert.ok(!conflict.body.includes(assignmentC.id), "no foreign assignment id leaks");

      // Turning it OFF is never blocked by another owner (idempotent no-op here).
      const off = await toggle(false);
      assert.equal(off.statusCode, 200, off.body);
      assert.equal(JSON.parse(off.body).changed, false);

      // Once the other tenant is no longer public, the owning district may enable.
      await db
        .update(curriculumVersions)
        .set({ provenance: {} } as any)
        .where(eq(curriculumVersions.id, versionC.id));
      const ok = await toggle(true);
      assert.equal(ok.statusCode, 200, ok.body);
      assert.equal(JSON.parse(ok.body).jurisdictionPublic, true);

      // Nothing refused above wrote the key before the final enable.
      const [stored] = await db
        .select({ provenance: curriculumVersions.provenance })
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, version.id));
      assert.deepEqual(Object.keys((stored.provenance as any).jurisdictionPublic), [assignmentId]);
    } finally {
      await teardown(app, db);
    }
  },
);
