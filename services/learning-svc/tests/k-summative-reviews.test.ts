/**
 * K3 — rubric review of K summatives (contracts-k1-k6.md § K3) on real
 * migrated Postgres: the service-token intake (upsert + insert, idempotent
 * replay), the queue rows (K rows carry rubric / answer / touches, legacy
 * rows are unchanged), and the K decide body (rubric_incomplete, confirm →
 * exactly one observation with the right correct/supported, needs_another_look
 * → nothing, a second decision → 409 with the reviewer's display name).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const SERVICE_TOKEN = "k3-test-internal-token";
let db: any, closeDb: any, app: any;

before(async () => {
  if (SKIP) return;
  process.env.AIVO_MASTERY_MODEL_ENABLED = "true";
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const Fastify = (await import("fastify")).default;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerDomainItemRoutes } = await import("../src/routes/domain-items.js");
  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerDomainItemRoutes(app, db);
  await app.ready();
});
after(async () => {
  if (SKIP) return;
  if (app) await app.close();
  if (db && closeDb) await closeDb(db);
});

const K_SKILL = "ccss-math.K.CC.A.1";

async function seedWorld() {
  const { tenants, users, learners, learnerTeachers } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const tenantId = randomUUID();
  const stamp = tenantId.slice(0, 8);
  await db.insert(tenants).values({ id: tenantId, name: `k3-${stamp}`, slug: `k3-${stamp}` });
  const [parent] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "Pat Parent", role: "PARENT", email: `p-${stamp}@t.test` }).returning({ id: users.id });
  const [learner] = await db.insert(learners).values({ id: randomUUID(), tenantId, userId: parent.id, parentId: parent.id, name: "Maya R.", dateOfBirth: "2021-01-01" }).returning({ id: learners.id });
  const [teacher] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "Ms. Lee", role: "TEACHER", email: `t-${stamp}@t.test` }).returning({ id: users.id });
  const [teacher2] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "Mr. Ortiz", role: "TEACHER", email: `t2-${stamp}@t.test` }).returning({ id: users.id });
  for (const t of [teacher, teacher2]) {
    await db.insert(learnerTeachers).values({ learnerId: learner.id, teacherUserId: t.id, teacherEmail: `x-${t.id.slice(0, 6)}@t.test`, invitedBy: parent.id, tenantId, status: "ACCEPTED" });
  }
  const teacherJwt = await signJWT({ sub: teacher.id, tenantId, role: "TEACHER" } as never);
  const teacher2Jwt = await signJWT({ sub: teacher2.id, tenantId, role: "TEACHER" } as never);
  const parentJwt = await signJWT({ sub: parent.id, tenantId, role: "PARENT" } as never);
  return { tenantId, learnerId: learner.id, teacherId: teacher.id, teacher2Id: teacher2.id, teacherJwt, teacher2Jwt, parentJwt };
}

const PACK = { id: "math-k-lessons-fall-2026", version: "1.0.0" };

function intakeBody(w: { tenantId: string; learnerId: string }, over: Record<string, unknown> = {}) {
  const sessionId = (over.sessionId as string | undefined) ?? randomUUID();
  const stepId = (over.stepId as string | undefined) ?? "seg-1:math-k-cc-a1-summative";
  return {
    tenantId: w.tenantId,
    learnerId: w.learnerId,
    sessionId,
    stepId,
    taskId: "math-k-cc-a1-summative",
    taskVersion: 1,
    contentPackId: PACK.id,
    contentPackVersion: PACK.version,
    skillId: K_SKILL,
    subject: "math",
    title: "Show all your counting",
    prompt: "Tap each apple once, then tap how many.",
    response: { choiceId: "c2", choiceLabel: "5", touchTrace: [{ targetId: "a1", at: 10 }, { targetId: "a2", at: 20 }, { targetId: "a2", at: 25 }, { targetId: "a3", at: 30 }] },
    serverVerdict: "correct",
    rubric: {
      version: `${PACK.id}@${PACK.version}:math-k-cc-a1-summative`,
      criteria: [
        { id: "accuracy", description: "Whether the learner counted each apple once.", levels: [{ score: 0, label: "Not yet", descriptor: "" }, { score: 1, label: "Partly", descriptor: "" }, { score: 2, label: "Yes", descriptor: "" }] },
        { id: "independence", description: "How much help the learner needed.", levels: [{ score: 0, label: "With help", descriptor: "" }, { score: 1, label: "After one hint", descriptor: "" }, { score: 2, label: "On their own", descriptor: "" }] },
      ],
    },
    answeredAt: new Date().toISOString(),
    idempotencyKey: `k-summative:${sessionId}:${stepId}:1`,
    ...over,
  };
}

const intake = (payload: Record<string, unknown>, headers: Record<string, string> = { "x-service-token": SERVICE_TOKEN }) =>
  app.inject({ method: "POST", url: "/api/learning/internal/k-summative-reviews", headers, payload });
const queue = (jwt: string, learnerId?: string) =>
  app.inject({ method: "GET", url: `/api/learning/domain-reviews${learnerId ? `?learnerId=${learnerId}` : ""}`, headers: { authorization: `Bearer ${jwt}` } });
const decide = (responseId: string, jwt: string, payload: Record<string, unknown>) =>
  app.inject({ method: "POST", url: `/api/learning/domain-reviews/${responseId}/decide`, headers: { authorization: `Bearer ${jwt}` }, payload });

async function outboxRows(tenantId: string) {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  return db.select().from(adaptiveEventOutbox).where(and(eq(adaptiveEventOutbox.tenantId, tenantId), eq(adaptiveEventOutbox.eventType, "learning.mastery_observations")));
}

test("intake: service token only; creates item + response + pending review once and replays idempotently", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const { domainItems, domainItemResponses, domainResponseReviews } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const body = intakeBody(w);

  assert.equal((await intake(body, { authorization: `Bearer ${w.teacherJwt}` })).statusCode, 403, "a JWT caller is refused");
  assert.equal((await intake(body, {})).statusCode, 401);
  const bad = await intake({ ...body, rubric: { version: "x" }, learnerId: "nope" });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().error, "invalid_intake");
  assert.deepEqual(bad.json().missing.sort(), ["learnerId", "rubric"]);

  const first = await intake(body);
  assert.equal(first.statusCode, 200, first.body);
  const a = first.json();
  assert.equal(a.deduped, false);
  const [item] = await db.select().from(domainItems).where(eq(domainItems.itemKey, `k-lesson:${PACK.id}@${PACK.version}:math-k-cc-a1-summative`));
  assert.ok(item, "one domain_items row per K summative activity");
  assert.equal(item.schema, "k_summative");
  assert.equal(item.construct, K_SKILL);
  assert.equal(item.scoringMode, "adult_review");
  assert.equal(item.status, "approved");
  assert.equal(item.subject, "math");
  assert.equal(item.grade, "K");
  assert.equal(item.surface, "k_lesson");
  assert.equal(item.answerKey, null);
  assert.deepEqual(item.payload, { title: body.title, prompt: body.prompt });
  assert.equal(item.rubric.version, body.rubric.version);
  const [resp] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, a.responseId));
  assert.equal(resp.result, "pending_review");
  assert.equal(resp.sessionId, body.sessionId);
  assert.equal(resp.stepId, body.stepId);
  assert.equal(resp.itemId, item.id);
  assert.equal(resp.response.serverVerdict, "correct");
  assert.equal(resp.response.source, "k_lesson");
  assert.equal(resp.response.choiceLabel, "5");
  const [review] = await db.select().from(domainResponseReviews).where(eq(domainResponseReviews.id, a.reviewId));
  assert.equal(review.status, "pending");
  assert.equal(review.responseId, a.responseId);
  assert.equal(review.rubricVersion, body.rubric.version);

  // Replay: same ids, nothing new.
  const replay = await intake(body);
  assert.equal(replay.statusCode, 200, replay.body);
  assert.deepEqual(replay.json(), { responseId: a.responseId, reviewId: a.reviewId, deduped: true });
  const responses = await db.select().from(domainItemResponses).where(eq(domainItemResponses.learnerId, w.learnerId));
  assert.equal(responses.length, 1);
  const items = await db.select().from(domainItems).where(eq(domainItems.itemKey, item.itemKey));
  assert.equal(items.length, 1, "the item is upserted, never duplicated");

  // A second summative of the SAME activity by another session reuses the item.
  const second = await intake(intakeBody(w));
  assert.equal(second.statusCode, 200);
  assert.equal(second.json().deduped, false);
  assert.equal((await db.select().from(domainItems).where(eq(domainItems.itemKey, item.itemKey))).length, 1);

  // Unknown learner in the tenant: 404, nothing written.
  const ghost = await intake(intakeBody({ tenantId: w.tenantId, learnerId: randomUUID() }));
  assert.equal(ghost.statusCode, 404);
  assert.equal(ghost.json().error, "learner_not_found");
});

test("queue rows: K rows carry kind/rubric/title/prompt/answer/touches/objects/subject/grade; legacy rows keep their fields with kind domain_item", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const { domainItems, lessonSessions } = await import("@aivo/db");
  const body = intakeBody(w);
  const k = (await intake(body)).json();

  // A legacy adult-review row (banked lesson-shell response).
  const [legacyItem] = await db.insert(domainItems).values({
    itemKey: `rev.item.${randomUUID().slice(0, 8)}`, version: 1, schema: "CHR-SEQ@v1", construct: "seq",
    payload: { events: ["x", "y"] }, answerKey: null, scoringMode: "adult_review", rubric: { version: "r@v1" },
    status: "approved", authoredBy: "author-1", reviewedBy: "reviewer-1", approvedAt: new Date(),
  }).returning();
  const [session] = await db.insert(lessonSessions).values({
    tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "sage", subject: "ela", status: "IN_PROGRESS",
    sessionData: { lessonShell: { lesson: { skillCode: "ELA.K.R.1", steps: [{ id: "s1", stage: "guided_practice", kind: "choice", prompt: "Step s1", domainTask: { schema: "CHR-SEQ@v1", itemRef: { itemKey: legacyItem.itemKey, version: 1 } } }] }, templateId: "tpl", lessonVersion: 1, graphSkillIds: ["ela.reading.main-idea.g3"], evidenceRole: "graph", subjectKey: "ela" } },
  }).returning({ id: lessonSessions.id });
  const { scoreBankedDomainResponse } = await import("../src/services/domain-item-bank.js");
  const legacy = await scoreBankedDomainResponse(db, {
    tenantId: w.tenantId, learnerId: w.learnerId, sessionId: session.id, stepId: "s1",
    itemKey: legacyItem.itemKey, itemVersion: 1, response: { text: "learner words" }, idempotencyKey: `rev-${randomUUID()}`,
  });
  assert.equal(legacy.result, "pending_review");

  const res = await queue(w.teacherJwt);
  assert.equal(res.statusCode, 200, res.body);
  const rows = res.json().reviews as Array<Record<string, any>>;
  const kRow = rows.find((r) => r.responseId === k.responseId)!;
  const legacyRow = rows.find((r) => r.responseId === legacy.responseId)!;
  assert.ok(kRow && legacyRow, "both rows are in the roster queue");

  assert.equal(kRow.kind, "k_summative");
  assert.equal(kRow.learnerName, "Maya R.");
  assert.equal(kRow.title, "Show all your counting");
  assert.equal(kRow.prompt, body.prompt);
  assert.equal(kRow.answer, "5");
  assert.equal(kRow.touches, 4);
  assert.equal(kRow.objects, 3);
  assert.equal(kRow.subject, "math");
  assert.equal(kRow.grade, "K");
  assert.equal(kRow.rubric.version, body.rubric.version);
  assert.deepEqual(kRow.rubric.criteria.map((c: { id: string }) => c.id), ["accuracy", "independence"]);
  assert.equal(kRow.rubricVersion, body.rubric.version);
  assert.equal(kRow.status, "pending");
  assert.equal(kRow.result, "pending_review");

  // Legacy: every pre-K3 field intact, the new ones null / domain_item.
  for (const field of ["reviewId", "status", "responseId", "learnerId", "learnerName", "sessionId", "stepId", "itemId", "itemVersion", "response", "result", "createdAt", "rubricVersion", "aiSuggestion"]) {
    assert.ok(field in legacyRow, `legacy row keeps ${field}`);
  }
  assert.equal(legacyRow.kind, "domain_item");
  assert.deepEqual(legacyRow.response, { text: "learner words" });
  assert.equal(legacyRow.answer, null);
  assert.equal(legacyRow.touches, null);
  assert.equal(legacyRow.objects, null);
  assert.equal(legacyRow.title, null);
  assert.equal(legacyRow.subject, null);
  assert.deepEqual(legacyRow.rubric, { version: "r@v1", criteria: [] });
  // Learner-scoped read works the same way; a parent has no review authority.
  assert.equal((await queue(w.teacherJwt, w.learnerId)).json().reviews.length, 2);
  assert.equal((await queue(w.parentJwt, w.learnerId)).statusCode, 403);
});

test("decide K body: rubric_incomplete, then confirm emits exactly one observation (correct from accuracy, supported from independence)", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const { domainItemResponses, domainResponseReviews } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const body = intakeBody(w);
  const k = (await intake(body)).json();

  // A legacy body on a K row is refused before any write.
  const legacyOnK = await decide(k.responseId, w.teacherJwt, { decision: "confirmed", score: { correct: true } });
  assert.equal(legacyOnK.statusCode, 400, legacyOnK.body);
  assert.equal(legacyOnK.json().error, "invalid_decision");

  // Missing criterion / score outside the criterion's levels → rubric_incomplete.
  const missing = await decide(k.responseId, w.teacherJwt, { decision: "confirm", criteria: [{ id: "accuracy", score: 2 }] });
  assert.equal(missing.statusCode, 400, missing.body);
  assert.equal(missing.json().error, "rubric_incomplete");
  assert.deepEqual(missing.json().missing, ["independence"]);
  const offScale = await decide(k.responseId, w.teacherJwt, { decision: "confirm", criteria: [{ id: "accuracy", score: 7 }, { id: "independence", score: 2 }] });
  assert.equal(offScale.statusCode, 400);
  assert.deepEqual(offScale.json().missing, ["accuracy"]);
  // Parents cannot decide.
  assert.equal((await decide(k.responseId, w.parentJwt, { decision: "confirm", criteria: [{ id: "accuracy", score: 2 }, { id: "independence", score: 2 }] })).statusCode, 403);
  assert.equal((await outboxRows(w.tenantId)).length, 0, "nothing enqueued before a decision");

  // Confirm: accuracy at its top level (correct), independence below it (supported).
  const ok = await decide(k.responseId, w.teacherJwt, { decision: "confirm", criteria: [{ id: "independence", score: 1 }, { id: "accuracy", score: 2 }] });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.deepEqual(Object.keys(ok.json()).sort(), ["decision", "masteryEnqueued", "ok", "reviewId", "skillId"]);
  assert.equal(ok.json().decision, "confirm");
  assert.equal(ok.json().skillId, K_SKILL, "the item's construct, never the step id");
  assert.equal(ok.json().masteryEnqueued, true);
  assert.equal(ok.json().reviewId, k.reviewId);

  const [review] = await db.select().from(domainResponseReviews).where(eq(domainResponseReviews.id, k.reviewId));
  assert.equal(review.status, "confirmed");
  assert.equal(review.reviewerId, w.teacherId);
  assert.deepEqual(review.score, { criteria: [{ id: "accuracy", score: 2 }, { id: "independence", score: 1 }], decision: "confirm" });
  assert.ok(review.reviewedAt);
  const [resp] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, k.responseId));
  assert.equal(resp.result, "correct", "the response result is the server verdict");

  const rows = await outboxRows(w.tenantId);
  assert.equal(rows.length, 1, "exactly one outbox row");
  assert.equal(rows[0].idempotencyKey, `mastery-observations:${body.sessionId}:${w.learnerId}:review:${k.reviewId}`);
  assert.equal(rows[0].payload.observations.length, 1, "exactly one observation");
  const obs = rows[0].payload.observations[0];
  assert.equal(obs.skill_id, K_SKILL);
  assert.equal(obs.correct, true);
  assert.equal(obs.supported, true);
  assert.equal(obs.source, "adult_review");
  assert.equal(obs.subject, "math");
  assert.equal(obs.event_id, `${body.sessionId}:step:${body.stepId}:review:${k.reviewId}`);
  assert.equal(obs.skillBinding, "construct");
  assert.equal(obs.reviewId, k.reviewId);

  // Second decision (any adult): 409 with the first reviewer's display name.
  const again = await decide(k.responseId, w.teacher2Jwt, { decision: "needs_another_look", criteria: [] });
  assert.equal(again.statusCode, 409, again.body);
  assert.equal(again.json().error, "review_already_decided");
  assert.equal(again.json().decidedBy, "Ms. Lee");
  assert.equal(again.json().decidedAt, review.reviewedAt.toISOString());
  assert.equal((await outboxRows(w.tenantId)).length, 1, "no second observation");

  // Accuracy below top → correct=false; independence at top → supported=false.
  const second = (await intake(intakeBody(w, { serverVerdict: "incorrect" }))).json();
  const res2 = await decide(second.responseId, w.teacherJwt, { decision: "confirm", criteria: [{ id: "accuracy", score: 1 }, { id: "independence", score: 2 }] });
  assert.equal(res2.statusCode, 200, res2.body);
  const rows2 = (await outboxRows(w.tenantId)).filter((r: any) => r.idempotencyKey.endsWith(`review:${second.reviewId}`));
  assert.equal(rows2.length, 1);
  assert.equal(rows2[0].payload.observations[0].correct, false);
  assert.equal(rows2[0].payload.observations[0].supported, false);
  const [resp2] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, second.responseId));
  assert.equal(resp2.result, "incorrect");
});

test("decide K body: needs_another_look records the decision, sets the response to recorded and emits nothing; concurrent decisions yield one winner", { skip: SKIP }, async () => {
  const w = await seedWorld();
  const { domainItemResponses, domainResponseReviews } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const k = (await intake(intakeBody(w))).json();
  // needs_another_look does not need every criterion scored… but an off-scale
  // score is still refused (the stored score must be a real rubric reading).
  const res = await decide(k.responseId, w.teacherJwt, { decision: "needs_another_look", criteria: [{ id: "accuracy", score: 0 }, { id: "independence", score: 0 }] });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().decision, "needs_another_look");
  assert.equal(res.json().masteryEnqueued, false);
  const [review] = await db.select().from(domainResponseReviews).where(eq(domainResponseReviews.id, k.reviewId));
  assert.equal(review.status, "needs_another_look");
  assert.equal(review.reviewerId, w.teacherId);
  const [resp] = await db.select().from(domainItemResponses).where(eq(domainItemResponses.id, k.responseId));
  assert.equal(resp.result, "recorded");
  assert.equal((await outboxRows(w.tenantId)).length, 0, "no evidence for needs_another_look");
  // It no longer appears in the pending queue.
  assert.equal((await queue(w.teacherJwt)).json().reviews.some((r: any) => r.responseId === k.responseId), false);

  // Race: two adults confirm the same K row at once — exactly one wins, one observation.
  for (let round = 0; round < 3; round++) {
    const row = (await intake(intakeBody(w))).json();
    const before = (await outboxRows(w.tenantId)).length;
    const full = [{ id: "accuracy", score: 2 }, { id: "independence", score: 2 }];
    const [a, b] = await Promise.all([
      decide(row.responseId, w.teacherJwt, { decision: "confirm", criteria: full }),
      decide(row.responseId, w.teacher2Jwt, { decision: "confirm", criteria: full }),
    ]);
    assert.deepEqual([a.statusCode, b.statusCode].sort(), [200, 409], `round ${round}: ${a.body} / ${b.body}`);
    const loser = a.statusCode === 409 ? a : b;
    const winnerName = a.statusCode === 200 ? "Ms. Lee" : "Mr. Ortiz";
    assert.equal(loser.json().error, "review_already_decided");
    assert.equal(loser.json().decidedBy, winnerName);
    assert.ok(loser.json().decidedAt);
    assert.equal((await outboxRows(w.tenantId)).length - before, 1);
  }
});

test("pure rules: rubric validation and the observation signals", { skip: false }, async () => {
  const { validateKRubricScores, kObservationSignals, kQueueRowExtras, isKDecisionBody, parseKSummativeIntake } = await import("../src/services/k-summative-reviews.js");
  const rubric = {
    version: "p@1:a",
    criteria: [
      { id: "accuracy", description: "", levels: [{ score: 0, label: "", descriptor: "" }, { score: 1, label: "", descriptor: "" }, { score: 2, label: "", descriptor: "" }] },
      { id: "independence", description: "", levels: [{ score: 0, label: "", descriptor: "" }, { score: 1, label: "", descriptor: "" }, { score: 2, label: "", descriptor: "" }] },
    ],
  };
  assert.deepEqual(validateKRubricScores(rubric, []), { ok: false, error: "rubric_incomplete", missing: ["accuracy", "independence"] });
  assert.deepEqual(validateKRubricScores(rubric, [{ id: "accuracy", score: 2 }, { id: "independence", score: 3 }]), { ok: false, error: "rubric_incomplete", missing: ["independence"] });
  assert.deepEqual(validateKRubricScores(rubric, [{ id: "independence", score: 0 }, { id: "accuracy", score: 1 }, { id: "extra", score: 9 }]), { ok: true, scores: [{ id: "accuracy", score: 1 }, { id: "independence", score: 0 }] });
  assert.deepEqual(kObservationSignals(rubric, [{ id: "accuracy", score: 2 }, { id: "independence", score: 2 }], "correct"), { correct: true, supported: false });
  assert.deepEqual(kObservationSignals(rubric, [{ id: "accuracy", score: 2 }, { id: "independence", score: 0 }], "incorrect"), { correct: true, supported: true });
  assert.deepEqual(kObservationSignals(rubric, [{ id: "accuracy", score: 0 }, { id: "independence", score: 2 }], "correct"), { correct: false, supported: false });
  // No accuracy criterion → the server verdict decides correctness.
  assert.deepEqual(kObservationSignals({ version: "v", criteria: [rubric.criteria[1]] }, [{ id: "independence", score: 1 }], "correct"), { correct: true, supported: true });
  assert.equal(isKDecisionBody({ decision: "confirm", criteria: [] }), true);
  assert.equal(isKDecisionBody({ decision: "confirmed", score: { correct: true } }), false);
  assert.equal(isKDecisionBody({ decision: "confirm" }), false);
  const extras = kQueueRowExtras({ itemSchema: "k_summative", itemRubric: rubric, itemPayload: { title: "T", prompt: "P" }, itemSubject: "math", itemGrade: "K", response: { choiceLabel: "5", touchTrace: [{ targetId: "a" }, { targetId: "a" }] } });
  assert.deepEqual(extras, { kind: "k_summative", rubric, title: "T", prompt: "P", answer: "5", touches: 2, objects: 1, subject: "math", grade: "K" });
  assert.deepEqual(kQueueRowExtras({ itemSchema: "CHR-SEQ@v1", itemRubric: null, itemPayload: {}, response: { text: "x" } }), { kind: "domain_item", rubric: null, title: null, prompt: null, answer: null, touches: null, objects: null, subject: null, grade: null });
  const parsed = parseKSummativeIntake({});
  assert.equal(parsed.ok, false);
  assert.ok((parsed as { missing: string[] }).missing.includes("idempotencyKey"));
});
