/**
 * B07 — engagement-svc governance subscriber: a DSAR erase deletes every
 * gamification + SEL row for the subject (by learners.id OR learners.userId),
 * challenges the subject created keep other participants' scores (creator
 * reference cleared), receipt counts match the seeded rows, and export
 * returns the subject's rows and nothing of another learner's.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL / DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let s: any;

const tenant = randomUUID();
const ids = { learnerUser: "", learner: "", otherLearner: "", challenge: "" };

const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key";

before(async () => {
  if (SKIP) return;
  s = await import("@aivo/db");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await s.provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(s.tenants).values({ id: tenant, name: "B07 Tenant", type: "B2C_FAMILY" });
  const mkLearner = async (label: string) => {
    const [parent] = await db
      .insert(s.users)
      .values({ tenantId: tenant, name: `${label} parent`, role: "PARENT" })
      .returning();
    const [u] = await db
      .insert(s.users)
      .values({ tenantId: tenant, name: `${label} user`, role: "LEARNER" })
      .returning();
    const [l] = await db
      .insert(s.learners)
      .values({ tenantId: tenant, userId: u.id, parentId: parent.id, name: label })
      .returning();
    return { userId: u.id, learnerId: l.id };
  };
  const subject = await mkLearner("B07 subject");
  const other = await mkLearner("B07 other");
  ids.learnerUser = subject.userId;
  ids.learner = subject.learnerId;
  ids.otherLearner = other.learnerId;

  await db.insert(s.xpEvents).values([
    { tenantId: tenant, learnerId: ids.learner, eventType: "lesson", xpAmount: 10 },
    { tenantId: tenant, learnerId: ids.learner, eventType: "quest", xpAmount: 20 },
    { tenantId: tenant, learnerId: ids.otherLearner, eventType: "lesson", xpAmount: 5 },
  ]);
  await db.insert(s.badges).values({
    tenantId: tenant,
    learnerId: ids.learner,
    badgeType: "streak",
    name: "On Fire",
  });
  await db.insert(s.streaks).values({ learnerId: ids.learner, currentStreak: 4 });
  await db.insert(s.virtualCurrency).values({ learnerId: ids.learner, coins: 50 });
  await db.insert(s.selCheckins).values([
    { learnerId: ids.learner, emotion: "happy", intensity: 4, notes: "private feeling" },
    { learnerId: ids.otherLearner, emotion: "calm", intensity: 2 },
  ]);
  await db.insert(s.breakActivities).values({ learnerId: ids.learner, activityType: "stretch" });
  await db
    .insert(s.siblingLinks)
    .values({ learnerAId: ids.learner, learnerBId: ids.otherLearner });
  const [challenge] = await db
    .insert(s.challenges)
    .values({
      tenantId: tenant,
      challengeType: "quiz",
      title: "B07 duel",
      createdBy: ids.learner,
    })
    .returning();
  ids.challenge = challenge.id;
  await db.insert(s.challengeParticipants).values([
    { challengeId: ids.challenge, learnerId: ids.learner, score: 9 },
    { challengeId: ids.challenge, learnerId: ids.otherLearner, score: 7 },
  ]);
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await teardown?.();
});

describe("engagement-svc governance subscriber (B07)", { skip: SKIP }, () => {
  it("rejects a call without the internal key", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/__governance/erase",
      payload: { subjectId: ids.learner },
    });
    assert.equal(res.statusCode, 401);
  });

  it("export returns the subject's rows only, with a valid receipt", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/__governance/export",
      headers: { "x-internal-key": INTERNAL_KEY },
      payload: { subjectId: ids.learnerUser, tenantId: tenant, dsarId: "dsar-b07" },
    });
    assert.equal(res.statusCode, 200);
    const receipt = res.json();
    assert.equal(receipt.ok, true);
    assert.equal(receipt.service, "engagement-svc");
    assert.equal(receipt.operation, "export");
    assert.equal(receipt.subjectId, ids.learnerUser);
    assert.equal(receipt.dsarId, "dsar-b07");
    assert.equal(receipt.counts.xp_events, 2);
    assert.equal(receipt.counts.sel_checkins, 1);
    assert.equal(receipt.counts.badges, 1);
    assert.equal(receipt.counts.sibling_links, 1);
    assert.equal(receipt.counts.challenge_participants, 1);
    const learnerIds = receipt.bundle.xp_events.map((r: any) => r.learnerId);
    assert.ok(learnerIds.every((id: string) => id === ids.learner));
    assert.equal(receipt.bundle.sel_checkins[0].notes, "private feeling");
  });

  it("erase deletes subject rows, keeps other learners', counts match", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/__governance/erase",
      headers: { "x-internal-key": INTERNAL_KEY },
      payload: { subjectId: ids.learner, tenantId: tenant, dsarId: "dsar-b07" },
    });
    assert.equal(res.statusCode, 200);
    const receipt = res.json();
    assert.equal(receipt.ok, true);
    assert.equal(receipt.counts.xp_events, 2);
    assert.equal(receipt.counts.badges, 1);
    assert.equal(receipt.counts.streaks, 1);
    assert.equal(receipt.counts.virtual_currency, 1);
    assert.equal(receipt.counts.sel_checkins, 1);
    assert.equal(receipt.counts.break_activities, 1);
    assert.equal(receipt.counts.sibling_links, 1);
    assert.equal(receipt.counts.challenge_participants, 1);
    // The challenge row survives for the other participant, creator cleared.
    assert.equal(receipt.anonymizedCounts.challenges, 1);

    const { eq } = await import("drizzle-orm");
    const subjectXp = await db
      .select()
      .from(s.xpEvents)
      .where(eq(s.xpEvents.learnerId, ids.learner));
    assert.equal(subjectXp.length, 0);
    const otherXp = await db
      .select()
      .from(s.xpEvents)
      .where(eq(s.xpEvents.learnerId, ids.otherLearner));
    assert.equal(otherXp.length, 1);
    const otherCheckins = await db
      .select()
      .from(s.selCheckins)
      .where(eq(s.selCheckins.learnerId, ids.otherLearner));
    assert.equal(otherCheckins.length, 1);
    const [challenge] = await db
      .select()
      .from(s.challenges)
      .where(eq(s.challenges.id, ids.challenge));
    assert.ok(challenge, "challenge row kept for the other participant");
    assert.equal(challenge.createdBy, null);
    const otherScores = await db
      .select()
      .from(s.challengeParticipants)
      .where(eq(s.challengeParticipants.learnerId, ids.otherLearner));
    assert.equal(otherScores.length, 1);
  });

  it("a second erase is idempotent (zero counts, still a valid receipt)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/__governance/erase",
      headers: { "x-internal-key": INTERNAL_KEY },
      payload: { subjectId: ids.learner, tenantId: tenant },
    });
    assert.equal(res.statusCode, 200);
    const receipt = res.json();
    assert.equal(receipt.ok, true);
    assert.equal(receipt.counts.xp_events, 0);
  });

  it("an unresolvable subject alias is refused, not silently confirmed", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/__governance/erase",
      headers: { "x-internal-key": INTERNAL_KEY },
      payload: { subjectId: randomUUID(), tenantId: tenant },
    });
    assert.equal(res.statusCode, 500);
    const receipt = res.json();
    assert.equal(receipt.ok, false);
    assert.equal(receipt.error, "engagement_subject_alias_review_required");
  });
});
