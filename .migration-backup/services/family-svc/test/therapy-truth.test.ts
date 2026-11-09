/**
 * GL-F05 regression suite: the therapist read endpoints must not manufacture
 * the facts a clinician makes decisions from.
 *
 * Three defects, each reproduced below:
 *
 *   1. every goal came back `progressPct: 0, sessionsDone: 0, sessionsTotal: 0,
 *      nextReview: "", evidenceCount: {0,0,0}` and — unless the row said
 *      "completed" — `status: "on_track"`. A goal with NO measurement was
 *      indistinguishable from one measured at zero, and every unmeasured
 *      goal claimed to be on track.
 *   2. every session came back `provider: "SLP"`, 45 minutes long, focused on
 *      "Speech & Language" — so an OT's session was presented as speech
 *      therapy, at a duration nobody recorded.
 *   3. "today" was `sessionDate >= startOfToday()` with NO UPPER BOUND, in
 *      SERVER-LOCAL time, keeping at most ONE session per learner. A future
 *      appointment appeared as today's, a later future one displaced a real
 *      appointment today, and a second session today was invisible.
 *
 * The pure projection rules are tested without a database; the endpoint
 * behaviour is tested against a real one (skipped without DATABASE_URL, the
 * same convention as the other suites here).
 */
process.env.TZ = "America/Los_Angeles"; // deliberately NOT UTC: see the tz tests
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PROGRESS_STALE_DAYS,
  dayRangeInZone,
  deriveGoalStatus,
  isValidTimeZone,
  measureGoal,
  parseDurationMinutes,
  parseProgressPct,
  startOfDayInZone,
  withinRange,
} from "../src/lib/therapy.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const DAY = 86_400_000;

// ─────────────────────────────────────────────────────────────────────────────
// Timezone-aware, half-open day ranges
// ─────────────────────────────────────────────────────────────────────────────

test("a day range is HALF-OPEN — a future session is not 'today'", () => {
  const now = new Date("2026-09-15T18:00:00Z"); // 11:00 in LA
  const range = dayRangeInZone(now, "America/Los_Angeles");
  assert.equal(withinRange(now, range), true);
  // The exact upper bound is EXCLUDED — this is the bound the pre-fix
  // comparison did not have at all.
  assert.equal(withinRange(range.endExclusive, range), false);
  assert.equal(withinRange(new Date(range.endExclusive.getTime() - 1), range), true);
  // Tomorrow is not today. `sessionDate >= startOfToday()` said it was.
  assert.equal(withinRange(new Date(now.getTime() + DAY), range), false);
  // Neither is next week.
  assert.equal(withinRange(new Date(now.getTime() + 7 * DAY), range), false);
});

test("the clinician's day, not the server's", () => {
  // 05:00 UTC on the 15th is 22:00 on the 14th in Los Angeles (PDT, UTC-7).
  // The two zones disagree about which day it is, which is exactly why a
  // server-local midnight is the wrong boundary for a clinician's schedule.
  const instant = new Date("2026-09-15T05:00:00Z");
  const la = dayRangeInZone(instant, "America/Los_Angeles");
  const utc = dayRangeInZone(instant, "UTC");
  assert.notEqual(la.start.toISOString(), utc.start.toISOString());
  assert.equal(utc.start.toISOString(), "2026-09-15T00:00:00.000Z");
  assert.equal(la.start.toISOString(), "2026-09-14T07:00:00.000Z");
  // And the instant belongs to the LA range, not the UTC one's calendar day.
  assert.equal(withinRange(instant, la), true);
});

test("DST: the spring-forward day is 23 hours and still bounded correctly", () => {
  // 2026-03-08 is the US spring-forward date.
  const during = new Date("2026-03-08T20:00:00Z"); // 12:00 PST→PDT day
  const range = dayRangeInZone(during, "America/Los_Angeles");
  const hours = (range.endExclusive.getTime() - range.start.getTime()) / 3_600_000;
  assert.equal(hours, 23, "spring-forward day is 23 hours long");
  assert.equal(withinRange(during, range), true);
  assert.equal(withinRange(range.endExclusive, range), false);
});

