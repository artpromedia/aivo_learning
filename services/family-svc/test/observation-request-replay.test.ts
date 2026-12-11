process.env.TZ = "UTC";
import { test, type TestContext } from "node:test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const skip = dbSuiteSkip();
async function fixture(t: TestContext) {
  const tables = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerObservationRoutes } = await import("../src/routes/observations.js");
  const { registerTaskRequestRoutes } = await import("../src/routes/task-requests.js");
  const Fastify = (await import("fastify")).default;
  await initKeys();
  const { db, teardown } = await tables.provisionTestDatabase();
  const app = Fastify({ logger: false });
  t.after(async () => { await app.close(); await teardown(); });
  Object.assign(app, { db });
  await registerTaskRequestRoutes(app);
  await registerObservationRoutes(app);
  await app.ready();
  const [tenant] = await db.insert(tables.tenants).values({ name: randomUUID(), type: "B2C_FAMILY" }).returning();
  const tenantId = tenant.id;
  const [parent, child, caregiver] = await db.insert(tables.users).values(
    (["PARENT", "LEARNER", "CAREGIVER"] as const).map(role => ({
      tenantId, role, name: role, email: randomUUID() + "@example.test", emailVerified: true,
    })),
  ).returning();
  const [learner] = await db.insert(tables.learners).values({
    tenantId, parentId: parent.id, userId: child.id, name: "Child",
  }).returning();
  const learnerId = learner.id;
  await db.insert(tables.learnerCaregivers).values({
    tenantId, learnerId, caregiverUserId: caregiver.id, caregiverEmail: caregiver.email!,
    invitedBy: parent.id, status: "ACCEPTED",
  });
  const auth = async (sub: string, role: string) => ({
    authorization: "Bearer " + await signJWT({ sub, tenantId, role }, "10m"),
  });
  const headers = await auth(caregiver.id, "CAREGIVER");
  const parentHeaders = await auth(parent.id, "PARENT");
  const tasks = "/api/family/task-requests";
  const observations = "/api/family/observations";
  const ask = async () => {
    const res = await app.inject({ method: "POST", url: tasks, headers: parentHeaders,
      payload: { kind: "observation_requested", learnerId, recipientUserId: caregiver.id, note: "Read together" } });
    assert.equal(res.statusCode, 201, res.body);
    return String(res.json().request.id);
  };
  const save = (taskRequestId: string, notes = "Read a page") => app.inject({
    method: "POST", url: observations, headers, payload: { learnerId, taskRequestId, notes },
  });
  const complete = (id: string, evidenceId: string) => app.inject({
    method: "POST", url: tasks + "/" + id + "/complete", headers,
    payload: { evidence: { kind: "observation", id: evidenceId } },
  });
  const expire = () => db.insert(tables.learnerAccessGrants).values({
    tenantId, learnerId, userId: caregiver.id, grantedBy: parent.id, relationship: "caregiver",
    invitationSource: "parent_invited", status: "ACCEPTED", expiresAt: new Date(Date.now() - 60_000),
  });
  const relationship = () => tables.resolveLearnerAccess(db, {
    actorId: caregiver.id, actorRole: "CAREGIVER", actorTenantId: tenantId, learnerId,
  });
  return { app, db, tables, tenantId, learnerId, parent, caregiver, ask, save, complete, expire, relationship,
    tasks, observations, headers, parentHeaders };
}

test("lost observation response and simultaneous retries leave one first version per request", { skip }, async t => {
  const h = await fixture(t);
  const [a, b] = [await h.ask(), await h.ask()];
  const first = await h.save(a);
  assert.equal(first.statusCode, 200, first.body);
  const retried = await h.save(a);
  assert.equal(retried.json().id, first.json().id);
  assert.equal((await h.save(a, "A different observation")).statusCode, 409);
  const pair = await Promise.all([h.save(b), h.save(b)]);
  assert.equal(pair[0].statusCode, 200, pair[0].body);
  assert.equal(pair[1].statusCode, 200, pair[1].body);
  assert.equal(pair[0].json().id, pair[1].json().id);
  assert.notEqual(first.json().id, pair[0].json().id);
  const list = await h.app.inject({ method: "GET", url: h.tasks, headers: h.headers });
  const rows = list.json().requests;
  assert.equal(rows.length, 2);
  for (const [id, evidenceId] of [[a, first.json().id], [b, pair[0].json().id]]) {
    const task = rows.find((r: { id: string }) => r.id === id);
    assert.equal(task.status, "REQUESTED");
    assert.equal(task.completionEvidenceId, evidenceId);
    assert.equal(task.completionEvidenceKind, "observation");
    assert.equal(task.supportsObservationReplay, true);
    assert.equal((await h.complete(id, evidenceId)).statusCode, 200);
    assert.equal((await h.complete(id, evidenceId)).json().deduped, true);
  }
  const { caregiverObservations: obs, contributionSubmissionVersions: versions } = h.tables;
  const saved = await h.db.select().from(obs).where(eq(obs.learnerId, h.learnerId));
  assert.equal(saved.length, 2);
  assert.ok(saved.every(row => row.submittedBy === h.caregiver.id && row.tenantId === h.tenantId));
  const history = await h.db.select().from(versions).where(and(eq(versions.learnerId, h.learnerId),
    eq(versions.sourceKind, "caregiver_observation")));
  assert.equal(history.length, 2);
});

