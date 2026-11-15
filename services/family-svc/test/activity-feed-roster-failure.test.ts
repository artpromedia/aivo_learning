/**
 * D10: GET /api/family/activity-feed/:parentId is the parent roster the web
 * BFF (/api/parent/learners), the guardian scope sync, the canonical
 * guardianship check and the support inbox read. When its own roster query
 * failed it answered HTTP 200 `{ activities: [], learners: [] }`, which every
 * one of those consumers read as "this parent has no learners".
 *
 * Pinned here with a database handle whose every call throws (no Postgres
 * needed): the failure is a typed 503 (`temporarily_unavailable`,
 * `source: learner_roster`, retryable), never a 200 empty roster. The
 * authorization checks before the read are unchanged.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

let app: any;
let sign: (sub: string, role: string, tenantId: string) => Promise<string>;

/** Every property is a function that throws, the way a dead pool fails. */
function failingDb(): any {
  const boom = () => {
    throw new Error("connection terminated (test)");
  };
  return new Proxy(boom, { get: () => failingDb(), apply: boom });
}

before(async () => {
  const Fastify = (await import("fastify")).default;
  const sec: any = await import("@aivo/security");
  const { registerParentDashboardRoutes } = await import("../src/routes/parent-dashboard.js");
  await sec.initKeys();
  sign = (sub, role, tenantId) => sec.signJWT({ sub, role, tenantId, email: `${sub}@roster.test` }, "10m");
  app = Fastify({ logger: false });
  app.db = failingDb();
  await registerParentDashboardRoutes(app);
  await app.ready();
});

after(async () => {
  await app?.close();
});

test("a failed roster read is a typed 503, not 200 with an empty roster", async () => {
  const parentId = randomUUID();
  const res = await app.inject({
    method: "GET",
    url: `/api/family/activity-feed/${parentId}`,
    headers: { authorization: `Bearer ${await sign(parentId, "PARENT", randomUUID())}` },
  });
  assert.equal(res.statusCode, 503, res.body);
  const body = res.json();
  assert.equal(body.code, "temporarily_unavailable");
  assert.equal(body.source, "learner_roster");
  assert.equal(body.retryable, true);
  assert.equal(body.learners, undefined, "no roster is presented");
});

test("authorization still runs first: another parent's roster is 403 whatever the database does", async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/family/activity-feed/${randomUUID()}`,
    headers: { authorization: `Bearer ${await sign(randomUUID(), "PARENT", randomUUID())}` },
  });
  assert.equal(res.statusCode, 403);
});
