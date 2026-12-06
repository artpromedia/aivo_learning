/**
 * "Get my adult" (design handoff D5).
 *
 * The gate half runs anywhere: LEARNER tokens only, self only, and the reason
 * is a closed enum with no room for anything a child typed. The Postgres half
 * proves the row an adult actually sees, and that the response is
 * unambiguous about acceptance so an offline client can queue honestly.
 */
import { after, test } from "node:test";
import { cleanupTenants } from "./cleanup-tenants.js";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const CREATED_TENANTS: string[] = [];
after(async () => {
  if (SKIP || CREATED_TENANTS.length === 0) return;
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    await cleanupTenants(db, CREATED_TENANTS);
  } finally {
    await closeDb(db);
  }
});

const LEARNER_ROW_ID = "77777777-7777-4777-8777-777777777777";
const OTHER_LEARNER_ID = "88888888-8888-4888-8888-888888888888";

async function buildStubApp() {
  const Fastify = (await import("fastify")).default;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerLearnerNotifyRoutes } = await import("../src/routes/learner-notify.js");
  const app = Fastify({ logger: false });
  // Every case below is answered before a query runs.
  (app as unknown as { db: unknown }).db = {
    select() {
      throw new Error("no query should run on a refused request");
    },
  };
  await registerLearnerNotifyRoutes(app as never);
  await app.ready();
  return app;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

async function learnerAuth(rowId = LEARNER_ROW_ID) {
  const token = await tokenFor({
    sub: "99999999-9999-4999-8999-999999999999",
    role: "LEARNER",
    tenantId: "tenant-demo",
    learnerId: rowId,
  });
  return { authorization: `Bearer ${token}` };
}

test("notify: 401 without a token", async () => {
  const app = await buildStubApp();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/family/notify",
      payload: { learnerId: LEARNER_ROW_ID, reason: "get_my_adult" },
    });
    assert.equal(res.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("notify: only a LEARNER token may use it", async () => {
  const app = await buildStubApp();
  try {
    const token = await tokenFor({
      sub: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      role: "PARENT",
      tenantId: "tenant-demo",
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/family/notify",
      headers: { authorization: `Bearer ${token}` },
      payload: { learnerId: LEARNER_ROW_ID, reason: "get_my_adult" },
    });
    assert.equal(res.statusCode, 403);
  } finally {
    await app.close();
  }
});

test("notify: the reason is a closed enum, free text is refused", async () => {
  const app = await buildStubApp();
  const headers = await learnerAuth();
  try {
    // The route schema pins the enum, so most of these never reach the
    // handler; both layers refuse, and neither ever stores the string.
    for (const reason of ["", "help me please, my head hurts", "GET_MY_ADULT", "urgent"]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/family/notify",
        headers,
        payload: { learnerId: LEARNER_ROW_ID, reason },
      });
      assert.equal(res.statusCode, 400, `${reason} should be refused`);
      assert.equal(typeof (res.json() as { error?: unknown }).error, "string");
    }
    const noLearner = await app.inject({
      method: "POST",
      url: "/api/family/notify",
      headers,
      payload: { reason: "get_my_adult" },
    });
    assert.equal(noLearner.statusCode, 400);
  } finally {
    await app.close();
  }
});

test("notify: a learner cannot summon another learner's adult", async () => {
  const app = await buildStubApp();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/family/notify",
      headers: await learnerAuth(LEARNER_ROW_ID),
      payload: { learnerId: OTHER_LEARNER_ID, reason: "get_my_adult" },
    });
    assert.equal(res.statusCode, 403, res.payload);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Against Postgres
// ---------------------------------------------------------------------------

async function bootstrapDb() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerNotifyRoutes } = await import("../src/routes/learner-notify.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerNotifyRoutes(app);
  await app.ready();
  return { app, db };
}

