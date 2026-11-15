/**
 * The per-learner billing routes with BOTH learner identities.
 *
 *   - web PIN session (apps/web signInLearner → BFF bearer):
 *       { sub: learners.id, role: "LEARNER", tenantId }   — no learnerId claim
 *   - identity-svc learner token:
 *       { sub: users.id, role: "LEARNER", tenantId, learnerId: learners.id }
 *
 * The learner hub reads /usage and the tutor page posts /upgrade-requests;
 * scopeLearner recognised the learner only as sub === learners.userId, so the
 * web identity read 403 "Access denied". Both identities now resolve to the
 * read-only "learner" scope and write the same users.id into
 * requested_by_user_id (a users.id foreign key). Refusals kept: another
 * learner of the same tenant, a learner of another tenant, a non-learner
 * role whose sub is a learners.id, and learner self-management.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let app: any;
let db: any;
let sqlTag: any;
let tenantId: string;
let foreignTenantId: string;
let parentId: string;
let kid: { rowId: string; userId: string };
let sibling: { rowId: string; userId: string };
let foreignKid: { rowId: string; userId: string };

async function sign(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ email: "synthetic@scope.test.local", name: "synthetic", ...claims } as any);
}
const web = (l: { rowId: string }, forTenant = tenantId) => sign({ sub: l.rowId, role: "LEARNER", tenantId: forTenant });
const issued = (l: { rowId: string; userId: string }, forTenant = tenantId) =>
  sign({ sub: l.userId, role: "LEARNER", tenantId: forTenant, learnerId: l.rowId });

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners } = await import("@aivo/db");
  ({ sql: sqlTag } = await import("drizzle-orm"));
  const { registerLearnerBillingRoutes } = await import("../src/routes/learner-billing.js");
  db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `lb-web-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [t2] = await db.insert(tenants).values({ name: `lb-web-foreign-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  tenantId = t.id;
  foreignTenantId = t2.id;
  const mkUser = async (role: string, label: string, forTenant = tenantId) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: forTenant, name: label, role, email: `${label}-${stamp}@scope.test.local`, emailVerified: true } as any)
      .returning();
    return u.id as string;
  };
  parentId = await mkUser("PARENT", "lbw-parent");
  const foreignParent = await mkUser("PARENT", "lbw-foreign-parent", foreignTenantId);
  const mkLearner = async (label: string, parent: string, forTenant = tenantId) => {
    const userId = await mkUser("LEARNER", label, forTenant);
    const [l] = await db
      .insert(learners)
      .values({ tenantId: forTenant, userId, parentId: parent, name: label } as any)
      .returning();
    return { rowId: l.id as string, userId };
  };
  kid = await mkLearner("lbw-kid", parentId);
  sibling = await mkLearner("lbw-sibling", parentId);
  foreignKid = await mkLearner("lbw-foreign-kid", foreignParent, foreignTenantId);
  app = Fastify();
  registerLearnerBillingRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  const { closeDb } = await import("@aivo/db");
  if (db) await closeDb(db);
});

async function inject(method: string, url: string, token: string, payload?: unknown) {
  return app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload ? { payload } : {}) });
}
const usage = async (learnerRowId: string, token: string) => inject("GET", `/api/billing/learners/${learnerRowId}/usage`, token);
const plan = async (learnerRowId: string, token: string) => inject("GET", `/api/billing/learners/${learnerRowId}/plan`, token);

test("both learner identities read the learner's own plan and usage", { skip: SKIP }, async () => {
  for (const [label, token] of [["web", await web(kid)], ["identity-issued", await issued(kid)]] as const) {
    const u = await usage(kid.rowId, token);
    assert.equal(u.statusCode, 200, `${label} usage: ${u.body}`);
    assert.equal(u.json().learnerId, kid.rowId, label);
    assert.equal((await plan(kid.rowId, token)).statusCode, 200, `${label} plan`);
  }
});

test("both identities file the upgrade request as the learner's own users.id; neither may manage subjects", { skip: SKIP }, async () => {
  const results: any[] = [];
  for (const token of [await web(kid), await issued(kid)]) {
    const res = await inject("POST", `/api/billing/learners/${kid.rowId}/upgrade-requests`, token, { tutorKey: "spark" });
    assert.equal(res.statusCode, 200, res.body);
    results.push(res.json());
    const put = await inject("PUT", `/api/billing/learners/${kid.rowId}/subjects`, token, { subjects: ["science"] });
    assert.equal(put.statusCode, 403, "a learner never self-manages");
  }
  assert.equal(results[0].allowed, false);
  assert.ok(results[0].requestId, JSON.stringify(results[0]));
  const rows: any = await db.execute(
    sqlTag`SELECT requested_by_user_id FROM learner_upgrade_requests WHERE learner_id = ${kid.rowId}`,
  );
  const list = Array.isArray(rows) ? rows : rows.rows;
  assert.ok(list.length >= 1);
  for (const r of list) assert.equal(r.requested_by_user_id, kid.userId, "the same users.id for either identity");
});

test("refusals: another learner, another tenant, a non-learner role whose sub is a learners.id", { skip: SKIP }, async () => {
  // Another learner of the same tenant, either identity.
  assert.equal((await usage(kid.rowId, await web(sibling))).statusCode, 403);
  assert.equal((await usage(kid.rowId, await issued(sibling))).statusCode, 403);
  assert.equal(
    (await inject("POST", `/api/billing/learners/${kid.rowId}/upgrade-requests`, await web(sibling), { tutorKey: "spark" })).statusCode,
    403,
  );
  // A learner of another tenant, with its own tenant or presenting this one.
  assert.equal((await usage(kid.rowId, await web(foreignKid, foreignTenantId))).statusCode, 403);
  assert.equal((await usage(kid.rowId, await web(foreignKid))).statusCode, 403);
  // The learner's own row id under another tenant's claim is not the learner.
  assert.equal((await usage(kid.rowId, await web(kid, foreignTenantId))).statusCode, 403);
  // A non-learner role whose sub equals the learners.id is not the learner.
  for (const role of ["PARENT", "TEACHER", "CAREGIVER", "THERAPIST"]) {
    const token = await sign({ sub: kid.rowId, role, tenantId });
    assert.equal((await usage(kid.rowId, token)).statusCode, 403, role);
  }
  // Nor is a non-learner role carrying the learnerId claim.
  const { randomUUID } = await import("node:crypto");
  const parentWithClaim = await sign({ sub: randomUUID(), role: "PARENT", tenantId, learnerId: kid.rowId });
  assert.equal((await usage(kid.rowId, parentWithClaim)).statusCode, 403);
});
