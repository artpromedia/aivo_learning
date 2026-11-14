/**
 * Sprint B5 — shared roster-apply core + the /internal/roster endpoints
 * (the identity half of integration-svc's HttpRosterWriter contract,
 * which previously 404'd). Proves SCIM and the SIS pipeline converge on
 * one provisioning path. Skips without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;
const SERVICE_TOKEN = "roster-core-test-token";

async function bootstrap() {
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants } = await import("@aivo/db");
  const { registerInternalRosterRoutes } = await import("../src/routes/internal-roster");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerInternalRosterRoutes(app, db);
  await app.ready();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Roster Core District ${Date.now()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  return { app, db, tenant };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("parseClassGroupName follows the documented convention strictly", async () => {
  const { parseClassGroupName } = await import("../src/services/roster-core");
  assert.deepEqual(parseClassGroupName("Class: Lincoln Elementary / Grade 3 - Room B"), {
    schoolName: "Lincoln Elementary",
    className: "Grade 3 - Room B",
  });
  assert.deepEqual(parseClassGroupName("class:  Jefferson MS  /  Algebra 1 "), {
    schoolName: "Jefferson MS",
    className: "Algebra 1",
  });
  assert.equal(parseClassGroupName("Everyone"), null);
  assert.equal(parseClassGroupName("Class: MissingSlash"), null);
  assert.equal(parseClassGroupName("Class: / NoSchool"), null);
});

test("applyClassGroupMapping: created classroom uses the school's tenant", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { classrooms, schools, tenants } = await import("@aivo/db");
  const { applyClassGroupMapping } = await import("../src/services/roster-core");
  const stamp = Date.now();
  let schoolId: string | undefined;

  try {
    const [school] = await db
      .insert(schools)
      .values({ tenantId: tenant.id, name: `Roster Mapping School ${stamp}` } as any)
      .returning();
    schoolId = school.id;

    const first = await applyClassGroupMapping(
      db,
      tenant.id,
      `Class: ${school.name} / Grade 4`,
    );
    assert.equal(first.ok, true);
    if (!first.ok) throw new Error(`class mapping failed: ${first.reason}`);
    assert.equal(first.created, true);
    assert.equal(first.classroom.tenantId, school.tenantId);

    const second = await applyClassGroupMapping(
      db,
      tenant.id,
      `Class: ${school.name} / Grade 4`,
    );
    assert.equal(second.ok, true);
    if (!second.ok) throw new Error(`class mapping failed: ${second.reason}`);
    assert.equal(second.created, false);
    assert.equal(second.classroom.id, first.classroom.id);

    const rows = await db.select().from(classrooms).where(eq(classrooms.schoolId, school.id));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].tenantId, school.tenantId);
  } finally {
    if (schoolId) {
      await db.delete(classrooms).where(eq(classrooms.schoolId, schoolId));
      await db.delete(schools).where(eq(schools.id, schoolId));
    }
    await db.delete(tenants).where(eq(tenants.id, tenant.id));
    await teardown(app, db);
  }
});

test("applyUserUpsert: creates, adopts by externalId, refuses escalation", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  const { applyUserUpsert } = await import("../src/services/roster-core");
  try {
    const email = `core-${Date.now()}@roster.test`;
    const created = await applyUserUpsert(db, {
      tenantId: tenant.id,
      email,
      name: "Core Teacher",
      role: "TEACHER",
      externalId: `sis-${Date.now()}`,
      provisionedBy: "sis",
    });
    assert.ok(created.ok && created.created, JSON.stringify(created));

    // Same externalId with a NEW email = same account updated (re-keyed
    // email must not duplicate the user).
    const rekeyed = await applyUserUpsert(db, {
      tenantId: tenant.id,
      email: `renamed-${email}`,
      name: "Core Teacher",
      role: "TEACHER",
      externalId: (created as any).user.externalId,
      provisionedBy: "sis",
    });
    assert.ok(rekeyed.ok && !rekeyed.created);
    assert.equal((rekeyed as any).user.id, (created as any).user.id);
    assert.equal((rekeyed as any).user.email, `renamed-${email}`);

    const escalation = await applyUserUpsert(db, {
      tenantId: tenant.id,
      email: `evil-${email}`,
      name: "Evil",
      role: "PLATFORM_ADMIN",
      provisionedBy: "sis",
    });
    assert.ok(!escalation.ok);
    assert.equal((escalation as any).error.status, 403);
  } finally {
    await teardown(app, db);
  }
});

test("internal roster endpoints: service-token gate + canonical apply + student refusal", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  const { users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  try {
    const sourcedId = `or-${Date.now()}`;
    const email = `pipeline-${Date.now()}@roster.test`;
    const record = {
      sourcedId,
      enabled: true,
      givenName: "Pipe",
      familyName: "Line",
      email,
      primaryRole: "teacher",
      status: "active",
    };

    // No/wrong token → refused.
    const noAuth = await app.inject({
      method: "POST",
      url: "/internal/roster/users/upsert",
      payload: { tenantId: tenant.id, provider: "oneroster", record },
    });
    assert.equal(noAuth.statusCode, 401);

    const ok = await app.inject({
      method: "POST",
      url: "/internal/roster/users/upsert",
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
      payload: { tenantId: tenant.id, provider: "oneroster", record },
    });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal((ok.json() as any).created, true);

    const [row] = await db.select().from(users).where(eq(users.externalId, sourcedId)).limit(1);
    assert.equal(row.role, "TEACHER");
    assert.equal(row.provisionedBy, "sis");

    // IX04 §B2: a student without the district's student-data consent
    // basis is SKIPPED with a 200 (a 4xx would abort the whole SIS run) and
    // nothing is written. The consented path is pinned in
    // ix04-lms-link-user.test.ts.
    const student = await app.inject({
      method: "POST",
      url: "/internal/roster/users/upsert",
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
      payload: {
        tenantId: tenant.id,
        provider: "oneroster",
        record: { ...record, sourcedId: `${sourcedId}-s`, primaryRole: "student" },
      },
    });
    assert.equal(student.statusCode, 200, student.body);
    assert.equal((student.json() as any).skipped, "consent_basis_missing");
    const studentRows = await db.select().from(users).where(eq(users.externalId, `${sourcedId}-s`));
    assert.equal(studentRows.length, 0, "no student account without a consent basis");

    // Soft-deactivate via the writer's deactivate path; reactivation via
    // a fresh upsert (IdP/SIS re-asserting the user).
    const deactivate = await app.inject({
      method: "POST",
      url: "/internal/roster/users/deactivate",
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
      payload: { tenantId: tenant.id, provider: "oneroster", sourcedId, effectiveDate: new Date().toISOString() },
    });
    assert.equal(deactivate.statusCode, 200, deactivate.body);
    const [offRow] = await db.select().from(users).where(eq(users.externalId, sourcedId)).limit(1);
    assert.ok(offRow.deactivatedAt, "soft-deleted, row retained");

    const reupsert = await app.inject({
      method: "POST",
      url: "/internal/roster/users/upsert",
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
      payload: { tenantId: tenant.id, provider: "oneroster", record },
    });
    assert.equal(reupsert.statusCode, 200);
    const [onRow] = await db.select().from(users).where(eq(users.externalId, sourcedId)).limit(1);
    assert.equal(onRow.deactivatedAt, null, "re-asserted user reactivates");
  } finally {
    await teardown(app, db);
  }
});

test("OneRoster enabled:false on upsert maps to deactivation", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  const { users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  try {
    const sourcedId = `or-flag-${Date.now()}`;
    const base = {
      sourcedId,
      givenName: "Flag",
      familyName: "Case",
      email: `flag-${Date.now()}@roster.test`,
      primaryRole: "administrator",
    };
    await app.inject({
      method: "POST",
      url: "/internal/roster/users/upsert",
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
      payload: { tenantId: tenant.id, provider: "oneroster", record: { ...base, enabled: true } },
    });
    const off = await app.inject({
      method: "POST",
      url: "/internal/roster/users/upsert",
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
      payload: { tenantId: tenant.id, provider: "oneroster", record: { ...base, enabled: false } },
    });
    assert.equal(off.statusCode, 200, off.body);
    assert.equal((off.json() as any).deactivated, true);
    const [row] = await db.select().from(users).where(eq(users.externalId, sourcedId)).limit(1);
    assert.equal(row.role, "DISTRICT_ADMIN", "administrator mapped");
    assert.ok(row.deactivatedAt);
  } finally {
    await teardown(app, db);
  }
});

// ---------------------------------------------------------------------------
// Authority invariants of the shared write path: platform staff and in-app
// roles are never taken over by a staff record, an authority change revokes
// the account's sessions in the same transaction, and concurrent producers
// cannot duplicate a person.
// ---------------------------------------------------------------------------

async function rosterFixtures(db: any, tenantId: string) {
  const crypto = await import("node:crypto");
  const { users, sessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const mkUser = async (role: string, extra: Record<string, unknown> = {}) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId,
        email: `${role.toLowerCase()}-${stamp}-${crypto.randomBytes(2).toString("hex")}@roster.test`,
        name: `${role} ${stamp}`,
        role,
        emailVerified: true,
        ...extra,
      } as any)
      .returning();
    return u;
  };
  const mkSession = async (userId: string) => {
    await db.insert(sessions).values({
      userId,
      refreshToken: crypto.randomBytes(24).toString("hex"),
      expiresAt: new Date(Date.now() + 3_600_000),
    } as any);
  };
  const sessionCount = async (userId: string) =>
    (await db.select().from(sessions).where(eq(sessions.userId, userId))).length;
  const readUser = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0];
  return { stamp, mkUser, mkSession, sessionCount, readUser };
}

test("applyUserUpsert: a staff record never takes over platform staff or an in-app role", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  const { applyUserUpsert } = await import("../src/services/roster-core");
  try {
    const { stamp, mkUser, mkSession, sessionCount, readUser } = await rosterFixtures(db, tenant.id);

    // Every platform role, matched by email or by externalId → 403, untouched.
    for (const role of ["SUPPORT", "FINANCE", "SECURITY", "PLATFORM_ADMIN"]) {
      const staff = await mkUser(role, { externalId: `staff-ext-${role}-${stamp}` });
      await mkSession(staff.id);
      for (const key of [{ email: staff.email }, { email: `x-${staff.email}`, externalId: staff.externalId }]) {
        const res = await applyUserUpsert(db, {
          tenantId: tenant.id,
          name: "Roster Takeover",
          role: "DISTRICT_ADMIN",
          provisionedBy: "sis",
          ...key,
        });
        assert.equal(res.ok, false, `${role}: ${JSON.stringify(key)}`);
        assert.equal((res as any).error.status, 403);
      }
      const after = await readUser(staff.id);
      assert.equal(after.role, role);
      assert.equal(after.email, staff.email);
      assert.equal(after.name, staff.name);
      assert.equal(await sessionCount(staff.id), 1, `${role}: sessions untouched`);
    }

    // In-app roles outside the provisionable set → 409 role_conflict. A
    // OneRoster "administrator" record must not promote a SCHOOL_ADMIN.
    for (const role of ["SCHOOL_ADMIN", "SPED_LEAD", "NONPROFIT_ADMIN", "FOUNDATION_ADMIN"]) {
      const account = await mkUser(role, { externalId: `inapp-ext-${role}-${stamp}` });
      await mkSession(account.id);
      for (const key of [{ email: account.email }, { email: `y-${account.email}`, externalId: account.externalId }]) {
        const res = await applyUserUpsert(db, {
          tenantId: tenant.id,
          name: "Roster Promotion",
          role: "DISTRICT_ADMIN",
          provisionedBy: "sis",
          ...key,
        });
        assert.equal(res.ok, false, `${role}: ${JSON.stringify(key)}`);
        assert.equal((res as any).error.status, 409);
        assert.equal((res as any).error.code, "role_conflict");
      }
      const after = await readUser(account.id);
      assert.equal(after.role, role, `${role}: never re-roled`);
      assert.equal(after.email, account.email);
      assert.equal(await sessionCount(account.id), 1);
    }

    // No platform role is provisionable, whichever one is asked for.
    for (const role of ["SUPPORT", "SALES", "ENGINEERING", "SECURITY", "PLATFORM_ADMIN"]) {
      const res = await applyUserUpsert(db, {
        tenantId: tenant.id,
        email: `mint-${role.toLowerCase()}-${stamp}@roster.test`,
        name: "Minted",
        role,
        provisionedBy: "scim",
      });
      assert.equal(res.ok, false);
      assert.equal((res as any).error.status, 403, role);
    }
  } finally {
    await teardown(app, db);
  }
});

test("applyUserUpsert: role / email change and reactivation revoke sessions; an unchanged re-sync does not", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  const { applyUserUpsert } = await import("../src/services/roster-core");
  try {
    const { stamp, mkSession, sessionCount, readUser } = await rosterFixtures(db, tenant.id);
    const externalId = `sess-ext-${stamp}`;
    const email = `sess-${stamp}@roster.test`;
    const base = { tenantId: tenant.id, name: "Session Teacher", externalId, provisionedBy: "sis" };

    const created = await applyUserUpsert(db, { ...base, email, role: "TEACHER" });
    assert.ok(created.ok && created.created, JSON.stringify(created));
    const id = (created as any).user.id;
    assert.equal((created as any).user.emailVerified, true);
    await mkSession(id);

    // Same record again: nothing about the account's authority changed.
    const same = await applyUserUpsert(db, { ...base, email, role: "TEACHER" });
    assert.ok(same.ok && !same.created);
    assert.equal(await sessionCount(id), 1, "an unchanged re-sync logs nobody out");
    assert.equal((await readUser(id)).emailVerified, true);

    // An address stored in mixed case being normalized is not an email change.
    const { users: usersTable } = await import("@aivo/db");
    const { eq: eqOp } = await import("drizzle-orm");
    await db.update(usersTable).set({ email: email.toUpperCase() }).where(eqOp(usersTable.id, id));
    const normalized = await applyUserUpsert(db, { ...base, email, role: "TEACHER" });
    assert.ok(normalized.ok);
    assert.equal((await readUser(id)).email, email);
    assert.equal((await readUser(id)).emailVerified, true);
    assert.equal(await sessionCount(id), 1, "case normalization logs nobody out");

    // Role change.
    const promoted = await applyUserUpsert(db, { ...base, email, role: "DISTRICT_ADMIN" });
    assert.ok(promoted.ok);
    assert.equal((await readUser(id)).role, "DISTRICT_ADMIN");
    assert.equal(await sessionCount(id), 0, "a role change revokes sessions");

    // Email change.
    await mkSession(id);
    const moved = await applyUserUpsert(db, { ...base, email: `moved-${email}`, role: "DISTRICT_ADMIN" });
    assert.ok(moved.ok);
    const afterMove = await readUser(id);
    assert.equal(afterMove.email, `moved-${email}`);
    assert.equal(afterMove.emailVerified, false, "a new address is unverified");
    assert.equal(await sessionCount(id), 0, "an email change revokes sessions");

    // Reactivation by re-assertion: a session that outlived the deactivation dies.
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, id));
    await mkSession(id);
    const back = await applyUserUpsert(db, { ...base, email: `moved-${email}`, role: "DISTRICT_ADMIN" });
    assert.ok(back.ok);
    assert.equal((await readUser(id)).deactivatedAt, null);
    assert.equal(await sessionCount(id), 0);
  } finally {
    await teardown(app, db);
  }
});

test("applyUserUpsert: concurrent producers creating the same person yield one account", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  const { applyUserUpsert } = await import("../src/services/roster-core");
  const { users } = await import("@aivo/db");
  const { and, eq, sql } = await import("drizzle-orm");
  try {
    // Open the pool's connections first: with cold connections the first
    // transaction commits before the others have even connected, and the
    // race this test exists for never happens.
    await Promise.all(Array.from({ length: 6 }, () => db.execute(sql`select pg_sleep(0.05)`)));
    const email = `race-${Date.now()}@roster.test`;
    const results = await Promise.all(
      ["sis", "scim", "csv", "sis", "scim", "csv"].map((provisionedBy) =>
        applyUserUpsert(db, { tenantId: tenant.id, email, name: "Race Teacher", role: "TEACHER", provisionedBy }),
      ),
    );
    assert.ok(results.every((r) => r.ok), JSON.stringify(results));
    assert.equal(results.filter((r) => r.ok && r.created).length, 1, "exactly one producer creates");
    const rows = await db.select().from(users).where(and(eq(users.tenantId, tenant.id), eq(users.email, email)));
    assert.equal(rows.length, 1, "no duplicate account");
  } finally {
    await teardown(app, db);
  }
});

test("applyUserDeactivate: revokes sessions, refuses platform staff, and applies the staff-record rule only when asked", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  const { applyUserDeactivate, CHILD_ACCOUNT_ROLES } = await import("../src/services/roster-core");
  try {
    const { stamp, mkUser, mkSession, sessionCount, readUser } = await rosterFixtures(db, tenant.id);

    const teacher = await mkUser("TEACHER", { externalId: `off-ext-${stamp}` });
    await mkSession(teacher.id);
    await mkSession(teacher.id);
    const off = await applyUserDeactivate(db, { tenantId: tenant.id, externalId: teacher.externalId, staffRecord: true });
    assert.ok(off.ok, JSON.stringify(off));
    assert.ok((await readUser(teacher.id)).deactivatedAt);
    assert.equal(await sessionCount(teacher.id), 0, "deactivation revokes every session");

    // Idempotent repeat also clears a session that predates this guarantee.
    await mkSession(teacher.id);
    const again = await applyUserDeactivate(db, { tenantId: tenant.id, userId: teacher.id });
    assert.ok(again.ok);
    assert.equal(await sessionCount(teacher.id), 0);

    // Platform staff: refused for every caller, untouched.
    for (const role of ["CUSTOMER_CARE", "DEVOPS", "PLATFORM_ADMIN"]) {
      const staff = await mkUser(role);
      await mkSession(staff.id);
      for (const input of [{ userId: staff.id }, { email: staff.email, staffRecord: true }]) {
        const res = await applyUserDeactivate(db, { tenantId: tenant.id, ...input });
        assert.equal(res.ok, false);
        assert.equal((res as any).error.status, 403, role);
      }
      assert.equal((await readUser(staff.id)).deactivatedAt, null);
      assert.equal(await sessionCount(staff.id), 1);
    }

    // A staff record that finds an in-app role by key is refused…
    const schoolAdmin = await mkUser("SCHOOL_ADMIN", { externalId: `sa-ext-${stamp}` });
    await mkSession(schoolAdmin.id);
    const byRecord = await applyUserDeactivate(db, {
      tenantId: tenant.id,
      externalId: schoolAdmin.externalId,
      refuseRoles: CHILD_ACCOUNT_ROLES,
      staffRecord: true,
    });
    assert.equal(byRecord.ok, false);
    assert.equal((byRecord as any).error.code, "role_conflict");
    assert.equal((await readUser(schoolAdmin.id)).deactivatedAt, null);
    assert.equal(await sessionCount(schoolAdmin.id), 1);

    // …while the student path (a LEARNER, by id, no staff-record rule) still
    // deactivates and revokes — the SIS `enabled:false` student contract.
    const learner = await mkUser("LEARNER", { email: null, externalId: `stu-ext-${stamp}` });
    await mkSession(learner.id);
    const student = await applyUserDeactivate(db, { tenantId: tenant.id, userId: learner.id });
    assert.ok(student.ok, JSON.stringify(student));
    assert.ok((await readUser(learner.id)).deactivatedAt);
    assert.equal(await sessionCount(learner.id), 0);

    // Wrong tenant never matches.
    const { tenants } = await import("@aivo/db");
    const [other] = await db
      .insert(tenants)
      .values({ name: `Roster Core Other ${stamp}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const cross = await applyUserDeactivate(db, { tenantId: other.id, userId: schoolAdmin.id });
    assert.equal(cross.ok, false);
    assert.equal((cross as any).error.status, 404);
  } finally {
    await teardown(app, db);
  }
});

test("internal roster: a staff enabled:false record never switches off an in-app role; a removed staff member loses sessions", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  try {
    const { stamp, mkUser, mkSession, sessionCount, readUser } = await rosterFixtures(db, tenant.id);
    const post = (url: string, payload: unknown) =>
      app.inject({ method: "POST", url, headers: { authorization: `Bearer ${SERVICE_TOKEN}` }, payload: payload as any });

    const schoolAdmin = await mkUser("SCHOOL_ADMIN", { externalId: `ir-sa-${stamp}` });
    await mkSession(schoolAdmin.id);
    const refused = await post("/internal/roster/users/upsert", {
      tenantId: tenant.id,
      provider: "oneroster",
      record: {
        sourcedId: schoolAdmin.externalId,
        enabled: false,
        email: schoolAdmin.email,
        primaryRole: "administrator",
      },
    });
    assert.equal(refused.statusCode, 409, refused.body);
    assert.deepEqual(refused.json(), { error: "role_conflict" });
    assert.equal((await readUser(schoolAdmin.id)).deactivatedAt, null);
    assert.equal(await sessionCount(schoolAdmin.id), 1);

    // The same record as an upsert must not promote the school admin either.
    const promote = await post("/internal/roster/users/upsert", {
      tenantId: tenant.id,
      provider: "oneroster",
      record: {
        sourcedId: schoolAdmin.externalId,
        enabled: true,
        givenName: "School",
        familyName: "Admin",
        email: schoolAdmin.email,
        primaryRole: "administrator",
      },
    });
    assert.equal(promote.statusCode, 409, promote.body);
    assert.equal((await readUser(schoolAdmin.id)).role, "SCHOOL_ADMIN");

    // A provisionable staff member removed from the roster is deactivated
    // and signed out.
    const teacher = await mkUser("TEACHER", { externalId: `ir-t-${stamp}` });
    await mkSession(teacher.id);
    const removed = await post("/internal/roster/users/deactivate", {
      tenantId: tenant.id,
      provider: "oneroster",
      sourcedId: teacher.externalId,
      effectiveDate: new Date().toISOString(),
    });
    assert.equal(removed.statusCode, 200, removed.body);
    assert.ok((await readUser(teacher.id)).deactivatedAt);
    assert.equal(await sessionCount(teacher.id), 0);
  } finally {
    await teardown(app, db);
  }
});

test("internal roster: a SIS student enabled:false record and the generic deactivate still switch a LEARNER off, and sign it out", { skip: SKIP }, async () => {
  const { app, db, tenant } = await bootstrap();
  try {
    const { stamp, mkUser, mkSession, sessionCount, readUser } = await rosterFixtures(db, tenant.id);
    const post = (url: string, payload: unknown) =>
      app.inject({ method: "POST", url, headers: { authorization: `Bearer ${SERVICE_TOKEN}` }, payload: payload as any });

    // The student path targets a LEARNER on purpose: the staff-record rule
    // (a non-provisionable match is a 409) must never reach it.
    const student = await mkUser("LEARNER", { email: null, externalId: `ir-stu-${stamp}` });
    await mkSession(student.id);
    await mkSession(student.id);
    const off = await post("/internal/roster/users/upsert", {
      tenantId: tenant.id,
      provider: "oneroster",
      record: { sourcedId: student.externalId, enabled: false, primaryRole: "student" },
    });
    assert.equal(off.statusCode, 200, off.body);
    assert.deepEqual(off.json(), { ok: true, userId: student.id, deactivated: true });
    assert.ok((await readUser(student.id)).deactivatedAt);
    assert.equal(await sessionCount(student.id), 0, "a deactivated student is signed out");

    // A student removed from the roster arrives on the generic deactivate.
    const removed = await mkUser("LEARNER", { email: null, externalId: `ir-stu-removed-${stamp}` });
    await mkSession(removed.id);
    const gone = await post("/internal/roster/users/deactivate", {
      tenantId: tenant.id,
      provider: "oneroster",
      sourcedId: removed.externalId,
      effectiveDate: new Date().toISOString(),
    });
    assert.equal(gone.statusCode, 200, gone.body);
    assert.ok((await readUser(removed.id)).deactivatedAt);
    assert.equal(await sessionCount(removed.id), 0);

    // A STAFF record that collides with a child's account still cannot
    // switch it off (IX04), and platform staff are refused on every route.
    const family = await mkUser("PARENT", { externalId: `ir-fam-${stamp}` });
    await mkSession(family.id);
    const collide = await post("/internal/roster/users/upsert", {
      tenantId: tenant.id,
      provider: "oneroster",
      record: { sourcedId: family.externalId, enabled: false, email: family.email, primaryRole: "teacher" },
    });
    assert.equal(collide.statusCode, 409, collide.body);
    assert.equal((await readUser(family.id)).deactivatedAt, null);
    assert.equal(await sessionCount(family.id), 1);

    const staff = await mkUser("SUPPORT", { externalId: `ir-staff-${stamp}` });
    await mkSession(staff.id);
    for (const [url, payload] of [
      ["/internal/roster/users/deactivate", { tenantId: tenant.id, sourcedId: staff.externalId }],
      [
        "/internal/roster/users/upsert",
        {
          tenantId: tenant.id,
          provider: "oneroster",
          record: { sourcedId: staff.externalId, enabled: false, email: staff.email, primaryRole: "teacher" },
        },
      ],
      [
        "/internal/roster/users/upsert",
        {
          tenantId: tenant.id,
          provider: "oneroster",
          record: { sourcedId: staff.externalId, enabled: true, email: staff.email, primaryRole: "administrator" },
        },
      ],
    ] as const) {
      const res = await post(url, payload);
      assert.equal(res.statusCode, 403, `${url}: ${res.body}`);
    }
    const untouched = await readUser(staff.id);
    assert.equal(untouched.role, "SUPPORT");
    assert.equal(untouched.deactivatedAt, null);
    assert.equal(await sessionCount(staff.id), 1);
  } finally {
    await teardown(app, db);
  }
});