test(
  "notify: a learner-token request lands in the owning parent's inbox",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrapDb();
    const { eq } = await import("drizzle-orm");
    const { tenants, users, learners, parentNotifications } = await import("@aivo/db");
    const stamp = Date.now();

    const [t] = await db
      .insert(tenants)
      .values({ name: `notify-${stamp}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name: "P",
        role: "PARENT",
        email: `notify-p-${stamp}@test.local`,
      } as any)
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "Sam", role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Sam" } as any)
      .returning();

    try {
      // Pin-login shape: sub is the learner's users.id, not the learners row.
      const headers = {
        authorization: `Bearer ${await tokenFor({ sub: learnerUser.id, role: "LEARNER", tenantId: t.id })}`,
      };

      const res = await app.inject({
        method: "POST",
        url: "/api/family/notify",
        headers,
        payload: { learnerId: learner.id, reason: "get_my_adult" },
      });
      assert.equal(res.statusCode, 201, res.payload);
      const body = res.json() as {
        requestId: string;
        accepted: boolean;
        reason: string;
        urgency: string;
      };
      assert.ok(body.requestId);
      assert.equal(body.accepted, true, "acceptance is explicit, never inferred");
      assert.equal(body.reason, "get_my_adult");
      assert.equal(body.urgency, "immediate");

      const rows = await db
        .select()
        .from(parentNotifications)
        .where(eq(parentNotifications.learnerId, learner.id));
      assert.equal(rows.length, 1);
      assert.equal(rows[0].id, body.requestId);
      assert.equal(rows[0].parentId, parent.id);
      assert.equal(rows[0].type, "learner_adult_request");
      assert.equal(rows[0].urgency, "high");
      assert.ok(rows[0].title.includes("Sam"));
      // The request carries no reason text at all, only the closed key.
      assert.equal(rows[0].body, null);

      // A softer ask is recorded at normal urgency, still with no free text.
      const help = await app.inject({
        method: "POST",
        url: "/api/family/notify",
        headers,
        payload: { learnerId: learner.id, reason: "need_help" },
      });
      assert.equal(help.statusCode, 201, help.payload);
      assert.equal(help.json().urgency, "soon");

      const all = await db
        .select()
        .from(parentNotifications)
        .where(eq(parentNotifications.learnerId, learner.id));
      assert.equal(all.length, 2);

      // Another learner in the same tenant cannot summon this learner's adult.
      const [otherUser] = await db
        .insert(users)
        .values({ tenantId: t.id, name: "Other", role: "LEARNER" } as any)
        .returning();
      await db
        .insert(learners)
        .values({ tenantId: t.id, userId: otherUser.id, parentId: parent.id, name: "Other" } as any)
        .returning();
      const cross = await app.inject({
        method: "POST",
        url: "/api/family/notify",
        headers: {
          authorization: `Bearer ${await tokenFor({ sub: otherUser.id, role: "LEARNER", tenantId: t.id })}`,
        },
        payload: { learnerId: learner.id, reason: "get_my_adult" },
      });
      assert.equal(cross.statusCode, 403, cross.payload);
    } finally {
      await app.close();
    }
  },
);

// ---------------------------------------------------------------------------
// D7 routing (special-needs DV1 / DV13): school context, fallback, urgency
// ---------------------------------------------------------------------------

async function bootstrapRoutingDb() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerNotifyRoutes } = await import("../src/routes/learner-notify.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const staffDeliveries: Array<{ userId: string; role: string; type: string; urgency: string; title: string }> = [];
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerNotifyRoutes(app, {
    deliverStaffAlert: async (d) => {
      staffDeliveries.push({ userId: d.recipient.userId, role: d.recipient.role, type: d.type, urgency: d.urgency, title: d.title });
      return crypto.randomUUID();
    },
  });
  await app.ready();
  return { app, db, staffDeliveries };
}

async function seedSchoolLearner(
  db: any,
  opts: { withParent: boolean; withTeacher: boolean; withCaseManager: boolean; enrolled?: boolean },
) {
  const { tenants, users, learners, schools, classrooms, classroomEnrollments, spedIepPlans, spedTeamMemberships } =
    await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `d7-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  CREATED_TENANTS.push(t.id);
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `School ${stamp}`, state: "Iowa" } as any).returning();
  const mk = async (role: string, name: string) =>
    (
      await db
        .insert(users)
        .values({ tenantId: t.id, name, role, email: `${role.toLowerCase()}-${stamp}@test.local`, schoolId: school.id } as any)
        .returning()
    )[0];
  // learners.parent_id is NOT NULL: a school-rostered learner without a family
  // account carries a placeholder parent with no email (roster-core.ts).
  const parent = opts.withParent
    ? await mk("PARENT", "Pat Parent")
    : (await db.insert(users).values({ tenantId: t.id, name: "Ari Family", role: "PARENT", schoolId: school.id } as any).returning())[0];
  const teacher = opts.withTeacher ? await mk("TEACHER", "Ms Rivera") : null;
  const caseManager = opts.withCaseManager ? await mk("CASE_MANAGER", "Mr Okafor") : null;
  const schoolAdmin = await mk("SCHOOL_ADMIN", "Front Office");
  const [learnerUser] = await db.insert(users).values({ tenantId: t.id, name: "Ari", role: "LEARNER" } as any).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Ari" } as any)
    .returning();
  if (opts.enrolled !== false) {
    const [room] = await db
      .insert(classrooms)
      .values({ tenantId: t.id, schoolId: school.id, name: "Room 4", teacherId: teacher?.id ?? null } as any)
      .returning();
    await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: learner.id } as any);
  }
  if (caseManager) {
    const districtId = crypto.randomUUID();
    const [plan] = await db
      .insert(spedIepPlans)
      .values({ tenantId: t.id, districtId, schoolId: school.id, learnerId: learner.id, lifecycleState: "active", createdBy: caseManager.id } as any)
      .returning();
    await db.insert(spedTeamMemberships).values({
      tenantId: t.id,
      districtId,
      schoolId: school.id,
      learnerId: learner.id,
      planId: plan.id,
      personId: caseManager.id,
      role: "case_manager",
      relationshipBasis: "assigned case manager",
      createdBy: caseManager.id,
    } as any);
  }
  const headers = {
    authorization: `Bearer ${await tokenFor({ sub: learnerUser.id, role: "LEARNER", tenantId: t.id })}`,
  };
  return { learner, parent, teacher, caseManager, schoolAdmin, headers };
}

