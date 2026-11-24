/**
 * Sprint 3 & 4 (invite-flows) — teacher→parent invite + unified roster.
 *
 * Boots family-svc against a real Postgres so the new flow is exercised
 * end-to-end:
 *   1. Teacher with a classroom enrolling a learner POSTs invite-parent.
 *   2. A verified recipient can read the redacted contact-request status.
 *   3. Email or a pre-provisioned learner owner cannot confirm a district guardian.
 *   4. The existing roster remains classroom-sourced with no inverse profile seat.
 *
 * Skips when DATABASE_URL is not set — matches the existing
 * inbox-merge.test.ts skip pattern so this stays cleanly opt-in for CI
 * envs that don't run the full DB.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  await app.close();
  try {
    await (db as any).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore */
  }
}

interface Fixture {
  tenantId: string;
  parentId: string;
  teacherId: string;
  learnerId: string;
  classroomId: string;
  schoolId: string;
  parentEmail: string;
}

async function seed(db: any): Promise<Fixture> {
  const { tenants, users, learners, schools, classrooms, classroomEnrollments } =
    await import("@aivo/db");
  const stamp = Date.now();

  const [t] = await db
    .insert(tenants)
    .values({ name: `tp-invite-${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();

  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name,
        role,
        email: `${name}-${stamp}@test.local`,
        // Accept-invite requires a verified email; test users start verified.
        emailVerified: true,
      } as any)
      .returning();
    return u as { id: string; email: string };
  };

  const parent = await mkUser("PARENT", "tp-parent");
  const teacher = await mkUser("TEACHER", "tp-teacher");
  const learnerUser = await mkUser("LEARNER", "tp-luser");

  const [school] = await db
    .insert(schools)
    .values({ tenantId: t.id, name: `tp-school-${stamp}` } as any)
    .returning();

  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: t.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Jamie Quill",
      schoolId: school.id,
    } as any)
    .returning();

  const [classroom] = await db
    .insert(classrooms)
    .values({
      schoolId: school.id,
      tenantId: school.tenantId,
      name: `tp-classroom-${stamp}`,
      teacherId: teacher.id,
    })
    .returning();

  await db
    .insert(classroomEnrollments)
    .values({ classroomId: classroom.id, learnerId: learner.id } as any);

  return {
    tenantId: t.id,
    parentId: parent.id,
    teacherId: teacher.id,
    learnerId: learner.id,
    classroomId: classroom.id,
    schoolId: school.id,
    parentEmail: parent.email,
  };
}

async function cleanup(db: any, f: Fixture) {
  const { eq, inArray } = await import("drizzle-orm");
  const {
    tenants,
    users,
    learners,
    schools,
    classrooms,
    classroomEnrollments,
    learnerTeachers,
    teacherParentInvites,
  } = await import("@aivo/db");
  await db.delete(teacherParentInvites).where(eq(teacherParentInvites.tenantId, f.tenantId));
  await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, f.tenantId));
  await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, f.classroomId));
  await db.delete(classrooms).where(eq(classrooms.id, f.classroomId));
  await db.delete(learners).where(eq(learners.id, f.learnerId));
  await db.delete(schools).where(eq(schools.id, f.schoolId));
  await db.delete(users).where(eq(users.tenantId, f.tenantId));
  await db.delete(tenants).where(eq(tenants.id, f.tenantId));
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test(
  "teacher guardian contact: verified private status, withheld activation and independent roster",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const f = await seed(db);
    let crossTenantId: string | undefined;
    let crossTeacherId: string | undefined;
    try {
      const teacherToken = await tokenFor({
        sub: f.teacherId,
        role: "TEACHER",
        tenantId: f.tenantId,
        email: `tp-teacher-x@test.local`,
        name: "tp-teacher",
      });

      // 1. Teacher creates the invite.
      const inviteRes = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/invite-parent",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: { learnerId: f.learnerId, parentEmail: f.parentEmail },
      });
      assert.equal(inviteRes.statusCode, 201, inviteRes.body);
      const inviteBody = inviteRes.json() as any;
      assert.equal(inviteBody.invite.parentEmail, f.parentEmail);
      // Sprint 4: classroom_id should be auto-set because the teacher
      // runs a classroom containing this learner.
      assert.equal(inviteBody.invite.classroomId, f.classroomId);

      // 2. Duplicate invite is rejected (409).
      const dupeRes = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/invite-parent",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: { learnerId: f.learnerId, parentEmail: f.parentEmail },
      });
      assert.equal(dupeRes.statusCode, 409);

      // 3. A pre-provisioned parent identity is not verified roster evidence.
      const parentToken = await tokenFor({
        sub: f.parentId,
        role: "PARENT",
        tenantId: f.tenantId,
        email: f.parentEmail,
      });
      const { learnerTeachers, teacherParentInvites, tenants, users } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const { createHash, randomBytes } = await import("node:crypto");
      // The emailed raw token never appears in the sender response. Bind a
      // fresh test secret directly to this isolated fixture as the delivery step.
      const token = randomBytes(32).toString("base64url");
      const digest = createHash("sha256").update(token).digest("hex");
      await db.update(teacherParentInvites).set({ tokenHash: digest }).where(eq(teacherParentInvites.id, inviteBody.invite.id));
      const read = (bearer: string, secret: string) => app.inject({
        method: "POST", url: "/api/family/collaboration/guardian-request-status",
        headers: { authorization: `Bearer ${bearer}` }, payload: { token: secret },
      });
      const receipt = await read(parentToken, token);
      assert.equal(receipt.statusCode, 200, receipt.body);
      assert.match(String(receipt.headers["cache-control"]), /no-store/);
      const result = receipt.json() as any;
      assert.deepEqual(Object.keys(result).sort(), ["recipientVerified", "requestId", "requestStatus", "revision", "roster"]);
      assert.equal(result.requestId, inviteBody.invite.id);
      assert.equal(result.requestStatus, "pending");
      assert.equal(result.roster, "unavailable");
      assert.equal(result.recipientVerified, true);
      assert.equal((await read(parentToken, token + "other")).statusCode, 404);

      const targeted = await app.inject({
        method: "POST", url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${parentToken}` }, payload: { token },
      });
      assert.equal(targeted.statusCode, 409, targeted.body);
      assert.equal((targeted.json() as any).code, "guardian_roster_source_required");
      const acceptRes = await app.inject({
        method: "POST", url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${parentToken}` },
      });
      assert.equal(acceptRes.statusCode, 200, acceptRes.body);
      assert.equal((acceptRes.json() as any).accepted.some((a: any) => a.role === "teacher_parent"), false);
      const [stillPending] = await db.select().from(teacherParentInvites).where(eq(teacherParentInvites.id, inviteBody.invite.id));
      assert.equal(stillPending.status, "PENDING");
      assert.equal(stillPending.acceptedUserId, null);
      const links = await db.select().from(learnerTeachers).where(eq(learnerTeachers.learnerId, f.learnerId));
      assert.equal(links.length, 0);

      // The existing instructional assignment still supplies the roster.
      const rosterRes = await app.inject({
        method: "GET",
        url: "/api/teacher/roster",
        headers: { authorization: `Bearer ${teacherToken}` },
      });
      assert.equal(rosterRes.statusCode, 200);
      const roster = rosterRes.json() as any[];
      assert.equal(roster.length, 1);
      assert.equal(roster[0].learnerId, f.learnerId);
      assert.equal(roster[0].source, "classroom");
      assert.equal(roster[0].classroomId, f.classroomId);
      assert.equal(roster[0].learnerTenantId, f.tenantId);

      const [schoolTenant] = await db
        .insert(tenants)
        .values({ name: `tp-cross-school-${Date.now()}`, type: "B2B_SCHOOL" } as any)
        .returning();
      crossTenantId = schoolTenant.id;
      const [crossTeacher] = await db
        .insert(users)
        .values({
          tenantId: schoolTenant.id,
          name: "tp-cross-teacher",
          role: "TEACHER",
          email: `tp-cross-teacher-${Date.now()}@test.local`,
          emailVerified: true,
        } as any)
        .returning();
      crossTeacherId = crossTeacher.id;
      await db.insert(learnerTeachers).values({
        tenantId: f.tenantId,
        learnerId: f.learnerId,
        teacherEmail: crossTeacher.email,
        teacherUserId: crossTeacher.id,
        invitedBy: f.parentId,
        status: "ACCEPTED",
        source: "parent_invited",
      } as any);

      const crossTeacherToken = await tokenFor({
        sub: crossTeacher.id,
        role: "TEACHER",
        tenantId: schoolTenant.id,
        email: crossTeacher.email,
      });
      const crossRosterRes = await app.inject({
        method: "GET",
        url: "/api/teacher/roster",
        headers: { authorization: `Bearer ${crossTeacherToken}` },
      });
      assert.equal(crossRosterRes.statusCode, 200, crossRosterRes.body);
      const crossRoster = crossRosterRes.json() as any[];
      assert.equal(crossRoster.length, 1);
      assert.equal(crossRoster[0].learnerId, f.learnerId);
      assert.equal(crossRoster[0].learnerTenantId, f.tenantId);
    } finally {
      const { eq } = await import("drizzle-orm");
      const { tenants, users } = await import("@aivo/db");
      await cleanup(db, f);
      if (crossTeacherId) await db.delete(users).where(eq(users.id, crossTeacherId));
      if (crossTenantId) await db.delete(tenants).where(eq(tenants.id, crossTenantId));
      await teardown(app, db);
    }
  },
);

test(
  "teacher → parent invite: rejects teacher who doesn't run the learner's classroom",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const f = await seed(db);
    try {
      const { users } = await import("@aivo/db");
      const stamp = Date.now();
      const [otherTeacher] = await db
        .insert(users)
        .values({
          tenantId: f.tenantId,
          name: "tp-other-teacher",
          role: "TEACHER",
          email: `tp-other-${stamp}@test.local`,
        } as any)
        .returning();

      const otherToken = await tokenFor({
        sub: otherTeacher.id,
        role: "TEACHER",
        tenantId: f.tenantId,
        email: otherTeacher.email,
      });

      const res = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/invite-parent",
        headers: { authorization: `Bearer ${otherToken}` },
        payload: { learnerId: f.learnerId, parentEmail: f.parentEmail },
      });
      assert.equal(res.statusCode, 403);
    } finally {
      await cleanup(db, f);
      await teardown(app, db);
    }
  },
);

test(
  "teacher → parent invite: accept-invite from wrong-email user leaves invite PENDING",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const f = await seed(db);
    try {
      const teacherToken = await tokenFor({
        sub: f.teacherId,
        role: "TEACHER",
        tenantId: f.tenantId,
        email: `t@test.local`,
      });
      await app.inject({
        method: "POST",
        url: "/api/family/collaboration/invite-parent",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: { learnerId: f.learnerId, parentEmail: f.parentEmail },
      });

      // Signed in as a DIFFERENT, fully-verified user who is not the learner's
      // parent: the verified-email gate passes, but the parent-ownership check
      // still rejects them — zero accepted rows, the invite stays PENDING.
      const { users } = await import("@aivo/db");
      const [intruder] = await db
        .insert(users)
        .values({
          tenantId: f.tenantId,
          name: "tp-intruder",
          role: "PARENT",
          email: `tp-intruder-${Date.now()}@test.local`,
          emailVerified: true,
        } as any)
        .returning();
      const intruderToken = await tokenFor({
        sub: intruder.id,
        role: "PARENT",
        tenantId: f.tenantId,
        email: intruder.email,
      });
      const res = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${intruderToken}` },
      });
      assert.equal(res.statusCode, 200);
      const body = res.json() as any;
      assert.equal(body.accepted.filter((a: any) => a.role === "teacher_parent").length, 0);

      const { teacherParentInvites } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      // Scoped to this fixture's tenant: the table is shared with every
      // other suite, so an unscoped count fails on their leftovers.
      const rows = await db.select().from(teacherParentInvites).where(eq(teacherParentInvites.tenantId, f.tenantId));
      assert.equal(rows.length, 1);
      assert.equal(rows[0].status, "PENDING");
    } finally {
      await cleanup(db, f);
      await teardown(app, db);
    }
  },
);

