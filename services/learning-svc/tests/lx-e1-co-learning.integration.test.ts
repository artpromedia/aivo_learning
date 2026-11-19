/**
 * E1 — Help me help my child (co-learning) against REAL Postgres through the
 * real app: JWT auth hook, real lesson-shell prepare/answer routes, and the
 * co-learning routes. Synthetic learners only. A science (cells concept,
 * grade 7) AND a mathematics (nova, grade 3) lesson run through the same
 * code paths — no subject-specific conditionals.
 *
 *   A03  pairing: the authorized adult joins the intended child; an unlinked
 *        adult (403), a wrong-tenant adult (404), an expired code (410) and
 *        a used code are refused; attempts are bounded (429); reconnect keeps
 *        the same child; another guardian cannot take over the adult view.
 *   A04  answer exposure: cues never reach a learner token or learner JSON;
 *        showed_answer / not_sure mark the item; the REAL answer route
 *        records that item (and any item while coaching is active) as guided
 *        practice; after hand-back a FRESH item counts independently.
 *   A05  adult unavailable / exit: an expired request leaves usable next
 *        actions; a break keeps the lesson position; a revoked relationship
 *        closes the adult view (heartbeat 403) and ends the session.
 *   +    idempotent replay / key conflict / stale version; debriefs for both
 *        subjects with supported-only follow-up evidence; human support opened
 *        through F5 or reported unavailable; flag off refuses new sessions.
 *
 * DB cases skip without DATABASE_URL (and FAIL under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, isScoredKind, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { acquireContentReviewLock, type ContentReviewLockHandle } from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
process.env.AIVO_FEATURE_CO_LEARNING_COACH = "true";

let app: any;
let db: any;
let closeDb: any;
let s: any;
let drizzle: any;
let supportStub: http.Server;
let supportCalls: Array<Record<string, unknown>> = [];
let supportUrl = "";

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  s = dbmod;
  drizzle = await import("drizzle-orm");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  if (!app.hasRoute({ method: "POST", url: "/api/learning/co-learning/join" })) {
    const { registerCoLearningRoutes } = await import("../src/routes/co-learning.js");
    registerCoLearningRoutes(app, db);
  }
  supportStub = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      supportCalls.push({ url: req.url, service: req.headers["x-internal-service"], body: JSON.parse(raw || "{}") });
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ case: { id: "11111111-2222-4333-8444-555555555555" }, created: true }));
    });
  });
  await new Promise<void>((r) => supportStub.listen(0, "127.0.0.1", () => r()));
  supportUrl = `http://127.0.0.1:${(supportStub.address() as AddressInfo).port}`;
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentId: string;
  parentToken: string;
  learnerToken: string;
}

async function seedFamily(opts: { grade: string; subject: "science" | "math"; tenantId?: string }): Promise<Family> {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const tenantId =
    opts.tenantId ?? (await db.insert(s.tenants).values({ name: `lx-e1-${stamp}`, type: "B2C_FAMILY" } as any).returning())[0].id;
  const [parent] = await db.insert(s.users).values({ tenantId, name: "Robin Parent", email: `lx1-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(s.users).values({ tenantId, name: "Sam Learner", email: `lx1-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db
    .insert(s.learners)
    .values({ tenantId, userId: child.id, parentId: parent.id, name: "Sam Learner", gradeLevel: opts.grade } as any)
    .returning();
  await db.insert(s.brainStates).values({
    tenantId,
    learnerId: learner.id,
    masteryLevels: opts.subject === "math" ? { math: 0.62 } : {},
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: opts.subject === "math" ? { grade_band: opts.grade } : { grade_band: opts.grade, delivery_level: "5" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(s.learnerProfiles).values({
    learnerId: learner.id,
    tenantId,
    thetaPlacement: opts.subject === "math" ? 0.1 : 0,
    subjectThetas: opts.subject === "math" ? { math: 0.1 } : {},
  } as any);
  await db.insert(s.subscriptions).values({
    tenantId,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
  } as any);
  return {
    tenantId,
    learnerId: learner.id,
    parentId: parent.id,
    parentToken: await signJWT({ sub: parent.id, tenantId, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId, role: "LEARNER" }),
  };
}

async function extraAdult(tenantId: string, role = "PARENT"): Promise<{ id: string; token: string }> {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [u] = await db.insert(s.users).values({ tenantId, name: "Other Adult", email: `lx1-o-${stamp}@test.local`, role } as any).returning();
  return { id: u.id, token: await signJWT({ sub: u.id, tenantId, role }) };
}

async function coParent(fam: Family): Promise<{ id: string; token: string; seatId: string }> {
  const adult = await extraAdult(fam.tenantId);
  const [seat] = await db
    .insert(s.learnerParents)
    .values({ tenantId: fam.tenantId, learnerId: fam.learnerId, userId: adult.id, status: "ACCEPTED", source: "family_invitation" } as any)
    .returning();
  return { ...adult, seatId: seat.id };
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body, raw: res.body as string };
}

async function stored(sessionId: string): Promise<{ lesson: { steps: Step[] }; state: any }> {
  const [row] = await db.select().from(s.lessonSessions).where(drizzle.eq(s.lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell;
}

async function answerCurrent(fam: Family, sessionId: string, key: string) {
  const shell = await stored(sessionId);
  const cur = shell.lesson.steps[shell.state.stepIndex]!;
  const r = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: cur.id,
    response: correctAnswerFor(cur),
    hintsUsed: 0,
    inputMode: "tap",
    clientEventId: key,
  });
  assert.equal(r.status, 200, `answer ${cur.id}: ${JSON.stringify(r.body).slice(0, 300)}`);
  return cur;
}

/** Advance (answering correctly) until the cursor sits on a choice item. */
async function advanceToChoiceItem(fam: Family, sessionId: string): Promise<Step> {
  for (let guard = 0; guard < 40; guard++) {
    const shell = await stored(sessionId);
    const cur = shell.lesson.steps[shell.state.stepIndex]!;
    if ((cur.kind === "mcq" || cur.kind === "guided") && (cur.choices ?? []).some((c: any) => c.correct)) return cur;
    await answerCurrent(fam, sessionId, `adv-${cur.id}-${guard}`);
  }
  assert.fail("no choice item reached");
}

