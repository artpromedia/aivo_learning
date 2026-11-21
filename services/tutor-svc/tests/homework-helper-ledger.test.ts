/**
 * The Homework Helper monthly allowance, against a real database.
 *
 * Time is controlled: every call passes the instant it happens at, so the
 * tests move a learner through a subscription month without waiting.
 *
 *   Free (family offer)   denied; nothing recorded
 *   Pro                   7,200 active seconds per subscription month:
 *                         one minute left at 119, closed at 120, the reset
 *                         stated, renewed at the boundary
 *   Premium               runs past 120 minutes with no cap
 *   baseline purchases    not metered here at all (their rights are unchanged)
 *
 * and the counting rules: two devices that overlap are charged once, a
 * replayed beat charges nothing, idle and background time is not charged,
 * and regular learning is a separate ledger.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, after, afterEach } from "node:test";
import assert from "node:assert/strict";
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

const runtime = () => import("@aivo/entitlement-runtime");

/** The subscription month the fixtures live in. */
const PERIOD_START = new Date("2026-11-21T15:00:00.000Z");
const RESET_AT = "2026-12-21T15:00:00.000Z";
const t = (minutes: number, seconds = 0) =>
  new Date(PERIOD_START.getTime() + (minutes * 60 + seconds) * 1000);