test("an observation cannot close another request or replace an existing reservation", { skip }, async t => {
  const h = await fixture(t);
  const [a, b] = [await h.ask(), await h.ask()];
  const first = (await h.save(a)).json().id;
  assert.equal((await h.complete(b, first)).statusCode, 409);
  const second = (await h.save(b)).json().id;
  assert.equal((await h.complete(a, second)).statusCode, 409);
  assert.equal((await h.complete(a, first)).statusCode, 200);
  assert.equal((await h.complete(a, second)).statusCode, 409);
});

test("withdrawn, missing and misaddressed requests cannot create a contribution", { skip }, async t => {
  const h = await fixture(t);
  const id = await h.ask();
  const wrong = await h.app.inject({ method: "POST", url: h.observations, headers: h.parentHeaders,
    payload: { learnerId: h.learnerId, taskRequestId: id, notes: "Wrong recipient" } });
  assert.equal(wrong.statusCode, 404);
  assert.equal((await h.save(randomUUID())).statusCode, 404);
  assert.equal((await h.save("")).statusCode, 400);
  const withdrawn = await h.app.inject({ method: "POST", url: h.tasks + "/" + id + "/withdraw", headers: h.parentHeaders });
  assert.equal(withdrawn.statusCode, 200, withdrawn.body);
  assert.equal((await h.save(id)).statusCode, 409);
  const obs = h.tables.caregiverObservations;
  assert.equal((await h.db.select().from(obs).where(eq(obs.learnerId, h.learnerId))).length, 0);
});

test("expired coverage blocks edits and replay of the private completed request", { skip }, async t => {
  const h = await fixture(t);
  const [id, waiting] = [await h.ask(), await h.ask()];
  const evidenceId = (await h.save(id)).json().id;
  const done = await h.complete(id, evidenceId);
  assert.equal(done.statusCode, 200, done.body);
  assert.equal((await h.relationship()).allow, true);
  await h.expire();
  assert.equal((await h.relationship()).allow, false);
  const replay = await h.complete(id, evidenceId);
  assert.equal(replay.statusCode, 403, replay.body);
  assert.ok(!replay.body.includes("Read together"));
  assert.equal((await h.save(id)).statusCode, 403);
  assert.equal((await h.save(waiting)).statusCode, 403);
  const edit = await h.app.inject({ method: "PATCH", url: h.observations + "/" + evidenceId, headers: h.headers,
    payload: { notes: "Stale edit" } });
  assert.equal(edit.statusCode, 403, edit.body);
  const list = await h.app.inject({ method: "GET", url: h.tasks, headers: h.headers });
  assert.deepEqual(list.json().requests, []);
});

test("future caregiver coverage cannot be activated by a stale accepted invitation", { skip }, async t => {
  const h = await fixture(t);
  const id = await h.ask();
  const { learnerAccessGrants, accessGrantPermissions } = h.tables;
  const [grant] = await h.db.insert(learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, userId: h.caregiver.id, grantedBy: h.parent.id,
    relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED",
    effectiveAt: new Date(Date.now() + 3600_000), expiresAt: new Date(Date.now() + 7 * 86400_000),
  }).returning();
  await h.db.insert(accessGrantPermissions).values({
    grantId: grant.id, grantedBy: h.parent.id, permissionKey: "caregiver.progress.view",
  });
  const get = async () => (await h.app.inject({ method: "GET", url: h.tasks, headers: h.headers })).json().requests;
  assert.deepEqual(await get(), []);
  assert.equal((await h.save(id)).statusCode, 403);
  assert.equal((await h.relationship()).allow, false);
  const user = { sub: h.caregiver.id, tenantId: h.tenantId };
  for (const [now, active] of [
    [new Date(grant.effectiveAt.getTime() - 1), false],
    [grant.effectiveAt, true],
    [grant.expiresAt!, false],
  ] as const) {
    const { grants } = await h.tables.resolveEffectivePermissions(h.db, user, h.learnerId, now);
    const listed = await h.tables.listAccessibleLearnerGrants(h.db, user, now);
    assert.deepEqual(grants.map(g => g.id), active ? [grant.id] : []);
    assert.deepEqual((listed.get(h.learnerId) ?? []).map(g => g.id), active ? [grant.id] : []);
  }
  await h.db.update(learnerAccessGrants).set({ effectiveAt: new Date(Date.now() - 60_000) })
    .where(eq(learnerAccessGrants.id, grant.id));
  assert.equal((await get()).length, 1);
  assert.equal((await h.relationship()).allow, true);
  assert.equal((await h.save(id)).statusCode, 200);
});