test("DST: the fall-back day is 25 hours and still bounded correctly", () => {
  const during = new Date("2026-11-01T19:00:00Z"); // 12:00 on the fall-back day
  const range = dayRangeInZone(during, "America/Los_Angeles");
  const hours = (range.endExclusive.getTime() - range.start.getTime()) / 3_600_000;
  assert.equal(hours, 25, "fall-back day is 25 hours long");
  assert.equal(withinRange(during, range), true);
});

test("half-hour and 45-minute offset zones", () => {
  // Kolkata is UTC+05:30; Kathmandu is UTC+05:45. An offset-by-whole-hours
  // assumption silently shifts the boundary for both.
  const instant = new Date("2026-09-15T12:00:00Z");
  assert.equal(
    startOfDayInZone(instant, "Asia/Kolkata").toISOString(),
    "2026-09-14T18:30:00.000Z",
  );
  assert.equal(
    startOfDayInZone(instant, "Asia/Kathmandu").toISOString(),
    "2026-09-14T18:15:00.000Z",
  );
});

test("a day range never straddles two calendar days in its own zone", () => {
  for (const tz of ["UTC", "America/Los_Angeles", "Asia/Kolkata", "Pacific/Auckland", "Europe/Berlin"]) {
    const range = dayRangeInZone(new Date("2026-06-15T12:00:00Z"), tz);
    const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, dateStyle: "short" });
    const startDay = fmt.format(range.start);
    const lastInstant = fmt.format(new Date(range.endExclusive.getTime() - 1));
    assert.equal(startDay, lastInstant, `${tz}: range must cover exactly one local day`);
  }
});

