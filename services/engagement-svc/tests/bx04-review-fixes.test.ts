/**
 * BX04 adversarial-review fixes — server-authoritative gamification holds
 * service-wide, not only on the lesson path:
 *   - the public award route refuses EVERY server-awarded event family, and
 *     the client-reportable pings need an evidenceRef (idempotent per
 *     reference) under a per-day cap — no route lets a learner mint XP;
 *   - /api/engagement/events refuses client-authored XP and server-awarded
 *     types; streak_day still moves the streak, minting nothing;
 *   - a replayed lesson delivery echoes the ORIGINAL award (the drain-first
 *     race renders this response on the completion screen) and never moves
 *     the streak, leaderboard, badges or quests again;
 *   - concurrent deliveries of one level event land exactly one badge and
 *     one milestone award (badges unique index, migration 0344);
 *   - evidence-driven quest completion pays the chapter's configured
 *     xpReward/coinReward exactly once under concurrency;
 *   - the global leaderboard accumulates ONE row per learner (partial unique
 *     index over scope_id IS NULL) with weeklyXp summing per award;
 *   - the level_up:/caught_up: badge namespace is internal-only — a forged
 *     badge can no longer pre-empt the genuine milestone;
 *   - internal intake pins the learner to the payload tenant and refuses the
 *     repo-public dev fallback tokens outside development/test;
 *   - the levels cache is keyed per (caller, learner), so learning-svc's
 *     access rules run for every distinct caller.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL / DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { FastifyInstance } from "fastify";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let serviceHeaders: Record<string, string> = {};
let sqlTag: any;

// Stub learning-svc so the levels route has an upstream whose calls (and the
// Authorization each one carried) the suite can observe.
let learningStub: Server | null = null;
const stubCalls: Array<{ url: string; authorization: string }> = [];

const tenantId = randomUUID();
const otherTenantId = randomUUID();
const ids = { learnerUser: "", learner: "", learnerBUser: "", learnerB: "", parent: "" };
const tokens: Record<string, string> = {};

before(async () => {
  if (SKIP) return;

  // The levels route reads LEARNING_SVC_URL at module load — bind the stub
  // before src/index.js is imported.
  learningStub = createServer((req, res) => {
    stubCalls.push({ url: req.url ?? "", authorization: String(req.headers.authorization ?? "") });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ subjects: {} }));
  });
  await new Promise<void>((resolve) => learningStub!.listen(0, "127.0.0.1", resolve));
  const stubPort = (learningStub.address() as { port: number }).port;
  process.env.LEARNING_SVC_URL = `http://127.0.0.1:${stubPort}`;

  const { provisionTestDatabase, tenants, users, learners } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  sqlTag = sql;
  const { signJWT, internalServiceHeaders } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(tenants).values([
    { id: tenantId, name: "BX04R Tenant", type: "B2C_FAMILY" },
    { id: otherTenantId, name: "BX04R Other Tenant", type: "B2C_FAMILY" },
  ] as any);
  const [parent] = await db
    .insert(users)
    .values({ tenantId, name: "BX04R Parent", role: "PARENT", email: `bx04r-p-${randomUUID()}@test.local` } as any)
    .returning();
  ids.parent = parent.id;
  const mkLearner = async (name: string) => {
    const [user] = await db
      .insert(users)
      .values({ tenantId, name, role: "LEARNER", email: `bx04r-l-${randomUUID()}@test.local` } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId, userId: user.id, parentId: ids.parent, name, gradeLevel: "4" } as any)
      .returning();
    return { userId: user.id as string, learnerId: learner.id as string };
  };
  const a = await mkLearner("BX04R Kid A");
  ids.learnerUser = a.userId;
  ids.learner = a.learnerId;
  const b = await mkLearner("BX04R Kid B");
  ids.learnerBUser = b.userId;
  ids.learnerB = b.learnerId;

  tokens.learner = await signJWT({ sub: ids.learnerUser, role: "LEARNER", tenantId } as any);
  tokens.parent = await signJWT({ sub: ids.parent, role: "PARENT", tenantId } as any);
  serviceHeaders = internalServiceHeaders({ serviceName: "learning-svc", audience: "engagement-svc" });
});

// T3: every row this suite wrote is deleted again, so a database an earlier
// run used carries nothing of it into the next run (audit_events is
// append-only by trigger and keeps its rows; nothing reads them back here).
const createdQuestIds: string[] = [];
async function cleanup() {
  const learnerIds = [ids.learner, ids.learnerB].filter(Boolean);
  if (learnerIds.length > 0) {
    for (const table of [
      "xp_events",
      "badges",
      "streaks",
      "leaderboard_entries",
      "quest_progress",
      "currency_transactions",
      "virtual_currency",
    ]) {
      await db.execute(sqlTag`DELETE FROM ${sqlTag.identifier(table)} WHERE learner_id IN ${learnerIds}`);
    }
  }
  if (createdQuestIds.length > 0) await db.execute(sqlTag`DELETE FROM quests WHERE id IN ${createdQuestIds}`);
  await db.execute(sqlTag`DELETE FROM learners WHERE tenant_id IN ${[tenantId, otherTenantId]}`);
  await db.execute(sqlTag`DELETE FROM users WHERE tenant_id IN ${[tenantId, otherTenantId]}`);
  await db.execute(sqlTag`DELETE FROM tenants WHERE id IN ${[tenantId, otherTenantId]}`);
}

after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && sqlTag) await cleanup();
  if (teardown) await teardown();
  if (learningStub) await new Promise<void>((resolve) => learningStub!.close(() => resolve()));
});

async function count(query: any): Promise<number> {
  const result: any = await db.execute(query);
  const rows = Array.isArray(result) ? result : result.rows;
  return Number(rows[0]?.n ?? 0);
}

async function awardAsLearner(payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/engagement/xp/award",
    headers: { authorization: `Bearer ${tokens.learner}` },
    payload: { learnerId: ids.learner, ...payload },
  });
  return { status: res.statusCode, body: res.json() };
}

async function lessonCompleted(payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/engagement/internal/lesson-completed",
    headers: serviceHeaders,
    payload: { tenantId, learnerId: ids.learner, ...payload },
  });
  return { status: res.statusCode, body: res.json() };
}

/** Standard evidencing payload: 10 base + 4×3 + 1×1 + 10 first + 5 on-grade = 38. */
function evidencePayload(sessionId: string, skill = "ccss-math.4.NBT.B.4") {
  return {
    sessionId,
    tutorSlug: "nova",
    subjectKey: "math",
    mode: "lesson" as const,
    independentCorrect: 4,
    supportedSteps: 1,
    graphSkillIds: [skill],
    firstTimeSkill: true,
    deliveryBand: "4",
    gradeBand: "4",
    stars: 3,
  };
}