async function scienceLesson(fam: Family): Promise<string> {
  const p = await call(fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", {
    learnerId: fam.learnerId,
    tutorSlug: "spark",
    conceptId: "science.cells.plant-animal",
  });
  assert.equal(p.body.status, "ready", JSON.stringify(p.body).slice(0, 300));
  return p.body.sessionId;
}

async function mathLesson(fam: Family): Promise<string> {
  const p = await call(fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(p.status, 200, JSON.stringify(p.body).slice(0, 300));
  assert.ok(["ready", "resume"].includes(p.body.status), JSON.stringify(p.body).slice(0, 300));
  return p.body.sessionId;
}

const childAsks = (fam: Family, lessonSessionId: string, key = `ask-${Math.random()}`, mode = "paired_device") =>
  call(fam.learnerToken, "POST", "/api/learning/co-learning/sessions", { clientRequestId: key, lessonSessionId, mode });

// This suite asserts that the concept bundle and follow-up templates are still
// drafts, which is platform-wide state: lx-content-reviews approves
// `science.observe-and-sort` under this lock. CI run 44429920127 (attempt 2)
// read `reviewed` here while that suite held it.
let reviewLock: ContentReviewLockHandle | undefined;

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewLock();
  await boot();
});
after(async () => {
  if (SKIP) return;
  try {
    await app?.close?.();
    supportStub?.close();
    if (db && closeDb) await closeDb(db);
  } finally {
    await reviewLock?.release();
  }
});

