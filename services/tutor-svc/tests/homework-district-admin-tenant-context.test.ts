/**
 * X29 without a database: the homework district-admin lookups run inside the
 * admin's tenant context.
 *
 * The fake below behaves like `learners` / `users` under app_runtime's
 * row-level security: a row is visible only inside a transaction whose
 * `SET LOCAL app.tenant_id` names the row's tenant; a lookup on the bare
 * handle sees nothing. Before X29 routes/homework.ts looked the learner (every
 * single-learner drilldown) and the parent and its children (GET
 * /api/tutors/homework/parent/:parentId) up on the bare handle, so a
 * same-tenant DISTRICT_ADMIN was refused. The real-role suite is
 * homework-district-admin-rls-role.test.ts (skipped without a runtime URL).
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { auditEvents, homeworkAssignments, learners, users } from "@aivo/db";
import { registerHomeworkRoutes } from "../src/routes/homework.js";

let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
before(async () => {
  ({ signJWT } = await import("@aivo/security"));
});

const TENANT = "33333333-3333-4333-8333-333333333333";
const OTHER_TENANT = "99999999-9999-4999-8999-999999999999";
const ADMIN = "44444444-4444-4444-8444-444444444444";
const PARENT = "55555555-5555-4555-8555-555555555555";
const LEARNER = "11111111-1111-4111-8111-111111111111";
const LEARNER_ROW = { id: LEARNER, tenantId: TENANT, parentId: PARENT, userId: "66666666-6666-4666-8666-666666666666", displayName: "Kid", districtReleasedAt: null };
const PARENT_ROW = { tenantId: TENANT };

function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) => Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

function rlsFakeDb() {
  const state = { contexts: [] as string[], bareTenantReads: 0, audits: [] as Record<string, unknown>[] };
  const selectIn = (ctx: string | null) => (projection?: Record<string, unknown>) => ({
    from(table: unknown) {
      const visible = (tenantId: string) => ctx === tenantId;
      if (table === learners && projection && Object.keys(projection).join() === "id") return rowChain(() => []);
      if (table === learners) {
        if (ctx === null) state.bareTenantReads++;
        return rowChain(() => (visible(LEARNER_ROW.tenantId) ? [LEARNER_ROW] : []));
      }
      if (table === users) {
        if (ctx === null) state.bareTenantReads++;
        return rowChain(() => (visible(PARENT_ROW.tenantId) ? [PARENT_ROW] : []));
      }
      if (table === homeworkAssignments) return rowChain(() => []);
      return rowChain(() => []);
    },
  });
  const insert = (table: unknown) => ({
    values(v: Record<string, unknown>) {
      if (table === auditEvents) state.audits.push(v);
      return { returning: () => Promise.resolve([{ id: "audit-1", ...v }]) };
    },
  });
  const db: any = {
    select: selectIn(null),
    insert,
    execute: async () => [],
    transaction: async (fn: (tx: any) => Promise<unknown>) => {
      let ctx: string | null = null;
      const tx: any = {
        execute: async (q: any) => {
          const text = String(q?.queryChunks?.map((c: any) => c?.value ?? "").join("") ?? "");
          const m = text.match(/SET LOCAL app\.tenant_id = '([^']+)'/);
          if (m) {
            ctx = m[1]!;
            state.contexts.push(ctx);
          }
          return [];
        },
        select: (p?: Record<string, unknown>) => selectIn(ctx)(p),
        insert,
      };
      return fn(tx);
    },
  };
  return { db, state };
}

function makeApp() {
  const { db, state } = rlsFakeDb();
  const app: FastifyInstance = Fastify({ logger: false });
  registerHomeworkRoutes(app, db);
  return { app, state };
}

const reason = { "x-support-reason": "district ticket 7781" };

describe("homework district-admin lookups run in the admin's tenant context (X29)", () => {
  it("single-learner drilldown: a same-tenant district admin is admitted, the lookup ran in their tenant", async () => {
    const { app, state } = makeApp();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
    const res = await app.inject({ method: "GET", url: `/api/tutors/homework/learner/${LEARNER}`, headers: { authorization: `Bearer ${token}`, ...reason } });
    assert.equal(res.statusCode, 200, res.body);
    assert.ok(state.contexts.includes(TENANT));
    assert.equal(state.bareTenantReads, 0, "no district-admin lookup on the bare handle");
  });

  it("single-learner drilldown: another tenant's district admin is refused (the learner is invisible in its context)", async () => {
    const { app, state } = makeApp();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: OTHER_TENANT }, "10m");
    const res = await app.inject({ method: "GET", url: `/api/tutors/homework/learner/${LEARNER}`, headers: { authorization: `Bearer ${token}`, ...reason } });
    assert.equal(res.statusCode, 403);
    assert.deepEqual(state.contexts, [OTHER_TENANT]);
    assert.equal(state.audits.length, 0);
  });

  it("a district admin whose tenant claim is not a tenant id never reaches the database", async () => {
    const { app, state } = makeApp();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: "not-a-tenant" }, "10m");
    const one = await app.inject({ method: "GET", url: `/api/tutors/homework/learner/${LEARNER}`, headers: { authorization: `Bearer ${token}`, ...reason } });
    const list = await app.inject({ method: "GET", url: `/api/tutors/homework/parent/${PARENT}`, headers: { authorization: `Bearer ${token}`, ...reason } });
    assert.equal(one.statusCode, 403);
    assert.equal(list.statusCode, 403);
    assert.deepEqual(state.contexts, []);
    assert.equal(state.bareTenantReads, 0);
  });

  it("parent list: the parent and children reads run in the district's context and serve the child", async () => {
    const { app, state } = makeApp();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
    const res = await app.inject({ method: "GET", url: `/api/tutors/homework/parent/${PARENT}`, headers: { authorization: `Bearer ${token}`, ...reason } });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json().children.map((c: any) => c.learnerId), [LEARNER]);
    assert.deepEqual(state.contexts, [TENANT, TENANT]);
    assert.equal(state.bareTenantReads, 0);
  });
});
