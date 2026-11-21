/**
 * The Homework Helper gate tutor-svc puts in front of every homework entry
 * point: upload, session start, resume, each tutoring turn, completion.
 *
 *   - Free under the family offer is refused at upload and at start;
 *   - Pro is charged per turn; the turn that spends the last second is
 *     answered, the next is refused with the reset date and `workSaved`;
 *   - an open session is not a way around the gate (resume re-checks);
 *   - if the meter cannot be reached the learner is NOT served unmetered:
 *     every entry point answers a retryable 503 (it used to log and carry on);
 *   - a baseline purchase and an unactivated deployment pass through unchanged.
 *
 * DB cases skip when DATABASE_URL is unset; the fail-closed and source
 * contract cases need no database.
 */
import { test, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE,
  CONSUMER_OFFER_VERSION_ENV,
  FAMILY_OFFER_2026_11_VERSION as NEW,
} from "@aivo/billing-entitlements";

const SKIP = dbSuiteSkip();

let _db: any = null;
async function database() {
  if (_db) return _db;
  const { createDb } = await import("@aivo/db");
  _db = createDb(process.env.DATABASE_URL!);
  return _db;
}
after(async () => {
  if (!_db) return;
  const { closeDb } = await import("@aivo/db");
  await closeDb(_db);
});

const savedOffer = process.env[CONSUMER_OFFER_VERSION_ENV];
afterEach(() => {
  if (savedOffer === undefined) delete process.env[CONSUMER_OFFER_VERSION_ENV];
  else process.env[CONSUMER_OFFER_VERSION_ENV] = savedOffer;
});
const sell = (v: string | null) => {
  if (v == null) delete process.env[CONSUMER_OFFER_VERSION_ENV];
  else process.env[CONSUMER_OFFER_VERSION_ENV] = v;
};

const gate = () => import("../src/lib/homework-helper-gate.js");

let n = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${(n += 1)}`;

async function seedLearner(db: any, opts: { planId?: "free" | "pro" | "premium"; planVersion?: string } = {}) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: uniq("hhg"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Parent", role: "PARENT", email: `${uniq("p")}@hhg.test.local` } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Kid", role: "LEARNER", email: `${uniq("k")}@hhg.test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Kid" } as any)
    .returning();
  const planId = opts.planId ?? "free";
  if (planId !== "free") {
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: tenant.id,
      accountOwnerId: parent.id,
      planId,
      planVersion: opts.planVersion ?? NEW,
      status: "active",
      sponsorshipType: "consumer",
      currentPeriodStart: new Date(Date.now() - 86_400_000),
    } as any);
  }
  return { db, tenantId: tenant.id as string, learnerId: learner.id as string };
}

/** Put the learner's current month at `seconds` used. */
async function setUsed(db: any, learnerId: string, seconds: number) {
  const { homeworkHelperUsagePeriods } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(homeworkHelperUsagePeriods)
    .set({ committedSeconds: seconds } as any)
    .where(eq(homeworkHelperUsagePeriods.learnerId, learnerId));
}

// ── who is refused, and how ─────────────────────────────────────────────────

test("Free under the family offer is refused at upload and at start with an upgrade path", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { checkHomeworkHelper, openHomeworkHelperMeter } = await gate();
  const who = await seedLearner(db, { planId: "free" });

  const upload = await checkHomeworkHelper(who);
  assert.equal(upload.kind, "refused");
  if (upload.kind !== "refused") return;
  assert.equal(upload.refusal.status, 403);
  assert.equal(upload.refusal.body.code, "homework_helper_unavailable");
  assert.equal(upload.refusal.body.reason, "plan_excludes_homework_helper");
  assert.equal(upload.refusal.body.recommendedPlanId, "pro");
  assert.equal(upload.refusal.body.locked, true);
  assert.equal((upload.refusal.body.homeworkHelper as any).state, "unavailable");

  const start = await openHomeworkHelperMeter({ ...who, homeworkSessionId: randomUUID() });
  assert.equal(start.kind, "refused");
  if (start.kind === "refused") assert.equal(start.refusal.status, 403);
});