test("A03 pairing: intended child only, single-use, bounded, expiring, no takeover", { skip: SKIP }, async () => {
  const fam = await seedFamily({ grade: "7", subject: "science" });
  const lessonId = await scienceLesson(fam);

  const ask = await childAsks(fam, lessonId, "ask-1");
  assert.equal(ask.status, 201, JSON.stringify(ask.body));
  assert.equal(ask.body.status, "invited");
  assert.equal(ask.body.initiatedBy, "learner");
  const code1: string = ask.body.invite.code;
  assert.match(code1, /^[23456789A-HJ-NP-Z]{8}$/);
  const [row] = await db.select().from(s.coLearningSessions).where(drizzle.eq(s.coLearningSessions.id, ask.body.sessionId));
  assert.notEqual(row.inviteCodeHash, code1, "only the hash is stored");
  assert.equal(row.inviteCodeHash.length, 64);
  const tasks = await db.select().from(s.notificationTasks).where(drizzle.eq(s.notificationTasks.learnerId, fam.learnerId));
  assert.equal(tasks.length, 1, "the guardian is told the child asked");
  assert.equal(tasks[0].audienceUserId, fam.parentId);
  assert.doesNotMatch(JSON.stringify(tasks[0]), new RegExp(code1), "the code never travels in a notification");

  // A lost response replays with a rotated code; the unseen old code stops working.
  const replay = await childAsks(fam, lessonId, "ask-1");
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.sessionId, ask.body.sessionId);
  const code: string = replay.body.invite.code;
  assert.notEqual(code, code1);
  assert.equal((await call(fam.parentToken, "POST", "/api/learning/co-learning/join", { code: code1 })).status, 404);
  // A second, different request for the same lesson is a conflict, not a duplicate.
  const dup = await childAsks(fam, lessonId, "ask-2");
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error.code, "co_learning_already_live");

  const unlinked = await extraAdult(fam.tenantId);
  const r1 = await call(unlinked.token, "POST", "/api/learning/co-learning/join", { code });
  assert.equal(r1.status, 403);
  assert.equal(r1.body.error.code, "adult_relationship_required");
  assert.equal(r1.body.lesson, undefined, "an unlinked adult learns nothing about the lesson");

  const foreign = await seedFamily({ grade: "7", subject: "science" });
  const r2 = await call(foreign.parentToken, "POST", "/api/learning/co-learning/join", { code });
  assert.equal(r2.status, 404, "a wrong-tenant adult learns nothing");
  assert.equal(r2.body.error.code, "invite_invalid");

  assert.equal((await call(fam.learnerToken, "POST", "/api/learning/co-learning/join", { code })).status, 403, "a learner token cannot join as the adult");

  const joined = await call(fam.parentToken, "POST", "/api/learning/co-learning/join", { code: code.toLowerCase().replace(/(.{4})/, "$1-") });
  assert.equal(joined.status, 200, JSON.stringify(joined.body));
  assert.equal(joined.body.status, "active");
  assert.equal(joined.body.learnerId, fam.learnerId, "joined the intended child");
  assert.equal(joined.body.joinedByMe, true);
  // The adult confirms which child AND which lesson: title, subject and goal
  // from the served lesson, never step content or answer keys.
  const servedLesson = (await stored(lessonId)).lesson as any;
  assert.equal(joined.body.lesson.title, servedLesson.title);
  assert.equal(joined.body.lesson.subject, "science");
  assert.deepEqual(joined.body.lesson.goal, { objective: servedLesson.objective, whyItMatters: servedLesson.why });
  assert.deepEqual(Object.keys(joined.body.lesson).sort(), ["goal", "subject", "title"]);
  const confirmView = await call(fam.parentToken, "GET", `/api/learning/co-learning/sessions/${ask.body.sessionId}`);
  assert.deepEqual(confirmView.body.lesson, joined.body.lesson, "the confirm screen reads the same lesson summary");

  const second = await coParent(fam);
  const reuse = await call(second.token, "POST", "/api/learning/co-learning/join", { code });
  assert.equal(reuse.status, 404, "the code is single use");
  const takeover = await call(second.token, "GET", `/api/learning/co-learning/sessions/${ask.body.sessionId}/coach`);
  assert.equal(takeover.status, 403, "another guardian cannot take over the adult view");
  assert.equal(takeover.body.error.code, "adult_not_invited");

  const hb = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${ask.body.sessionId}/heartbeat`);
  assert.equal(hb.status, 200);
  assert.equal(hb.body.sessionId, ask.body.sessionId);
  assert.equal(hb.body.learnerId, fam.learnerId, "reconnect keeps the same child");
});

test("A03 attempts and expiry: 429 after the bound, 410 once lapsed, usable next actions (A05)", { skip: SKIP }, async () => {
  const fam = await seedFamily({ grade: "3", subject: "math" });
  const lessonId = await mathLesson(fam);
  const ask = await childAsks(fam, lessonId);
  assert.equal(ask.status, 201, JSON.stringify(ask.body));
  const code = ask.body.invite.code;
  const unlinked = await extraAdult(fam.tenantId);
  for (let i = 0; i < 5; i++) assert.equal((await call(unlinked.token, "POST", "/api/learning/co-learning/join", { code })).status, 403);
  const blocked = await call(fam.parentToken, "POST", "/api/learning/co-learning/join", { code });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error.code, "invite_attempts_exhausted");

  // The learner re-shows a fresh code (rotation resets attempts); then it lapses.
  const fresh = await call(fam.learnerToken, "POST", `/api/learning/co-learning/sessions/${ask.body.sessionId}/invite-code`);
  assert.equal(fresh.status, 200);
  await db
    .update(s.coLearningSessions)
    .set({ inviteExpiresAt: new Date(Date.now() - 1000) })
    .where(drizzle.eq(s.coLearningSessions.id, ask.body.sessionId));
  const expired = await call(fam.parentToken, "POST", "/api/learning/co-learning/join", { code: fresh.body.invite.code });
  assert.equal(expired.status, 410);
  assert.equal(expired.body.error.code, "invite_expired");
  const view = await call(fam.learnerToken, "GET", `/api/learning/co-learning/sessions/${ask.body.sessionId}`);
  assert.equal(view.body.status, "expired");
  assert.deepEqual(view.body.nextActions, ["keep_going_with_tutor", "take_a_break", "try_again_later"]);
  assert.equal(view.body.adultPresent, false);
  // The child can ask again on the same lesson after expiry.
  assert.equal((await childAsks(fam, lessonId)).status, 201);
});

test("A04 adult cues stay private; exposure and active coaching make attempts guided; a fresh item after hand-back is independent", { skip: SKIP }, async () => {
  const fam = await seedFamily({ grade: "7", subject: "science" });
  const lessonId = await scienceLesson(fam);
  const item = await advanceToChoiceItem(fam, lessonId);
  const ask = await childAsks(fam, lessonId);
  const sid = ask.body.sessionId;
  assert.equal((await call(fam.parentToken, "POST", "/api/learning/co-learning/join", { code: ask.body.invite.code })).status, 200);

  const asLearner = await call(fam.learnerToken, "GET", `/api/learning/co-learning/sessions/${sid}/coach`);
  assert.equal(asLearner.status, 403);
  assert.equal(asLearner.body.error.code, "adult_token_required");

  const coach = await call(fam.parentToken, "GET", `/api/learning/co-learning/sessions/${sid}/coach`);
  assert.equal(coach.status, 200, JSON.stringify(coach.body));
  assert.equal(coach.body.contract, "co-learning-cues/v1");
  assert.equal(coach.body.currentStep.stepId, item.id);
  assert.equal(coach.body.lookFor.answerBearing, true, "the adult view honestly flags the answer");
  const answerText = (item.choices ?? []).find((c: any) => c.correct)!.t;
  assert.match(coach.body.lookFor.text, new RegExp(answerText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(coach.body.cuePolicy.contentReview, "draft_pending_review", "a draft concept bundle is never presented as reviewed");
  assert.equal(coach.body.adultRole, "guardian");

  const learnerView = await call(fam.learnerToken, "GET", `/api/learning/co-learning/sessions/${sid}`);
  assert.equal(learnerView.status, 200);
  assert.equal(learnerView.body.adultPresent, true);
  assert.equal(learnerView.body.adultDisplayName, "Robin");
  for (const leak of ["cue", "lookFor", "options", answerText]) assert.ok(!learnerView.raw.includes(`"${leak}"`) && !learnerView.raw.includes(answerText), `learner JSON leaks ${leak}`);

  const { coLearningPracticeForStep } = await import("../src/services/co-learning/practice.js");
  // Any item while the adult is actively coaching is guided.
  const later = (await stored(lessonId)).lesson.steps.slice((await stored(lessonId)).state.stepIndex + 1).find((x) => isScoredKind(x.kind))!;
  assert.deepEqual(await coLearningPracticeForStep(db, lessonId, later.id), { mode: "guided", reason: "adult_co_learning" });

  const exposed = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, {
    clientEventId: "hint-1",
    action: "offer_hint",
    helpGiven: ["gave_hint", "showed_answer"],
  });
  assert.equal(exposed.status, 200, JSON.stringify(exposed.body));
  assert.equal(exposed.body.itemEffect, "exposed");
  assert.equal(exposed.body.freshCheckRequired, true);
  const handBack = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "hb-1", action: "hand_back" });
  assert.equal(handBack.status, 200, JSON.stringify(handBack.body));
  assert.equal(handBack.body.status, "handed_back");

  // After hand-back: the exposed item is still guided; a fresh item is not.
  assert.deepEqual(await coLearningPracticeForStep(db, lessonId, item.id), { mode: "guided", reason: "adult_co_learning" });
  assert.equal(await coLearningPracticeForStep(db, lessonId, later.id), null);
  const coachAfter = await call(fam.parentToken, "GET", `/api/learning/co-learning/sessions/${sid}/coach`);
  assert.equal(coachAfter.body.itemEffect, "exposed");
  assert.equal(coachAfter.body.options.find((o: any) => o.action === "hand_back").available, false);

  // The REAL answer route records the exposed item as guided practice …
  await answerCurrent(fam, lessonId, "exposed-item");
  let shell = await stored(lessonId);
  const exposedOutcome = shell.state.outcomes.find((o: any) => o.stepId === item.id);
  assert.equal(exposedOutcome.practice, "guided");
  assert.equal(exposedOutcome.practiceReason, "adult_co_learning");
  // … and a fresh scored item after hand-back as independent.
  for (let guard = 0; guard < 20; guard++) {
    shell = await stored(lessonId);
    const cur = shell.lesson.steps[shell.state.stepIndex]!;
    await answerCurrent(fam, lessonId, `fresh-${guard}`);
    if (isScoredKind(cur.kind) && cur.id !== item.id) break;
  }
  shell = await stored(lessonId);
  const freshOutcome = shell.state.outcomes.filter((o: any) => isScoredKind(o.kind) && o.stepId !== item.id).at(-1);
  assert.ok(freshOutcome, "a fresh scored item was answered");
  assert.equal(freshOutcome.practice, undefined, "a fresh item after hand-back is independent");

  // not_sure is preserved as uncertainty (guided); read-aloud is access support (independent).
  const cur = shell.lesson.steps[shell.state.stepIndex]!;
  await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/observations`, {
    clientEventId: "obs-unsure",
    stepId: cur.id,
    observation: "partial",
    helpGiven: ["not_sure"],
  });
  assert.deepEqual(await coLearningPracticeForStep(db, lessonId, cur.id), { mode: "guided", reason: "adult_co_learning" });
  const next = shell.lesson.steps.slice(shell.state.stepIndex + 1).find((x) => isScoredKind(x.kind));
  if (next) {
    await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/observations`, {
      clientEventId: "obs-read",
      stepId: next.id,
      observation: "demonstrated",
      helpGiven: ["read_aloud"],
    });
    assert.equal(await coLearningPracticeForStep(db, lessonId, next.id), null, "read-aloud is access, not help");
  }
});

test("A05 adult-offered join needs acceptance; a break keeps the lesson position; revocation closes the adult view", { skip: SKIP }, async () => {
  const fam = await seedFamily({ grade: "3", subject: "math" });
  const lessonId = await mathLesson(fam);
  const helper = await coParent(fam);
  const offer = await call(helper.token, "POST", "/api/learning/co-learning/sessions", { clientRequestId: "offer-1", lessonSessionId: lessonId, mode: "shared_device" });
  assert.equal(offer.status, 201, JSON.stringify(offer.body));
  assert.equal(offer.body.status, "invited");
  const sid = offer.body.sessionId;
  assert.equal((await call(helper.token, "GET", `/api/learning/co-learning/sessions/${sid}/coach`)).status, 403, "no invisible observation before the child accepts");
  const pending = await call(fam.learnerToken, "GET", `/api/learning/co-learning/sessions/${sid}`);
  assert.deepEqual(pending.body.nextActions, ["accept_adult", "decline_adult"]);
  const accepted = await call(fam.learnerToken, "POST", `/api/learning/co-learning/sessions/${sid}/accept`);
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(accepted.body.status, "active");
  assert.equal(accepted.body.mode, "shared_device");

  const before = (await stored(lessonId)).state.stepIndex;
  const brk = await call(helper.token, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "brk", action: "take_break" });
  assert.equal(brk.body.status, "paused");
  assert.equal((await stored(lessonId)).state.stepIndex, before, "the break keeps the lesson position");
  const learnerOnBreak = await call(fam.learnerToken, "GET", `/api/learning/co-learning/sessions/${sid}`);
  assert.deepEqual(learnerOnBreak.body.nextActions, ["take_a_break", "keep_going_with_tutor"]);
  const resumed = await call(helper.token, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "res", action: "resume_coaching" });
  assert.equal(resumed.body.status, "active");

  await db.update(s.learnerParents).set({ status: "REVOKED" }).where(drizzle.eq(s.learnerParents.id, helper.seatId));
  const hb = await call(helper.token, "POST", `/api/learning/co-learning/sessions/${sid}/heartbeat`);
  assert.equal(hb.status, 403);
  assert.equal(hb.body.error.code, "adult_relationship_required");
  const after = await call(fam.learnerToken, "GET", `/api/learning/co-learning/sessions/${sid}`);
  assert.equal(after.body.status, "ended", "a revoked adult's session ends");
  assert.deepEqual(after.body.nextActions, ["keep_going_with_tutor"]);
});

test("idempotency, stale versions and illegal transitions", { skip: SKIP }, async () => {
  const fam = await seedFamily({ grade: "3", subject: "math" });
  const lessonId = await mathLesson(fam);
  const ask = await childAsks(fam, lessonId);
  const sid = ask.body.sessionId;
  const joined = await call(fam.parentToken, "POST", "/api/learning/co-learning/join", { code: ask.body.invite.code });
  const body = { clientEventId: "q-1", action: "ask_question" };
  const first = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, body);
  assert.equal(first.status, 200);
  const again = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, body);
  assert.equal(again.body.replayed, true);
  const events = await db.select().from(s.coLearningEvents).where(drizzle.eq(s.coLearningEvents.coLearningSessionId, sid));
  assert.equal(events.filter((e: any) => e.clientEventId === "q-1").length, 1, "one effect per client event");
  const clash = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "q-1", action: "wait" });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.error.code, "idempotency_key_conflict");
  const stale = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "hb", action: "hand_back", expectedVersion: joined.body.version - 1 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "stale_version");
  assert.equal(typeof stale.body.error.currentVersion, "number");
  const illegal = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "rs", action: "resume_coaching" });
  assert.equal(illegal.status, 409);
  assert.equal(illegal.body.error.code, "illegal_transition");
  const badHelp = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "bad", action: "wait", helpGiven: ["teleported"] });
  assert.equal(badHelp.status, 400);
});

for (const subject of ["science", "math"] as const) {
  test(`debrief + supported-only follow-up (${subject})`, { skip: SKIP }, async () => {
    const fam = await seedFamily(subject === "science" ? { grade: "7", subject } : { grade: "3", subject });
    const lessonId = subject === "science" ? await scienceLesson(fam) : await mathLesson(fam);
    await advanceToChoiceItem(fam, lessonId);
    const ask = await childAsks(fam, lessonId);
    const sid = ask.body.sessionId;
    await call(fam.parentToken, "POST", "/api/learning/co-learning/join", { code: ask.body.invite.code });
    await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "h", action: "offer_hint" });
    await answerCurrent(fam, lessonId, "with-help");
    await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "hb", action: "hand_back" });
    await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/observations`, { clientEventId: "o", observation: "demonstrated", helpGiven: ["waited"] });

    const end = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/end`);
    assert.equal(end.status, 200, JSON.stringify(end.body));
    const d = end.body.debrief;
    assert.equal(d.contract, "co-learning-debrief/v1");
    assert.equal(d.evidenceNote, "observations_are_not_validated_evidence");
    assert.ok(d.neededSupport.length >= 1, "the helped item is listed as supported");
    assert.ok(d.demonstrated.every((x: any) => x.independent === false), "help during coaching never shows as independent");
    assert.equal(d.adultObservations.length, 1);
    assert.ok(d.followUp.templateKey.startsWith(subject === "science" ? "science." : "math."), d.followUp.templateKey);
    assert.equal(d.followUp.optional, true);
    assert.equal(d.followUp.reviewStatus, "draft_pending_review");
    assert.ok(["fresh_item_in_lesson", "scheduled_review", "none_planned"].includes(d.nextCheck.kind));
    const replay = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/end`);
    assert.equal(replay.body.replayed, true);

    const follow = d.followUp;
    const done = await call(fam.parentToken, "POST", `/api/learning/co-learning/followups/${follow.id}`, { status: "done", observation: "demonstrated", expectedVersion: 1 });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.evidenceStatus, "recorded_supported_observation");
    const stale = await call(fam.parentToken, "POST", `/api/learning/co-learning/followups/${follow.id}`, { status: "skipped", expectedVersion: 1 });
    assert.equal(stale.status, 409);
    const debrief = await call(fam.parentToken, "GET", `/api/learning/co-learning/sessions/${sid}/debrief`);
    assert.equal(debrief.body.followUp.status, "done");
    assert.equal((await call(fam.learnerToken, "GET", `/api/learning/co-learning/sessions/${sid}/debrief`)).status, 403);
  });
}