describe("BX04 review fixes", () => {
  it("refuses every server-awarded event family on the public award route", { skip: SKIP }, async () => {
    const serverAwarded = [
      "lesson_completed",
      "homework_completed",
      "tutor_session_completed",
      "quest_completed",
      "challenge_won",
      "badge_earned",
      "streak_maintained",
      "assessment_completed",
      "first_lesson",
      "perfect_score",
      "milestone_achieved",
    ];
    for (const eventType of serverAwarded) {
      const r = await awardAsLearner({ eventType, evidenceRef: `forge-${eventType}` });
      assert.equal(r.status, 400, `${eventType}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.error, "server_awarded_event", eventType);
    }
  });

  it("requires an evidenceRef on client pings and lands once per reference", { skip: SKIP }, async () => {
    const bare = await awardAsLearner({ eventType: "sel_checkin" });
    assert.equal(bare.status, 400, JSON.stringify(bare.body));
    assert.equal(bare.body.error, "evidence_ref_required");

    const first = await awardAsLearner({ eventType: "sel_checkin", evidenceRef: "sel-1" });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.xpAwarded, 5);
    assert.equal(first.body.alreadyAwarded, false);

    const replay = await awardAsLearner({ eventType: "sel_checkin", evidenceRef: "sel-1" });
    assert.equal(replay.status, 200, JSON.stringify(replay.body));
    assert.equal(replay.body.alreadyAwarded, true);
    assert.equal(replay.body.xpAwarded, 0);

    assert.equal(
      await count(
        sqlTag`SELECT count(*)::int AS n FROM xp_events WHERE learner_id = ${ids.learner} AND event_type = 'sel_checkin'`,
      ),
      1,
      "one sel_checkin row per evidence reference",
    );
  });

  it("caps client pings per UTC day so invented references cannot mint", { skip: SKIP }, async () => {
    const first = await awardAsLearner({ eventType: "daily_login", evidenceRef: "login-a" });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.xpAwarded, 2);
    const second = await awardAsLearner({ eventType: "daily_login", evidenceRef: "login-b" });
    assert.equal(second.status, 429, JSON.stringify(second.body));
    assert.equal(second.body.error, "daily_event_cap");
    // A RETRY of the already-recorded reference stays idempotent (200), even
    // with the cap full — only new references are refused.
    const retry = await awardAsLearner({ eventType: "daily_login", evidenceRef: "login-a" });
    assert.equal(retry.status, 200, JSON.stringify(retry.body));
    assert.equal(retry.body.alreadyAwarded, true);
    assert.equal(retry.body.xpAwarded, 0);
  });

  it("events route refuses client XP and server-awarded types; streak_day moves only the streak", { skip: SKIP }, async () => {
    const xpBefore = await count(
      sqlTag`SELECT count(*)::int AS n FROM xp_events WHERE learner_id = ${ids.learner}`,
    );
    const authored = await app.inject({
      method: "POST",
      url: "/api/engagement/events",
      headers: { authorization: `Bearer ${tokens.learner}` },
      payload: { learnerId: ids.learner, type: "streak_day", payload: { xp: 99999 } },
    });
    assert.equal(authored.statusCode, 400, authored.body);
    assert.equal(authored.json().error, "client_xp_not_allowed");

    for (const type of ["lesson_completed", "quest_finished", "badge_earned"]) {
      const r = await app.inject({
        method: "POST",
        url: "/api/engagement/events",
        headers: { authorization: `Bearer ${tokens.learner}` },
        payload: { learnerId: ids.learner, type },
      });
      assert.equal(r.statusCode, 400, `${type}: ${r.body}`);
      assert.equal(r.json().error, "server_awarded_event", type);
    }

    const ping = await app.inject({
      method: "POST",
      url: "/api/engagement/events",
      headers: { authorization: `Bearer ${tokens.learner}` },
      payload: { learnerId: ids.learner, type: "streak_day" },
    });
    assert.equal(ping.statusCode, 200, ping.body);
    assert.equal(ping.json().xpAwarded, 0, "streak_day mints nothing");

    const xpAfter = await count(
      sqlTag`SELECT count(*)::int AS n FROM xp_events WHERE learner_id = ${ids.learner}`,
    );
    assert.equal(xpAfter, xpBefore, "no xp_events row from the events route");
    const streakNow = await count(
      sqlTag`SELECT COALESCE(MAX(current_streak), 0)::int AS n FROM streaks WHERE learner_id = ${ids.learner}`,
    );
    assert.ok(streakNow >= 1, "streak_day advanced the streak");
  });

  it("a replayed delivery echoes the original award and never moves the streak", { skip: SKIP }, async () => {
    const sessionId = randomUUID();
    const first = await lessonCompleted(evidencePayload(sessionId));
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.alreadyAwarded, false);
    assert.equal(first.body.rewards.xpAwarded, 38, JSON.stringify(first.body.rewards));

    // Put the streak into a distinctive stale state: a redelivery is not
    // learner activity, so it must neither advance NOR reset this.
    const { streaks } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const staleDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    await db
      .update(streaks)
      .set({ currentStreak: 7, lastActivityDate: staleDate })
      .where(eq(streaks.learnerId, ids.learner));

    const replay = await lessonCompleted(evidencePayload(sessionId));
    assert.equal(replay.status, 200, JSON.stringify(replay.body));
    assert.equal(replay.body.alreadyAwarded, true);
    assert.equal(replay.body.rewards.xpAwarded, 38, "replay echoes the recorded award, not 0");

    const result: any = await db.execute(
      sqlTag`SELECT current_streak, last_activity_date FROM streaks WHERE learner_id = ${ids.learner}`,
    );
    const rows = Array.isArray(result) ? result : result.rows;
    assert.equal(Number(rows[0].current_streak), 7, "replay advanced or reset the streak");
    const lastActivity = new Date(rows[0].last_activity_date).getTime();
    assert.ok(
      Date.now() - lastActivity > 2 * 24 * 60 * 60 * 1000,
      "replay stamped lastActivityDate as fresh activity",
    );
    assert.equal(replay.body.rewards.streak.current, 7, "replay reports the untouched streak");
  });

  it("concurrent deliveries of one level event land one badge and one milestone award", { skip: SKIP }, async () => {
    const payload = {
      kind: "level_up",
      tenantId,
      learnerId: ids.learner,
      subjectKey: "science",
      tutorSlug: "terra",
      from: "3",
      to: "4",
    };
    const [r1, r2] = await Promise.all([
      app.inject({ method: "POST", url: "/api/engagement/internal/level-event", headers: serviceHeaders, payload }),
      app.inject({ method: "POST", url: "/api/engagement/internal/level-event", headers: serviceHeaders, payload }),
    ]);
    assert.equal(r1.statusCode, 200, r1.body);
    assert.equal(r2.statusCode, 200, r2.body);
    const flags = [r1.json().alreadyAwarded, r2.json().alreadyAwarded].sort();
    assert.deepEqual(flags, [false, true], "exactly one delivery awarded");

    assert.equal(
      await count(
        sqlTag`SELECT count(*)::int AS n FROM badges WHERE learner_id = ${ids.learner} AND badge_type = 'level_up:science:4'`,
      ),
      1,
      "one badge row",
    );
    assert.equal(
      await count(
        sqlTag`SELECT count(*)::int AS n FROM xp_events WHERE learner_id = ${ids.learner} AND event_type = 'milestone_achieved' AND metadata->>'badgeType' = 'level_up:science:4'`,
      ),
      1,
      "one milestone XP row",
    );
  });

  it("evidence completion pays the chapter's configured rewards exactly once under concurrency", { skip: SKIP }, async () => {
    const { quests, questProgress } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const skill = "ccss-math.4.NF.B.3";
    const [quest] = await db
      .insert(quests)
      .values({
        worldKey: "nova_number_galaxy",
        chapterNumber: 100000 + Math.floor(Math.random() * 800000),
        title: "BX04R boss chapter",
        subject: "Mathematics",
        tutorSlug: "nova",
        graphSkillIds: [skill],
        xpReward: 200,
        coinReward: 40,
      } as any)
      .returning();
    createdQuestIds.push(quest.id);
    await db
      .insert(questProgress)
      .values({ learnerId: ids.learner, questId: quest.id, status: "IN_PROGRESS", score: 75 } as any);

    const [d1, d2] = await Promise.all([
      lessonCompleted(evidencePayload(randomUUID(), skill)),
      lessonCompleted(evidencePayload(randomUUID(), skill)),
    ]);
    assert.equal(d1.status, 200, JSON.stringify(d1.body));
    assert.equal(d2.status, 200, JSON.stringify(d2.body));

    const [progressNow] = await db.select().from(questProgress).where(eq(questProgress.questId, quest.id));
    assert.equal(progressNow.status, "COMPLETED");
    assert.equal(progressNow.score, 100);

    const questXpRows: any = await db.execute(
      sqlTag`SELECT xp_amount FROM xp_events WHERE learner_id = ${ids.learner} AND event_type = 'quest_completed' AND metadata->>'questId' = ${quest.id}`,
    );
    const xpRows = Array.isArray(questXpRows) ? questXpRows : questXpRows.rows;
    assert.equal(xpRows.length, 1, "one quest completion award");
    assert.equal(Number(xpRows[0].xp_amount), 200, "the chapter's OWN xpReward, not the policy default");

    const coinRows: any = await db.execute(
      sqlTag`SELECT amount FROM currency_transactions WHERE learner_id = ${ids.learner} AND reference_id = ${quest.id} AND reason = 'quest_completed'`,
    );
    const coins = Array.isArray(coinRows) ? coinRows : coinRows.rows;
    assert.equal(coins.length, 1, "one coin grant");
    assert.equal(Number(coins[0].amount), 40, "the chapter's OWN coinReward");
    const wallet = await count(
      sqlTag`SELECT COALESCE(MAX(coins), 0)::int AS n FROM virtual_currency WHERE learner_id = ${ids.learner}`,
    );
    assert.ok(wallet >= 40, "coins landed in the wallet");
  });

  it("the global leaderboard accumulates one row per learner", { skip: SKIP }, async () => {
    const deliver = (payload: Record<string, unknown>) =>
      app.inject({
        method: "POST",
        url: "/api/engagement/internal/lesson-completed",
        headers: serviceHeaders,
        payload: { tenantId, learnerId: ids.learnerB, ...payload },
      });
    // Supported-only: base 10 + 3×1 = 13.
    const first = await deliver({
      sessionId: randomUUID(),
      tutorSlug: "nova",
      subjectKey: "math",
      mode: "lesson",
      independentCorrect: 0,
      supportedSteps: 3,
      graphSkillIds: [],
      deliveryBand: "3",
      gradeBand: "4",
    });
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().rewards.xpAwarded, 13, first.body);
    // Full evidence: 38.
    const second = await deliver(evidencePayload(randomUUID()));
    assert.equal(second.statusCode, 200, second.body);
    assert.equal(second.json().rewards.xpAwarded, 38, second.body);

    const result: any = await db.execute(
      sqlTag`SELECT total_xp, weekly_xp FROM leaderboard_entries WHERE learner_id = ${ids.learnerB} AND scope = 'global' AND scope_id IS NULL`,
    );
    const rows = Array.isArray(result) ? result : result.rows;
    assert.equal(rows.length, 1, "exactly one global row — no duplicates");
    assert.equal(Number(rows[0].total_xp), 51);
    assert.equal(Number(rows[0].weekly_xp), 51, "weeklyXp accumulates per award");
  });

  it("refuses forged level badge identities on the public badge route", { skip: SKIP }, async () => {
    for (const badgeType of ["caught_up:math", "level_up:math:4", "level_up", "caught_up"]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/engagement/badge/award",
        headers: { authorization: `Bearer ${tokens.learner}` },
        payload: { learnerId: ids.learner, badgeType, name: "Forged" },
      });
      assert.equal(res.statusCode, 400, `${badgeType}: ${res.body}`);
      assert.equal(res.json().error, "reserved_badge_type", badgeType);
    }
    // A benign custom badge still works.
    const ok = await app.inject({
      method: "POST",
      url: "/api/engagement/badge/award",
      headers: { authorization: `Bearer ${tokens.learner}` },
      payload: { learnerId: ids.learner, badgeType: "super_reader", name: "Super Reader" },
    });
    assert.equal(ok.statusCode, 200, ok.body);

    // The genuine internal milestone is therefore never pre-empted.
    const genuine = await app.inject({
      method: "POST",
      url: "/api/engagement/internal/level-event",
      headers: serviceHeaders,
      payload: { kind: "caught_up", tenantId, learnerId: ids.learner, subjectKey: "math" },
    });
    assert.equal(genuine.statusCode, 200, genuine.body);
    assert.equal(genuine.json().alreadyAwarded, false, "forgery did not pre-empt the milestone");
    assert.ok(genuine.json().xpAwarded > 0);
  });

  it("pins the internal payload's learner to its tenant", { skip: SKIP }, async () => {
    const mismatch = await app.inject({
      method: "POST",
      url: "/api/engagement/internal/lesson-completed",
      headers: serviceHeaders,
      payload: { sessionId: randomUUID(), tenantId: otherTenantId, learnerId: ids.learner },
    });
    assert.equal(mismatch.statusCode, 400, mismatch.body);
    assert.equal(mismatch.json().error, "learner_tenant_mismatch");

    const unknown = await app.inject({
      method: "POST",
      url: "/api/engagement/internal/lesson-completed",
      headers: serviceHeaders,
      payload: { sessionId: randomUUID(), tenantId, learnerId: randomUUID() },
    });
    assert.equal(unknown.statusCode, 404, unknown.body);
    assert.equal(unknown.json().error, "unknown_learner");
  });

  it("refuses the dev fallback service token outside development/test", { skip: SKIP }, async () => {
    const saved = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "staging";
      const res = await app.inject({
        method: "POST",
        url: "/api/engagement/internal/lesson-completed",
        headers: serviceHeaders,
        payload: { sessionId: randomUUID(), tenantId, learnerId: ids.learner },
      });
      assert.equal(res.statusCode, 401, res.body);
    } finally {
      // T3: assigning `undefined` to process.env stores the STRING
      // "undefined", which left NODE_ENV as an unknown environment for every
      // later case whenever the runner started without NODE_ENV.
      if (saved === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = saved;
    }
    // The same headers stay valid under test — the refusal above was the
    // environment line, not a broken fixture.
    const ok = await lessonCompleted(evidencePayload(randomUUID()));
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
  });

  it("keys the levels cache per caller, so upstream access rules run for each caller", { skip: SKIP }, async () => {
    const url = `/api/engagement/learners/${ids.learner}/levels`;
    stubCalls.length = 0;

    const asLearner = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${tokens.learner}` } });
    assert.equal(asLearner.statusCode, 200, asLearner.body);
    assert.equal(stubCalls.length, 1, "cold cache fetches upstream");

    const cachedLearner = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${tokens.learner}` } });
    assert.equal(cachedLearner.statusCode, 200, cachedLearner.body);
    assert.equal(stubCalls.length, 1, "same caller within the TTL is a cache hit");

    const asParent = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${tokens.parent}` } });
    assert.equal(asParent.statusCode, 200, asParent.body);
    assert.equal(stubCalls.length, 2, "a different caller must reach learning-svc itself");
    assert.equal(
      stubCalls[1].authorization,
      `Bearer ${tokens.parent}`,
      "the second fetch ran under the SECOND caller's credentials",
    );
  });
});
