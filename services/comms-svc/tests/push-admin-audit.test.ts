/**
 * X28: POST /api/comms/push and the admin path of PUT
 * /api/comms/preferences/:userId.
 *
 *   - push answered 404 "User not found" for an unknown user BEFORE the
 *     tenant check, so a district admin of any tenant (or of none) could
 *     tell existing user ids from unknown ones (404 against 403). An unknown
 *     or malformed id now gets the same 403 as a user in another tenant.
 *   - the push audit row named no actor; it now carries actorId/actorRole.
 *   - both rows were filed under the tenant in the CALLER's token. They now
 *     follow the rule of the other services' admin audits (tutor-svc,
 *     assessment-svc, engagement-svc, learning-svc support-access rows): the
 *     affected user's tenant, read from `users`. A user's change to their
 *     own preferences stays under their token's tenant.
 *
 * No database: a fake answers the `users` lookup, the device-token lookup
 * (no devices) and the audit chain; the rate limiter degrades to its
 * process-local bucket. Synthetic ids only.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { users } from "@aivo/db";

process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";

const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PARENT = "11111111-1111-4111-8111-111111111111";

const state = {
  users: new Map<string, { tenantId: string | null }>(),
  audits: [] as Array<Record<string, any>>,
  prefs: [] as unknown[],
};

/** Chainable drizzle-shaped fake: users lookups by the bound id, nothing else stored. */
function boundStrings(value: unknown, seen = new WeakSet<object>(), out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object" && !seen.has(value)) {
    seen.add(value);
    for (const v of Object.values(value)) boundStrings(v, seen, out);
  }
  return out;
}

const fakeDb: any = {
  select() {
    return {
      from(table: unknown) {
        return {
          where(cond: unknown) {
            let rows: unknown[] = [];
            if (table === users) {
              const id = boundStrings(cond).find((v) => state.users.has(v));
              rows = id ? [state.users.get(id)] : [];
            }
            const result: any = Promise.resolve(rows);
            result.limit = () => Promise.resolve(rows);
            return result;
          },
        };
      },
    };
  },
  insert() {
    return {
      values: async (row: unknown) => {
        state.prefs.push(row);
      },
    };
  },
  update() {
    return { set: () => ({ where: async () => undefined }) };
  },
  async execute() {
    throw new Error("no database in this test (rate limiter degrades to local)");
  },
  async transaction(run: (tx: any) => Promise<unknown>) {
    return run({
      execute: async () => ({ rows: [] }),
      insert: () => ({
        values: (row: Record<string, any>) => ({
          returning: async () => {
            state.audits.push(row);
            return [row];
          },
        }),
      }),
    });
  },
};

let app: any;

async function tokenFor(role: string, tenant: string | null, sub: string = crypto.randomUUID()) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub, role, ...(tenant ? { tenantId: tenant } : {}) }, "5m");
}

async function push(token: string, userId: string) {
  return app.inject({
    method: "POST",
    url: "/api/comms/push",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    payload: { userId, title: "synthetic" },
  });
}

async function putPrefs(token: string, userId: string) {
  return app.inject({
    method: "PUT",
    url: `/api/comms/preferences/${userId}`,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    payload: { email: { enabled: false } },
  });
}

before(async () => {
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  app = Fastify({ logger: false });
  registerNotificationRoutes(app, fakeDb);
  await app.ready();
});

beforeEach(() => {
  state.users = new Map([[PARENT, { tenantId: TENANT_A }]]);
  state.audits = [];
  state.prefs = [];
});

after(async () => {
  await app?.close();
});

test("push: an unknown or malformed user id gets the same 403 as a user in another tenant", async () => {
  const foreign = await push(await tokenFor("DISTRICT_ADMIN", TENANT_B), PARENT);
  assert.equal(foreign.statusCode, 403);
  for (const [label, token, target] of [
    ["unknown id, foreign admin", await tokenFor("DISTRICT_ADMIN", TENANT_B), crypto.randomUUID()],
    ["unknown id, own-tenant admin", await tokenFor("DISTRICT_ADMIN", TENANT_A), crypto.randomUUID()],
    ["malformed id", await tokenFor("DISTRICT_ADMIN", TENANT_A), "not-a-uuid"],
    ["unknown id, tenantless admin", await tokenFor("DISTRICT_ADMIN", null), crypto.randomUUID()],
    ["real id, tenantless admin", await tokenFor("DISTRICT_ADMIN", null), PARENT],
  ] as const) {
    const res = await push(token, target);
    assert.equal(res.statusCode, foreign.statusCode, label);
    assert.deepEqual(res.json(), foreign.json(), label);
  }
  assert.deepEqual(foreign.json(), { error: "Cross-tenant push not allowed" });
  assert.equal(state.audits.length, 0, "a refused push writes no row");
});

test("push by an own-tenant district admin: allowed, audited under the user's tenant with the admin named", async () => {
  const adminId = crypto.randomUUID();
  const res = await push(await tokenFor("DISTRICT_ADMIN", TENANT_A, adminId), PARENT);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(state.audits.length, 1);
  const row = state.audits[0]!;
  assert.equal(row.userId, PARENT, "userId stays the user who was pushed to");
  assert.equal(row.tenantId, TENANT_A);
  assert.equal(row.details.actorId, adminId);
  assert.equal(row.details.actorRole, "DISTRICT_ADMIN");
});

test("push by a PLATFORM_ADMIN of another tenant: filed under the user's tenant, not the admin's", async () => {
  const adminId = crypto.randomUUID();
  const res = await push(await tokenFor("PLATFORM_ADMIN", TENANT_B, adminId), PARENT);
  assert.equal(res.statusCode, 200, res.body);
  const row = state.audits[0]!;
  assert.equal(row.tenantId, TENANT_A);
  assert.equal(row.details.actorId, adminId);
  assert.equal(row.details.actorRole, "PLATFORM_ADMIN");
});

test("push: everyone but an admin is still stopped before the fence", async () => {
  assert.equal((await push(await tokenFor("PARENT", TENANT_A, PARENT), PARENT)).statusCode, 403);
});

test("preferences: a PLATFORM_ADMIN's change for a user in another tenant is filed under the user's tenant", async () => {
  const adminId = crypto.randomUUID();
  const res = await putPrefs(await tokenFor("PLATFORM_ADMIN", TENANT_B, adminId), PARENT);
  assert.equal(res.statusCode, 200, res.body);
  const row = state.audits.find((r) => r.eventType === "NOTIFICATION_PREFERENCE_UPDATED");
  assert.ok(row);
  assert.equal(row.userId, PARENT);
  assert.equal(row.tenantId, TENANT_A);
  assert.equal(row.details.actorId, adminId);
});

test("preferences: the user's own change stays under their token's tenant", async () => {
  const res = await putPrefs(await tokenFor("PARENT", TENANT_A, PARENT), PARENT);
  assert.equal(res.statusCode, 200, res.body);
  const row = state.audits.find((r) => r.eventType === "NOTIFICATION_PREFERENCE_UPDATED");
  assert.equal(row?.tenantId, TENANT_A);
  assert.equal(row?.details.actorId, undefined);
});