test("an invalid timezone is rejected rather than silently accepted", () => {
  assert.equal(isValidTimeZone("America/Los_Angeles"), true);
  assert.equal(isValidTimeZone("Mars/Olympus_Mons"), false);
  assert.equal(isValidTimeZone(""), false);
  assert.equal(isValidTimeZone(null), false);
  assert.equal(isValidTimeZone(undefined), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// Session duration
// ─────────────────────────────────────────────────────────────────────────────

test("duration is PARSED, never assumed to be 45 minutes", () => {
  assert.equal(parseDurationMinutes("45 min"), 45); // what family-goals.ts writes
  assert.equal(parseDurationMinutes("30"), 30);
  assert.equal(parseDurationMinutes("60 minutes"), 60);
  assert.equal(parseDurationMinutes("1 hour"), 60);
  assert.equal(parseDurationMinutes("1.5 h"), 90);
  assert.equal(parseDurationMinutes("00:45"), 45);
  assert.equal(parseDurationMinutes("PT45M"), 45);
  assert.equal(parseDurationMinutes("PT1H30M"), 90);
  assert.equal(parseDurationMinutes(45), 45);
});

test("an unrecorded or unusable duration is null — not a default", () => {
  // Every one of these produced a 45-minute session before the fix.
  assert.equal(parseDurationMinutes(null), null);
  assert.equal(parseDurationMinutes(undefined), null);
  assert.equal(parseDurationMinutes(""), null);
  assert.equal(parseDurationMinutes("   "), null);
  assert.equal(parseDurationMinutes("as long as needed"), null);
  assert.equal(parseDurationMinutes(0), null);
  assert.equal(parseDurationMinutes(-30), null);
});

// ─────────────────────────────────────────────────────────────────────────────
// Goal measurement
// ─────────────────────────────────────────────────────────────────────────────

test("a quantity a clinician recorded is read as a measurement", () => {
  assert.equal(parseProgressPct("60%"), 60);
  assert.equal(parseProgressPct("8/10"), 80);
  assert.equal(parseProgressPct("8 of 10"), 80);
  assert.equal(parseProgressPct("8 out of 10 trials"), 80);
  assert.equal(parseProgressPct("0.6"), 60);
  assert.equal(parseProgressPct("75"), 75);
  assert.equal(parseProgressPct(0.42), 42);
});

test("a clinical observation that is NOT a quantity does not become a number", () => {
  // "emerging" is a real observation. Turning it into 60% would be the same
  // class of fabrication the audit found.
  assert.equal(parseProgressPct("emerging"), null);
  assert.equal(parseProgressPct("inconsistent with prompting"), null);
  assert.equal(parseProgressPct(""), null);
  assert.equal(parseProgressPct(null), null);
  assert.equal(parseProgressPct("250"), null);
});

test("no recorded progress is INSUFFICIENT EVIDENCE, not zero", () => {
  const m = measureGoal({ currentProgress: null, baseline: null, targetCriteria: null, updatedAt: new Date() });
  assert.equal(m.kind, "insufficient_evidence");
  assert.equal(m.kind === "insufficient_evidence" && m.reason, "no_progress_recorded");
  // There is deliberately no `pct` on this variant: a caller cannot read a
  // number out of it by accident.
  assert.equal("pct" in m, false);
});

test("an unquantifiable note is insufficient evidence but KEEPS the clinician's words", () => {
  const m = measureGoal({
    currentProgress: "emerging with modelling",
    baseline: "0/10",
    targetCriteria: "8/10 across 3 sessions",
    updatedAt: new Date(),
  });
  assert.equal(m.kind, "insufficient_evidence");
  assert.equal(m.kind === "insufficient_evidence" && m.reason, "unparseable_progress");
  assert.equal(m.recorded, "emerging with modelling");
  assert.equal(m.baseline, "0/10");
  assert.equal(m.target, "8/10 across 3 sessions");
});

test("a measurement genuinely AT zero is distinguishable from no measurement", () => {
  const atZero = measureGoal({ currentProgress: "0%", baseline: null, targetCriteria: null, updatedAt: new Date() });
  assert.equal(atZero.kind, "measured");
  assert.equal(atZero.kind === "measured" && atZero.pct, 0);
  const unmeasured = measureGoal({ currentProgress: null, baseline: null, targetCriteria: null, updatedAt: new Date() });
  assert.equal(unmeasured.kind, "insufficient_evidence");
  // The pre-fix projection reported BOTH of these as progressPct: 0.
  assert.notEqual(atZero.kind, unmeasured.kind);
});

test("a measurement older than the stale window is reported STALE, not current", () => {
  const old = new Date(Date.now() - (DEFAULT_PROGRESS_STALE_DAYS + 5) * DAY);
  const m = measureGoal({ currentProgress: "70%", baseline: null, targetCriteria: null, updatedAt: old });
  assert.equal(m.kind, "stale");
  assert.equal(m.kind === "stale" && m.pct, 70);
  assert.equal(m.kind === "stale" && m.staleAfterDays, DEFAULT_PROGRESS_STALE_DAYS);
});

// ─────────────────────────────────────────────────────────────────────────────
// Goal status
// ─────────────────────────────────────────────────────────────────────────────

test("an unmeasured goal is UNKNOWN — never on_track", () => {
  const m = measureGoal({ currentProgress: null, baseline: null, targetCriteria: null, updatedAt: null });
  // This is the single most consequential line of the fix: the pre-fix code
  // returned "on_track" here.
  assert.equal(deriveGoalStatus("active", m, null), "unknown");
});

test("status derives from real facts", () => {
  const now = new Date("2026-09-15T12:00:00Z");
  const measured = (pct: string) =>
    measureGoal({ currentProgress: pct, baseline: null, targetCriteria: null, updatedAt: now }, now);

  assert.equal(deriveGoalStatus("completed", measured("10%"), null, now), "completed");
  assert.equal(deriveGoalStatus("active", measured("80%"), null, now), "on_track");
  // Below the stated on-track floor is review_due, not on_track.
  assert.equal(deriveGoalStatus("active", measured("20%"), null, now), "review_due");
  // A stale measurement is review_due whatever its value.
  const stale = measureGoal(
    { currentProgress: "95%", baseline: null, targetCriteria: null, updatedAt: new Date(now.getTime() - 90 * DAY) },
    now,
  );
  assert.equal(deriveGoalStatus("active", stale, null, now), "review_due");
  // A review date that has passed is review_due.
  assert.equal(
    deriveGoalStatus("active", measured("90%"), new Date(now.getTime() - DAY).toISOString(), now),
    "review_due",
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Endpoint behaviour, against a real database
// ─────────────────────────────────────────────────────────────────────────────

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

interface Harness {
  app: any;
  db: any;
  teardown: () => Promise<void>;
  tenantId: string;
  therapistId: string;
  learnerId: string;
  token: string;
  links: { slp: string; ot: string };
}

/**
 * A therapist with one learner, two care-team links (an SLP and an OT), and
 * a therapy goal — the minimum needed to tell a real discipline from a
 * fabricated one.
 */
async function seed(): Promise<Harness> {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { tenants, users, learners, learnerTherapists, therapyGoals } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTherapistRoutes(app);
  await app.ready();

  const tenantId = randomUUID();
  const therapistId = randomUUID();
  const learnerId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "Therapy Truth Tenant", slug: `tt-${tenantId.slice(0, 8)}` });
  await db.insert(users).values({
    id: therapistId,
    tenantId,
    email: `therapist-${therapistId.slice(0, 8)}@example.test`,
    name: "T. Therapist",
    role: "THERAPIST",
    // The clinician's own zone — the endpoints must use THIS, not the server's.
    timezone: "America/New_York",
    tzSource: "explicit",
  });
  const parentId = randomUUID();
  const learnerUserId = randomUUID();
  await db.insert(users).values([
    {
      id: parentId, tenantId, email: `parent-${parentId.slice(0, 8)}@example.test`,
      name: "P. Parent", role: "PARENT",
    },
    {
      id: learnerUserId, tenantId, email: null,
      name: "A. Learner", role: "LEARNER",
    },
  ]);
  await db
    .insert(learners)
    .values({ id: learnerId, tenantId, userId: learnerUserId, name: "A. Learner", parentId });

  const slp = randomUUID();
  const ot = randomUUID();
  await db.insert(learnerTherapists).values([
    {
      id: slp, tenantId, learnerId, therapistUserId: therapistId, invitedBy: parentId,
      therapistEmail: `therapist-${therapistId.slice(0, 8)}@example.test`,
      specialty: "SLP", credentials: "CCC-SLP", status: "ACCEPTED",
    },
    {
      id: ot, tenantId, learnerId, therapistUserId: therapistId, invitedBy: parentId,
      therapistEmail: `ot-${ot.slice(0, 8)}@example.test`,
      specialty: "OT", credentials: "OTR/L", status: "ACCEPTED",
    },
  ]);
  // NOTE: `therapy_goals.therapistId` and `therapy_sessions.therapistId` both
  // reference learner_therapists.id — the care-team LINK, not a user. That is
  // why resolvePractitioners() joins by link id; a therapistUserId join would
  // match nothing and reintroduce an unknown discipline.
  await db.insert(therapyGoals).values({
    id: randomUUID(), tenantId, learnerId, therapistId: slp,
    goalText: "Produce /r/ in initial position", domain: "Articulation", status: "active",
  });

  const token = await tokenFor({ sub: therapistId, role: "THERAPIST", tenantId });
  return { app, db, teardown, tenantId, therapistId, learnerId, token, links: { slp, ot } };
}

const auth = (h: Harness) => ({ authorization: `Bearer ${h.token}` });

test("an OT session is NOT reported as SLP, and its real duration is used", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  await h.db.insert(therapySessions).values({
    id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId,
    therapistId: h.links.ot, // the OT link
    sessionDate: new Date(Date.now() - 2 * DAY),
    duration: "30 min",
  });

  const res = await h.app.inject({ method: "GET", url: "/api/family/therapist/sessions", headers: auth(h) });
  assert.equal(res.statusCode, 200);
  const [session] = res.json() as any[];
  // Pre-fix: provider "SLP", 45 minutes, focus "Speech & Language".
  assert.equal(session.provider, "OT");
  assert.equal(session.discipline, "OT");
  assert.equal(session.credentials, "OTR/L");
  assert.equal(session.durationMinutes, 30);
  assert.equal(
    new Date(session.endsAt).getTime() - new Date(session.startsAt).getTime(),
    30 * 60_000,
  );
  await h.teardown();
  await h.app.close();
});

test("a session with no recorded duration has endsAt null, not +45 minutes", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  await h.db.insert(therapySessions).values({
    id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId,
    therapistId: h.links.slp, sessionDate: new Date(Date.now() - DAY), duration: null,
  });
  const res = await h.app.inject({ method: "GET", url: "/api/family/therapist/sessions", headers: auth(h) });
  const [session] = res.json() as any[];
  assert.equal(session.endsAt, null);
  assert.equal(session.durationMinutes, null);
  await h.teardown();
  await h.app.close();
});

test("TWO sessions today plus one next week: today shows both, the future one never", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");

  // Anchor to the CLINICIAN's day (America/New_York), which is the whole point.
  const day = dayRangeInZone(new Date(), "America/New_York");
  const morning = new Date(day.start.getTime() + 9 * 3_600_000);
  const afternoon = new Date(day.start.getTime() + 14 * 3_600_000);
  const nextWeek = new Date(day.start.getTime() + 7 * DAY + 10 * 3_600_000);

  await h.db.insert(therapySessions).values([
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.links.slp, sessionDate: morning, duration: "45 min" },
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.links.ot, sessionDate: afternoon, duration: "30 min" },
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.links.slp, sessionDate: nextWeek, duration: "45 min" },
  ]);

  const res = await h.app.inject({ method: "GET", url: "/api/family/therapist/today", headers: auth(h) });
  assert.equal(res.statusCode, 200);
  const rows = res.json() as any[];
  // One learner, even though the clinician holds TWO accepted links to them.
  assert.equal(rows.length, 1, "one learner");
  // Pre-fix: ONE session, and it was the NEWEST — i.e. next week's.
  assert.equal(rows[0].todaySessionCount, 2, "both of today's sessions are present");
  const starts = rows[0].todaySessions.map((s: any) => new Date(s.startsAt).getTime());
  assert.deepEqual(starts, [morning.getTime(), afternoon.getTime()], "in time order");
  // The future appointment is not in today's list.
  assert.equal(
    rows[0].todaySessions.some((s: any) => new Date(s.startsAt).getTime() === nextWeek.getTime()),
    false,
  );
  // And the two disciplines are distinct, not both SLP.
  assert.deepEqual(rows[0].todaySessions.map((s: any) => s.discipline), ["SLP", "OT"]);
  await h.teardown();
  await h.app.close();
});