test(
  "invite-parent: admin from a different tenant is rejected (cross-tenant scope)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const f = await seed(db);
    try {
      // A DISTRICT_ADMIN whose tenant does NOT match the learner's tenant must
      // not be able to invite a parent for that learner, even though their role
      // is privileged. Scope is enforced at the route, not taken on faith.
      const foreignAdminToken = await tokenFor({
        sub: "22222222-2222-2222-2222-222222222222",
        role: "DISTRICT_ADMIN",
        tenantId: "33333333-3333-3333-3333-333333333333",
        email: "foreign-admin@test.local",
      });
      const res = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/invite-parent",
        headers: { authorization: `Bearer ${foreignAdminToken}` },
        payload: {
          learnerId: f.learnerId,
          parentEmail: f.parentEmail,
          teacherUserId: f.teacherId,
        },
      });
      assert.equal(res.statusCode, 403, res.body);

      // No invite row should have been written.
      const { teacherParentInvites } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const rows = await db
        .select()
        .from(teacherParentInvites)
        .where(eq(teacherParentInvites.learnerId, f.learnerId));
      assert.equal(rows.length, 0);

      // An in-tenant admin on the same learner is allowed (201).
      const inTenantAdminToken = await tokenFor({
        sub: "44444444-4444-4444-4444-444444444444",
        role: "DISTRICT_ADMIN",
        tenantId: f.tenantId,
        email: "in-tenant-admin@test.local",
      });
      const okRes = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/invite-parent",
        headers: { authorization: `Bearer ${inTenantAdminToken}` },
        payload: {
          learnerId: f.learnerId,
          parentEmail: f.parentEmail,
          teacherUserId: f.teacherId,
        },
      });
      assert.equal(okRes.statusCode, 201, okRes.body);
    } finally {
      await cleanup(db, f);
      await teardown(app, db);
    }
  },
);

