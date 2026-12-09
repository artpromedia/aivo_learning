import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { computeGoalProgressStates, type MeasurementRow } from "../src/services/goal-progress.js";

const skip = dbSuiteSkip();

async function fixture(t: TestContext) {
  const tables = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerBrainCorrectionRoutes } = await import("../src/routes/brain-corrections.js");
  const { registerEngagementRoutes } = await import("../src/routes/engagement.js");
  const Fastify = (await import("fastify")).default;
  await initKeys();
  const db = tables.createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  t.after(async () => { await app.close(); await db.$client.end({ timeout: 2 }); });
  Object.assign(app, { db });
  await registerBrainCorrectionRoutes(app);
  await registerEngagementRoutes(app);
  await app.ready();
  const [tenant] = await db.insert(tables.tenants).values({ name: randomUUID(), type: "B2C_FAMILY" }).returning();
  const tenantId = tenant.id;
  const [parent, child] = await db.insert(tables.users).values(
    (["PARENT", "LEARNER"] as const).map((role) => ({
      tenantId, role, name: role, email: randomUUID() + "@example.test", emailVerified: true,
    })),
  ).returning();
  const [learner] = await db.insert(tables.learners).values({
    tenantId, parentId: parent.id, userId: child.id, name: "Child",
  }).returning();
  const learnerId = learner.id;
  const actor = { sub: parent.id, tenantId, role: "PARENT", email: parent.email! };
  const headers = { authorization: "Bearer " + await signJWT(actor, "10m") };
  const url = "/api/family/learners/" + learnerId;
  const profileId = randomUUID();
  await db.insert(tables.learnerBrainProfiles).values({
    id: profileId, learnerId, tenantId, revision: 4, approvalStatus: "approved",
    generatedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
  return { db, tables, actor, tenantId, learnerId, profileId, app, headers, url };
}

test("a family only sees the current profile's decision and its own correction history", { skip }, async (t) => {
  const { db, tables, actor, tenantId, learnerId, profileId, app, headers, url } = await fixture(t);
  const base = { tenantId, learnerId, actorUserId: actor.sub, brainProfileId: profileId, profileRevision: 4 };
  const decision = { ...base, action: "approved", consentVersion: "1", raiVersion: "1" };
  const read = async () => {
    const res = await app.inject({ method: "GET", url: url + "/brain/corrections", headers });
    assert.equal(res.statusCode, 200, res.body);
    return res.json();
  };
  await db.insert(tables.brainProfileApprovals).values([
    { ...decision, id: randomUUID(), profileRevision: 3, createdAt: "2026-01-01T00:00:00Z" },
    { ...decision, id: randomUUID(), brainProfileId: randomUUID(), createdAt: "2026-01-02T00:00:00Z" },
  ]);
  assert.equal((await read()).approval, null);
  await db.insert(tables.brainProfileApprovals).values({
    ...decision, id: randomUUID(), createdAt: "2026-01-03T00:00:00Z",
  });
  assert.equal((await read()).approval?.profileRevision, 4);
  await db.insert(tables.brainProfileApprovals).values({
    ...decision, id: randomUUID(), action: "declined", createdAt: "2026-01-04T00:00:00Z",
  });
  assert.equal((await read()).approval, null);
  const otherTenant = randomUUID();
  await db.insert(tables.learnerBrainProfiles).values({
    id: randomUUID(), learnerId, tenantId: otherTenant, revision: 7,
    generatedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
  await db.insert(tables.brainProfileParentCorrections).values([
    { ...base, id: randomUUID(), fieldPath: "supports", correctedValue: "old request", profileRevision: 3, createdAt: "2026-01-05T00:00:00Z" },
    { ...base, id: randomUUID(), fieldPath: "supports", correctedValue: "private", tenantId: otherTenant, createdAt: "2026-01-06T00:00:00Z" },
  ]);
  const result = await read();
  assert.equal(result.profile.revision, 4);
  assert.deepEqual(result.corrections.map((r: { correctedValue: string }) => r.correctedValue), ["old request"]);
});

test("old online and queued corrections cannot be rebound to a later profile", { skip }, async (t) => {
  const { db, tables, learnerId, profileId, app, headers, url } = await fixture(t);
  for (const reference of [{ brainProfileId: profileId, profileRevision: 3 }, { brainProfileId: randomUUID(), profileRevision: 4 }]) {
    const res = await app.inject({
      method: "POST", url: url + "/brain/corrections",
      headers: { ...headers, ...(reference.profileRevision === 3 ? { "x-aivo-queued-at": new Date().toISOString() } : {}) },
      payload: { ...reference, fieldPath: "supports", correctedValue: "quiet breaks" },
    });
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().code, "stale_profile_revision");
  }
  assert.equal((await db.select().from(tables.brainProfileParentCorrections)
    .where(eq(tables.brainProfileParentCorrections.learnerId, learnerId))).length, 0);
  const res = await app.inject({
    method: "POST", url: url + "/brain/corrections", headers,
    payload: { brainProfileId: profileId, profileRevision: 4, fieldPath: "supports", correctedValue: "quiet breaks" },
  });
  assert.equal(res.statusCode, 201, res.body);
  assert.equal(res.json().correction.profileRevision, 4);
});

test("competing first settings saves cannot overwrite an opt-out", { skip }, async (t) => {
  const { db, actor } = await fixture(t);
  const { getAdultPersonalSettings, saveAdultPersonalSettings } = await import("../src/lib/adult-journeys.js");
  const initial = await getAdultPersonalSettings(db, actor);
  assert.ok(initial.ok);
  const edits = [{ email: false, push: false }, { email: true, push: true }];
  const results = await Promise.all(edits.map((edit) => saveAdultPersonalSettings(db, actor, {
    ...edit, revision: initial.value.revision,
  })));
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal(results.filter((r) => !r.ok && r.status === 409 && r.code === "stale_revision").length, 1);
  const read = await getAdultPersonalSettings(db, actor);
  assert.ok(read.ok);
  assert.deepEqual({ email: read.value.email, push: read.value.push }, edits[results.findIndex((r) => r.ok)]);
  assert.notEqual(read.value.revision, initial.value.revision);
  const stale = await saveAdultPersonalSettings(db, actor, { ...edits[0], revision: initial.value.revision });
  assert.ok(!stale.ok && stale.status === 409);
});

test("an AAC board respects the persisted grid order after a vocabulary edit", { skip }, async (t) => {
  const { db, learnerId, tables } = await fixture(t);
  const { buildSymbolBoard } = await import("../src/lib/aac-board.js");
  const before = await buildSymbolBoard(db, learnerId, "en");
  const [first] = before.items;
  const original = first.label;
  const symbols = tables.aacVocabulary;
  const { and } = await import("drizzle-orm");
  await db.update(symbols).set({ label: "Edited " + original, updatedAt: new Date() })
    .where(and(eq(symbols.learnerId, learnerId), eq(symbols.symbolKey, first.id)));
  // Insert in the opposite order from the parent's chosen positions.
  await db.insert(symbols).values([1, 0].map((col) => ({
    learnerId, label: "My word " + col, symbolKey: "mine_" + col,
    locale: "en", gridRow: before.grid.rows, gridCol: col,
  })));
  const after = await buildSymbolBoard(db, learnerId, "en");
  const order = after.items.map(({ position }) => position.row * after.grid.cols + position.col);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(after.items.find((i) => i.id === first.id)?.label, "Edited " + original);
});

test("a missing follow-up week is unmeasured, even with a future session", { skip }, async (t) => {
  const { db, tables, tenantId, learnerId, app, headers, url } = await fixture(t);
  const session = { tenantId, learnerId, tutorSku: "ADDON_TUTOR_MATH", subject: "math" };
  const prior = new Date(Date.now() - 9 * 86400000);
  await db.insert(tables.lessonSessions).values([
    { ...session, startedAt: prior, completedAt: new Date(prior.valueOf() + 600_000) },
    { ...session, startedAt: new Date(Date.now() + 86400000) },
  ]);
  const res = await app.inject({ method: "GET", url: url + "/engagement", headers });
  assert.equal(res.statusCode, 200, res.body);
  const { aggregates } = res.json();
  assert.deepEqual(aggregates.trend, { lessonsCompleted: null, activeDays: null, minutes: null, trendReason: "insufficient_history" });
  assert.equal(aggregates.sessions.thisWeek, 0);
  assert.equal(aggregates.minutes.thisWeek, null);
  assert.equal(aggregates.minutes.previousWeek, 10);
});

test("goal evidence needs the same learner, measure, unit and direction", () => {
  const row: MeasurementRow = {
    goalId: "goal", learnerId: "child", tenantId: "tenant", domain: "speech", measureKind: "frequency",
    value: 15, unit: "per-day", direction: "increase", isTarget: false, isBaseline: false,
    evidenceChannel: "independent", occurredAt: new Date("2026-01-01"),
  };
  for (const change of [{ unit: "per-hour" }, { direction: "decrease" }, { measureKind: "latency" },
    { learnerId: "another" }, { tenantId: "another" }, { domain: "sel" }]) {
    const { states } = computeGoalProgressStates([
      { ...row, ...change, isTarget: true, value: 1 },
      { ...row, ...change },
      { ...row, occurredAt: new Date("2026-01-02"), value: 5 },
    ], "2026-01-03T00:00:00Z");
    const own = states.find((s) => s.tenantId === row.tenantId && s.learnerId === row.learnerId)!;
    assert.equal(own.status, "emerging", JSON.stringify(change));
    assert.equal(own.target, undefined);
  }
});