test("a learner whose ONLY session is in the future is not on today", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  await h.db.insert(therapySessions).values({
    id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId,
    therapistId: h.links.slp, sessionDate: new Date(Date.now() + 3 * DAY), duration: "45 min",
  });
  const res = await h.app.inject({ method: "GET", url: "/api/family/therapist/today", headers: auth(h) });
  // Pre-fix this learner appeared with "Today 9:00".
  assert.deepEqual(res.json(), []);
  await h.teardown();
  await h.app.close();
});

test("KPIs count today's sessions with an UPPER bound, and report upcoming separately", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const day = dayRangeInZone(new Date(), "America/New_York");
  // The session "held today" must already be in the PAST at request time,
  // whatever the wall clock says: a fixed 08:00 slot is still upcoming when
  // the suite runs before 8am New York, which double-counted it under
  // "Upcoming" and made this test time-of-day dependent. One minute ago,
  // clamped to the clinician's day start, is always today and never upcoming.
  const heldToday = new Date(Math.max(day.start.getTime(), Date.now() - 60_000));
  await h.db.insert(therapySessions).values([
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.links.slp, sessionDate: heldToday, duration: "45 min" },
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.links.slp, sessionDate: new Date(day.start.getTime() + 20 * DAY), duration: "45 min" },
  ]);
  const res = await h.app.inject({ method: "GET", url: "/api/family/therapist/kpis", headers: auth(h) });
  const kpis = res.json() as { label: string; value: string }[];
  const byLabel = Object.fromEntries(kpis.map((k) => [k.label, k.value]));
  // Pre-fix, the 20-days-out session ALSO counted as a session today.
  assert.equal(byLabel["Sessions today"], "1");
  assert.equal(byLabel["Upcoming"], "1");
  await h.teardown();
  await h.app.close();
});

