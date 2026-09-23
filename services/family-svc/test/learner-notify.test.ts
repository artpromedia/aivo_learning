/**
 * "Get my adult" (design handoff D5).
 *
 * The gate half runs anywhere: LEARNER tokens only, self only, and the reason
 * is a closed enum with no room for anything a child typed. The Postgres half
 * proves the row an adult actually sees, and that the response is
 * unambiguous about acceptance so an offline client can queue honestly.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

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
      assert.equal(body.urgency, "high");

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
      assert.equal(help.json().urgency, "normal");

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