test("Pro: the last turn is answered, the next is refused with the reset date and the work kept", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { checkHomeworkHelper, openHomeworkHelperMeter, chargeHomeworkHelperTurn, closeHomeworkHelperMeter } = await gate();
  const who = await seedLearner(db, { planId: "pro" });
  const session = randomUUID();

  const upload = await checkHomeworkHelper(who);
  assert.equal(upload.kind, "allowed");
  const opened = await openHomeworkHelperMeter({ ...who, homeworkSessionId: session });
  assert.equal(opened.kind, "allowed");
  if (opened.kind !== "allowed") return;
  assert.deepEqual(
    [opened.usage!.state, opened.usage!.metered, opened.usage!.limitSeconds, opened.usage!.remainingSeconds],
    ["limited", true, 7200, 7200],
  );
  assert.ok(opened.usage!.resetsAt, "the reset date is always stated for a limited plan");

  // An ordinary turn is allowed and reports the balance.
  const turn = await chargeHomeworkHelperTurn({ ...who, homeworkSessionId: session, idempotencyKey: `t1:${session}` });
  assert.equal(turn.kind, "allowed");
  if (turn.kind === "allowed") assert.equal(turn.exhausted, false);

  // One second short of the allowance: the turn that spends it is answered…
  await setUsed(db, who.learnerId, 7199);
  await new Promise((r) => setTimeout(r, 1100));
  const last = await chargeHomeworkHelperTurn({ ...who, homeworkSessionId: session, idempotencyKey: `t2:${session}` });
  assert.equal(last.kind, "allowed");
  if (last.kind !== "allowed") return;
  assert.equal(last.exhausted, true);
  assert.equal(last.usage!.remainingSeconds, 0);
  assert.equal(last.usage!.usedSeconds, 7200, "never charged past the allowance");

  // …and the next one is refused: 402, the reset stated, the work kept.
  const next = await chargeHomeworkHelperTurn({ ...who, homeworkSessionId: session, idempotencyKey: `t3:${session}` });
  assert.equal(next.kind, "refused");
  if (next.kind !== "refused") return;
  assert.equal(next.refusal.status, 402);
  assert.equal(next.refusal.body.code, "homework_helper_exhausted");
  assert.equal(next.refusal.body.workSaved, true);
  assert.equal(next.refusal.body.resetsAt, last.usage!.resetsAt);
  assert.equal(next.refusal.body.recommendedPlanId, "premium");

  // An open session is not a way around the gate: resuming is refused too,
  // and so is a new upload or a new session.
  for (const attempt of [
    await openHomeworkHelperMeter({ ...who, homeworkSessionId: session }),
    await openHomeworkHelperMeter({ ...who, homeworkSessionId: randomUUID() }),
    await checkHomeworkHelper(who),
  ]) {
    assert.equal(attempt.kind, "refused");
    if (attempt.kind === "refused") assert.equal(attempt.refusal.status, 402);
  }

  // Completion still succeeds and reports the balance.
  const closed = await closeHomeworkHelperMeter({ ...who, homeworkSessionId: session });
  assert.equal(closed?.remainingSeconds, 0);
});

test("a turn on a session whose meter was never opened opens it instead of serving unmetered", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { chargeHomeworkHelperTurn } = await gate();
  const { homeworkHelperUsageSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const who = await seedLearner(db, { planId: "pro" });
  const session = randomUUID();
  // A homework session that predates activation has no meter session.
  const turn = await chargeHomeworkHelperTurn({ ...who, homeworkSessionId: session });
  assert.equal(turn.kind, "allowed");
  const rows = await db
    .select()
    .from(homeworkHelperUsageSessions)
    .where(eq(homeworkHelperUsageSessions.homeworkSessionId, session));
  assert.equal(rows.length, 1, "the meter now exists for that session");
  assert.equal(rows[0].status, "active");
});

test("a replayed turn is not charged twice", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { openHomeworkHelperMeter, chargeHomeworkHelperTurn } = await gate();
  const who = await seedLearner(db, { planId: "pro" });
  const session = randomUUID();
  await openHomeworkHelperMeter({ ...who, homeworkSessionId: session });
  await new Promise((r) => setTimeout(r, 1100));
  const key = `hh-turn:${session}:evt-1`;
  const first = await chargeHomeworkHelperTurn({ ...who, homeworkSessionId: session, idempotencyKey: key });
  await new Promise((r) => setTimeout(r, 1100));
  const replay = await chargeHomeworkHelperTurn({ ...who, homeworkSessionId: session, idempotencyKey: key });
  assert.equal(first.kind, "allowed");
  assert.equal(replay.kind, "allowed");
  if (first.kind === "allowed" && replay.kind === "allowed") {
    assert.ok(first.usage!.usedSeconds >= 1);
    assert.equal(replay.usage!.usedSeconds, first.usage!.usedSeconds);
  }
});

