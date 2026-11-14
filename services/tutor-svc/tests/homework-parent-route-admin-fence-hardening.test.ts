/**
 * GET /api/tutors/homework/parent/:parentId — the parts of the admin
 * drilldown fence that only a controllable fake can show (companion to
 * homework-parent-route-admin-fence.test.ts, the suite ported from PR #429,
 * and to the Postgres suite homework-parent-route-admin-fence.db.test.ts):
 *
 *   - the audit row is a precondition of the read, not a side effect: when
 *     the append fails, nothing is served (503) — while the parent's own
 *     read, which is not a drilldown, is untouched by an audit outage;
 *   - the rows are written before any homework is read;
 *   - a child the district has released is refused to a district admin even
 *     if the scoped query were to return it (defence in depth), and is still
 *     served to audited platform support;
 *   - a malformed parent id or a blank reason is refused before any read.
 *
 * Real (ephemeral-key) JWTs; the db is a table-aware drizzle fake that
 * records the order of every read and audit insert.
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
const CHILD_A = "11111111-1111-4111-8111-111111111111";
const CHILD_B = "22222222-2222-4222-8222-222222222222";
const TENANT = "33333333-3333-4333-8333-333333333333";
const ADMIN = "44444444-4444-4444-8444-444444444444";
const REASON = { "x-support-reason": "parent ticket 4821" };

interface Child {
  id: string;
  displayName: string;
  tenantId: string;
  districtReleasedAt?: Date | null;
}

interface FakeState {
  children: Child[];
  /** Fail the Nth audit insert (1-based); 0 = never. */
  failAuditInsertAt: number;
  /** Every db access, in order: "users" | "learners" | "homework" | "audit". */
  log: string[];
  auditInserts: Record<string, unknown>[];
}

function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) => Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

function makeFakeDb(state: FakeState) {
  let auditAttempts = 0;
  const db: any = {
    select() {
      return {
        from(table: unknown) {
          if (table === users) {
            state.log.push("users");
            return rowChain(() => [{ tenantId: TENANT }]);
          }
          if (table === learners) {
            state.log.push("learners");
            return rowChain(() => state.children);
          }
          if (table === homeworkAssignments) {
            state.log.push("homework");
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
            auditAttempts += 1;
            state.log.push("audit");
            if (auditAttempts === state.failAuditInsertAt) {
              return { returning: () => Promise.reject(new Error("audit_events is unavailable")) };
            }
            state.auditInserts.push(v);
            return { returning: () => Promise.resolve([{ id: `audit-${auditAttempts}`, ...v }]) };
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
    children: [
      { id: CHILD_A, displayName: "Kid A", tenantId: TENANT },
      { id: CHILD_B, displayName: "Kid B", tenantId: TENANT },
    ],
    failAuditInsertAt: 0,
    log: [],
    auditInserts: [],
    ...overrides,
  };
  const app = Fastify({ logger: false });
  registerHomeworkRoutes(app, makeFakeDb(state));
  return { app, state };
}

const read = (app: FastifyInstance, token: string, headers: Record<string, string> = {}, parentId = PARENT) =>
  app.inject({
    method: "GET",
    url: `/api/tutors/homework/parent/${parentId}`,
    headers: { authorization: `Bearer ${token}`, ...headers },
  });

const admin = (role: "PLATFORM_ADMIN" | "DISTRICT_ADMIN") => signJWT({ sub: ADMIN, role, tenantId: TENANT }, "10m");

describe("homework parent route — the audit row is a precondition of an admin read", () => {
  for (const role of ["PLATFORM_ADMIN", "DISTRICT_ADMIN"] as const) {
    it(`${role}: when the audit append fails, nothing is served`, async () => {
      const { app, state } = setup({ failAuditInsertAt: 1 });
      const res = await read(app, await admin(role), REASON);
      assert.equal(res.statusCode, 503, res.body);
      assert.deepEqual(res.json(), { error: "Audit trail unavailable" });
      assert.ok(!state.log.includes("homework"), "no assignment is read for an unaudited drilldown");
      assert.equal(state.auditInserts.length, 0);
    });
  }

  it("a failure on a later child still serves nothing, not the children already audited", async () => {
    const { app, state } = setup({ failAuditInsertAt: 2 });
    const res = await read(app, await admin("PLATFORM_ADMIN"), REASON);
    assert.equal(res.statusCode, 503);
    assert.ok(!("children" in res.json()));
    assert.ok(!state.log.includes("homework"));
  });

  it("every child's row is written before the first assignment is read", async () => {
    const { app, state } = setup();
    const res = await read(app, await admin("DISTRICT_ADMIN"), REASON);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().children.length, 2);
    assert.deepEqual(state.log, ["users", "learners", "audit", "audit", "homework", "homework"]);
    assert.deepEqual(
      state.auditInserts.map((r) => (r.details as Record<string, unknown>).learnerId),
      [CHILD_A, CHILD_B],
      "one row per child served",
    );
  });

  it("the parent's own read is not a drilldown: it needs no audit row and survives an audit outage", async () => {
    const { app, state } = setup({ failAuditInsertAt: 1 });
    const token = await signJWT({ sub: PARENT, role: "PARENT", tenantId: TENANT }, "10m");
    const res = await read(app, token);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().children.length, 2);
    assert.deepEqual(state.log, ["learners", "homework", "homework"], "no users lookup, no audit insert");
  });
});

describe("homework parent route — released learners and malformed input", () => {
  const withReleased = (): Partial<FakeState> => ({
    children: [
      { id: CHILD_A, displayName: "Kid A", tenantId: TENANT },
      { id: CHILD_B, displayName: "Kid B", tenantId: TENANT, districtReleasedAt: new Date(0) },
    ],
  });

  it("a district admin is refused if a released child comes back from the query", async () => {
    const { app, state } = setup(withReleased());
    const res = await read(app, await admin("DISTRICT_ADMIN"), REASON);
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.json(), { error: "Access denied" });
    assert.equal(state.auditInserts.length, 0, "a refusal is not recorded as an access");
    assert.ok(!state.log.includes("homework"));
  });

  it("audited platform support still reads a released child", async () => {
    const { app, state } = setup(withReleased());
    const res = await read(app, await admin("PLATFORM_ADMIN"), REASON);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().children.length, 2);
    assert.equal(state.auditInserts.length, 2);
  });

  it("a malformed parent id is refused for admins before any database read", async () => {
    for (const role of ["PLATFORM_ADMIN", "DISTRICT_ADMIN"] as const) {
      const { app, state } = setup();
      const res = await read(app, await admin(role), REASON, "not-a-uuid");
      assert.equal(res.statusCode, 403, role);
      assert.deepEqual(state.log, [], role);
    }
  });

  it("a blank x-support-reason is no reason", async () => {
    for (const role of ["PLATFORM_ADMIN", "DISTRICT_ADMIN"] as const) {
      const { app, state } = setup();
      const res = await read(app, await admin(role), { "x-support-reason": "   " });
      assert.equal(res.statusCode, 403, role);
      assert.deepEqual(state.log, [], role);
    }
  });
});