test(
  "adult alerts recorded at home retain school custody for a learner enrolled only through a class",
  { skip: SKIP },
  async () => {
    const { createDb, closeDb, learnerAdultAlerts } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { recordAdultAlert } = await import("../src/routes/learner-notify.js");
    const db = createDb(process.env.DATABASE_URL!);
    try {
      const s = await seedSchoolLearner(db, { withParent: true, withTeacher: false, withCaseManager: false });
      assert.equal(s.learner.schoolId, null);
      const id = await recordAdultAlert(db, {
        tenantId: s.learner.tenantId,
        learnerId: s.learner.id,
        requestKey: crypto.randomUUID(),
        reason: "get_my_adult",
        urgency: "immediate",
        context: "home",
      });
      assert.ok(id);
      const [alert] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, id));
      assert.equal(alert?.context, "home");
      assert.equal(alert?.serviceContext, "school");
      assert.equal(alert?.schoolId, s.schoolAdmin.schoolId);
      assert.equal(alert?.jurisdiction, "US-IA");
    } finally {
      await closeDb(db);
    }
  },
);

test(
  "notify (D7): in a school session the teacher, the case manager and the parent are all told",
  { skip: SKIP },
  async () => {
    const { app, db, staffDeliveries } = await bootstrapRoutingDb();
    try {
      const s = await seedSchoolLearner(db, { withParent: true, withTeacher: true, withCaseManager: true });
      const res = await app.inject({
        method: "POST",
        url: "/api/family/notify",
        headers: s.headers,
        payload: { learnerId: s.learner.id, reason: "get_my_adult" },
      });
      assert.equal(res.statusCode, 201, res.payload);
      const body = res.json() as { deliveredTo: Array<{ role: string; name: string | null }>; urgency: string };
      assert.deepEqual(body.deliveredTo.map((d) => d.role).sort(), ["case_manager", "parent", "supervising_teacher"]);
      assert.ok(body.deliveredTo.some((d) => d.name === "Ms Rivera"));
      assert.deepEqual(staffDeliveries.map((d) => d.userId).sort(), [s.caseManager.id, s.teacher.id].sort());
      // The school admin is a fallback only, never paged when someone closer was told.
      assert.ok(!staffDeliveries.some((d) => d.userId === s.schoolAdmin.id));
      // DB-07: the alert and every adult it was meant for are on file, in contract names.
      const { eq } = await import("drizzle-orm");
      const { learnerAdultAlerts, learnerAdultAlertRecipients } = await import("@aivo/db");
      const alerts = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.learnerId, s.learner.id));
      assert.equal(alerts.length, 1);
      assert.equal(alerts[0].id, (body as any).alertId);
      assert.equal(alerts[0].jurisdiction, "US-IA");
      assert.equal(alerts[0].serviceContext, "school");
      assert.deepEqual(
        { reason: alerts[0].reason, urgency: alerts[0].urgency, context: alerts[0].context, source: alerts[0].sourceService },
        { reason: "get_my_adult", urgency: "immediate", context: "school_session", source: "family-svc" },
      );
      const told = await db.select().from(learnerAdultAlertRecipients).where(eq(learnerAdultAlertRecipients.alertId, alerts[0].id));
      assert.deepEqual(told.map((r: any) => `${r.role}:${r.status}`).sort(), ["case_manager:sent", "parent:sent", "supervising_teacher:sent"]);
    } finally {
      await app.close();
    }
  },
);

