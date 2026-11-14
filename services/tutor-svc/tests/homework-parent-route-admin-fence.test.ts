/**
 * GET /api/tutors/homework/parent/:parentId — admin reads of another
 * parent's children follow the same drilldown policy as
 * `verifyLearnerOwnership`: an audited `x-support-reason` is required, a
 * DISTRICT_ADMIN never crosses tenants (parent or child), and each child
 * read writes a durable TUTOR_SUPPORT_ACCESS_READ row. A bare admin role
 * claim is never authority over another family's children.
 *
 * Real (ephemeral-key) JWTs drive the route's own extractAuth; the db is a
 * table-aware drizzle fake capturing audit_events inserts.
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

const PARENT = "55555555-5555-4555-8555-555555555555";
const CHILD = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";
const OTHER_TENANT = "99999999-9999-4999-8999-999999999999";
const ADMIN = "44444444-4444-4444-8444-444444444444";

function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) =>
      Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

interface FakeState {
  parentTenantId: string | null;
  childTenantId: string;
  auditInserts: Record<string, unknown>[];
  learnerReads: number;
}

function makeFakeDb(state: FakeState) {
  const db: any = {
    select() {
      return {
        from(table: unknown) {
          if (table === users) {
            return rowChain(() => (state.parentTenantId ? [{ tenantId: state.parentTenantId }] : []));
          }
          if (table === learners) {
            state.learnerReads += 1;
            return rowChain(() => [{ id: CHILD, displayName: "Alice Jr", tenantId: state.childTenantId }]);
          }
          if (table === homeworkAssignments) {
            return rowChain(() => [
              { id: "hw-1", subject: "MATH", status: "pending", detectedSubject: null, extractedProblems: [{}], createdAt: new Date(0) },
            ]);
          }
          return rowChain(() => []);
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: Record<string, unknown>) {
          if (table === auditEvents) {
            state.auditInserts.push(v);
            return { returning: () => Promise.resolve([{ id: "audit-1", ...v }]) };
          }
          return { returning: () => Promise.resolve([v]) };
        },
      };
    },
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(db),
    execute: async () => [],
  };
  return db;
}

function setup(overrides: Partial<FakeState> = {}): { app: FastifyInstance; state: FakeState } {
  const state: FakeState = {
    parentTenantId: TENANT,
    childTenantId: TENANT,
    auditInserts: [],
    learnerReads: 0,
    ...overrides,
  };
  const app = Fastify({ logger: false });
  registerHomeworkRoutes(app, makeFakeDb(state));
  return { app, state };
}

const read = (app: FastifyInstance, token: string, headers: Record<string, string> = {}) =>
  app.inject({
    method: "GET",
    url: `/api/tutors/homework/parent/${PARENT}`,
    headers: { authorization: `Bearer ${token}`, ...headers },
  });

const supportRows = (state: FakeState) =>
  state.auditInserts.filter((r) => r.eventType === "TUTOR_SUPPORT_ACCESS_READ");

describe("homework parent route — admin drilldown fence", () => {
  it("the parent reads their own children without a support reason or audit row", async () => {
    const { app, state } = setup();
    const token = await signJWT({ sub: PARENT, role: "PARENT", tenantId: TENANT }, "10m");
    const res = await read(app, token);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().children.length, 1);
    assert.equal(supportRows(state).length, 0);
  });

  it("an unrelated non-admin caller is refused", async () => {
    const { app, state } = setup();
    const token = await signJWT({ sub: ADMIN, role: "TEACHER", tenantId: TENANT }, "10m");
    const res = await read(app, token, { "x-support-reason": "curious" });
    assert.equal(res.statusCode, 403);
    assert.equal(state.learnerReads, 0);
  });

  it("DISTRICT_ADMIN from another tenant is refused even WITH a reason, before any child is read", async () => {
    const { app, state } = setup();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: OTHER_TENANT }, "10m");
    const res = await read(app, token, { "x-support-reason": "checking" });
    assert.equal(res.statusCode, 403);
    assert.equal(state.learnerReads, 0, "no child rows loaded for a cross-tenant admin");
    assert.equal(supportRows(state).length, 0);
  });

  it("same-tenant DISTRICT_ADMIN without x-support-reason is refused", async () => {
    const { app, state } = setup();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
    const res = await read(app, token);
    assert.equal(res.statusCode, 403);
    assert.equal(state.learnerReads, 0);
    assert.equal(supportRows(state).length, 0);
  });

  it("DISTRICT_ADMIN without a tenant claim is refused", async () => {
    const { app, state } = setup();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN" }, "10m");
    const res = await read(app, token, { "x-support-reason": "checking" });
    assert.equal(res.statusCode, 403);
    assert.equal(state.learnerReads, 0);
  });

  it("DISTRICT_ADMIN is refused when the parent row is unknown", async () => {
    const { app, state } = setup({ parentTenantId: null });
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
    const res = await read(app, token, { "x-support-reason": "checking" });
    assert.equal(res.statusCode, 403);
    assert.equal(state.learnerReads, 0);
  });

  it("DISTRICT_ADMIN is refused when a returned child sits in another tenant", async () => {
    const { app, state } = setup({ childTenantId: OTHER_TENANT });
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
    const res = await read(app, token, { "x-support-reason": "checking" });
    assert.equal(res.statusCode, 403);
    assert.equal(supportRows(state).length, 0);
  });

  it("same-tenant DISTRICT_ADMIN with a reason is admitted and each child read is audited", async () => {
    const { app, state } = setup();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
    const res = await read(app, token, { "x-support-reason": "IEP meeting prep" });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().children.length, 1);
    const rows = supportRows(state);
    assert.equal(rows.length, 1);
    const row = rows[0] as { resourceType: string; tenantId: string | null; details: Record<string, unknown> };
    assert.equal(row.resourceType, "learner_scope");
    assert.equal(row.tenantId, TENANT);
    assert.equal(row.details.learnerId, CHILD);
    assert.equal(row.details.supportReason, "IEP meeting prep");
    assert.equal(row.details.role, "DISTRICT_ADMIN");
    assert.equal(row.details.parentId, PARENT);
    assert.ok(!("assignments" in row.details), "attribution only");
  });

  it("PLATFORM_ADMIN needs a reason, and an admitted read is audited", async () => {
    const { app, state } = setup({ parentTenantId: OTHER_TENANT, childTenantId: OTHER_TENANT });
    const token = await signJWT({ sub: ADMIN, role: "PLATFORM_ADMIN", tenantId: TENANT }, "10m");
    const refused = await read(app, token);
    assert.equal(refused.statusCode, 403);
    assert.equal(state.learnerReads, 0);

    const res = await read(app, token, { "x-support-reason": "parent ticket #4821" });
    assert.equal(res.statusCode, 200, res.body);
    const rows = supportRows(state);
    assert.equal(rows.length, 1);
    assert.equal((rows[0] as { tenantId: string | null }).tenantId, OTHER_TENANT);
  });
});