test("Premium, a baseline purchase and an unactivated deployment pass through", { skip: SKIP }, async () => {
  const db = await database();
  const { checkHomeworkHelper, openHomeworkHelperMeter, chargeHomeworkHelperTurn } = await gate();

  sell(NEW);
  const premium = await seedLearner(db, { planId: "premium" });
  const p = await openHomeworkHelperMeter({ ...premium, homeworkSessionId: randomUUID() });
  assert.equal(p.kind, "allowed");
  if (p.kind === "allowed") assert.deepEqual([p.usage!.state, p.usage!.remainingSeconds], ["unlimited", null]);

  // A family that bought the baseline offer: allowed, and not metered here.
  const grandfathered = await seedLearner(db, { planId: "pro", planVersion: BASE });
  const session = randomUUID();
  const g = await openHomeworkHelperMeter({ ...grandfathered, homeworkSessionId: session });
  assert.equal(g.kind, "allowed");
  if (g.kind === "allowed") assert.equal(g.usage!.metered, false);
  const gt = await chargeHomeworkHelperTurn({ ...grandfathered, homeworkSessionId: session });
  assert.deepEqual([gt.kind, gt.kind === "allowed" ? gt.usage : "x"], ["allowed", null]);

  // Before activation: every plan, Free included, behaves as it did.
  sell(null);
  const free = await seedLearner(db, { planId: "free" });
  assert.equal((await checkHomeworkHelper(free)).kind, "allowed");
  assert.equal((await openHomeworkHelperMeter({ ...free, homeworkSessionId: randomUUID() })).kind, "allowed");
});

// ── fail closed ─────────────────────────────────────────────────────────────

test("when the meter cannot be reached, no entry point serves the learner unmetered", async () => {
  sell(NEW);
  const { checkHomeworkHelper, openHomeworkHelperMeter, chargeHomeworkHelperTurn, closeHomeworkHelperMeter } = await gate();
  // A database that fails on every query.
  const boom = () => {
    throw new Error("connection refused");
  };
  const failingDb: any = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === "transaction") return async (fn: any) => fn(failingDb);
        return boom;
      },
    },
  );
  const who = { db: failingDb, learnerId: randomUUID(), tenantId: randomUUID() };
  for (const result of [
    await checkHomeworkHelper(who),
    await openHomeworkHelperMeter({ ...who, homeworkSessionId: randomUUID() }),
    await chargeHomeworkHelperTurn({ ...who, homeworkSessionId: randomUUID() }),
  ]) {
    assert.equal(result.kind, "refused");
    if (result.kind !== "refused") continue;
    assert.equal(result.refusal.status, 503);
    assert.equal(result.refusal.body.code, "homework_helper_meter_unavailable");
    assert.equal(result.refusal.body.retryable, true);
    assert.equal(result.refusal.body.workSaved, true);
  }
  // Completion is the one place a meter failure does not stop the learner:
  // their work is being saved and no service follows.
  assert.equal(await closeHomeworkHelperMeter({ ...who, homeworkSessionId: randomUUID() }), null);
});

// ── every entry point goes through the gate ─────────────────────────────────

test("upload, start, resume, each turn and completion all call the Homework Helper gate", () => {
  const src = readFileSync(fileURLToPath(new URL("../src/routes/homework.ts", import.meta.url)), "utf8").replace(
    /\r\n/g,
    "\n",
  );
  const between = (from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from) + 1));

  const upload = between('"/api/tutors/homework/upload"', '"/api/tutors/homework/capabilities"');
  assert.ok(upload.includes("checkHomeworkHelper("), "upload must check Homework Helper");
  assert.ok(
    upload.indexOf("checkHomeworkHelper(") < upload.indexOf("/api/ai/homework/ocr"),
    "the check must come before recognition is spent",
  );

  const start = between('"/api/tutors/homework/session/start"', '"/api/tutors/homework/session/:sessionId/state"');
  const resumeBlock = start.slice(start.indexOf("if (openMatch) {"), start.indexOf("const resumedPayload"));
  assert.ok(resumeBlock.includes("openHomeworkHelperMeter("), "resume must reopen the meter before returning the session");
  assert.ok(start.includes("checkHomeworkHelper("), "start must check before a session row is created");
  assert.ok(
    start.indexOf("checkHomeworkHelper(") < start.indexOf(".insert(homeworkSessions)"),
    "the check must precede the session insert",
  );
  const afterInsert = start.slice(start.indexOf(".insert(homeworkSessions)"));
  assert.ok(afterInsert.includes("openHomeworkHelperMeter("), "a new session must open the meter");
  // The old behavior: a failed reservation was logged and the session went on.
  assert.ok(
    !/openHomeworkHelperMeter\([\s\S]{0,400}non-blocking/.test(afterInsert),
    "a meter failure must not be non-blocking",
  );

  const message = between('"/api/tutors/homework/session/:sessionId/message"', '"/api/tutors/homework/session/:sessionId/complete"');
  assert.ok(message.includes("chargeHomeworkHelperTurn("), "each tutoring turn must be charged");
  assert.ok(
    message.indexOf("replayed: true") < message.indexOf("chargeHomeworkHelperTurn("),
    "an already-answered turn returns before it could be charged again",
  );
  assert.ok(
    message.indexOf("chargeHomeworkHelperTurn(") < message.indexOf("/api/ai/"),
    "the charge must come before the model is called",
  );

  const complete = between('"/api/tutors/homework/session/:sessionId/complete"', '"/api/tutors/homework/parent/:parentId"');
  assert.ok(complete.includes("closeHomeworkHelperMeter("), "completion must close the meter");
});
