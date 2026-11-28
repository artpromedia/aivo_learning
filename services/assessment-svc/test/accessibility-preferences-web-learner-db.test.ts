/**
 * Accessibility preferences (GET /api/assessments/accessibility-preferences/:learnerId,
 * POST /api/assessments/accessibility-preferences) with BOTH learner
 * identities, real Postgres:
 *
 *   - web PIN session (apps/web signInLearner → BFF bearer):
 *       { sub: learners.id, role: "LEARNER", tenantId }   — no learnerId claim
 *   - identity-svc learner token:
 *       { sub: users.id, role: "LEARNER", tenantId, learnerId: learners.id }
 *
 * The route recognised a learner only as sub === learners.userId, so the web
 * identity read 403 on its own preferences (the learner settings screen).
 * Both identities now read and write the same learner's one row. Refusals
 * kept: another learner of the same tenant, a learner of another tenant, a
 * non-learner role whose sub (or learnerId claim) is a learners.id.
 *
 * Skipped without DATABASE_URL (dbSuiteDatabaseUrl); fails loudly under the
 * certification run.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let sign: (claims: Record<string, unknown>) => Promise<string>;
const tenantId = randomUUID();
const foreignTenantId = randomUUID();
const parentId = randomUUID();
const foreignParentId = randomUUID();
const kid = { rowId: randomUUID(), userId: randomUUID() };
const sibling = { rowId: randomUUID(), userId: randomUUID() };
const foreignKid = { rowId: randomUUID(), userId: randomUUID() };

before(async () => {
  if (SKIP) return;
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  sign = (claims) => signJWT(claims as any);
  const { registerAccessibilityPreferencesRoutes } = await import("../src/routes/accessibility-preferences.js");
  db = createDb(URL);
  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'WL A11y Tenant', 'B2C_FAMILY'), (${foreignTenantId}, 'WL A11y Foreign', 'B2C_FAMILY')`);
  const user = (id: string, t: string, name: string, role: string) =>
    db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${id}, ${t}, ${name}, ${role})`);
  await user(parentId, tenantId, "WL A11y Parent", "PARENT");
  await user(foreignParentId, foreignTenantId, "WL A11y Foreign Parent", "PARENT");
  for (const [l, t, p, name] of [
    [kid, tenantId, parentId, "WL A11y Kid"],
    [sibling, tenantId, parentId, "WL A11y Sibling"],
    [foreignKid, foreignTenantId, foreignParentId, "WL A11y Foreign Kid"],
  ] as const) {
    await user(l.userId, t, name, "LEARNER");
    await db.execute(sql`INSERT INTO learners (id, tenant_id, user_id, parent_id, name) VALUES (${l.rowId}, ${t}, ${l.userId}, ${p}, ${name})`);
  }
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAccessibilityPreferencesRoutes(app);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  const ids = [kid.rowId, sibling.rowId, foreignKid.rowId];
  for (const id of ids) {
    await db.execute(sql`DELETE FROM learner_accessibility_prefs WHERE learner_id = ${id}`);
    await db.execute(sql`DELETE FROM learners WHERE id = ${id}`);
  }
  await db.execute(sql`DELETE FROM users WHERE tenant_id IN (${tenantId}, ${foreignTenantId})`);
  await db.execute(sql`DELETE FROM tenants WHERE id IN (${tenantId}, ${foreignTenantId})`).catch(() => {});
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
});

const web = (l: { rowId: string }, t = tenantId) => sign({ sub: l.rowId, role: "LEARNER", tenantId: t });
const issued = (l: { rowId: string; userId: string }, t = tenantId) =>
  sign({ sub: l.userId, role: "LEARNER", tenantId: t, learnerId: l.rowId });
const read = async (token: string, id = kid.rowId) =>
  app.inject({ method: "GET", url: `/api/assessments/accessibility-preferences/${id}`, headers: { authorization: `Bearer ${token}` } });
const write = async (token: string, patch: Record<string, unknown>, id = kid.rowId) =>
  app.inject({
    method: "POST",
    url: "/api/assessments/accessibility-preferences",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: id, ...patch },
  });
const rowCount = async () => {
  const rows: any = await db.execute(sql`SELECT count(*)::int AS n FROM learner_accessibility_prefs WHERE learner_id = ${kid.rowId}`);
  return Number((Array.isArray(rows) ? rows : rows.rows)[0].n);
};

test("both learner identities read and write the same learner's preferences", { skip: SKIP }, async () => {
  const w1 = await write(await web(kid), { largeText: true });
  assert.equal(w1.statusCode, 200, w1.body);
  assert.equal(w1.json().learnerId, kid.rowId);
  const viaIssued = await read(await issued(kid));
  assert.equal(viaIssued.statusCode, 200, viaIssued.body);
  assert.equal(viaIssued.json().prefs.largeText, true, "the identity-issued token sees the web write");
  const w2 = await write(await issued(kid), { highContrast: true });
  assert.equal(w2.statusCode, 200, w2.body);
  const viaWeb = await read(await web(kid));
  assert.equal(viaWeb.statusCode, 200, viaWeb.body);
  assert.equal(viaWeb.json().prefs.largeText, true);
  assert.equal(viaWeb.json().prefs.highContrast, true, "the web identity sees the identity-issued write");
  assert.equal(await rowCount(), 1, "one row for the learner, whichever identity wrote");
});

test("refusals: another learner, another tenant, a non-learner role presenting a learners.id", { skip: SKIP }, async () => {
  const denied: Array<[string, string]> = [
    ["sibling (web)", await web(sibling)],
    ["sibling (identity-issued)", await issued(sibling)],
    ["foreign learner, own tenant", await web(foreignKid, foreignTenantId)],
    ["foreign learner, this tenant's claim", await web(foreignKid)],
    ["own row id, another tenant's claim", await web(kid, foreignTenantId)],
    ["PARENT with sub = learners.id", await sign({ sub: kid.rowId, role: "PARENT", tenantId })],
    ["TEACHER with sub = learners.id", await sign({ sub: kid.rowId, role: "TEACHER", tenantId })],
    ["PARENT with the learnerId claim", await sign({ sub: randomUUID(), role: "PARENT", tenantId, learnerId: kid.rowId })],
  ];
  const before = await read(await web(kid));
  for (const [label, token] of denied) {
    assert.equal((await read(token)).statusCode, 403, `${label} read`);
    assert.equal((await write(token, { largeText: false, highContrast: false })).statusCode, 403, `${label} write`);
  }
  const afterRead = await read(await web(kid));
  assert.deepEqual(afterRead.json(), before.json(), "a refused write changes nothing");
});

test("the AAC board uses canonical learner ownership and the learner’s saved tile order", { skip: SKIP }, async () => {
  await db.execute(sql`INSERT INTO aac_vocabulary (learner_id, locale, symbol_key, label, grid_row, grid_col)
    VALUES (${kid.rowId}, 'en', 'pet', 'My dog', 1, 0), (${kid.rowId}, 'en', 'family', 'My family', 0, 1),
           (${sibling.rowId}, 'en', 'sibling-pet', 'Another dog', 0, 0)`);
  const board = (id: string, token: string) => app.inject({ method: "GET", url: `/api/assessments/accessibility-preferences/${id}/aac-board`,
    headers: { authorization: `Bearer ${token}` } });
  for (const [id, token] of [[kid.rowId, await web(kid)], [kid.userId, await issued(kid)]]) {
    const result = await board(id, token);
    assert.equal(result.statusCode, 200, result.body);
    assert.deepEqual(result.json().symbols.map((item: { id: string }) => item.id), ["family", "pet"]);
  }
  assert.equal((await board(sibling.rowId, await web(kid))).statusCode, 403);
  assert.equal((await board(kid.userId, await issued(kid, foreignTenantId))).statusCode, 403);
  assert.equal((await board(kid.rowId, "")).statusCode, 401);
});
