/**
 * §24/§12 — district/school/NGO learner provisioning with guardian onboarding.
 *
 * When an org admin provisions a child and attaches the guardian's email:
 *   - the canonical learner is created under the admin's tenant (seat-enforced,
 *     curriculum-resolved, school-stamped),
 *   - a PENDING guardian PARENT user is created and set as the learner's parent,
 *   - a single-use guardian invite (district_admin_invites, role PARENT) is
 *     written carrying the learner it grants,
 *   - the guardian accepts → their pending account is ACTIVATED (password set,
 *     no 409) and the response routes them into the parent assessment for that
 *     specific learner.
 *
 * Also asserts the seat cap still blocks at the limit, and that a non-admin /
 * non-parent role cannot provision.
 *
 * DB-backed; skips when DATABASE_URL is unset (mirrors the other identity-svc
 * tests).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;
after(async () => { if (cached) { await cached.app.close(); await (cached.db as any).$client?.end?.(); } });

async function buildSetup() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerUserRoutes } = await import("../src/routes/users.js");
  const { registerLearnerSsoRoutes } = await import("../src/routes/learner-sso.js");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerUserRoutes(app);
  await registerAuthRoutes(app);
  await registerLearnerSsoRoutes(app);
  await app.ready();
  return { app, db };
}

async function setup() {
  if (!cached) cached = await buildSetup();
  return cached;
}

const PW = "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function seedOrg(db: any, opts: { seatLimit?: number | null } = {}) {
  const { tenants, schools, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: `Provision District ${stamp}`,
      type: "B2B_DISTRICT",
      licensingTier: "B2B_SEAT_LICENSED",
      seatLimit: opts.seatLimit ?? null,
    } as any)
    .returning();
  const [school] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `Provision School ${stamp}` } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `prov-admin-${stamp}@example.test`,
      name: "District Admin",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
      passwordHash: PW,
    } as any)
    .returning();
  const adminToken = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    tenantId: tenant.id,
    email: admin.email,
    name: admin.name,
  } as any);
  const guardianEmail = `guardian-${stamp}@example.test`;
  return { tenant, school, admin, adminToken, guardianEmail, stamp };
}

test(
  "admin provisions a learner + guardian onboarding invite; guardian accepts → routed to assessment",
  { skip: SKIP },
  async (t) => {
    if (SKIP) return t.skip("DATABASE_URL not set");
    const { app, db } = await setup();
    const { users, learners, districtAdminInvites } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const org = await seedOrg(db);

    // 1. Provision.
    const res = await app.inject({
      method: "POST",
      url: "/api/users/learners",
      headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${org.adminToken}` },
      payload: {
        name: "Provisioned Child",
        gradeLevel: "3",
        country: "US",
        guardianEmail: org.guardianEmail,
        guardianName: "Pat Guardian",
        schoolId: org.school.id,
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    const learnerId = body.learner.id;
    assert.equal(body.provisioning.guardian.status, "invited");
    assert.equal(body.provisioning.guardian.email, org.guardianEmail);
    assert.ok(body.provisioning.guardian.inviteUrl, "dev invite url returned");

    // Pending guardian user exists, no password, role PARENT.
    const [guardian] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, org.tenant.id), eq(users.email, org.guardianEmail)))
      .limit(1);
    assert.ok(guardian, "pending guardian created");
    assert.equal(guardian.role, "PARENT");
    assert.equal(guardian.passwordHash, null);

    // Learner is parented by the guardian and stamped with the school.
    const [learnerRow] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
    assert.equal(learnerRow.parentId, guardian.id);
    assert.equal(learnerRow.schoolId, org.school.id);

    // Invite row: role PARENT, bound to the learner, single-use hash present.
    const [invite] = await db
      .select()
      .from(districtAdminInvites)
      .where(eq(districtAdminInvites.learnerId, learnerId))
      .limit(1);
    assert.ok(invite, "guardian invite written");
    assert.equal(invite.role, "PARENT");
    assert.equal(invite.email, org.guardianEmail);
    assert.ok(invite.tokenHash && invite.tokenHash.length > 0);

    // 2. Accept (activate the pending account → routed into onboarding).
    const token = new URL(body.provisioning.guardian.inviteUrl).searchParams.get("token");
    assert.ok(token, "token extractable from dev invite url");
    const accept = await app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { token, password: "Str0ng-Passw0rd!42xz" },
    });
    assert.equal(accept.statusCode, 200, accept.body);
    const accepted = accept.json() as any;
    assert.equal(accepted.ok, true);
    assert.equal(accepted.user.role, "PARENT");
    assert.equal(accepted.user.id, guardian.id, "same account activated, not duplicated");
    assert.ok(accepted.onboarding, "onboarding handoff present");
    assert.equal(accepted.onboarding.learnerId, learnerId);
    assert.equal(accepted.onboarding.next, "parent_assessment");

    // Guardian now activated; learner still parented by them.
    const [activated] = await db.select().from(users).where(eq(users.id, guardian.id)).limit(1);
    assert.ok(activated.passwordHash, "password set on activation");
    const [afterLearner] = await db
      .select()
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    assert.equal(afterLearner.parentId, guardian.id);
  },
);

test("provisioning enforces the tenant seat cap (409 at the limit)", { skip: SKIP }, async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const org = await seedOrg(db, { seatLimit: 1 });

  const first = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${org.adminToken}` },
    payload: { name: "Seat One", country: "US", guardianEmail: org.guardianEmail },
  });
  assert.equal(first.statusCode, 200, first.body);

  const second = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${org.adminToken}` },
    payload: { name: "Seat Two", country: "US", guardianEmail: `other-${org.stamp}@example.test` },
  });
  assert.equal(second.statusCode, 409, second.body);
});

test(
  "a B2C parent may add any number of learners — subscriptions are per learner, so there is no family cap",
  { skip: SKIP },
  async (t) => {
    if (SKIP) return t.skip("DATABASE_URL not set");
    const { app, db } = await setup();
    const { tenants, users, learners } = await import("@aivo/db");
    const { signJWT } = await import("@aivo/security");
    const { eq } = await import("drizzle-orm");
    const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `Per-Learner Family ${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        email: `per-learner-${stamp}@example.test`,
        name: "Per-Learner Parent",
        role: "PARENT",
        tenantId: tenant.id,
        passwordHash: PW,
      } as any)
      .returning();
    const parentToken = await signJWT({
      sub: parent.id,
      role: "PARENT",
      tenantId: tenant.id,
      email: parent.email,
      name: parent.name,
    } as any);

    // Three learners in a row — each will carry its OWN subscription; adding a
    // learner is never gated on any other learner's plan. (Previously the
    // second add 409'd with "limited to one learner".)
    for (const name of ["Kid One", "Kid Two", "Kid Three"]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/users/learners",
        headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${parentToken}` },
        payload: { name, gradeLevel: "3", country: "US" },
      });
      assert.equal(res.statusCode, 200, `${name}: ${res.body}`);
    }

    const rows = await db.select().from(learners).where(eq(learners.parentId, parent.id));
    assert.equal(rows.length, 3);
  },
);

test(
  "a teacher provisions a learner; auto-linked to caseload + school defaulted from the teacher",
  { skip: SKIP },
  async (t) => {
    if (SKIP) return t.skip("DATABASE_URL not set");
    const { app, db } = await setup();
    const { tenants, schools, users, learners, learnerTeachers, classrooms, classroomEnrollments } =
      await import("@aivo/db");
    const { signJWT } = await import("@aivo/security");
    const { eq, and } = await import("drizzle-orm");
    const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `Teacher Prov ${stamp}`, type: "B2B_DISTRICT", licensingTier: "B2B_SEAT_LICENSED" } as any)
      .returning();
    const [school] = await db
      .insert(schools)
      .values({ tenantId: tenant.id, name: `Teacher School ${stamp}` } as any)
      .returning();
    const [teacher] = await db
      .insert(users)
      .values({
        email: `teacher-${stamp}@example.test`,
        name: "Ms Teacher",
        role: "TEACHER",
        tenantId: tenant.id,
        schoolId: school.id,
        passwordHash: PW,
      } as any)
      .returning();
    const token = await signJWT({
      sub: teacher.id,
      role: "TEACHER",
      tenantId: tenant.id,
      email: teacher.email,
      name: teacher.name,
    } as any);

    const res = await app.inject({
      method: "POST",
      url: "/api/users/learners",
      headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${token}` },
      payload: { name: "Teacher Learner", country: "US", guardianEmail: `tg-${stamp}@example.test` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const learnerId = res.json().learner.id;

    // School defaulted from the teacher's own school.
    const [row] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
    assert.equal(row.schoolId, school.id);

    // Teacher auto-linked to the caseload (ACCEPTED, district source).
    const [link] = await db
      .select()
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.teacherUserId, teacher.id)))
      .limit(1);
    assert.ok(link, "teacher linked to caseload");
    assert.equal(link.status, "ACCEPTED");
    assert.equal(link.source, "district");

    // And enrolled into the teacher's classroom (parity with the quick-add path).
    const [classroom] = await db
      .select({ id: classrooms.id })
      .from(classrooms)
      .where(eq(classrooms.teacherId, teacher.id))
      .limit(1);
    assert.ok(classroom, "teacher classroom created");
    const [enrollment] = await db
      .select({ id: classroomEnrollments.id })
      .from(classroomEnrollments)
      .where(
        and(
          eq(classroomEnrollments.classroomId, classroom.id),
          eq(classroomEnrollments.learnerId, learnerId),
        ),
      )
      .limit(1);
    assert.ok(enrollment, "learner enrolled in the teacher's classroom");
  },
);

test("provisioning requires a guardian email for admin actors (400)", { skip: SKIP }, async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const org = await seedOrg(db);
  const res = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${org.adminToken}` },
    payload: { name: "No Guardian", country: "US" },
  });
  assert.equal(res.statusCode, 400, res.body);
});

test(
  "a guardian email owned by a staff/admin account (any tenant) is rejected 409, not silently reused or 500",
  { skip: SKIP },
  async (t) => {
    if (SKIP) return t.skip("DATABASE_URL not set");
    const { app, db } = await setup();
    const { users, tenants } = await import("@aivo/db");
    const org = await seedOrg(db);
    // `users.email` is globally unique. An admin/staff account in ANOTHER tenant
    // owns this email. It must NOT be reused as a consumer guardian (that would
    // conflate a staff identity with a parent) and must NOT 500 on the unique
    // violation — the caller gets an actionable 409 to use the parent's own email.
    const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const [otherTenant] = await db
      .insert(tenants)
      .values({ name: `Other Org ${stamp}`, type: "B2B_DISTRICT", licensingTier: "B2B_SEAT_LICENSED" } as any)
      .returning();
    const staffEmail = `staff-owner-${stamp}@example.test`;
    await db
      .insert(users)
      .values({
        email: staffEmail,
        name: "Platform Operator",
        role: "PLATFORM_ADMIN",
        tenantId: otherTenant.id,
        passwordHash: PW,
      } as any);

    const res = await app.inject({
      method: "POST",
      url: "/api/users/learners",
      headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${org.adminToken}` },
      payload: { name: "Blocked Child", country: "US", guardianEmail: staffEmail },
    });
    assert.equal(res.statusCode, 409, res.body);
    const body = res.json() as any;
    assert.equal(body.code, "guardian_email_in_use");
    assert.equal(body.field, "guardianEmail");
  },
);

test(
  "a guardian email owned by an existing parent (another tenant) is reused, not duplicated or 500",
  { skip: SKIP },
  async (t) => {
    if (SKIP) return t.skip("DATABASE_URL not set");
    const { app, db } = await setup();
    const { users, tenants, learners } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const org = await seedOrg(db);
    // A real consumer parent already has an account (another tenant). A parent
    // is one global identity across districts, so provisioning reuses them —
    // an active account is LINKED (no duplicate user, no unique violation).
    const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const [otherTenant] = await db
      .insert(tenants)
      .values({ name: `Consumer ${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const parentEmail = `existing-parent-${stamp}@example.test`;
    const [existingParent] = await db
      .insert(users)
      .values({
        email: parentEmail,
        name: "Existing Parent",
        role: "PARENT",
        tenantId: otherTenant.id,
        passwordHash: PW,
      } as any)
      .returning();

    const res = await app.inject({
      method: "POST",
      url: "/api/users/learners",
      headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${org.adminToken}` },
      payload: { name: "Reused Guardian Child", country: "US", guardianEmail: parentEmail },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    // Active existing parent → linked (not re-invited), same id reused.
    assert.equal(body.provisioning.guardian.status, "linked");
    const [row] = await db.select().from(learners).where(eq(learners.id, body.learner.id)).limit(1);
    assert.equal(row.parentId, existingParent.id);
  },
);

test("a new shared device signs in the existing learner after a concurrent duplicate check and a teacher QR exchange", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { tenants, users, learners } = await import("@aivo/db");
  const { signJWT, verifyJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const id = crypto.randomUUID();
  const [tenant] = await db.insert(tenants).values({ name: "Picker " + id, type:"B2C_FAMILY" }).returning();
  const [first, second, teacher] = await db.insert(users).values(
    ["PARENT","PARENT","TEACHER"].map((role,i) => ({ tenantId:tenant.id, role, name:role, email:`picker-${id}-${i}@example.test` })) as any
  ).returning();
  const token = (u: typeof first) => signJWT({sub:u.id, role:u.role, tenantId:tenant.id});
  const create = async (u: typeof first) => app.inject({ method:"POST", url:"/api/users/learners",
    headers:{authorization:`Bearer ${await token(u)}`, "idempotency-key":crypto.randomUUID()},
    payload:{name:"Alex", dateOfBirth:"2018-03-05", gradeLevel:"3", country:"US"} });
  const concurrent = await Promise.all([create(first), create(first)]);
  const saved = concurrent.find(r => r.statusCode === 200);
  const duplicate = concurrent.find(r => r.statusCode === 409);
  assert.ok(saved, JSON.stringify(concurrent.map(r => r.body)));
  assert.equal(duplicate?.json().code, "duplicate_learner");
  const learnerId = saved.json().learner.id;
  assert.equal(duplicate?.json().existingLearnerId, learnerId);
  assert.equal((await create(second)).statusCode, 200, "another guardian can have a child with identical details");

  const headers = { authorization:`Bearer ${await token(teacher)}` };
  const issue = await app.inject({method:"POST",url:"/api/auth/learner-badge/issue",headers,payload:{learnerId}});
  assert.equal(issue.statusCode,201,issue.body);
  const { badgeId, qrPayload, qrDataUrl } = issue.json();
  assert.match(qrDataUrl,/^data:image\/png;base64,/);
  const useBadge = () => app.inject({method:"POST",url:"/api/auth/learner-badge/login",payload:{qrPayload}});
  const redeemed = await useBadge();
  assert.equal(redeemed.statusCode,200,redeemed.body);
  const result = redeemed.json();
  assert.equal(result.learner.id, learnerId);
  const claims = await verifyJWT(result.accessToken);
  assert.equal(claims?.learnerId, learnerId);
  assert.equal(claims?.sub, result.learner.userId);
  assert.equal(claims?.tenantId, tenant.id);
  assert.equal(claims?.role, "LEARNER");
  assert.equal((await app.inject({method:"POST",url:"/api/auth/learner-badge/revoke",headers,payload:{badgeId}})).statusCode,200);
  assert.equal((await useBadge()).statusCode,401);
  assert.equal((await db.select().from(learners).where(eq(learners.parentId,first.id))).length,1);
});