let n = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${(n += 1)}`;
const { randomUUID } = await import("node:crypto");

async function seedLearner(
  db: any,
  opts: { planId?: "free" | "pro" | "premium"; planVersion?: string; sponsorshipType?: string } = {},
) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: uniq("hh"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Parent", role: "PARENT", email: `${uniq("p")}@hh.test.local` } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Kid", role: "LEARNER", email: `${uniq("k")}@hh.test.local` } as any)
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
      sponsorshipType: opts.sponsorshipType ?? "consumer",
      effectiveAt: PERIOD_START,
      currentPeriodStart: PERIOD_START,
      currentPeriodEnd: new Date(RESET_AT),
    } as any);
  }
  return { tenantId: tenant.id as string, learnerId: learner.id as string };
}

/** Beat every `stepSeconds` from minute `from` until `untilSeconds` have elapsed since it. */
async function useFor(
  db: any,
  who: { learnerId: string; tenantId: string },
  homeworkSessionId: string,
  fromMinute: number,
  totalSeconds: number,
  stepSeconds = 300,
) {
  const { beatHomeworkHelperUsage } = await runtime();
  let elapsed = 0;
  let last: any = null;
  while (elapsed < totalSeconds) {
    elapsed = Math.min(totalSeconds, elapsed + stepSeconds);
    last = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId, at: t(fromMinute, elapsed) });
    if (!last.ok || last.exhausted) break;
  }
  return last;
}

async function periodRows(db: any, learnerId: string) {
  const { homeworkHelperUsagePeriods } = await import("@aivo/db");
  const { eq, asc } = await import("drizzle-orm");
  return db
    .select()
    .from(homeworkHelperUsagePeriods)
    .where(eq(homeworkHelperUsagePeriods.learnerId, learnerId))
    .orderBy(asc(homeworkHelperUsagePeriods.periodStart));
}

// ── who has it ──────────────────────────────────────────────────────────────

test("Free under the family offer is denied and nothing is recorded", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage, readHomeworkHelperBalance } = await runtime();
  const who = await seedLearner(db, { planId: "free" });
  const balance = await readHomeworkHelperBalance(db, { ...who, at: t(0) });
  assert.deepEqual(
    [balance.state, balance.allowed, balance.denialReason, balance.recommendedPlanId],
    ["unavailable", false, "plan_excludes_homework_helper", "pro"],
  );
  const start = await startHomeworkHelperUsage(db, {
    ...who,
    homeworkSessionId: randomUUID(),
    surface: "tutor_homework",
    at: t(0),
  });
  assert.equal(start.allowed, false);
  assert.equal(start.usageSessionId, null);
  assert.equal((await periodRows(db, who.learnerId)).length, 0);
});

test("reading a balance never opens an allowance month", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { readHomeworkHelperBalance } = await runtime();
  const who = await seedLearner(db, { planId: "pro" });
  const b = await readHomeworkHelperBalance(db, { ...who, at: t(10) });
  assert.deepEqual([b.state, b.metered, b.limitSeconds, b.usedSeconds, b.remainingSeconds], ["limited", true, 7200, 0, 7200]);
  assert.equal(b.periodStart, PERIOD_START.toISOString());
  assert.equal(b.resetsAt, RESET_AT);
  assert.equal((await periodRows(db, who.learnerId)).length, 0);
});

// ── Pro: 119, then 120 ──────────────────────────────────────────────────────

test("Pro: one minute left at 119, closed at 120 with the reset stated, renewed at the boundary", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage, beatHomeworkHelperUsage, readHomeworkHelperBalance, completeHomeworkHelperUsage } =
    await runtime();
  const { learnerWeeklyUsage } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const who = await seedLearner(db, { planId: "pro" });
  const session = randomUUID();

  const start = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(0) });
  assert.equal(start.allowed, true);
  assert.ok(start.usageSessionId);
  assert.equal(start.balance.remainingSeconds, 7200);

  // 119 minutes of active use.
  const at119 = await useFor(db, who, session, 0, 119 * 60);
  assert.equal(at119.ok, true);
  assert.equal(at119.exhausted, false);
  assert.equal(at119.balance.usedSeconds, 7140);
  assert.equal(at119.balance.remainingSeconds, 60, "one minute remains at 119");
  assert.equal(at119.balance.resetsAt, RESET_AT);

  // The 120th minute: only the remaining 60 seconds are charged, never more.
  const at120 = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(124) });
  assert.equal(at120.ok, true);
  assert.equal(at120.chargedSeconds, 60);
  assert.equal(at120.exhausted, true);
  assert.equal(at120.balance.usedSeconds, 7200);
  assert.equal(at120.balance.remainingSeconds, 0);
  assert.equal(at120.balance.allowed, false);
  assert.equal(at120.balance.denialReason, "allowance_exhausted");
  assert.equal(at120.balance.resetsAt, RESET_AT, "the reset is stated");
  assert.equal(at120.balance.recommendedPlanId, "premium");

  // The meter is closed: no further tutoring is charged or started…
  const more = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(126) });
  assert.deepEqual([more.ok, more.reason, more.status, more.chargedSeconds], [false, "not_active", "exhausted", 0]);
  const restart = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(127) });
  assert.equal(restart.allowed, false);
  const another = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: randomUUID(), surface: "tutor_homework", at: t(128) });
  assert.equal(another.allowed, false);
  // …and completing the homework (saving the work) still succeeds.
  const done = await completeHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(129) });
  assert.equal(done.ok, true);
  assert.equal(done.chargedSeconds, 0);
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(130) })).usedSeconds, 7200);

  // Regular learning is a separate ledger: homework spent none of it.
  const weekly = await db.select().from(learnerWeeklyUsage).where(eq(learnerWeeklyUsage.learnerId, who.learnerId));
  assert.equal(weekly.length, 0);

  // One millisecond before the reset the month is still spent…
  const justBefore = await readHomeworkHelperBalance(db, { ...who, at: new Date(new Date(RESET_AT).getTime() - 1) });
  assert.equal(justBefore.remainingSeconds, 0);
  // …and at the reset the allowance renews, once.
  const renewed = await readHomeworkHelperBalance(db, { ...who, at: new Date(RESET_AT) });
  assert.deepEqual([renewed.usedSeconds, renewed.remainingSeconds, renewed.allowed], [0, 7200, true]);
  assert.equal(renewed.resetsAt, "2027-01-21T15:00:00.000Z");
  const nextMonth = await startHomeworkHelperUsage(db, {
    ...who,
    homeworkSessionId: randomUUID(),
    surface: "tutor_homework",
    at: new Date(new Date(RESET_AT).getTime() + 60_000),
  });
  assert.equal(nextMonth.allowed, true);
  const rows = await periodRows(db, who.learnerId);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].committedSeconds, 7200, "the spent month is unchanged");
  assert.equal(rows[1].committedSeconds, 0);
});

// ── Premium ─────────────────────────────────────────────────────────────────

test("Premium continues beyond 120 minutes with no cap", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage } = await runtime();
  const who = await seedLearner(db, { planId: "premium" });
  const session = randomUUID();
  const start = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(0) });
  assert.deepEqual([start.allowed, start.balance.state, start.balance.limitSeconds], [true, "unlimited", null]);
  const at150 = await useFor(db, who, session, 0, 150 * 60);
  assert.equal(at150.ok, true);
  assert.equal(at150.exhausted, false);
  assert.equal(at150.balance.allowed, true);
  assert.equal(at150.balance.usedSeconds, 9000);
  assert.equal(at150.balance.remainingSeconds, null);
  assert.equal(at150.balance.resetsAt, null);
});

// ── counting rules ──────────────────────────────────────────────────────────

test("two devices that overlap in time are charged once", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage, beatHomeworkHelperUsage, readHomeworkHelperBalance } = await runtime();
  const who = await seedLearner(db, { planId: "pro" });
  const tablet = randomUUID();
  const laptop = randomUUID();
  await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: tablet, surface: "tutor_homework", at: t(0), sourcePlatform: "ios" });
  await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: laptop, surface: "tutor_homework", at: t(0), sourcePlatform: "web" });
  // Both devices are active for the same ten minutes.
  for (let m = 1; m <= 10; m += 1) {
    await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: tablet, at: t(m) });
    await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: laptop, at: t(m) });
  }
  const b = await readHomeworkHelperBalance(db, { ...who, at: t(10) });
  assert.equal(b.usedSeconds, 600, "ten minutes of wall-clock time, not twenty");

  // Concurrent beats at the same instant serialize and still charge once.
  await Promise.all([
    beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: tablet, at: t(11) }),
    beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: laptop, at: t(11) }),
  ]);
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(11) })).usedSeconds, 660);

  // The same homework session reopened on the second device shares one meter.
  const again = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: tablet, surface: "tutor_homework", at: t(11, 30), sourcePlatform: "web" });
  assert.equal(again.resumed, true);
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(12) })).usedSeconds, 690);
});

test("a replayed beat charges nothing", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage, beatHomeworkHelperUsage, readHomeworkHelperBalance } = await runtime();
  const who = await seedLearner(db, { planId: "pro" });
  const session = randomUUID();
  await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(0) });
  const key = `beat:${session}:turn-1`;
  const first = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(2), idempotencyKey: key });
  assert.equal(first.chargedSeconds, 120);
  for (const at of [t(2), t(3), t(9)]) {
    const replay = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at, idempotencyKey: key });
    assert.equal(replay.duplicate, true);
    assert.equal(replay.chargedSeconds, 0);
  }
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(9) })).usedSeconds, 120);
});

test("idle time, background time and a restart gap are not charged", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage, beatHomeworkHelperUsage, pauseHomeworkHelperUsage, readHomeworkHelperBalance } =
    await runtime();
  const who = await seedLearner(db, { planId: "pro" });
  const session = randomUUID();
  await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(0) });

  // Upload and OCR wait happen BEFORE the meter is started, so they cost
  // nothing; here the learner works for two minutes…
  assert.equal((await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(2) })).chargedSeconds, 120);
  // …then walks away for half an hour. The next beat is charged one clamp.
  const afterIdle = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(32) });
  assert.equal(afterIdle.chargedSeconds, 300);

  // The app goes to the background: the clock stops at the pause…
  const paused = await pauseHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(33) });
  assert.equal(paused.chargedSeconds, 60);
  // …a beat while paused is refused, not charged…
  const whilePaused = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(40) });
  assert.deepEqual([whilePaused.ok, whilePaused.reason, whilePaused.chargedSeconds], [false, "not_active", 0]);
  // …and reopening an hour later charges nothing for the hour.
  const resumed = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(93) });
  assert.equal(resumed.resumed, true);
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(93) })).usedSeconds, 480);
  assert.equal((await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(94) })).chargedSeconds, 60);

  // The app is killed without a pause and reopened 20 minutes later: a
  // "start" on a still-running session charges nothing for that gap…
  const restart = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(114) });
  assert.equal(restart.allowed, true);
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(114) })).usedSeconds, 540);
  // …while repeated "start" calls during continuous use are charged like
  // beats, so they cannot be used to hide time.
  await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(116) });
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(116) })).usedSeconds, 660);
});

test("one learner's use never touches another's, and a beat for the wrong learner is refused", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage, beatHomeworkHelperUsage, readHomeworkHelperBalance } = await runtime();
  const maya = await seedLearner(db, { planId: "pro" });
  const leo = await seedLearner(db, { planId: "pro" });
  const mayaSession = randomUUID();
  await startHomeworkHelperUsage(db, { ...maya, homeworkSessionId: mayaSession, surface: "tutor_homework", at: t(0) });
  await useFor(db, maya, mayaSession, 0, 120 * 60);
  assert.equal((await readHomeworkHelperBalance(db, { ...maya, at: t(121) })).remainingSeconds, 0);
  // Leo's allowance is untouched by his sibling's.
  assert.equal((await readHomeworkHelperBalance(db, { ...leo, at: t(121) })).remainingSeconds, 7200);
  // Leo cannot drain or reopen Maya's meter by naming her homework session.
  const wrong = await beatHomeworkHelperUsage(db, { ...leo, homeworkSessionId: mayaSession, at: t(122) });
  assert.deepEqual([wrong.ok, wrong.reason, wrong.chargedSeconds], [false, "wrong_learner", 0]);
  await assert.rejects(
    startHomeworkHelperUsage(db, { ...leo, homeworkSessionId: mayaSession, surface: "tutor_homework", at: t(123) }),
    /different learner/,
  );
  assert.equal((await readHomeworkHelperBalance(db, { ...leo, at: t(124) })).usedSeconds, 0);
});

test("a beat with no meter session says so instead of charging", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { beatHomeworkHelperUsage } = await runtime();
  const who = await seedLearner(db, { planId: "pro" });
  const r = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: randomUUID(), at: t(1) });
  assert.deepEqual([r.ok, r.reason, r.chargedSeconds], [false, "no_session", 0]);
});

// ── plan changes and other offers ───────────────────────────────────────────

test("upgrading Pro to Premium lifts the cap at once; downgrading starts a fresh month", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage, readHomeworkHelperBalance } = await runtime();
  const { learnerPlanAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const who = await seedLearner(db, { planId: "pro" });
  const s1 = randomUUID();
  await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: s1, surface: "tutor_homework", at: t(0) });
  await useFor(db, who, s1, 0, 120 * 60);
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(125) })).allowed, false);

  await db.update(learnerPlanAssignments).set({ planId: "premium" } as any).where(eq(learnerPlanAssignments.learnerId, who.learnerId));
  const premium = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: randomUUID(), surface: "tutor_homework", at: t(126) });
  assert.deepEqual([premium.allowed, premium.balance.state], [true, "unlimited"]);

  await db.update(learnerPlanAssignments).set({ planId: "pro" } as any).where(eq(learnerPlanAssignments.learnerId, who.learnerId));
  const backOnPro = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: randomUUID(), surface: "tutor_homework", at: t(200) });
  assert.equal(backOnPro.allowed, true);
  assert.equal(backOnPro.balance.remainingSeconds, 7200);
  assert.equal(backOnPro.balance.resetsAt, RESET_AT);
  const rows = await periodRows(db, who.learnerId);
  assert.equal(rows.length, 3);
  assert.ok(rows[0].closedAt && rows[1].closedAt && !rows[2].closedAt);
  assert.equal(rows[0].committedSeconds, 7200);
});

test("a baseline purchase is not metered here, whatever is on sale", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage, beatHomeworkHelperUsage, readHomeworkHelperBalance } = await runtime();
  const who = await seedLearner(db, { planId: "pro", planVersion: BASE });
  const session = randomUUID();
  const start = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(0) });
  assert.deepEqual([start.allowed, start.usageSessionId, start.balance.metered, start.balance.state], [true, null, false, "unlimited"]);
  assert.equal(start.balance.drawsOnWeeklyLearningPool, true);
  const beat = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(300) });
  assert.deepEqual([beat.ok, beat.metered, beat.chargedSeconds], [true, false, 0]);
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(300) })).allowed, true);
  assert.equal((await periodRows(db, who.learnerId)).length, 0);
});

test("before activation nothing is metered or denied for anyone", { skip: SKIP }, async () => {
  const db = await database();
  sell(null);
  const { startHomeworkHelperUsage } = await runtime();
  for (const planId of ["free", "pro", "premium"] as const) {
    const who = await seedLearner(db, { planId, planVersion: BASE });
    const start = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: randomUUID(), surface: "tutor_homework", at: t(0) });
    assert.deepEqual([start.allowed, start.balance.metered], [true, false], planId);
  }
});

test("school-granted access is neither limited nor denied by the family offer", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage } = await runtime();
  const { learnerPlanAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const who = await seedLearner(db, { planId: "premium", sponsorshipType: "enterprise" });
  await db.update(learnerPlanAssignments).set({ planId: "enterprise" } as any).where(eq(learnerPlanAssignments.learnerId, who.learnerId));
  const start = await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: randomUUID(), surface: "tutor_homework", at: t(0) });
  assert.deepEqual([start.allowed, start.balance.source, start.balance.metered], [true, "organization", false]);
});

test("the sweeper closes a meter that stopped beating without charging it", { skip: SKIP }, async () => {
  const db = await database();
  sell(NEW);
  const { startHomeworkHelperUsage, sweepHomeworkHelperUsage, beatHomeworkHelperUsage, readHomeworkHelperBalance } =
    await runtime();
  const who = await seedLearner(db, { planId: "pro" });
  const session = randomUUID();
  await startHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, surface: "tutor_homework", at: t(0) });
  await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(1) });
  // Not stale yet.
  await sweepHomeworkHelperUsage(db, t(60));
  assert.equal((await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(61) })).ok, true);
  // Three hours of silence: abandoned, nothing charged for the silence.
  const before = (await readHomeworkHelperBalance(db, { ...who, at: t(61) })).usedSeconds;
  const swept = await sweepHomeworkHelperUsage(db, t(61 + 181));
  assert.ok(swept.abandonedSessions >= 1);
  const late = await beatHomeworkHelperUsage(db, { ...who, homeworkSessionId: session, at: t(61 + 182) });
  assert.deepEqual([late.ok, late.reason, late.status], [false, "not_active", "abandoned"]);
  assert.equal((await readHomeworkHelperBalance(db, { ...who, at: t(61 + 182) })).usedSeconds, before);
});