test(
  "teacher guardian contact preserves both ended and independently active teacher seats",
  { skip: SKIP },
  async () => {
    // Remove keeps the seat as a REVOKED row, and since migration 0414 the
    // same account can be seated again beside it. The accept then finds two
    // rows for this learner and teacher. It used to take whichever came
    // first: taking the removed one set it ACCEPTED beside the live seat,
    // which the live-seat index refuses, and the accept answered 500.
    const { app, db } = await bootstrap();
    const f = await seed(db);
    try {
      const { learnerTeachers, users } = await import("@aivo/db");
      const { eq, asc } = await import("drizzle-orm");
      const [teacher] = await db.select({ email: users.email }).from(users).where(eq(users.id, f.teacherId));
      const link = {
        tenantId: f.tenantId,
        learnerId: f.learnerId,
        teacherEmail: teacher.email,
        teacherUserId: f.teacherId,
        invitedBy: f.parentId,
        source: "parent_invited",
      };
      // The removed seat is the older row, the seat that replaced it the newer.
      const [removed] = await db
        .insert(learnerTeachers)
        .values({ ...link, status: "REVOKED", invitedAt: new Date(Date.now() - 86_400_000), revokedAt: new Date() } as any)
        .returning();
      const [seated] = await db
        .insert(learnerTeachers)
        .values({ ...link, status: "ACCEPTED", acceptedAt: new Date() } as any)
        .returning();

      const teacherToken = await tokenFor({ sub: f.teacherId, role: "TEACHER", tenantId: f.tenantId, email: teacher.email });
      const inviteRes = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/invite-parent",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: { learnerId: f.learnerId, parentEmail: f.parentEmail },
      });
      assert.equal(inviteRes.statusCode, 201, inviteRes.body);

      const parentToken = await tokenFor({ sub: f.parentId, role: "PARENT", tenantId: f.tenantId, email: f.parentEmail });
      const acceptRes = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${parentToken}` },
      });
      assert.equal(acceptRes.statusCode, 200, acceptRes.body);
      assert.equal(
        (acceptRes.json() as any).accepted.filter((a: any) => a.role === "teacher_parent").length,
        0,
        acceptRes.body,
      );

      const links = await db
        .select()
        .from(learnerTeachers)
        .where(eq(learnerTeachers.learnerId, f.learnerId))
        .orderBy(asc(learnerTeachers.invitedAt));
      assert.deepEqual(
        links.map((row: any) => [row.id, row.status]),
        [
          [removed.id, "REVOKED"],
          [seated.id, "ACCEPTED"],
        ],
        "the ended row and the independently active seat are unchanged",
      );
      assert.equal(links[1].classroomId, null, "the contact request cannot change the source or classroom of an existing seat");
    } finally {
      await cleanup(db, f);
      await teardown(app, db);
    }
  },
);

test(
  "the live-seat ordering puts a live row before a row with no status",
  { skip: SKIP },
  async () => {
    // The real `status` columns are nullable (a migration-built one is not).
    // `status IN (...)` is NULL for a row with no status, and a descending
    // sort puts NULL before TRUE, so the bare comparison picked such a row
    // over the live seat; the accept then set it ACCEPTED beside the live
    // one and the live-seat index refused it. The term the accept uses is
    // run here over a table whose status column is nullable, as on staging
    // and production. The table is temporary and dropped with the
    // transaction, so no shared table is altered.
    const { createDb } = await import("@aivo/db");
    const { sql } = await import("drizzle-orm");
    const { liveSeatFirst } = await import("../src/routes/learner-team.js");
    const db = createDb(process.env.DATABASE_URL!);
    const rowsOf = (result: any) => (Array.isArray(result) ? result : (result?.rows ?? []));
    try {
      await db.transaction(async (tx: any) => {
        await tx.execute(sql`create temp table live_first_probe (id int, status varchar, invited_at timestamptz) on commit drop`);
        await tx.execute(sql`
          insert into live_first_probe (id, status, invited_at) values
            (1, null, now()),
            (2, 'ACCEPTED', now() - interval '2 days'),
            (3, 'REVOKED', now() - interval '1 hour'),
            (4, 'SUSPENDED', now() - interval '3 days')`);
        const term = liveSeatFirst(sql`status`);
        const ordered = rowsOf(await tx.execute(sql`select id from live_first_probe order by ${term}, invited_at desc`)).map((r: any) => Number(r.id));
        // Live rows first (newest of them first), then the rest by time.
        assert.deepEqual(ordered, [2, 4, 1, 3]);
        // The bare comparison this replaces: the row with no status comes first.
        const bare = rowsOf(
          await tx.execute(sql`select id from live_first_probe order by (status in ('PENDING', 'ACCEPTED', 'ACTIVE', 'SUSPENDED')) desc, invited_at desc`),
        ).map((r: any) => Number(r.id));
        assert.equal(bare[0], 1);
        // With only ended and status-less rows, the newest still comes first.
        await tx.execute(sql`delete from live_first_probe where id in (2, 4)`);
        const ended = rowsOf(await tx.execute(sql`select id from live_first_probe order by ${term}, invited_at desc`)).map((r: any) => Number(r.id));
        assert.deepEqual(ended, [1, 3]);
      });
    } finally {
      try {
        await (db as any).$client?.end?.({ timeout: 2 });
      } catch {
        /* closing is best effort */
      }
    }
  },
);