test("an unmeasured goal returns progressPct null and status unknown", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await h.app.inject({
    method: "GET",
    url: `/api/family/therapist/goals/${h.learnerId}`,
    headers: auth(h),
  });
  assert.equal(res.statusCode, 200);
  const [goal] = res.json() as any[];
  // Pre-fix: progressPct 0, status "on_track", sessionsTotal 0, nextReview "".
  assert.equal(goal.progressPct, null);
  assert.equal(goal.status, "unknown");
  assert.equal(goal.sessionsTotal, null);
  assert.equal(goal.nextReview, null);
  assert.equal(goal.measurement.kind, "insufficient_evidence");
  // The goal's OWN domain, not the constant "Therapy".
  assert.equal(goal.area, "Articulation");
  await h.teardown();
  await h.app.close();
});

test("evidence counts reflect the sessions that actually worked the goal", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapyGoals, therapySessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const { eq } = await import("drizzle-orm");
  const [goal] = await h.db.select().from(therapyGoals).where(eq(therapyGoals.learnerId, h.learnerId));

  // Two held sessions worked this goal (one with a note); one is in the
  // FUTURE and must not count as evidence; one worked a different goal.
  await h.db.insert(therapySessions).values([
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.links.slp, sessionDate: new Date(Date.now() - 3 * DAY), duration: "45 min", goalsAddressed: [goal.id], notes: "Worked initial /r/ with 70% accuracy." },
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.links.slp, sessionDate: new Date(Date.now() - 2 * DAY), duration: "45 min", goalsAddressed: [goal.id], notes: null },
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.links.slp, sessionDate: new Date(Date.now() + 2 * DAY), duration: "45 min", goalsAddressed: [goal.id], notes: null },
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.links.slp, sessionDate: new Date(Date.now() - DAY), duration: "45 min", goalsAddressed: [randomUUID()], notes: "other goal" },
  ]);

  const res = await h.app.inject({
    method: "GET",
    url: `/api/family/therapist/goals/${h.learnerId}`,
    headers: auth(h),
  });
  const [projected] = res.json() as any[];
  // Pre-fix every one of these was 0.
  assert.equal(projected.sessionsDone, 2, "two HELD sessions worked this goal");
  assert.equal(projected.evidenceCount.sessions, 2);
  assert.equal(projected.evidenceCount.docs, 1, "one of them carries a note");
  await h.teardown();
  await h.app.close();
});

