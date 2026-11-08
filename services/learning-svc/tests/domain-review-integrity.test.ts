/**
 * Audit B03/B04 regressions — adult review of banked domain responses.
 *
 * Real migrated Postgres, the real decide route (JWT auth, relationship
 * authorization), real constraints. Each case FAILED on the audit baseline
 * (main 0d6c415f):
 *   - the route passed `skillId: resp.stepId`, so the mastery observation
 *     credited a shell step id ("s1") instead of the canonical graph skill;
 *   - review decision, response result and outbox row were three separate
 *     writes — a crash between them left a decided review without evidence;
 *   - two concurrent confirm/reject calls could both proceed;
 *   - the outbox key was `mastery-observations:<session>:<learner>`, so the
 *     SECOND reviewed response in a session conflicted (do-nothing) and never
 *     reached mastery.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
let db: any, closeDb: any, app: any;

before(async () => {
  if (SKIP) return;
  process.env.AIVO_MASTERY_MODEL_ENABLED = "1";
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const Fastify = (await import("fastify")).default;
  const { registerDomainItemRoutes } = await import("../src/routes/domain-items.js");
  app = Fastify({ logger: false });
  registerDomainItemRoutes(app, db);
  await app.ready();
});
after(async () => {
  if (SKIP) return;
  if (app) await app.close();
  if (db && closeDb) await closeDb(db);
});

const PRIMARY_SKILL = "ela.reading.main-idea.g3";
const BRIDGE_SKILL = "ela.reading.main-idea.g2";

async function seedWorld() {
  const { tenants, users, learners, learnerTeachers, lessonSessions, domainItems } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const tenantId = randomUUID();
  const stamp = tenantId.slice(0, 8);
  await db.insert(tenants).values({ id: tenantId, name: `rev-${stamp}`, slug: `rev-${stamp}` });
  const [parent] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "P", role: "PARENT", email: `p-${stamp}@t.test` }).returning({ id: users.id });
  const [learner] = await db.insert(learners).values({ id: randomUUID(), tenantId, userId: parent.id, parentId: parent.id, name: "Kid", dateOfBirth: "2017-01-01" }).returning({ id: learners.id });
  const [otherLearner] = await db.insert(learners).values({ id: randomUUID(), tenantId, userId: parent.id, parentId: parent.id, name: "Other Kid", dateOfBirth: "2016-01-01" }).returning({ id: learners.id });
  const [teacher] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "T", role: "TEACHER", email: `t-${stamp}@t.test` }).returning({ id: users.id });
  const [stranger] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "S", role: "TEACHER", email: `s-${stamp}@t.test` }).returning({ id: users.id });
  await db.insert(learnerTeachers).values({ learnerId: learner.id, teacherUserId: teacher.id, teacherEmail: `t-${stamp}@t.test`, invitedBy: parent.id, tenantId, status: "ACCEPTED" });

  const mkItem = async (over: Record<string, unknown> = {}) => {
    const [row] = await db.insert(domainItems).values({
      itemKey: `rev.item.${randomUUID().slice(0, 8)}`, version: 1, schema: "CHR-SEQ@v1", construct: "seq",
      payload: { events: ["x", "y"] }, answerKey: null, scoringMode: "adult_review", rubric: { version: "r@v1" },
      status: "approved", authoredBy: "author-1", reviewedBy: "reviewer-1", approvedAt: new Date(), ...over,
    }).returning();
    return row;
  };
  const itemA = await mkItem();
  const itemB = await mkItem();
  const itemC = await mkItem();
  const itemD = await mkItem();

  const step = (id: string, item: { itemKey: string }, extra: Record<string, unknown> = {}) => ({
    id, stage: "guided_practice", kind: "choice", prompt: `Step ${id}`,
    domainTask: { schema: "CHR-SEQ@v1", itemRef: { itemKey: item.itemKey, version: 1 } },
    ...extra,
  });
  const mkSession = async (learnerIdFor: string, shellOver: Record<string, unknown> = {}) => {
    const [row] = await db.insert(lessonSessions).values({
      tenantId, learnerId: learnerIdFor, tutorSku: "sage", subject: "ela", status: "IN_PROGRESS",
      sessionData: {
        lessonShell: {
          lesson: { skillCode: "ELA.3.R.7", steps: [step("s1", itemA), step("s2", itemB, { constructId: BRIDGE_SKILL }), step("s3", itemC), step("s4", itemD)] },
          templateId: `tpl-${stamp}`, lessonVersion: 1, graphSkillIds: [PRIMARY_SKILL], evidenceRole: "graph", subjectKey: "ela",
          ...shellOver,
        },
      },
    }).returning({ id: lessonSessions.id });
    return row.id as string;
  };
  const sessionId = await mkSession(learner.id);
  const otherSession = await mkSession(otherLearner.id);
  const practiceSession = await mkSession(learner.id, { evidenceRole: "practice_only" });

  const teacherJwt = await signJWT({ sub: teacher.id, tenantId, role: "TEACHER" } as never);
  const strangerJwt = await signJWT({ sub: stranger.id, tenantId, role: "TEACHER" } as never);
  const parentJwt = await signJWT({ sub: parent.id, tenantId, role: "PARENT" } as never);
  return { tenantId, learnerId: learner.id, otherLearnerId: otherLearner.id, teacherId: teacher.id, teacherJwt, strangerJwt, parentJwt, sessionId, otherSession, practiceSession, itemA, itemB, itemC, itemD };
}

async function recordPending(w: Awaited<ReturnType<typeof seedWorld>>, stepId: string, item: { itemKey: string }, over: Record<string, unknown> = {}) {
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const r = await scoreBankedDomainResponse(db, {
    tenantId: w.tenantId, learnerId: w.learnerId, sessionId: w.sessionId, stepId,
    itemKey: item.itemKey, itemVersion: 1, response: { text: "learner words" }, idempotencyKey: `rev-${randomUUID()}`,
    ...over,
  });
  assert.equal(r.result, "pending_review");
  return r.responseId;
}

const decide = (responseId: string, jwt: string, payload: Record<string, unknown>) =>
  app.inject({ method: "POST", url: `/api/learning/domain-reviews/${responseId}/decide`, headers: { authorization: `Bearer ${jwt}` }, payload });

async function outboxRows(tenantId: string) {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  return db.select().from(adaptiveEventOutbox).where(and(eq(adaptiveEventOutbox.tenantId, tenantId), eq(adaptiveEventOutbox.eventType, "learning.mastery_observations")));
}

test("confirmed review emits the canonical graph skill (never the step id) with review-scoped identity", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const { domainResponseReviews, domainItemResponses } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const r1 = await recordPending(w, "s1", w.itemA);
  const res = await decide(r1, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.skillId, PRIMARY_SKILL, "template primary graph skill, not the step id");
  assert.equal(body.skillBinding, "graph_primary");
  assert.equal(body.masteryEnqueued, true);
  const [review] = await db.select().from(domainResponseReviews).where(eq(domainResponseReviews.responseId, r1));
  assert.equal(review.status, "confirmed");
  assert.equal(review.reviewerId, w.teacherId);
  const [resp] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, r1));
  assert.equal(resp.result, "correct");
  const rows = await outboxRows(w.tenantId);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].idempotencyKey, `mastery-observations:${w.sessionId}:${w.learnerId}:review:${review.id}`);
  const obs = rows[0].payload.observations[0];
  assert.equal(obs.skill_id, PRIMARY_SKILL);
  assert.notEqual(obs.skill_id, "s1");
  assert.equal(obs.event_id, `${w.sessionId}:step:s1:review:${review.id}`);
  assert.equal(obs.source, "adult_review");
  assert.equal(obs.item_id, w.itemA.id);
  assert.equal(obs.reviewId, review.id);
  assert.equal(obs.skillBinding, "graph_primary");
});

test("two reviewed steps in one session BOTH reach mastery; a replay of one deduplicates without suppressing the other", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const r1 = await recordPending(w, "s1", w.itemA);
  const r2 = await recordPending(w, "s2", w.itemB);
  assert.equal((await decide(r1, w.teacherJwt, { decision: "confirmed", score: { correct: true } })).statusCode, 200);
  const second = await decide(r2, w.teacherJwt, { decision: "confirmed", score: { correct: false } });
  assert.equal(second.statusCode, 200, second.body);
  assert.equal(second.json().skillId, BRIDGE_SKILL, "a bridge step keys its own construct");
  assert.equal(second.json().skillBinding, "construct");
  assert.equal(second.json().masteryEnqueued, true, "the second review is NOT swallowed by the first's outbox key");
  const rows = await outboxRows(w.tenantId);
  assert.equal(rows.length, 2, "one outbox row per review");
  assert.deepEqual(rows.map((r: any) => r.payload.observations[0].skill_id).sort(), [BRIDGE_SKILL, PRIMARY_SKILL].sort());
  // Replay of the first decision: refused, and nothing new is enqueued.
  const replay = await decide(r1, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
  assert.equal(replay.statusCode, 409);
  assert.equal(replay.json().error, "review_already_decided");
  assert.equal((await outboxRows(w.tenantId)).length, 2);
});

test("concurrent confirm and reject: exactly one winner; decision, response and outbox agree", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const { domainResponseReviews, domainItemResponses } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  for (let round = 0; round < 3; round++) {
    const tenantRows = (await outboxRows(w.tenantId)).length;
    const rid = await recordPending(w, "s3", w.itemC, { idempotencyKey: `race-${round}-${randomUUID()}` });
    const [a, b] = await Promise.all([
      decide(rid, w.teacherJwt, { decision: "confirmed", score: { correct: true } }),
      decide(rid, w.teacherJwt, { decision: "rejected" }),
    ]);
    const codes = [a.statusCode, b.statusCode].sort();
    assert.deepEqual(codes, [200, 409], `round ${round}: ${a.body} / ${b.body}`);
    const winner = a.statusCode === 200 ? "confirmed" : "rejected";
    const [review] = await db.select().from(domainResponseReviews).where(eq(domainResponseReviews.responseId, rid));
    assert.equal(review.status, winner);
    const [resp] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, rid));
    assert.equal(resp.result, winner === "confirmed" ? "correct" : "recorded");
    const after = (await outboxRows(w.tenantId)).length;
    assert.equal(after - tenantRows, winner === "confirmed" ? 1 : 0, "outbox rows match the single winning decision");
  }
});

test("injected crash on the outbox write rolls the decision and the response result back; retry succeeds", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const { domainResponseReviews, domainItemResponses } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const rid = await recordPending(w, "s1", w.itemA);
  const fn = `rev_crash_${w.tenantId.replace(/-/g, "")}`;
  await db.execute(sql.raw(`CREATE OR REPLACE FUNCTION ${fn}() RETURNS trigger AS $$ BEGIN IF NEW.tenant_id = '${w.tenantId}'::uuid AND NEW.event_type = 'learning.mastery_observations' THEN RAISE EXCEPTION 'injected outbox crash'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`));
  await db.execute(sql.raw(`CREATE TRIGGER ${fn} BEFORE INSERT ON adaptive_event_outbox FOR EACH ROW EXECUTE FUNCTION ${fn}()`));
  try {
    const crashed = await decide(rid, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
    assert.equal(crashed.statusCode, 500, crashed.body);
  } finally {
    await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ${fn} ON adaptive_event_outbox`));
    await db.execute(sql.raw(`DROP FUNCTION IF EXISTS ${fn}()`));
  }
  const [review] = await db.select().from(domainResponseReviews).where(eq(domainResponseReviews.responseId, rid));
  assert.equal(review.status, "pending", "no decided review without its evidence");
  assert.equal(review.reviewerId, null);
  const [resp] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, rid));
  assert.equal(resp.result, "pending_review", "the response result was rolled back with the decision");
  assert.equal((await outboxRows(w.tenantId)).length, 0);
  const retry = await decide(rid, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
  assert.equal(retry.statusCode, 200, retry.body);
  assert.equal((await outboxRows(w.tenantId)).length, 1);
});

test("binding checks: session/learner mismatch, step not in session, item version drift and rubric drift refuse before any write", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const { domainItemResponses, domainResponseReviews, domainItems } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // Response recorded against another learner's session.
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const foreign = await scoreBankedDomainResponse(db, { tenantId: w.tenantId, learnerId: w.learnerId, sessionId: w.otherSession, stepId: "s1", itemKey: w.itemA.itemKey, itemVersion: 1, response: { text: "x" }, idempotencyKey: `f-${randomUUID()}` });
  const mismatch = await decide(foreign.responseId, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
  assert.equal(mismatch.statusCode, 409, mismatch.body);
  assert.equal(mismatch.json().error, "response_session_mismatch");
  // Step the served lesson never had.
  const ghost = await recordPending(w, "s99", w.itemA);
  const ghostRes = await decide(ghost, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
  assert.equal(ghostRes.statusCode, 409);
  assert.equal(ghostRes.json().error, "step_not_in_session");
  // Item version drift: response recorded under v2 of an item the step serves at v1.
  const [v2] = await db.insert(domainItems).values({ itemKey: w.itemD.itemKey, version: 2, schema: "CHR-SEQ@v1", construct: "seq", payload: {}, answerKey: null, scoringMode: "adult_review", rubric: { version: "r@v1" }, status: "approved", authoredBy: "a", reviewedBy: "r", approvedAt: new Date() }).returning();
  const drifted = await scoreBankedDomainResponse(db, { tenantId: w.tenantId, learnerId: w.learnerId, sessionId: w.sessionId, stepId: "s4", itemKey: w.itemD.itemKey, itemVersion: 2, response: { text: "x" }, idempotencyKey: `d-${randomUUID()}` });
  assert.equal(drifted.itemId, v2.id);
  const driftRes = await decide(drifted.responseId, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
  assert.equal(driftRes.statusCode, 409, driftRes.body);
  assert.equal(driftRes.json().error, "item_version_mismatch");
  // Rubric drift: the item's rubric changed after the review was queued.
  const rubricRid = await recordPending(w, "s3", w.itemC);
  await db.update(domainItems).set({ rubric: { version: "r@v2" } }).where(eq(domainItems.id, w.itemC.id));
  const rubricRes = await decide(rubricRid, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
  assert.equal(rubricRes.statusCode, 409);
  assert.equal(rubricRes.json().error, "rubric_version_changed");
  // Nothing was decided or written.
  for (const rid of [foreign.responseId, ghost, drifted.responseId, rubricRid]) {
    const [review] = await db.select().from(domainResponseReviews).where(eq(domainResponseReviews.responseId, rid));
    assert.equal(review.status, "pending");
    const [resp] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, rid));
    assert.equal(resp.result, "pending_review");
  }
  assert.equal((await outboxRows(w.tenantId)).length, 0);
});

test("reviewer authority: unlinked teacher and parent are refused; practice_only sessions decide without mastery movement", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const rid = await recordPending(w, "s1", w.itemA);
  assert.equal((await decide(rid, w.strangerJwt, { decision: "confirmed", score: { correct: true } })).statusCode, 403);
  assert.equal((await decide(rid, w.parentJwt, { decision: "confirmed", score: { correct: true } })).statusCode, 403);
  assert.equal((await app.inject({ method: "POST", url: `/api/learning/domain-reviews/${rid}/decide`, payload: { decision: "rejected" } })).statusCode, 401);
  // Confirmed without a boolean score never becomes a silent incorrect.
  assert.equal((await decide(rid, w.teacherJwt, { decision: "confirmed" })).statusCode, 400);

  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const practice = await scoreBankedDomainResponse(db, { tenantId: w.tenantId, learnerId: w.learnerId, sessionId: w.practiceSession, stepId: "s1", itemKey: w.itemA.itemKey, itemVersion: 1, response: { text: "x" }, idempotencyKey: `p-${randomUUID()}` });
  const res = await decide(practice.responseId, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().masteryEnqueued, false, "practice_only evidence is recorded, never mastery");
  assert.equal((await outboxRows(w.tenantId)).length, 0);
});

test("service guard: a step id can never be passed as the observation skill", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const { decideDomainReview } = await import("../src/services/domain-item-bank.js");
  const rid = await recordPending(w, "s1", w.itemA);
  const refused = await decideDomainReview(db, { responseId: rid, reviewerId: w.teacherId, decision: "confirmed", score: { correct: true }, skillId: "s1", learnerId: w.learnerId, tenantId: w.tenantId, sessionId: w.sessionId, stepId: "s1", itemId: w.itemA.id, itemVersion: 1 });
  assert.equal(refused.ok, false);
  assert.equal((refused as { error: string }).error, "skill_binding_unresolved");
});