test("human support goes through F5 or is honestly unavailable; live entry is relationship-checked; flag off refuses new sessions", { skip: SKIP }, async () => {
  const fam = await seedFamily({ grade: "3", subject: "math" });
  const lessonId = await mathLesson(fam);
  const ask = await childAsks(fam, lessonId);
  const sid = ask.body.sessionId;
  await call(fam.parentToken, "POST", "/api/learning/co-learning/join", { code: ask.body.invite.code });

  process.env.RECOMMENDATION_SVC_URL = supportUrl;
  supportCalls = [];
  const opened = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "sup-1", action: "request_human_support" });
  assert.equal(opened.status, 200, JSON.stringify(opened.body));
  assert.deepEqual(opened.body.supportRequest, { status: "opened", caseId: "11111111-2222-4333-8444-555555555555" });
  assert.equal(supportCalls.length, 1);
  assert.equal(supportCalls[0]!.service, "learning-svc");
  assert.equal((supportCalls[0]!.body as any).category, "nonclinical_support_need");
  assert.equal((supportCalls[0]!.body as any).learnerId, fam.learnerId);

  process.env.RECOMMENDATION_SVC_URL = "http://127.0.0.1:9";
  const down = await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/actions`, { clientEventId: "sup-2", action: "request_human_support" });
  assert.equal(down.status, 200);
  assert.equal(down.body.supportRequest.status, "unavailable");
  assert.deepEqual(down.body.supportRequest.nextActions, ["keep_going_with_tutor", "take_a_break", "try_again_later"]);
  delete process.env.RECOMMENDATION_SVC_URL;
  const coach = await call(fam.parentToken, "GET", `/api/learning/co-learning/sessions/${sid}/coach`);
  assert.equal(coach.body.options.find((o: any) => o.action === "request_human_support").unavailableReason, "support_unavailable");

  const live = await call(fam.parentToken, "GET", `/api/learning/co-learning/learners/${fam.learnerId}/live`);
  assert.equal(live.status, 200);
  assert.ok(live.body.lessons.some((l: any) => l.lessonSessionId === lessonId));
  assert.equal(live.body.coLearning[0].sessionId, sid);
  assert.equal(live.body.coLearning[0].joinedByMe, true);
  const stranger = await extraAdult(fam.tenantId);
  assert.equal((await call(stranger.token, "GET", `/api/learning/co-learning/learners/${fam.learnerId}/live`)).status, 403);

  process.env.AIVO_FEATURE_CO_LEARNING_COACH = "false";
  try {
    const refused = await childAsks(fam, lessonId);
    assert.equal(refused.status, 503);
    assert.equal(refused.body.error.code, "feature_disabled");
    assert.equal((await call(fam.learnerToken, "GET", `/api/learning/co-learning/sessions/${sid}`)).status, 200, "existing records stay readable");
    assert.equal((await call(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${sid}/end`)).status, 200, "and can still be ended");
  } finally {
    process.env.AIVO_FEATURE_CO_LEARNING_COACH = "true";
  }
});

