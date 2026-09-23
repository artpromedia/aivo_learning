/**
 * Accommodation change requests (design handoff D4).
 *
 * The gate half runs anywhere: a learner may only file for themself, the
 * enums are closed, and nothing free-text is accepted. The lifecycle half
 * runs against Postgres and proves the part that actually matters: a parent
 * approval of a remove_support request is the ONLY thing that flips the
 * stored accommodation, and it flips exactly one key.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

const LEARNER_ROW_ID = "44444444-4444-4444-8444-444444444444";
const OTHER_LEARNER_ID = "55555555-5555-4555-8555-555555555555";

async function buildStubApp() {
  const Fastify = (await import("fastify")).default;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerAccommodationRequestRoutes } = await import(
    "../src/routes/accommodation-requests.js"
  );
  const app = Fastify({ logger: false });
  // Every assertion below is answered before a query runs; a stub that throws
  // if it is ever touched keeps that honest.
  (app as unknown as { db: unknown }).db = {
    select() {
      throw new Error("no query should run on a refused request");
    },
  };
  await registerAccommodationRequestRoutes(app as never);
  await app.ready();
  return app;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

/** A learner token shaped like pin-login: sub is the users.id, claim is the row. */
async function learnerAuth(rowId = LEARNER_ROW_ID) {
  const token = await tokenFor({
    sub: "66666666-6666-4666-8666-666666666666",
    role: "LEARNER",
    tenantId: "tenant-demo",
    learnerId: rowId,
  });
  return { authorization: `Bearer ${token}` };
}

test("accommodation request: 401 without a token", async () => {
  const app = await buildStubApp();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/family/accommodation-change-request",
      payload: { learnerId: LEARNER_ROW_ID, kind: "remove_support", field: "readAloud" },
    });
    assert.equal(res.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("accommodation request: a learner cannot file against another learner", async () => {
  const app = await buildStubApp();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/family/accommodation-change-request",
      headers: await learnerAuth(LEARNER_ROW_ID),
      payload: { learnerId: OTHER_LEARNER_ID, kind: "remove_support", field: "readAloud" },
    });
    assert.equal(res.statusCode, 403, res.payload);
  } finally {
    await app.close();
  }
});

test("accommodation request: the enums are closed and nothing free-text is accepted", async () => {
  const app = await buildStubApp();
  const headers = await learnerAuth();
  const post = (payload: Record<string, unknown>) =>
    app.inject({
      method: "POST",
      url: "/api/family/accommodation-change-request",
      headers,
      payload,
    });
  try {
    assert.equal((await post({ kind: "remove_support", field: "readAloud" })).statusCode, 400);
    assert.equal(
      (await post({ learnerId: LEARNER_ROW_ID, kind: "make_it_stop", field: "readAloud" }))
        .statusCode,
      400,
    );
    assert.equal(
      (await post({ learnerId: LEARNER_ROW_ID, kind: "other", field: "somethingElse" })).statusCode,
      400,
    );
    // A removal must name a field an approval can actually flip.
    assert.equal(
      (await post({ learnerId: LEARNER_ROW_ID, kind: "remove_support", field: "responseMethod" }))
        .statusCode,
      400,
    );
    // A method change must name a method field.
    assert.equal(
      (await post({ learnerId: LEARNER_ROW_ID, kind: "change_method", field: "readAloud" }))
        .statusCode,
      400,
    );
    // Free text where a closed key belongs is refused outright.
    const freeText = await post({
      learnerId: LEARNER_ROW_ID,
      kind: "remove_support",
      field: "readAloud",
      detailKey: "it makes me feel stupid in front of everyone",
    });
    assert.equal(freeText.statusCode, 400, freeText.payload);
    assert.deepEqual(freeText.json(), { error: "Invalid detailKey" });
  } finally {
    await app.close();
  }
});

function chainOver(rows: Array<Record<string, unknown>>) {
  const chain = {
    where: () => chain,
    orderBy: () => chain,
    limit: async () => rows,
    then: (resolve: (value: unknown[]) => void) => resolve(rows),
  };
  return chain;
}

