/**
 * X30: the single-learner homework drilldown follows the parent list route's
 * rules (GET /api/tutors/homework/parent/:parentId):
 *
 *   - an admitted admin drilldown (PLATFORM_ADMIN, or a same-tenant
 *     DISTRICT_ADMIN, with x-support-reason) whose durable
 *     TUTOR_SUPPORT_ACCESS_READ row cannot be written answers 503 "Audit
 *     trail unavailable" and serves nothing — it used to serve the homework
 *     with no audit row (emitTutorAudit swallowed the failure);
 *   - a DISTRICT_ADMIN never reads a learner the district has released;
 *   - the parent list route audits an admitted admin read that serves no
 *     child (one parent_scope row), fail-closed like the per-child rows;
 *   - learner-facing reads are unchanged: an audit outage never breaks a
 *     parent's or a learner's own read.
 *
 * Every verifyLearnerOwnership route is driven. Real (ephemeral-key) JWTs; the
 * db is a table-aware drizzle fake whose audit append can be made to fail.
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { auditEvents, homeworkAssignments, homeworkSessions, learners, users } from "@aivo/db";
import { registerHomeworkRoutes } from "../src/routes/homework.js";

let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
before(async () => {
  ({ signJWT } = await import("@aivo/security"));
});

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";
const ADMIN = "44444444-4444-4444-8444-444444444444";
const PARENT = "55555555-5555-4555-8555-555555555555";
const ASSIGNMENT = "77777777-7777-4777-8777-777777777777";
const SESSION = "88888888-8888-4888-8888-888888888888";

function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    for: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) => Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

interface FakeOpts {
  failAudit?: boolean;
  released?: boolean;
  children?: boolean;
}

function makeFakeDb(opts: FakeOpts, audits: Record<string, unknown>[]) {
  const learnerRow = {
    id: LEARNER,
    tenantId: TENANT,
    parentId: PARENT,
    userId: "66666666-6666-4666-8666-666666666666",
    displayName: "Kid",
    name: "Kid",
    districtReleasedAt: opts.released ? new Date("2026-10-01T00:00:00Z") : null,
  };
  const assignment = {
    id: ASSIGNMENT,
    learnerId: LEARNER,
    subject: "MATH",
    status: "READY",
    homeworkMode: "SUPPORTED",
    currentVersion: 1,
    artifactId: null,
    extractedProblems: [{ q: "2+2" }],
    adaptedProblems: [],
    createdAt: new Date(),
  };
  const session = { id: SESSION, learnerId: LEARNER, assignmentId: ASSIGNMENT, status: "IN_PROGRESS", messages: [], startedAt: new Date() };
  const db: any = {
    select(projection?: Record<string, unknown>) {
      return {
        from(table: unknown) {
          if (table === learners && projection && Object.keys(projection).join() === "id") return rowChain(() => []);
          if (table === learners) {
            // The parent list's child query projects displayName; it is empty when the family has no child.
            if (projection && "displayName" in projection) return rowChain(() => (opts.children === false ? [] : [learnerRow]));
            return rowChain(() => [learnerRow]);
          }
          if (table === users) return rowChain(() => [{ tenantId: TENANT }]);
          if (table === homeworkAssignments) return rowChain(() => [assignment]);
          if (table === homeworkSessions) return rowChain(() => [session]);
          return rowChain(() => []);
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: Record<string, unknown>) {
          if (table === auditEvents) {
            if (opts.failAudit) {
              const err = Promise.reject(new Error("synthetic audit store failure"));
              err.catch(() => {});
              return { returning: () => err };
            }
            audits.push(v);
            return { returning: () => Promise.resolve([{ id: "audit-1", ...v }]) };
          }
          return { returning: () => Promise.resolve([v]), onConflictDoNothing: () => ({ returning: () => Promise.resolve([v]) }) };
        },
      };
    },
    update: () => ({ set: () => ({ where: () => ({ returning: () => Promise.resolve([]) }) }) }),
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(db),
    execute: async () => [],
  };
  return db;
}

function makeApp(opts: FakeOpts = {}) {
  const audits: Record<string, unknown>[] = [];
  const app: FastifyInstance = Fastify({ logger: false });
  registerHomeworkRoutes(app, makeFakeDb(opts, audits));
  return { app, audits };
}

/** Every route whose authority is verifyLearnerOwnership (directly or via the read rule). */
const DRILLDOWN_ROUTES: Array<{ method: "GET" | "POST" | "PATCH"; url: string; payload?: Record<string, unknown> }> = [
  { method: "GET", url: `/api/tutors/homework/learner/${LEARNER}` },
  { method: "GET", url: `/api/tutors/homework/${ASSIGNMENT}` },
  { method: "GET", url: `/api/tutors/homework/${ASSIGNMENT}/recognition` },
  { method: "GET", url: `/api/tutors/homework/${ASSIGNMENT}/artifact` },
  { method: "GET", url: `/api/tutors/homework/capabilities?learnerId=${LEARNER}` },
  { method: "GET", url: `/api/tutors/homework/session/${SESSION}/state` },
  { method: "POST", url: `/api/tutors/homework/${ASSIGNMENT}/cancel`, payload: {} },
  { method: "POST", url: `/api/tutors/homework/${ASSIGNMENT}/correction`, payload: { learnerId: LEARNER, expectedVersion: 1, typedCorrection: "3+3", questionIndex: 0 } },
  { method: "PATCH", url: `/api/tutors/homework/session/${SESSION}/state`, payload: { clientRuntimeState: {} } },
  { method: "POST", url: `/api/tutors/homework/session/${SESSION}/message`, payload: { message: "help" } },
  { method: "POST", url: `/api/tutors/homework/session/${SESSION}/complete`, payload: { problemsAttempted: 1, problemsCompleted: 1 } },
  { method: "POST", url: `/api/tutors/homework/session/start`, payload: { assignmentId: ASSIGNMENT, learnerId: LEARNER } },
  { method: "POST", url: `/api/tutors/homework/upload`, payload: { learnerId: LEARNER, subject: "MATH", imageBase64: "aGk=", mimeType: "image/png" } },
];

