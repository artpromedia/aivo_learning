import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { and, desc, eq } from "drizzle-orm";
import * as schema from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { KnowledgeCollectionSchema, StampDtoSchema, deriveCompletionId } from "@aivo/tutor-surface-protocol";
import { registerRecognitionRoutes } from "../src/routes/recognition.js";
import { registerRecognitionStampRoutes } from "../src/routes/recognition-stamps.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
let app: ReturnType<typeof Fastify>;
let db: schema.Database;
let teardown: () => Promise<void>;

before(async () => {
  if (SKIP) return;
  await initKeys();
  ({ db, teardown } = await schema.provisionTestDatabase());
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerRecognitionRoutes(app);
  await registerRecognitionStampRoutes(app);
  await app.ready();
});
after(async () => {
  await app?.close();
  await teardown?.();
});

async function family() {
  const [tenant] = await db.insert(schema.tenants).values({ name: `stamps-${randomUUID()}`, type: "B2C_FAMILY" }).returning();
  const user = async (role: string) => {
    const [row] = await db.insert(schema.users).values({ tenantId: tenant.id, name: `Private ${role}`, email: `${randomUUID()}@test.local`, role: role as any }).returning();
    return { ...row, token: await signJWT({ sub: row.id, role, tenantId: tenant.id }) };
  };
  const parent = await user("PARENT");
  const child = await user("LEARNER");
  const teacher = await user("TEACHER");
  const [learner] = await db.insert(schema.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Child" }).returning();
  const [teacherLink] = await db.insert(schema.learnerTeachers).values({ tenantId: tenant.id, learnerId: learner.id,
    teacherUserId: teacher.id, teacherEmail: teacher.email!, invitedBy: parent.id, status: "ACCEPTED" }).returning();
  const grant = async (extra: Partial<typeof schema.learnerRecognitionGrants.$inferInsert> = {}) => {
    const sessionId = randomUUID();
    const [row] = await db.insert(schema.learnerRecognitionGrants).values({ tenantId: tenant.id, learnerId: learner.id,
      sessionId, completionId: deriveCompletionId(tenant.id, learner.id, sessionId), catalogVersion: "recognition-catalog@1", effortStars: 2, ...extra }).returning();
    return row;
  };
  return { tenantId: tenant.id, parent, child, teacher, teacherLink, learner, user, grant };
}
type Family = Awaited<ReturnType<typeof family>>;
const command = (completionId: string) => ({ completionId, preset: "great-effort", commandId: randomUUID() });
async function call(fam: Family, token: string | null, suffix: string, payload?: unknown) {
  const res = await app.inject({ method: payload === undefined ? "GET" : "POST", url: `/api/family/learners/${fam.learner.id}/recognition${suffix}`,
    headers: token ? { authorization: `Bearer ${token}` } : {}, payload });
  return { status: res.statusCode, body: res.json() };
}
const send = (fam: Family, token: string, payload: unknown) => call(fam, token, "/stamps", payload);

test("linked parent and current teacher send private stamps; replay is immutable and audited only once", { skip: SKIP }, async () => {
  const fam = await family();
  const grant = await fam.grant();
  for (const actor of [fam.parent, fam.teacher]) {
    const payload = command(grant.completionId);
    const sent = await send(fam, actor.token, payload);
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    const stamp = StampDtoSchema.parse(sent.body);
    assert.equal(stamp.senderRole, actor.id === fam.parent.id ? "family" : "teacher");
    assert.deepEqual(await send(fam, actor.token, payload), sent);
    const audits = await db.select().from(schema.auditEvents).where(and(eq(schema.auditEvents.resourceId, stamp.stampId), eq(schema.auditEvents.eventType, "RECOGNITION_STAMP_SENT")));
    assert.equal(audits.length, 1);
    assert.equal(audits[0]!.userId, actor.id);
    assert.deepEqual(audits[0]!.details, { learnerId: fam.learner.id, callerRole: actor.role, stampId: stamp.stampId, completionId: grant.completionId, preset: payload.preset });
    assert.deepEqual(await send(fam, actor.token, { ...payload, preset: "kept-going" }), { status: 409, body: { error: "command_conflict" } });
    assert.deepEqual(await send(fam, actor.token, command(grant.completionId)), { status: 409, body: { error: "stamp_already_sent" } });
    const next = await fam.grant();
    assert.deepEqual(await send(fam, actor.token, { ...payload, completionId: next.completionId }), { status: 409, body: { error: "command_conflict" } });
  }
  const collection = KnowledgeCollectionSchema.parse((await call(fam, fam.child.token, "")).body.collection);
  assert.equal(collection.stamps.length, 2);
  assert.deepEqual(new Set(collection.stamps.map((stamp) => stamp.senderRole)), new Set(["family", "teacher"]));
  for (const stamp of collection.stamps) assert.deepEqual(Object.keys(stamp).sort(), ["completionId", "createdAt", "preset", "senderRole", "stampId"]);
  const text = JSON.stringify(collection);
  assert.ok(!text.includes(fam.parent.id) && !text.includes(fam.teacher.id) && !text.includes("Private"));
});

test("concurrent different commands insert one stamp; concurrent identical commands replay the same stamp", { skip: SKIP }, async () => {
  const fam = await family();
  const grant = await fam.grant();
  const results = await Promise.all([send(fam, fam.parent.token, command(grant.completionId)), send(fam, fam.parent.token, command(grant.completionId))]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(results.find((r) => r.status === 409)!.body.error, "stamp_already_sent");
  const payload = command((await fam.grant()).completionId);
  const replays = await Promise.all([send(fam, fam.teacher.token, payload), send(fam, fam.teacher.token, payload)]);
  assert.equal(replays[0]!.status, 200);
  assert.deepEqual(replays[0], replays[1]);
  assert.equal((await db.select().from(schema.learnerRecognitionStamps).where(eq(schema.learnerRecognitionStamps.learnerId, fam.learner.id))).length, 2);
});

test("ownership relink and guardian unlink revoke sending and targets, including command replay", { skip: SKIP }, async () => {
  const fam = await family();
  const grant = await fam.grant();
  const payload = command(grant.completionId);
  assert.equal((await send(fam, fam.parent.token, payload)).status, 200);
  const replacement = await fam.user("PARENT");
  await db.update(schema.learners).set({ parentId: replacement.id }).where(eq(schema.learners.id, fam.learner.id));
  assert.equal((await send(fam, fam.parent.token, payload)).status, 403);
  assert.equal((await call(fam, fam.parent.token, "/stamp-targets")).status, 403);
  assert.equal((await send(fam, replacement.token, payload)).status, 200);
  const guardian = await fam.user("PARENT");
  const [seat] = await db.insert(schema.learnerParents).values({ tenantId: fam.tenantId, learnerId: fam.learner.id, userId: guardian.id, status: "ACCEPTED" }).returning();
  assert.equal((await send(fam, guardian.token, payload)).status, 200);
  await db.update(schema.learnerParents).set({ status: "REVOKED", revokedAt: new Date() }).where(eq(schema.learnerParents.id, seat.id));
  assert.equal((await send(fam, guardian.token, payload)).status, 403);
  assert.equal((await call(fam, guardian.token, "/stamp-targets")).status, 403);
});

test("unassigned teacher and canonical revocation overriding a stale accepted teacher link are refused", { skip: SKIP }, async () => {
  const fam = await family();
  const payload = command((await fam.grant()).completionId);
  const stranger = await fam.user("TEACHER");
  assert.equal((await send(fam, stranger.token, payload)).status, 403);
  assert.equal((await call(fam, stranger.token, "/stamp-targets")).status, 403);
  assert.equal((await send(fam, fam.teacher.token, payload)).status, 200);
  await db.insert(schema.learnerAccessGrants).values({ tenantId: fam.tenantId, learnerId: fam.learner.id, userId: fam.teacher.id,
    grantedBy: fam.parent.id, relationship: "parent_invited_teacher", invitationSource: "parent_invited", status: "REVOKED" });
  assert.equal((await send(fam, fam.teacher.token, payload)).status, 403);
  assert.equal((await call(fam, fam.teacher.token, "/stamp-targets")).status, 403);
  await db.update(schema.learnerTeachers).set({ status: "REMOVED" }).where(eq(schema.learnerTeachers.id, fam.teacherLink.id));
  assert.equal((await send(fam, fam.teacher.token, command(payload.completionId))).status, 403);
});

test("caregiver and therapist with accepted progress grants, learner, unlinked parent and platform staff cannot send or list targets", { skip: SKIP }, async () => {
  const fam = await family();
  const payload = command((await fam.grant()).completionId);
  const tokens = [fam.child.token, (await fam.user("PARENT")).token, await signJWT({ sub: randomUUID(), tenantId: fam.tenantId, role: "PLATFORM_ADMIN" })];
  for (const role of ["CAREGIVER", "THERAPIST"]) {
    const adult = await fam.user(role);
    const [grant] = await db.insert(schema.learnerAccessGrants).values({ tenantId: fam.tenantId, learnerId: fam.learner.id,
      userId: adult.id, grantedBy: fam.parent.id, relationship: role === "CAREGIVER" ? "caregiver" : "parent_invited_therapist", invitationSource: "parent_invited", status: "ACCEPTED" }).returning();
    await db.insert(schema.accessGrantPermissions).values({ grantId: grant.id, permissionKey: role === "CAREGIVER" ? "caregiver.progress.view" : "therapist.progress.view", grantedBy: fam.parent.id });
    tokens.push(adult.token);
  }
  for (const token of tokens) {
    assert.equal((await send(fam, token, payload)).status, 403);
    assert.equal((await call(fam, token, "/stamp-targets")).status, 403);
  }
  assert.equal((await call(fam, null, "/stamps", payload)).status, 401);
  assert.equal((await call(fam, null, "/stamp-targets")).status, 401);
  for (const extra of [{ impersonatedBy: randomUUID() }, { imp: true, act: randomUUID(), imp_sid: randomUUID(), imp_exp: Math.floor(Date.now() / 1000) + 120, imp_writes_ok: true }]) {
    const token = await signJWT({ sub: fam.parent.id, tenantId: fam.tenantId, role: "PARENT", ...extra });
    assert.ok([401, 403].includes((await send(fam, token, payload)).status));
    assert.ok([401, 403].includes((await call(fam, token, "/stamp-targets")).status));
  }
  assert.equal((await db.select().from(schema.learnerRecognitionStamps).where(eq(schema.learnerRecognitionStamps.learnerId, fam.learner.id))).length, 0);
});

test("disabled preference refuses stamps; pending, foreign and unknown completions return identical non-leaking 404", { skip: SKIP }, async () => {
  const fam = await family();
  const foreign = await family();
  const grant = await fam.grant();
  await db.insert(schema.learnerAccessibilityPrefs).values({ learnerId: fam.learner.id, prefs: { encouragementStamps: false } });
  assert.deepEqual(await send(fam, fam.parent.token, command(grant.completionId)), { status: 403, body: { error: "stamps_disabled" } });
  await db.update(schema.learnerAccessibilityPrefs).set({ prefs: { encouragementStamps: true } }).where(eq(schema.learnerAccessibilityPrefs.learnerId, fam.learner.id));
  const [pending] = await db.insert(schema.lessonSessions).values({ tenantId: fam.tenantId, learnerId: fam.learner.id,
    tutorSku: "ADDON_TUTOR_MATH", subject: "math", status: "COMPLETED", completedAt: new Date() }).returning();
  for (const completionId of [deriveCompletionId(fam.tenantId, fam.learner.id, pending.id), (await foreign.grant()).completionId, randomUUID()]) {
    assert.deepEqual(await send(fam, fam.parent.token, command(completionId)), { status: 404, body: { error: "completion_not_eligible" } });
  }
  assert.equal((await send(fam, fam.parent.token, { ...command(grant.completionId), preset: "free text" })).status, 400);
  assert.equal((await send(fam, fam.parent.token, { completionId: grant.completionId })).status, 400);
  assert.equal((await db.select().from(schema.learnerRecognitionStamps).where(eq(schema.learnerRecognitionStamps.learnerId, fam.learner.id))).length, 0);
});

test("collection uses persisted cards and recognition inventory, never legacy XP or grant snapshot cards; stamps do not mutate rewards", { skip: SKIP }, async () => {
  const fam = await family();
  const foreign = await family();
  const empty = await call(fam, fam.child.token, "");
  assert.deepEqual(empty.body.collection, { cards: [], avatarUnlocks: [], stamps: [] });
  await db.insert(schema.xpEvents).values({ tenantId: fam.tenantId, learnerId: fam.learner.id, eventType: "lesson_completed", xpAmount: 30, sourceSessionId: randomUUID() });
  assert.deepEqual((await call(fam, fam.child.token, "")).body.collection, empty.body.collection);
  const grant = await fam.grant({ earnedCardIds: ["not-a-card-row"], avatarUnlockIds: ["explorer-hat"] });
  assert.deepEqual((await call(fam, fam.child.token, "")).body.collection.avatarUnlocks, []);
  const at = new Date("2026-01-02T12:00:00Z");
  await db.insert(schema.learnerKnowledgeCards).values({ tenantId: fam.tenantId, learnerId: fam.learner.id, completionId: grant.completionId,
    cardId: "unit-fractions", catalogVersion: "recognition-catalog@1", skillId: "ccss.math.3.nf.a.1", earnedAt: at });
  const foreignGrant = await foreign.grant();
  await db.insert(schema.learnerKnowledgeCards).values({ tenantId: foreign.tenantId, learnerId: foreign.learner.id, completionId: foreignGrant.completionId,
    cardId: "equal-groups", catalogVersion: "recognition-catalog@1", skillId: "ccss.math.3.oa.a.1" });
  const [item] = await db.insert(schema.avatarItems).values({ name: `Test hat ${randomUUID()}`, category: "hat", imageUrl: "/hat.svg" }).returning();
  await db.insert(schema.avatarInventory).values({ learnerId: fam.learner.id, itemId: item.id, acquisitionSource: "recognition_tier", acquisitionCompletionId: grant.completionId, purchasedAt: at });
  const rewards = async () => Promise.all([schema.xpEvents, schema.badges, schema.learnerBadges].map((table) => db.select().from(table as any).where(eq(table.learnerId, fam.learner.id))));
  const beforeRewards = await rewards();
  assert.equal((await send(fam, fam.parent.token, command(grant.completionId))).status, 200);
  assert.deepEqual(await rewards(), beforeRewards);
  const collection = KnowledgeCollectionSchema.parse((await call(fam, fam.child.token, "")).body.collection);
  assert.deepEqual(collection.cards, [{ cardId: "unit-fractions", catalogVersion: "recognition-catalog@1", completionId: grant.completionId, earnedAt: at.toISOString() }]);
  assert.deepEqual(collection.avatarUnlocks, [{ unlockId: "explorer-hat", completionId: grant.completionId, acquiredAt: at.toISOString() }]);
  assert.equal(collection.stamps.length, 1);
  assert.equal((await call(fam, foreign.child.token, "")).status, 403);
});

test("stamp targets are the latest ten grants, caller-specific, empty without grants, and do not expose sender identity", { skip: SKIP }, async () => {
  const fam = await family();
  assert.deepEqual((await call(fam, fam.parent.token, "/stamp-targets")).body, { learnerId: fam.learner.id, targets: [] });
  for (let i = 0; i < 12; i++) await fam.grant({ grantedAt: new Date(Date.UTC(2026, 1, 1, 0, i)) });
  const rows = await db.select().from(schema.learnerRecognitionGrants).where(eq(schema.learnerRecognitionGrants.learnerId, fam.learner.id)).orderBy(desc(schema.learnerRecognitionGrants.grantedAt)).limit(10);
  assert.equal((await send(fam, fam.parent.token, command(rows[0]!.completionId))).status, 200);
  for (const actor of [fam.parent, fam.teacher]) {
    const res = await call(fam, actor.token, "/stamp-targets");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.targets, rows.map((row, i) => ({ completionId: row.completionId, sessionId: row.sessionId, grantedAt: row.grantedAt.toISOString(), alreadySent: actor.id === fam.parent.id && i === 0 })));
    assert.ok(!JSON.stringify(res.body).includes(fam.parent.id));
  }
});