test("review regressions: help reported on a transition still marks the item; served answer cues mark it unconfirmed and are withheld outside active coaching; a learner never receives the debrief", { skip: SKIP }, async () => {
  const { coLearningPracticeForStep } = await import("../src/services/co-learning/practice.js");

  // (1) hand_back carrying showed_answer exposes the item (was silently "none").
  const famA = await seedFamily({ grade: "7", subject: "science" });
  const lessonA = await scienceLesson(famA);
  const itemA = await advanceToChoiceItem(famA, lessonA);
  const askA = await childAsks(famA, lessonA);
  assert.equal((await call(famA.parentToken, "POST", "/api/learning/co-learning/join", { code: askA.body.invite.code })).status, 200);
  const hb = await call(famA.parentToken, "POST", `/api/learning/co-learning/sessions/${askA.body.sessionId}/actions`, {
    clientEventId: "hb-shown",
    action: "hand_back",
    helpGiven: ["showed_answer"],
  });
  assert.equal(hb.status, 200, JSON.stringify(hb.body));
  assert.equal(hb.body.status, "handed_back");
  assert.equal(hb.body.itemEffect, "exposed");
  assert.deepEqual(await coLearningPracticeForStep(db, lessonA, itemA.id), { mode: "guided", reason: "adult_co_learning" });
  await answerCurrent(famA, lessonA, "after-hb-shown");
  const outA = (await stored(lessonA)).state.outcomes.find((o: any) => o.stepId === itemA.id);
  assert.equal(outA.practice, "guided", "an answer the adult showed is never an independent check");

  // (2) reading answer-bearing cues while coaching marks the item unconfirmed;
  // a break or hand-back withholds answer-bearing content so later items stay fresh.
  const famB = await seedFamily({ grade: "7", subject: "science" });
  const lessonB = await scienceLesson(famB);
  const itemB = await advanceToChoiceItem(famB, lessonB);
  const askB = await childAsks(famB, lessonB);
  const sidB = askB.body.sessionId;
  assert.equal((await call(famB.parentToken, "POST", "/api/learning/co-learning/join", { code: askB.body.invite.code })).status, 200);
  const coach = await call(famB.parentToken, "GET", `/api/learning/co-learning/sessions/${sidB}/coach`);
  assert.equal(coach.body.lookFor.answerBearing, true);
  assert.equal(coach.body.itemEffect, "unconfirmed");
  assert.equal(coach.body.freshCheckRequired, true);
  assert.equal(coach.body.answerBearingWithheld, false);
  const brk = await call(famB.parentToken, "POST", `/api/learning/co-learning/sessions/${sidB}/actions`, { clientEventId: "brk-1", action: "take_break" });
  assert.equal(brk.body.status, "paused");
  assert.deepEqual(await coLearningPracticeForStep(db, lessonB, itemB.id), { mode: "guided", reason: "adult_co_learning" }, "the item the adult saw the answer for stays guided after a break");
  const paused = await call(famB.parentToken, "GET", `/api/learning/co-learning/sessions/${sidB}/coach`);
  assert.equal(paused.status, 200);
  assert.equal(paused.body.lookFor, null, "answer-bearing content is withheld during a break");
  assert.ok(!paused.body.cue || paused.body.cue.answerBearing === false);
  assert.equal(paused.body.answerBearingWithheld, true);
  await answerCurrent(famB, lessonB, "after-break");
  const outB = (await stored(lessonB)).state.outcomes.find((o: any) => o.stepId === itemB.id);
  assert.equal(outB.practice, "guided");
  // The next item was never shown with its answer: independent after the break.
  let shell = await stored(lessonB);
  for (let guard = 0; guard < 20; guard++) {
    shell = await stored(lessonB);
    const cur = shell.lesson.steps[shell.state.stepIndex]!;
    await answerCurrent(famB, lessonB, `fresh-b-${guard}`);
    if (isScoredKind(cur.kind) && cur.id !== itemB.id) break;
  }
  shell = await stored(lessonB);
  const fresh = shell.state.outcomes.filter((o: any) => isScoredKind(o.kind) && o.stepId !== itemB.id).at(-1);
  assert.ok(fresh);
  assert.equal(fresh.practice, undefined, "a fresh item the adult never saw answered counts independently");

  // (4) a learner ending the session gets the learner view, never the adult debrief.
  const endedByLearner = await call(famB.learnerToken, "POST", `/api/learning/co-learning/sessions/${sidB}/end`);
  assert.equal(endedByLearner.status, 200, JSON.stringify(endedByLearner.body));
  assert.equal("debrief" in endedByLearner.body, false);
  assert.doesNotMatch(endedByLearner.raw, /neededSupport|adultObservations|showed_answer|unconfirmed/);
  const again = await call(famB.learnerToken, "POST", `/api/learning/co-learning/sessions/${sidB}/end`);
  assert.equal("debrief" in again.body, false, "re-ending replays the learner view only");
  const adultDebrief = await call(famB.parentToken, "GET", `/api/learning/co-learning/sessions/${sidB}/debrief`);
  assert.equal(adultDebrief.status, 200);
  assert.ok(adultDebrief.body.neededSupport.some((n: any) => n.stepId === itemB.id && n.effect === "unconfirmed"));
});