test(
  "notify (D7): a school-enrolled learner with no parent account is never told 'no adult'",
  { skip: SKIP },
  async () => {
    const { app, db, staffDeliveries } = await bootstrapRoutingDb();
    try {
      const s = await seedSchoolLearner(db, { withParent: false, withTeacher: true, withCaseManager: false });
      const res = await app.inject({
        method: "POST",
        url: "/api/family/notify",
        headers: s.headers,
        payload: { learnerId: s.learner.id, reason: "get_my_adult" },
      });
      assert.equal(res.statusCode, 201, res.payload);
      assert.deepEqual((res.json() as any).deliveredTo.map((d: any) => d.role), ["supervising_teacher"]);
      assert.equal(staffDeliveries[0]?.userId, s.teacher.id);
    } finally {
      await app.close();
    }
  },
);

test(
  "notify (D7): with nobody else on file the school's designated contact is told",
  { skip: SKIP },
  async () => {
    const { app, db, staffDeliveries } = await bootstrapRoutingDb();
    try {
      const s = await seedSchoolLearner(db, { withParent: false, withTeacher: false, withCaseManager: false });
      const res = await app.inject({
        method: "POST",
        url: "/api/family/notify",
        headers: s.headers,
        payload: { learnerId: s.learner.id, reason: "unresponsive" },
      });
      assert.equal(res.statusCode, 201, res.payload);
      assert.deepEqual((res.json() as any).deliveredTo.map((d: any) => d.role), ["school_contact"]);
      assert.equal(staffDeliveries[0]?.userId, s.schoolAdmin.id);
      assert.equal(staffDeliveries[0]?.urgency, "high");
      assert.equal(staffDeliveries[0]?.type, "learner_unresponsive");
    } finally {
      await app.close();
    }
  },
);