test("a measured goal reports the real figure and the clinician's own words", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapyGoals } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [goal] = await h.db.select().from(therapyGoals).where(eq(therapyGoals.learnerId, h.learnerId));
  await h.db
    .update(therapyGoals)
    .set({ currentProgress: "7/10 trials", baseline: "1/10", targetCriteria: "9/10 across 3 sessions", updatedAt: new Date() })
    .where(eq(therapyGoals.id, goal.id));

  const res = await h.app.inject({
    method: "GET",
    url: `/api/family/therapist/goals/${h.learnerId}`,
    headers: auth(h),
  });
  const [projected] = res.json() as any[];
  assert.equal(projected.progressPct, 70);
  assert.equal(projected.status, "on_track");
  assert.equal(projected.measurement.kind, "measured");
  assert.equal(projected.measurement.recorded, "7/10 trials");
  assert.equal(projected.baseline, "1/10");
  assert.equal(projected.targetCriteria, "9/10 across 3 sessions");
  await h.teardown();
  await h.app.close();
});

test("a clinician with TWO roles on one learner sees ONE caseload row", { skip: SKIP }, async () => {
  // Found while writing this suite: the caseload query selected learnerId
  // from learner_therapists without deduping, so an SLP+OT pairing on the
  // same care team listed that learner twice and inflated every count
  // derived from the caseload.
  const h = await seed();
  const res = await h.app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers: auth(h) });
  assert.equal(res.statusCode, 200);
  const rows = res.json() as any[];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, h.learnerId);

  const kpis = (await h.app.inject({ method: "GET", url: "/api/family/therapist/kpis", headers: auth(h) })).json() as any[];
  assert.equal(kpis.find((k) => k.label === "Caseload").value, "1");
  await h.teardown();
  await h.app.close();
});

test("a caseload row carries no fabricated focus when no therapy goal exists", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapyGoals } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await h.db.delete(therapyGoals).where(eq(therapyGoals.learnerId, h.learnerId));
  const res = await h.app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers: auth(h) });
  const [row] = res.json() as any[];
  // Pre-fix this was the literal string "Therapy" — a focus nobody recorded.
  assert.equal(row.focus, null);
  // And with no session on file, "last active" is null rather than an em dash
  // masquerading as a date.
  assert.equal(row.lastActive, null);
  await h.teardown();
  await h.app.close();
});

test("goals stay caseload-scoped", { skip: SKIP }, async () => {
  const h = await seed();
  const { randomUUID } = await import("node:crypto");
  const res = await h.app.inject({
    method: "GET",
    url: `/api/family/therapist/goals/${randomUUID()}`,
    headers: auth(h),
  });
  assert.equal(res.statusCode, 403);
  await h.teardown();
  await h.app.close();
});