/**
 * A read-only stub for the list route: learners lookups are answered in call
 * order so the users.id-to-learners.id resolution can be exercised.
 */
async function buildReadStubApp(state: {
  learnersByCall: Array<Array<Record<string, unknown>>>;
  requests: Array<Record<string, unknown>>;
  users?: Array<Record<string, unknown>>;
}) {
  const Fastify = (await import("fastify")).default;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerAccommodationRequestRoutes } = await import(
    "../src/routes/accommodation-requests.js"
  );
  const app = Fastify({ logger: false });
  let learnersCall = 0;
  (app as unknown as { db: unknown }).db = {
    transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ select: () => ({ from: () => chainOver([]) }) }),
    select: () => ({
      from(table: unknown) {
        const name = String((table as Record<symbol, unknown>)?.[Symbol.for("drizzle:Name")] ?? "");
        if (name === "learners") {
          const rows = state.learnersByCall[learnersCall] ?? [];
          learnersCall += 1;
          return chainOver(rows);
        }
        if (name === "accommodation_change_requests") return chainOver(state.requests);
        if (name === "users") return chainOver(state.users ?? []);
        return chainOver([]);
      },
    }),
  };
  await registerAccommodationRequestRoutes(app as never);
  await app.ready();
  return app;
}

test("accommodation request: a pin-login learner reads their own list, adult named honestly", async () => {
  const parentId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const app = await buildReadStubApp({
    // Read union misses, then the row id resolves through users.id, then the
    // list route reads the owning parent.
    learnersByCall: [[], [{ id: LEARNER_ROW_ID }], [{ parentId }]],
    requests: [
      {
        id: "req-1",
        tenantId: "t",
        learnerId: LEARNER_ROW_ID,
        requestedBy: null,
        kind: "remove_support",
        field: "readAloud",
        detailKey: "want_to_try_without",
        status: "pending",
        requestedAt: new Date("2026-08-20T09:00:00.000Z"),
        resolvedAt: null,
        resolvedBy: null,
      },
    ],
    users: [{ id: parentId, name: "Alex Parent" }],
  });
  try {
    const token = await tokenFor({
      sub: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      role: "LEARNER",
      tenantId: "tenant-demo",
    });
    const res = await app.inject({
      method: "GET",
      url: `/api/family/accommodation-change-requests/${LEARNER_ROW_ID}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.payload);
    const rows = (res.json() as { requests: any[] }).requests;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "pending");
    assert.equal(rows[0].detailKey, "want_to_try_without");
    assert.equal(rows[0].approverName, "Alex Parent");
    assert.equal(rows[0].resolvedAt, null);
  } finally {
    await app.close();
  }
});

test("accommodation request: an unknown adult renders as null, never as a placeholder name", async () => {
  const app = await buildReadStubApp({
    learnersByCall: [[], [{ id: LEARNER_ROW_ID }], [{ parentId: null }]],
    requests: [
      {
        id: "req-2",
        tenantId: "t",
        learnerId: LEARNER_ROW_ID,
        requestedBy: null,
        kind: "other",
        field: "readAloud",
        detailKey: null,
        status: "pending",
        requestedAt: new Date("2026-08-20T09:00:00.000Z"),
        resolvedAt: null,
        resolvedBy: null,
      },
    ],
    users: [],
  });
  try {
    const token = await tokenFor({
      sub: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      role: "LEARNER",
      tenantId: "tenant-demo",
    });
    const res = await app.inject({
      method: "GET",
      url: `/api/family/accommodation-change-requests/${LEARNER_ROW_ID}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.payload);
    const rows = (res.json() as { requests: any[] }).requests;
    assert.equal(rows[0].approverName, null);
    assert.equal(rows[0].detailKey, null);
  } finally {
    await app.close();
  }
});

test("accommodation request: a stranger cannot read a learner's request list", async () => {
  const app = await buildStubApp();
  try {
    const token = await tokenFor({ sub: "someone-else", role: "PARENT", tenantId: "tenant-demo" });
    const res = await app.inject({
      method: "GET",
      url: `/api/family/accommodation-change-requests/${LEARNER_ROW_ID}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 403);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Lifecycle against Postgres
// ---------------------------------------------------------------------------

async function bootstrapDb() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerAccommodationRequestRoutes } = await import(
    "../src/routes/accommodation-requests.js"
  );
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAccommodationRequestRoutes(app);
  await app.ready();
  return { app, db };
}

test(
  "accommodation request: file, list, cancel, and a parent approval that flips one setting",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrapDb();
    const { eq } = await import("drizzle-orm");
    const { tenants, users, learners, learnerSettings, parentNotifications } = await import(
      "@aivo/db"
    );
    const stamp = Date.now();

    const [t] = await db
      .insert(tenants)
      .values({ name: `acr-${stamp}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name: "Alex Parent",
        role: "PARENT",
        email: `acr-p-${stamp}@test.local`,
      } as any)
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "Kid", role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
      .returning();

    try {
      const learnerHeaders = {
        authorization: `Bearer ${await tokenFor({ sub: learnerUser.id, role: "LEARNER", tenantId: t.id })}`,
      };
      const parentHeaders = {
        authorization: `Bearer ${await tokenFor({ sub: parent.id, role: "PARENT", tenantId: t.id })}`,
      };

      // 1. The learner files a request. Nothing is applied yet.
      const created = await app.inject({
        method: "POST",
        url: "/api/family/accommodation-change-request",
        headers: learnerHeaders,
        payload: {
          learnerId: learner.id,
          kind: "remove_support",
          field: "readAloud",
          detailKey: "want_to_try_without",
        },
      });
      assert.equal(created.statusCode, 201, created.payload);
      const requestId = created.json().id as string;
      assert.equal(created.json().status, "pending");
      assert.ok(created.json().requestedAt);

      const settingsAfterFiling = await db
        .select()
        .from(learnerSettings)
        .where(eq(learnerSettings.learnerId, learner.id));
      assert.equal(settingsAfterFiling.length, 0, "filing a request changes no setting");

      // The adult's inbox has it.
      const inbox = await db
        .select()
        .from(parentNotifications)
        .where(eq(parentNotifications.learnerId, learner.id));
      assert.equal(inbox.length, 1);
      assert.equal(inbox[0].type, "accommodation_change_request");
      assert.equal(inbox[0].urgency, "normal");

      // 2. The learner reads their own pending list, with the adult named.
      const listed = await app.inject({
        method: "GET",
        url: `/api/family/accommodation-change-requests/${learner.id}`,
        headers: learnerHeaders,
      });
      assert.equal(listed.statusCode, 200, listed.payload);
      const rows = listed.json().requests as any[];
      assert.equal(rows.length, 1);
      assert.equal(rows[0].id, requestId);
      assert.equal(rows[0].kind, "remove_support");
      assert.equal(rows[0].field, "readAloud");
      assert.equal(rows[0].detailKey, "want_to_try_without");
      assert.equal(rows[0].status, "pending");
      assert.equal(rows[0].approverName, "Alex Parent");
      assert.equal(rows[0].resolvedAt, null);

      // 3. The learner can take it back, and only while it is pending.
      const cancelled = await app.inject({
        method: "POST",
        url: `/api/family/accommodation-change-requests/${learner.id}/${requestId}/cancel`,
        headers: learnerHeaders,
      });
      assert.equal(cancelled.statusCode, 200, cancelled.payload);
      assert.equal(cancelled.json().status, "cancelled");
      const cancelAgain = await app.inject({
        method: "POST",
        url: `/api/family/accommodation-change-requests/${learner.id}/${requestId}/cancel`,
        headers: learnerHeaders,
      });
      assert.equal(cancelAgain.statusCode, 409);

      // 4. A second request, approved by the parent, flips exactly one key.
      const second = await app.inject({
        method: "POST",
        url: "/api/family/accommodation-change-request",
        headers: learnerHeaders,
        payload: { learnerId: learner.id, kind: "remove_support", field: "readAloud" },
      });
      assert.equal(second.statusCode, 201, second.payload);
      const secondId = second.json().id as string;

      // A learner may not approve their own request.
      const selfApprove = await app.inject({
        method: "POST",
        url: `/api/family/accommodation-change-requests/${learner.id}/${secondId}/respond`,
        headers: learnerHeaders,
        payload: { action: "approve" },
      });
      assert.equal(selfApprove.statusCode, 403, selfApprove.payload);
      const stillPending = await db
        .select()
        .from(learnerSettings)
        .where(eq(learnerSettings.learnerId, learner.id));
      assert.equal(stillPending.length, 0, "a refused approval writes nothing");

      const approved = await app.inject({
        method: "POST",
        url: `/api/family/accommodation-change-requests/${learner.id}/${secondId}/respond`,
        headers: parentHeaders,
        payload: { action: "approve" },
      });
      assert.equal(approved.statusCode, 200, approved.payload);
      assert.equal(approved.json().status, "approved");
      assert.equal(approved.json().applied, true);

      const [settings] = await db
        .select()
        .from(learnerSettings)
        .where(eq(learnerSettings.learnerId, learner.id));
      assert.ok(settings, "approval created the settings row");
      const acc = settings.accommodations as Record<string, unknown>;
      assert.equal(acc.readAloud, false, "the requested support is off");
      // The other defaults survived: approving one removal must not quietly
      // drop every other support the learner had.
      assert.equal(acc.breakReminders, true);
      assert.equal(acc.highContrast, false);
      assert.equal(acc.fontSize, "normal");

      // Deciding twice is refused.
      const decideAgain = await app.inject({
        method: "POST",
        url: `/api/family/accommodation-change-requests/${learner.id}/${secondId}/respond`,
        headers: parentHeaders,
        payload: { action: "decline" },
      });
      assert.equal(decideAgain.statusCode, 409);

      // 5. A declined request leaves the setting exactly as it was.
      const third = await app.inject({
        method: "POST",
        url: "/api/family/accommodation-change-request",
        headers: learnerHeaders,
        payload: { learnerId: learner.id, kind: "remove_support", field: "breakReminders" },
      });
      const thirdId = third.json().id as string;
      const declined = await app.inject({
        method: "POST",
        url: `/api/family/accommodation-change-requests/${learner.id}/${thirdId}/respond`,
        headers: parentHeaders,
        payload: { action: "decline" },
      });
      assert.equal(declined.statusCode, 200, declined.payload);
      assert.equal(declined.json().status, "declined");
      assert.equal(declined.json().applied, false);
      const [afterDecline] = await db
        .select()
        .from(learnerSettings)
        .where(eq(learnerSettings.learnerId, learner.id));
      assert.equal(
        (afterDecline.accommodations as Record<string, unknown>).breakReminders,
        true,
        "a decline changes nothing",
      );

      // 6. Approving a change_method request records the decision and is
      //    explicit that it flipped no stored accommodation.
      const method = await app.inject({
        method: "POST",
        url: "/api/family/accommodation-change-request",
        headers: learnerHeaders,
        payload: {
          learnerId: learner.id,
          kind: "change_method",
          field: "responseMethod",
          detailKey: "prefer_typing",
        },
      });
      assert.equal(method.statusCode, 201, method.payload);
      const methodDecision = await app.inject({
        method: "POST",
        url: `/api/family/accommodation-change-requests/${learner.id}/${method.json().id}/respond`,
        headers: parentHeaders,
        payload: { action: "approve" },
      });
      assert.equal(methodDecision.statusCode, 200, methodDecision.payload);
      assert.equal(methodDecision.json().applied, false);
    } finally {
      await app.close();
    }
  },
);