test(
  "notify (D7): a learner outside school with no adult on file still gets an honest 409",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrapRoutingDb();
    try {
      const s = await seedSchoolLearner(db, { withParent: false, withTeacher: false, withCaseManager: false, enrolled: false });
      const res = await app.inject({
        method: "POST",
        url: "/api/family/notify",
        headers: s.headers,
        payload: { learnerId: s.learner.id, reason: "get_my_adult" },
      });
      assert.equal(res.statusCode, 409, res.payload);
      assert.equal((res.json() as any).error, "no_adult_to_notify");
    } finally {
      await app.close();
    }
  },
);

test(
  "notify (D7): break, too loud and quiet are lower urgency than get_my_adult; feel_sick is high",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrapRoutingDb();
    const { eq } = await import("drizzle-orm");
    const { parentNotifications } = await import("@aivo/db");
    try {
      const s = await seedSchoolLearner(db, { withParent: true, withTeacher: false, withCaseManager: false, enrolled: false });
      const expected: Record<string, string> = {
        break: "soon",
        too_hard: "soon",
        too_loud: "soon",
        quiet: "soon",
        i_feel_bad: "soon",
        feel_sick: "immediate",
        get_my_adult: "immediate",
      };
      for (const [reason, urgency] of Object.entries(expected)) {
        const res = await app.inject({
          method: "POST",
          url: "/api/family/notify",
          headers: s.headers,
          payload: { learnerId: s.learner.id, reason },
        });
        assert.equal(res.statusCode, 201, `${reason}: ${res.payload}`);
        assert.equal((res.json() as any).urgency, urgency, reason);
      }
      const rows = await db.select().from(parentNotifications).where(eq(parentNotifications.learnerId, s.learner.id));
      assert.equal(rows.length, Object.keys(expected).length);
      // No row ever carries anything the child said.
      assert.ok(rows.every((r: any) => r.body === null));
    } finally {
      await app.close();
    }
  },
);

test(
  "notify (D7): a named school nurse hears feel_sick and unresponsive at school, not a break request",
  { skip: SKIP },
  async () => {
    const { app, db, staffDeliveries } = await bootstrapRoutingDb();
    try {
      const { schoolSafeguardingContacts, users } = await import("@aivo/db");
      const s = await seedSchoolLearner(db, { withParent: true, withTeacher: true, withCaseManager: false });
      const [nurse] = await db
        .insert(users)
        .values({ tenantId: s.learner.tenantId, name: "Nurse Joy", role: "TEACHER", email: `nurse-${Date.now()}@test.local`, schoolId: s.schoolAdmin.schoolId } as any)
        .returning();
      await db.insert(schoolSafeguardingContacts).values({
        tenantId: s.learner.tenantId,
        schoolId: s.schoolAdmin.schoolId,
        userId: nurse.id,
        role: "school_nurse",
        namedBy: s.schoolAdmin.id,
      });
      const sick = await app.inject({ method: "POST", url: "/api/family/notify", headers: s.headers, payload: { learnerId: s.learner.id, reason: "feel_sick" } });
      assert.equal(sick.statusCode, 201, sick.payload);
      assert.ok((sick.json() as any).deliveredTo.some((d: any) => d.role === "school_nurse"));
      assert.ok(staffDeliveries.some((d) => d.userId === nurse.id && d.role === "school_nurse"));
      const before = staffDeliveries.length;
      const brk = await app.inject({ method: "POST", url: "/api/family/notify", headers: s.headers, payload: { learnerId: s.learner.id, reason: "break" } });
      assert.equal(brk.statusCode, 201, brk.payload);
      assert.ok(!(brk.json() as any).deliveredTo.some((d: any) => d.role === "school_nurse"));
      assert.ok(staffDeliveries.slice(before).every((d) => d.userId !== nurse.id));
    } finally {
      await app.close();
    }
  },
);