const REASON = { "x-support-reason": "parent ticket #4821" };

async function call(app: FastifyInstance, token: string, route: (typeof DRILLDOWN_ROUTES)[number], headers: Record<string, string> = {}) {
  return app.inject({
    method: route.method,
    url: route.url,
    headers: { authorization: `Bearer ${token}`, ...headers },
    ...(route.payload ? { payload: route.payload } : {}),
  });
}

describe("homework drilldown: fail-closed audit and released learners (X30)", () => {
  for (const role of ["PLATFORM_ADMIN", "DISTRICT_ADMIN"]) {
    for (const route of DRILLDOWN_ROUTES) {
      it(`${role} ${route.method} ${route.url.split("?")[0]}: audit store down → 503, nothing served`, async () => {
        const { app } = makeApp({ failAudit: true });
        const token = await signJWT({ sub: ADMIN, role, tenantId: TENANT }, "10m");
        const res = await call(app, token, route, REASON);
        assert.equal(res.statusCode, 503, res.body);
        assert.deepEqual(res.json(), { error: "Audit trail unavailable" });
      });
    }
  }

  it("with a working audit store the same drilldown is served and audited", async () => {
    const { app, audits } = makeApp();
    const token = await signJWT({ sub: ADMIN, role: "PLATFORM_ADMIN", tenantId: TENANT }, "10m");
    const res = await call(app, token, DRILLDOWN_ROUTES[0]!, REASON);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(audits.filter((a) => a.eventType === "TUTOR_SUPPORT_ACCESS_READ").length, 1);
  });

  for (const route of DRILLDOWN_ROUTES) {
    it(`DISTRICT_ADMIN ${route.method} ${route.url.split("?")[0]}: a released learner is refused and nothing is audited`, async () => {
      const { app, audits } = makeApp({ released: true });
      const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
      const res = await call(app, token, route, REASON);
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(audits.filter((a) => a.eventType === "TUTOR_SUPPORT_ACCESS_READ").length, 0);
    });
  }

  it("a PLATFORM_ADMIN may still read a released learner (the list route's rule), audited", async () => {
    const { app, audits } = makeApp({ released: true });
    const token = await signJWT({ sub: ADMIN, role: "PLATFORM_ADMIN", tenantId: TENANT }, "10m");
    const res = await call(app, token, DRILLDOWN_ROUTES[0]!, REASON);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(audits.filter((a) => a.eventType === "TUTOR_SUPPORT_ACCESS_READ").length, 1);
  });

  it("learner-facing reads ignore an audit outage: the parent's own list is served", async () => {
    const { app } = makeApp({ failAudit: true });
    const token = await signJWT({ sub: PARENT, role: "PARENT", tenantId: TENANT }, "10m");
    const res = await call(app, token, DRILLDOWN_ROUTES[0]!);
    assert.equal(res.statusCode, 200, res.body);
  });
});

describe("parent list: an admitted admin read that serves no child is audited (X30)", () => {
  const url = `/api/tutors/homework/parent/${PARENT}`;
  for (const role of ["PLATFORM_ADMIN", "DISTRICT_ADMIN"]) {
    it(`${role}: one parent_scope row, under the district's tenant for a district admin`, async () => {
      const { app, audits } = makeApp({ children: false });
      const token = await signJWT({ sub: ADMIN, role, tenantId: TENANT }, "10m");
      const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}`, ...REASON } });
      assert.equal(res.statusCode, 200, res.body);
      assert.deepEqual(res.json().children, []);
      const rows = audits.filter((a) => a.eventType === "TUTOR_SUPPORT_ACCESS_READ");
      assert.equal(rows.length, 1);
      const row = rows[0] as { resourceType: string; tenantId: string | null; details: Record<string, unknown> };
      assert.equal(row.resourceType, "parent_scope");
      assert.equal(row.tenantId, role === "DISTRICT_ADMIN" ? TENANT : null);
      assert.equal(row.details.parentId, PARENT);
      assert.equal(row.details.learnerId, null);
      assert.equal(row.details.childrenServed, 0);
      assert.equal(row.details.supportReason, "parent ticket #4821");
    });

    it(`${role}: that row cannot be written → 503, nothing served`, async () => {
      const { app } = makeApp({ children: false, failAudit: true });
      const token = await signJWT({ sub: ADMIN, role, tenantId: TENANT }, "10m");
      const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}`, ...REASON } });
      assert.equal(res.statusCode, 503, res.body);
      assert.deepEqual(res.json(), { error: "Audit trail unavailable" });
    });
  }

  it("the parent's own read of an empty family writes no support row", async () => {
    const { app, audits } = makeApp({ children: false });
    const token = await signJWT({ sub: PARENT, role: "PARENT", tenantId: TENANT }, "10m");
    const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(audits.length, 0);
  });
});
