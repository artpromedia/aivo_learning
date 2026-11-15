/**
 * engagement-svc's learner gate (lib/learner-access.ts requireLearnerAccess)
 * with BOTH learner identities:
 *
 *   - web PIN session (apps/web signInLearner → BFF bearer):
 *       { sub: learners.id, role: "LEARNER", tenantId }   — no learnerId claim
 *   - identity-svc learner token:
 *       { sub: users.id, role: "LEARNER", tenantId, learnerId: learners.id }
 *
 * The canonical resolver sees "self" only as learners.userId === sub, so the
 * web identity read the uniform 404 on its own levels / SEL / XP routes (the
 * learner hub's level rows). Both identities now read and write the same
 * learner's rows, and a self read stays unaudited for either. Refusals kept:
 * another learner of the same tenant, a learner of another tenant, a
 * non-learner role whose sub (or learnerId claim) is a learners.id.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL / DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let sign: (claims: Record<string, unknown>) => Promise<string>;

const tenant1 = randomUUID();
const tenant2 = randomUUID();
const kid = { rowId: "", userId: "" };
const sibling = { rowId: "", userId: "" };
const foreignKid = { rowId: "", userId: "" };

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, tenants, users, learners, selCheckins } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  sign = (claims) => signJWT(claims as any);
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(tenants).values([
    { id: tenant1, name: "WL Tenant One", type: "B2C_FAMILY" },
    { id: tenant2, name: "WL Tenant Two", type: "B2C_FAMILY" },
  ] as any);
  const mkUser = async (tenantId: string, role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `wl-${randomUUID()}@test.local` } as any)
      .returning();
    return u.id as string;
  };
  const parent = await mkUser(tenant1, "PARENT", "WL Parent");
  const foreignParent = await mkUser(tenant2, "PARENT", "WL Foreign Parent");
  const mkLearner = async (into: { rowId: string; userId: string }, tenantId: string, parentId: string, name: string) => {
    into.userId = await mkUser(tenantId, "LEARNER", name);
    const [l] = await db
      .insert(learners)
      .values({ tenantId, userId: into.userId, parentId, name, gradeLevel: "3" } as any)
      .returning();
    into.rowId = l.id as string;
  };
  await mkLearner(kid, tenant1, parent, "WL Kid");
  await mkLearner(sibling, tenant1, parent, "WL Sibling");
  await mkLearner(foreignKid, tenant2, foreignParent, "WL Foreign Kid");
  await db.insert(selCheckins).values({ learnerId: kid.rowId, emotion: "happy", intensity: 4 } as any);
});

after(async () => {
  if (SKIP) return;
  for (const id of [kid.rowId, sibling.rowId, foreignKid.rowId].filter(Boolean)) {
    for (const table of ["sel_checkins", "xp_events"]) {
      await db.execute(sql.raw(`DELETE FROM ${table} WHERE learner_id = '${id}'`));
    }
    await db.execute(sql`DELETE FROM learners WHERE id = ${id}`);
  }
  await db.execute(sql`DELETE FROM users WHERE tenant_id IN (${tenant1}, ${tenant2})`);
  await db.execute(sql`DELETE FROM tenants WHERE id IN (${tenant1}, ${tenant2})`);
  await app.close();
  if (teardown) await teardown();
});

const web = (l: { rowId: string }, tenantId = tenant1) => sign({ sub: l.rowId, role: "LEARNER", tenantId });
const issued = (l: { rowId: string; userId: string }, tenantId = tenant1) =>
  sign({ sub: l.userId, role: "LEARNER", tenantId, learnerId: l.rowId });

function call(method: "GET" | "POST", url: string, token: string, payload?: unknown) {
  return app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${token}` },
    ...(payload === undefined ? {} : { payload: payload as any }),
  });
}

async function count(query: ReturnType<typeof sql>): Promise<number> {
  const result: any = await db.execute(query);
  const rows = Array.isArray(result) ? result : result.rows;
  return Number(rows[0].n);
}
const selReadAudits = () =>
  count(sql`SELECT count(*)::int AS n FROM audit_events
            WHERE event_type = 'engagement.sel.read' AND details->>'learnerId' = ${kid.rowId}`);
const checkins = () => count(sql`SELECT count(*)::int AS n FROM sel_checkins WHERE learner_id = ${kid.rowId}`);

describe("web learner identity on engagement-svc", { skip: SKIP }, () => {
  it("both identities read the learner's own check-ins, unaudited as a self read", async () => {
    const audits = await selReadAudits();
    for (const [label, token] of [["web", await web(kid)], ["identity-issued", await issued(kid)]] as const) {
      const res = await call("GET", `/api/engagement/sel/checkins/${kid.rowId}`, token);
      assert.equal(res.statusCode, 200, `${label}: ${res.body}`);
      assert.equal(res.json().length >= 1, true, label);
    }
    assert.equal(await selReadAudits(), audits, "a self read is not an adult read");
  });

  it("both identities write to the same learner's rows", async () => {
    const before = await checkins();
    for (const token of [await web(kid), await issued(kid)]) {
      const res = await call("POST", "/api/engagement/sel/checkin", token, { learnerId: kid.rowId, emotion: "calm" });
      assert.equal(res.statusCode < 300, true, res.body);
    }
    assert.equal(await checkins(), before + 2);
  });

  it("the levels route passes the gate for the web identity (then needs learning-svc)", async () => {
    // No learning-svc behind this suite: past the gate the route answers its
    // typed 503 (unconfigured or unreachable upstream), never the gate's 404.
    const res = await call("GET", `/api/engagement/learners/${kid.rowId}/levels`, await web(kid));
    assert.equal(res.statusCode, 503, res.body);
    const sib = await call("GET", `/api/engagement/learners/${kid.rowId}/levels`, await web(sibling));
    assert.equal(sib.statusCode, 404, "another learner stops at the gate");
  });

  it("refuses another learner, another tenant, and a non-learner role presenting a learners.id", async () => {
    const before = await checkins();
    const denied: Array<[string, string]> = [
      ["sibling (web)", await web(sibling)],
      ["sibling (identity-issued)", await issued(sibling)],
      ["foreign learner, own tenant", await web(foreignKid, tenant2)],
      ["foreign learner, this tenant's claim", await web(foreignKid)],
      ["own row id, another tenant's claim", await web(kid, tenant2)],
      ["PARENT with sub = learners.id", await sign({ sub: kid.rowId, role: "PARENT", tenantId: tenant1 })],
      ["TEACHER with sub = learners.id", await sign({ sub: kid.rowId, role: "TEACHER", tenantId: tenant1 })],
      ["PARENT with the learnerId claim", await sign({ sub: randomUUID(), role: "PARENT", tenantId: tenant1, learnerId: kid.rowId })],
    ];
    for (const [label, token] of denied) {
      const read = await call("GET", `/api/engagement/sel/checkins/${kid.rowId}`, token);
      assert.equal(read.statusCode, 404, `${label} read`);
      assert.deepEqual(read.json(), { error: "not_found" }, `${label} uniform body`);
      const write = await call("POST", "/api/engagement/sel/checkin", token, { learnerId: kid.rowId, emotion: "sad" });
      assert.equal(write.statusCode, 404, `${label} write`);
    }
    assert.equal(await checkins(), before, "a denied write inserts nothing");
  });
});
