/**
 * BX08 items 5 + 6 — the system proposes, the family decides once; family
 * learning periods add to the district calendar.
 *
 * Pure vectors (always run): firstSchoolDayAfter (the four §A.3 vectors
 * shared with brain-svc), selectTermCalendar (brain-svc twin + the IX03 LMS
 * yield), todayInTimezone around midnight UTC, the proposal window, the end
 * rule, effectiveHolidayLearning, the closed-key patch.
 *
 * Real Postgres (skipped without DATABASE_URL, fails closed under
 * AIVO_REQUIRE_DB_CERTIFICATION=1): a district calendar in
 * America/Los_Angeles with a 2-week winter break → a PROPOSED plan exactly
 * once 7 days before; `automatic` activates on day 1 in LA time (not at UTC
 * midnight) and ends `break_over` on the first school day; a declined
 * proposal never activates nor comes back; `ask_me` needs the parent's
 * approval; `off` proposes nothing; a homeschooler with no calendar is
 * untouched; a family learning period keeps the district's terms; after an
 * IX03 LMS yield the school calendar governs and the superseded LMS row's
 * break is never offered (eligibility, preview, create); the
 * holidayLearning setting round-trips through the learner-settings route.
 *
 * brain-svc's deterministic recommend route is stubbed at the fetch
 * boundary (the §C response shape) — DB behavior is never mocked. Every
 * lifecycle run is scoped to this file's learners (`onlyLearnerIds`) so the
 * shared test database's other suites are never touched.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  breakCovering,
  firstSchoolDayAfter,
  newestPerScope,
  plusDaysIso,
  selectEffectiveCalendar,
  selectTermCalendar,
  todayInTimezone,
  weekdayCount,
} from "../src/lib/holiday-calendar.js";
import { breakIsOver, inProposalWindow } from "../src/lib/holiday-proposer.js";
import {
  effectiveHolidayLearning,
  validateAlignmentPreferencesPatch,
} from "../src/routes/parent-dashboard.js";
import { holidayNotificationCopy } from "../src/lib/holiday-notify.js";

const SKIP = dbSuiteSkip();
const FLAG_ON = { AIVO_FEATURE_HOLIDAY_PLANS: "true" } as Record<string, string | undefined>;
// The routes read the flag from process.env (tests set it explicitly).
process.env.AIVO_FEATURE_HOLIDAY_PLANS = "true";

// ───────────────────────────── pure vectors ─────────────────────────────
test("firstSchoolDayAfter: the four §A.3 vectors (brain-svc twin)", () => {
  // Winter break Dec 21 – Jan 1, term from Jan 4 → Mon Jan 4.
  assert.equal(
    firstSchoolDayAfter(
      "2027-01-01",
      [{ startDate: "2026-12-21", endDate: "2027-01-01" }],
      [
        { startDate: "2026-08-17", endDate: "2026-12-18" },
        { startDate: "2027-01-04", endDate: "2027-05-28" },
      ],
    ),
    "2027-01-04",
  );
  // Break ending Fri Nov 27, Mon Nov 30 inside a term → Nov 30.
  assert.equal(
    firstSchoolDayAfter(
      "2026-11-27",
      [{ startDate: "2026-11-23", endDate: "2026-11-27" }],
      [{ startDate: "2026-08-17", endDate: "2026-12-18" }],
    ),
    "2026-11-30",
  );
  // Summer Jun 1 – Aug 15 (Sun), no later term → Mon Aug 16.
  assert.equal(
    firstSchoolDayAfter(
      "2027-08-15",
      [{ startDate: "2027-06-01", endDate: "2027-08-15" }],
      [{ startDate: "2027-01-04", endDate: "2027-05-28" }],
    ),
    "2027-08-16",
  );
  // Break A ends Fri Mar 19, break B Mar 22–26 → Mon Mar 29.
  assert.equal(
    firstSchoolDayAfter(
      "2027-03-19",
      [
        { startDate: "2027-03-15", endDate: "2027-03-19" },
        { startDate: "2027-03-22", endDate: "2027-03-26" },
      ],
      [],
    ),
    "2027-03-29",
  );
});

/** Candidate rows, newest first (createdAt descends with list order, as the SQL reads them). */
function newestFirst(rows: Array<{ id: string; scopeType: string; scopeId: string; termCount: number }>) {
  return rows.map((r, i) => ({
    ...r,
    timezone: "America/Chicago",
    createdAt: new Date(Date.UTC(2026, 9, 26) - i * 86_400_000),
  }));
}

test("selectTermCalendar: the brain-svc twin vectors, and an LMS yield never revives the old LMS row", () => {
  // brain-svc tests/test_bx08_effective_calendar.py (select_term_calendar).
  const district = { id: "cal-d", scopeType: "DISTRICT", scopeId: "4823640", termCount: 2 };
  const family = { id: "cal-l", scopeType: "LEARNER", scopeId: "L1", termCount: 0 };
  const famFirst = newestFirst([family, district]);
  assert.equal(selectEffectiveCalendar(famFirst)?.id, "cal-l");
  assert.equal(selectTermCalendar(famFirst)?.id, "cal-d");
  const own = { id: "cal-own", scopeType: "LEARNER", scopeId: "L1", termCount: 3 };
  assert.equal(selectTermCalendar(newestFirst([own, district]))?.id, "cal-own");
  const termless = newestFirst([
    { id: "a", scopeType: "LEARNER", scopeId: "L1", termCount: 0 },
    { id: "b", scopeType: "DISTRICT", scopeId: "district-1", termCount: 0 },
  ]);
  assert.equal(selectTermCalendar(termless)?.id, "a");
  assert.equal(selectTermCalendar([]), null);
  const perScope = newestFirst([
    { id: "room-a", scopeType: "CLASSROOM", scopeId: "A", termCount: 0 },
    district,
    { id: "room-b", scopeType: "CLASSROOM", scopeId: "B", termCount: 0 },
    { id: "cal-d-old", scopeType: "DISTRICT", scopeId: "4823640", termCount: 2 },
  ]);
  assert.deepEqual(newestPerScope(perScope).map((r) => r.id).sort(), ["cal-d", "room-a", "room-b"]);

  // IX03: a hand-entered school calendar made the classroom's LMS calendar
  // yield (a newer zero-term row). The newest row per scope counts first, so
  // the superseded LMS row (which still has terms) never governs again.
  const afterYield = newestFirst([
    { id: "cal-yield", scopeType: "CLASSROOM", scopeId: "room-1", termCount: 0 },
    { id: "cal-school", scopeType: "SCHOOL", scopeId: "school-1", termCount: 2 },
    { id: "cal-lms-old", scopeType: "CLASSROOM", scopeId: "room-1", termCount: 2 },
  ]);
  assert.equal(selectTermCalendar(afterYield)?.id, "cal-school");
  // A second classroom whose own calendar still has terms keeps CLASSROOM precedence.
  const twoRooms = newestFirst([
    { id: "cal-yield", scopeType: "CLASSROOM", scopeId: "room-1", termCount: 0 },
    { id: "cal-room-2", scopeType: "CLASSROOM", scopeId: "room-2", termCount: 3 },
    { id: "cal-school", scopeType: "SCHOOL", scopeId: "school-1", termCount: 2 },
    { id: "cal-lms-old", scopeType: "CLASSROOM", scopeId: "room-1", termCount: 2 },
  ]);
  assert.equal(selectTermCalendar(twoRooms)?.id, "cal-room-2");
});

test("todayInTimezone: the learner's date, not UTC's", () => {
  // 05:00Z on Dec 21 is still Dec 20 in Los Angeles; 09:00Z is Dec 21.
  assert.equal(todayInTimezone("America/Los_Angeles", new Date("2026-12-21T05:00:00Z")), "2026-12-20");
  assert.equal(todayInTimezone("America/Los_Angeles", new Date("2026-12-21T09:00:00Z")), "2026-12-21");
  assert.equal(todayInTimezone("Not/AZone", new Date("2026-12-21T09:00:00Z")), "2026-12-21");
});

test("proposal window, weekday floor and end rule", () => {
  const winter = { startDate: "2026-12-21", endDate: "2027-01-01" };
  assert.equal(weekdayCount(winter.startDate, winter.endDate), 10);
  assert.equal(inProposalWindow(winter, "2026-12-13"), false, "8 days before: too early");
  assert.equal(inProposalWindow(winter, "2026-12-14"), true, "7 days before: propose");
  assert.equal(inProposalWindow(winter, "2026-12-31"), true);
  assert.equal(inProposalWindow(winter, "2027-01-01"), false, "last day: too late");
  // A long weekend (Fri + Mon) is not proposed.
  assert.equal(inProposalWindow({ startDate: "2027-02-12", endDate: "2027-02-15" }, "2027-02-10"), false);
  assert.equal(breakIsOver("2027-01-03", "2027-01-01", "2027-01-04"), false);
  assert.equal(breakIsOver("2027-01-04", "2027-01-01", "2027-01-04"), true);
  assert.equal(breakIsOver("2027-01-02", "2027-01-01", null), true, "unknown first school day → day after end");
  assert.equal(
    breakCovering(
      [
        { kind: "break", startDate: "2027-06-01", endDate: "2027-06-04" },
        { kind: "summer", startDate: "2027-06-01", endDate: "2027-08-15" },
      ],
      "2027-06-02",
    )?.kind,
    "summer",
  );
});

test("holidayLearning: closed values, learner → tenant → platform ask_me (D-28)", () => {
  assert.deepEqual(effectiveHolidayLearning({}, {}), { holidayLearning: "ask_me", source: "platform_default" });
  assert.deepEqual(effectiveHolidayLearning({}, { holidayLearningDefault: "automatic" }), {
    holidayLearning: "automatic",
    source: "tenant_default",
  });
  assert.deepEqual(effectiveHolidayLearning({ holidayLearning: "off" }, { holidayLearningDefault: "automatic" }), {
    holidayLearning: "off",
    source: "learner",
  });
  assert.deepEqual(effectiveHolidayLearning({ holidayLearning: "sometimes" }, { holidayLearningDefault: "nope" }), {
    holidayLearning: "ask_me",
    source: "platform_default",
  });
  const ok = validateAlignmentPreferencesPatch({ holidayLearning: "automatic", teacherAlignment: null });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.deepEqual(ok.set, { holidayLearning: "automatic" });
    assert.deepEqual(ok.clear, ["teacherAlignment"]);
  }
  const bad = validateAlignmentPreferencesPatch({ holidayLearning: "yes" });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.field, "holidayLearning");
  const unknown = validateAlignmentPreferencesPatch({ summerMode: "on" });
  assert.equal(unknown.ok, false);
});

test("parent copy names the break and the choices, never 'the AI'", () => {
  for (const kind of ["proposed", "activated", "ended"] as const) {
    for (const mode of ["automatic", "ask_me"] as const) {
      const c = holidayNotificationCopy({
        kind,
        planId: "p",
        learnerId: "l",
        parentId: "x",
        tenantId: null,
        learnerFirstName: "Maya",
        breakName: "Winter break",
        startDate: "2026-12-21",
        endDate: "2027-01-01",
        holidayLearning: mode,
      });
      assert.match(c.title, /Winter break/);
      assert.doesNotMatch(`${c.title} ${c.body}`, /\bthe AI\b|\bAI\b|below grade|grade level/i);
    }
  }
  const auto = holidayNotificationCopy({
    kind: "proposed", planId: "p", learnerId: "l", parentId: "x", tenantId: null,
    breakName: "Winter break", startDate: "2026-12-21", endDate: "2027-01-01", holidayLearning: "automatic",
  });
  assert.match(auto.body, /unless you decline/);
  const ask = holidayNotificationCopy({
    kind: "proposed", planId: "p", learnerId: "l", parentId: "x", tenantId: null,
    breakName: "Winter break", startDate: "2026-12-21", endDate: "2027-01-01", holidayLearning: "ask_me",
  });
  assert.match(ask.body, /only start if you approve/);

  // "School is back" only when the server knows the break was a school
  // break with school terms after it; a family period / term-less calendar
  // (or an unknown origin) gets neutral copy.
  const base = {
    kind: "ended" as const, planId: "p", learnerId: "l", parentId: "x", tenantId: null,
    learnerFirstName: "Maya", startDate: "2027-02-08", endDate: "2027-02-12",
  };
  const school = holidayNotificationCopy({ ...base, breakName: "Winter break", schoolBreak: true });
  assert.match(school.body, /^School is back/);
  for (const c of [
    holidayNotificationCopy({ ...base, breakName: "Grandma visit", schoolBreak: false }),
    holidayNotificationCopy({ ...base, breakName: "Grandma visit" }),
    holidayNotificationCopy({ ...base, breakName: null, schoolBreak: false }),
  ]) {
    assert.doesNotMatch(`${c.title} ${c.body}`, /school/i);
    assert.match(c.body, /plan \(February 8 – February 12\) has ended\.$/);
  }
});

// ───────────────────────────── real Postgres ─────────────────────────────
let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;
const realFetch = globalThis.fetch;
const myLearners: string[] = [];
const recommendCalls: Array<{ learnerId: string; body: any }> = [];
let recommendDown = false;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerHolidayPlanRoutes } = await import("../src/routes/holiday-plans.js");
  const { registerParentDashboardRoutes } = await import("../src/routes/parent-dashboard.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerHolidayPlanRoutes(app);
  await registerParentDashboardRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
    globalThis.fetch = realFetch;
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/** The §C recommend response for a break window: one 15-minute activity per weekday. */
function recommendBody(breakId: string, start: string, end: string) {
  const days: any[] = [];
  for (let d = start; d <= end; d = plusDaysIso(d, 1)) {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6) {
      days.push({ date: d, kind: "rest", activities: [] });
      continue;
    }
    days.push({
      date: d,
      kind: "activity",
      activities: [
        {
          id: `upcoming_unit|${d}|0`,
          subject: "math",
          activityType: "preview",
          minutes: 15,
          objectiveId: null,
          objectiveText: "Compare fractions with unlike denominators.",
          unitId: null,
          versionId: null,
          standardCodes: ["4.NF.A.2"],
          sourceItemId: null,
          whySelected: "A head start on what's next.",
          adaptationExpected: "AIVO adjusts how each activity is presented as your child works.",
          optional: false,
          status: "planned",
          priority: 200,
          sourceRef: { kind: "upcoming_unit", label: "Fractions" },
        },
      ],
    });
  }
  return {
    learnerId: "",
    breakRef: { breakId, startDate: start, endDate: end },
    days,
    totals: { plannedMinutes: 0, activeDays: 0, restDays: 0 },
    workloadWarning: null,
    breakTargets: [
      {
        subject: "math",
        mode: "holiday_prep",
        previewBand: "4",
        deliveryLevel: "3",
        enrolledGrade: "5",
        capped: false,
        basis: "delivery_level",
        nextTermSource: "skill_graph",
      },
    ],
    provenance: { recommendationInputs: ["break_targets", "workload_policy"], generatedAt: "2026-12-14T00:00:00Z" },
    generationPolicyVersion: "holiday-planner/1",
  };
}

const breakWindows = new Map<string, { breakId: string; start: string; end: string }>();

function installRecommendStub() {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : (input?.url ?? input));
    const m = url.match(/\/api\/brain\/pacing\/([^/]+)\/holiday-plan\/recommend/);
    if (m) {
      const learnerId = decodeURIComponent(m[1]);
      const body = JSON.parse(String(init?.body ?? "{}"));
      recommendCalls.push({ learnerId, body });
      const w = breakWindows.get(`${learnerId}|${body.break_id}`);
      if (recommendDown || !w) {
        return new Response(JSON.stringify({ error: "down" }), { status: 503 });
      }
      return new Response(JSON.stringify(recommendBody(w.breakId, w.start, w.end)), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return realFetch(input, init);
  }) as typeof fetch;
}

const TERMS = [
  { termNumber: 1, title: "Fall", startDate: "2026-08-17", endDate: "2026-12-18" },
  { termNumber: 2, title: "Spring", startDate: "2027-01-04", endDate: "2027-05-28" },
];
const WINTER = { kind: "break", name: "Winter break", startDate: "2026-12-21", endDate: "2027-01-01" };
const SUMMER = { kind: "summer", name: "Summer", startDate: "2027-06-01", endDate: "2027-08-14" };

/** District-calendar world: LA timezone, two terms, winter + summer breaks, grade-5 in-school child. */
async function setupWorld(
  db: any,
  opts: {
    holidayLearning?: "automatic" | "ask_me" | "off";
    tenantDefault?: string;
    schoolingMode?: string;
    withCalendar?: boolean;
  } = {},
) {
  const { tenants, users, learners, learnerSettings, schoolCalendars, schoolCalendarTerms, schoolCalendarBreaks } =
    await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: uniq("bx08"),
      type: "B2B_DISTRICT",
      settings: opts.tenantDefault ? { holidayLearningDefault: opts.tenantDefault } : {},
    } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Break Parent", role: "PARENT", email: `${uniq("bp")}@test.local`, emailVerified: true } as any)
    .returning();
  const [kidUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Maya", role: "LEARNER", email: `${uniq("bk")}@test.local` } as any)
    .returning();
  const districtId = uniq("d");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: kidUser.id,
      parentId: parent.id,
      name: "Maya Lopez",
      gradeLevel: "5",
      schoolingMode: opts.schoolingMode ?? "in_school",
      districtId: opts.withCalendar === false ? null : districtId,
    } as any)
    .returning();
  myLearners.push(learner.id);
  if (opts.holidayLearning) {
    await db.insert(learnerSettings).values({
      learnerId: learner.id,
      alignmentPreferences: { holidayLearning: opts.holidayLearning },
    } as any);
  }
  let calendar: any = null;
  let winter: any = null;
  let summer: any = null;
  if (opts.withCalendar !== false) {
    [calendar] = await db
      .insert(schoolCalendars)
      .values({
        tenantId: tenant.id,
        scopeType: "DISTRICT",
        scopeId: districtId,
        name: "District 2026-27",
        academicYear: "2026-27",
        timezone: "America/Los_Angeles",
      } as any)
      .returning();
    for (const t of TERMS) {
      await db.insert(schoolCalendarTerms).values({ calendarId: calendar.id, ...t } as any);
    }
    [winter] = await db.insert(schoolCalendarBreaks).values({ calendarId: calendar.id, ...WINTER } as any).returning();
    [summer] = await db.insert(schoolCalendarBreaks).values({ calendarId: calendar.id, ...SUMMER } as any).returning();
    breakWindows.set(`${learner.id}|${winter.id}`, { breakId: winter.id, start: WINTER.startDate, end: WINTER.endDate });
    breakWindows.set(`${learner.id}|${summer.id}`, { breakId: summer.id, start: SUMMER.startDate, end: SUMMER.endDate });
  }
  const headers = {
    authorization: `Bearer ${await tokenFor({ sub: parent.id, tenantId: tenant.id, role: "PARENT", email: parent.email })}`,
    "content-type": "application/json",
  };
  return { tenant, parent, learner, calendar, winter, summer, headers, districtId };
}

async function runAt(db: any, iso: string, learnerIds: string[]) {
  const { runHolidayLifecycleOnce } = await import("../src/lib/holiday-proposer.js");
  return runHolidayLifecycleOnce(db, {
    now: new Date(iso),
    env: FLAG_ON,
    onlyLearnerIds: learnerIds,
  });
}

async function plansFor(db: any, learnerId: string) {
  const { holidayLearningPlans } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(holidayLearningPlans).where(eq(holidayLearningPlans.learnerId, learnerId));
}

async function notificationsFor(db: any, learnerId: string) {
  const { parentNotifications } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(parentNotifications).where(eq(parentNotifications.learnerId, learnerId));
}

test("proposed plan is created exactly once, 7 days before the break, in the learner's timezone", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  installRecommendStub();
  const w = await setupWorld(db, { holidayLearning: "ask_me" });

  // Dec 13 in LA (8 days before): nothing.
  await runAt(db, "2026-12-13T20:00:00Z", [w.learner.id]);
  assert.equal((await plansFor(db, w.learner.id)).length, 0);
  // Dec 14 03:00Z is still Dec 13 in LA: nothing yet.
  await runAt(db, "2026-12-14T03:00:00Z", [w.learner.id]);
  assert.equal((await plansFor(db, w.learner.id)).length, 0);

  // Dec 14 in LA: one PROPOSED plan (DRAFT + proposedBy system).
  const r1 = await runAt(db, "2026-12-14T20:00:00Z", [w.learner.id]);
  assert.equal(r1.enabled, true);
  assert.equal(r1.proposed, 1);
  const plans = await plansFor(db, w.learner.id);
  assert.equal(plans.length, 1);
  const plan = plans[0];
  assert.equal(plan.status, "DRAFT");
  assert.equal(plan.breakId, w.winter.id);
  assert.equal(plan.timezone, "America/Los_Angeles");
  assert.equal((plan.sourceSnapshot as any).proposedBy, "system");
  assert.equal((plan.sourceSnapshot as any).proposal.holidayLearning, "ask_me");
  assert.equal((plan.sourceSnapshot as any).proposal.policyVersion, "holiday-proposer/1");
  assert.equal((plan.sourceSnapshot as any).proposal.breakTargets[0].previewBand, "4");
  assert.equal((plan.sourceSnapshot as any).proposal.breakTargets[0].deliveryLevel, "3");
  assert.equal(plan.generationPolicyVersion, "holiday-planner/1");
  // brain-svc was asked for the resolver's break targets.
  const call = recommendCalls.filter((c) => c.learnerId === w.learner.id).at(-1)!;
  assert.equal(call.body.include_break_targets, true);
  assert.equal(call.body.break_id, w.winter.id);

  const { holidayLearningPlanItems, holidayLearningProgressEvents, emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const items = await db.select().from(holidayLearningPlanItems).where(eq(holidayLearningPlanItems.planId, plan.id));
  assert.equal(items.length, 10, "one activity per weekday of the 2-week break");
  const events = await db
    .select()
    .from(holidayLearningProgressEvents)
    .where(eq(holidayLearningProgressEvents.idempotencyKey, `holiday-plan-proposed|${w.learner.id}|${w.winter.id}`));
  assert.equal(events.length, 1);
  assert.equal(events[0].eventType, "plan_drafted");

  const notes = await notificationsFor(db, w.learner.id);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].type, "holiday_plan_proposed");
  assert.equal(notes[0].actionUrl, `/parent/learners/${w.learner.id}/holiday`);
  const mails = await db.select().from(emailOutbox).where(eq(emailOutbox.dedupeKey, `holiday-plan|proposed|${plan.id}`));
  assert.equal(mails.length, 1);
  assert.equal(mails[0].templateAlias, "holiday_plan_update");

  // Replays (next tick, next day) never propose again or re-notify.
  const r2 = await runAt(db, "2026-12-14T21:00:00Z", [w.learner.id]);
  assert.equal(r2.proposed, 0);
  await runAt(db, "2026-12-15T20:00:00Z", [w.learner.id]);
  assert.equal((await plansFor(db, w.learner.id)).length, 1);
  assert.equal((await notificationsFor(db, w.learner.id)).length, 1);

  // The family's read surfaces say it was proposed.
  const { app } = await bootstrap();
  const list = await app.inject({ method: "GET", url: `/api/family/learners/${w.learner.id}/holiday-plans`, headers: w.headers });
  assert.equal(list.statusCode, 200);
  assert.equal(list.json().plans[0].proposed, true);
  const detail = await app.inject({ method: "GET", url: `/api/family/learners/${w.learner.id}/holiday-plans/${plan.id}`, headers: w.headers });
  assert.equal(detail.json().proposed, true);
  assert.equal(detail.json().proposal.holidayLearning, "ask_me");
});

test("recommendation outage persists nothing; the next tick proposes", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  installRecommendStub();
  const w = await setupWorld(db, { holidayLearning: "ask_me" });
  recommendDown = true;
  try {
    const r = await runAt(db, "2026-12-14T20:00:00Z", [w.learner.id]);
    assert.ok(r.failures >= 1);
    assert.equal((await plansFor(db, w.learner.id)).length, 0);
    assert.equal((await notificationsFor(db, w.learner.id)).length, 0);
  } finally {
    recommendDown = false;
  }
  await runAt(db, "2026-12-14T21:00:00Z", [w.learner.id]);
  assert.equal((await plansFor(db, w.learner.id)).length, 1);
});

test("automatic: activates on day 1 in Los Angeles time and ends break_over on the first school day", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  installRecommendStub();
  const w = await setupWorld(db, { holidayLearning: "automatic" });
  await runAt(db, "2026-12-14T20:00:00Z", [w.learner.id]);
  let [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "DRAFT");

  // 05:00Z Dec 21 = Dec 20 in LA → nothing activates yet.
  await runAt(db, "2026-12-21T05:00:00Z", [w.learner.id]);
  [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "DRAFT");

  // 09:00Z Dec 21 = Dec 21 01:00 in LA → ACTIVE (DRAFT → APPROVED → ACTIVE).
  const r = await runAt(db, "2026-12-21T09:00:00Z", [w.learner.id]);
  assert.equal(r.activated, 1);
  [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "ACTIVE");
  // A system approval is not the parent's: no parent_approved_* stamp.
  assert.equal(plan.parentApprovedBy, null);
  assert.equal(plan.parentApprovedAt, null);
  assert.ok(plan.activatedAt);
  const { holidayLearningProgressEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const evs = await db.select().from(holidayLearningProgressEvents).where(eq(holidayLearningProgressEvents.planId, plan.id));
  const approved = evs.find((e: any) => e.eventType === "plan_approved");
  assert.equal((approved.payload as any).approvalBasis, "holiday_learning_automatic");
  assert.equal((approved.payload as any).actor, "system");
  assert.ok(evs.some((e: any) => e.eventType === "plan_activated"));
  assert.ok((await notificationsFor(db, w.learner.id)).some((n: any) => n.type === "holiday_plan_activated"));

  // A replay mid-break changes nothing.
  const again = await runAt(db, "2026-12-28T18:00:00Z", [w.learner.id]);
  assert.equal(again.activated, 0);

  // Jan 4 07:00Z = Jan 3 23:00 in LA (Sunday) → still ACTIVE.
  await runAt(db, "2027-01-04T07:00:00Z", [w.learner.id]);
  [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "ACTIVE");

  // Jan 4 09:00Z = Jan 4 01:00 in LA, the first school day → ENDED break_over.
  const end = await runAt(db, "2027-01-04T09:00:00Z", [w.learner.id]);
  assert.equal(end.ended, 1);
  [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "ENDED");
  assert.ok(plan.completedAt);
  const endEvs = await db.select().from(holidayLearningProgressEvents).where(eq(holidayLearningProgressEvents.planId, plan.id));
  const endedEv = endEvs.find((e: any) => e.eventType === "plan_ended" && (e.payload as any).reason === "break_over");
  assert.ok(endedEv, "plan_ended carries reason break_over");
  assert.equal((endedEv.payload as any).firstSchoolDay, "2027-01-04");
  const notes = await notificationsFor(db, w.learner.id);
  assert.deepEqual(
    notes.map((n: any) => n.type).sort(),
    ["holiday_plan_activated", "holiday_plan_ended", "holiday_plan_proposed"],
  );
  // A district break with school terms after it: the server decided school is back.
  assert.match(notes.find((n: any) => n.type === "holiday_plan_ended").body, /^School is back/);
  // The ended plan never comes back.
  await runAt(db, "2027-01-04T10:00:00Z", [w.learner.id]);
  assert.equal((await plansFor(db, w.learner.id)).length, 1);
});

test("declined proposal never activates and is never re-proposed", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  installRecommendStub();
  const w = await setupWorld(db, { holidayLearning: "automatic" });
  await runAt(db, "2026-12-14T20:00:00Z", [w.learner.id]);
  const [plan] = await plansFor(db, w.learner.id);
  const res = await app.inject({
    method: "POST",
    url: `/api/family/learners/${w.learner.id}/holiday-plans/${plan.id}/decline`,
    headers: w.headers,
    payload: {},
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "ENDED");
  assert.equal(res.json().reason, "declined");

  await runAt(db, "2026-12-16T20:00:00Z", [w.learner.id]);
  await runAt(db, "2026-12-21T20:00:00Z", [w.learner.id]);
  const plans = await plansFor(db, w.learner.id);
  assert.equal(plans.length, 1, "no re-proposal after a decline");
  assert.equal(plans[0].status, "ENDED");
  const { holidayLearningProgressEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const evs = await db.select().from(holidayLearningProgressEvents).where(eq(holidayLearningProgressEvents.planId, plan.id));
  assert.ok(evs.some((e: any) => e.eventType === "plan_ended" && (e.payload as any).reason === "declined"));
  assert.ok(!evs.some((e: any) => e.eventType === "plan_activated"));
});

test("ask_me keeps the approve step: DRAFT waits, the parent's approval activates on day 1", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  installRecommendStub();
  // No learner setting: the tenant/platform default (ask_me, D-28) applies.
  const w = await setupWorld(db);
  await runAt(db, "2026-12-14T20:00:00Z", [w.learner.id]);
  let [plan] = await plansFor(db, w.learner.id);
  assert.equal((plan.sourceSnapshot as any).proposal.holidayLearningSource, "platform_default");
  await runAt(db, "2026-12-21T20:00:00Z", [w.learner.id]);
  [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "DRAFT", "ask_me never activates without the parent");

  const approve = await app.inject({
    method: "POST",
    url: `/api/family/learners/${w.learner.id}/holiday-plans/${plan.id}/approve`,
    headers: w.headers,
    payload: { reminderPreference: "none" },
  });
  assert.equal(approve.statusCode, 200, approve.body);
  await runAt(db, "2026-12-22T20:00:00Z", [w.learner.id]);
  [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "ACTIVE");
  const { holidayLearningProgressEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const evs = await db.select().from(holidayLearningProgressEvents).where(eq(holidayLearningProgressEvents.planId, plan.id));
  const act = evs.find((e: any) => e.eventType === "plan_activated");
  assert.equal((act.payload as any).approvalBasis, "parent_approved");
});

test("a tenant default of automatic activates without a learner setting", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  installRecommendStub();
  const w = await setupWorld(db, { tenantDefault: "automatic" });
  await runAt(db, "2026-12-14T20:00:00Z", [w.learner.id]);
  await runAt(db, "2026-12-21T20:00:00Z", [w.learner.id]);
  const [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "ACTIVE");
  assert.equal((plan.sourceSnapshot as any).proposal.holidayLearningSource, "tenant_default");
});

test("an unapproved proposal is discarded break_over on the first school day", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  installRecommendStub();
  const w = await setupWorld(db, { holidayLearning: "ask_me" });
  await runAt(db, "2026-12-14T20:00:00Z", [w.learner.id]);
  await runAt(db, "2027-01-04T20:00:00Z", [w.learner.id]);
  const [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "ENDED");
  const { holidayLearningProgressEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [ev] = await db
    .select()
    .from(holidayLearningProgressEvents)
    .where(eq(holidayLearningProgressEvents.idempotencyKey, `holiday-plan-ended|break_over|${plan.id}`));
  assert.ok(ev);
  assert.deepEqual(ev.payload, { reason: "break_over", actorId: "system", from: "DRAFT" });
  // Never "ended" to the parent: it never ran.
  assert.ok(!(await notificationsFor(db, w.learner.id)).some((n: any) => n.type === "holiday_plan_ended"));
});

test("off proposes nothing; a homeschooler with no calendar is unchanged; the flag gates everything", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  installRecommendStub();
  const off = await setupWorld(db, { holidayLearning: "off" });
  const home = await setupWorld(db, { schoolingMode: "homeschool", withCalendar: false, holidayLearning: "automatic" });
  const before = recommendCalls.length;
  await runAt(db, "2026-12-14T20:00:00Z", [off.learner.id, home.learner.id]);
  await runAt(db, "2026-12-21T20:00:00Z", [off.learner.id, home.learner.id]);
  assert.equal((await plansFor(db, off.learner.id)).length, 0);
  assert.equal((await plansFor(db, home.learner.id)).length, 0);
  assert.equal(recommendCalls.length, before, "brain-svc is never asked for an off / calendar-less learner");

  const on = await setupWorld(db, { holidayLearning: "automatic" });
  const { runHolidayLifecycleOnce } = await import("../src/lib/holiday-proposer.js");
  const r = await runHolidayLifecycleOnce(db, {
    now: new Date("2026-12-14T20:00:00Z"),
    env: { AIVO_FEATURE_HOLIDAY_PLANS: "false" },
    onlyLearnerIds: [on.learner.id],
  });
  assert.equal(r.enabled, false);
  assert.equal((await plansFor(db, on.learner.id)).length, 0);
});

test("a family learning period adds break days and never replaces the district's terms", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await setupWorld(db, { holidayLearning: "ask_me" });
  const res = await app.inject({
    method: "POST",
    url: `/api/family/learners/${w.learner.id}/learning-periods`,
    headers: w.headers,
    payload: { periodType: "family_break", name: "Grandma visit", startDate: "2027-02-08", endDate: "2027-02-12" },
  });
  assert.equal(res.statusCode, 201, res.body);
  const body = res.json();
  // The new term-less LEARNER calendar inherits the district's timezone.
  assert.equal(body.timezone, "America/Los_Angeles");

  const { schoolCalendarTerms, adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const famTerms = await db.select().from(schoolCalendarTerms).where(eq(schoolCalendarTerms.calendarId, body.calendarId));
  assert.equal(famTerms.length, 0, "the family calendar never receives terms");
  const distTerms = await db.select().from(schoolCalendarTerms).where(eq(schoolCalendarTerms.calendarId, w.calendar.id));
  assert.equal(distTerms.length, 2, "district terms untouched");

  // brain-shaped effective calendar: district terms + tz, union of breaks.
  const { resolveEffectiveCalendar, firstSchoolDayAfter } = await import("../src/lib/holiday-calendar.js");
  const eff = (await resolveEffectiveCalendar(db, w.learner.id))!;
  assert.equal(eff.calendarId, w.calendar.id, "terms come from the district calendar");
  assert.equal(eff.scope.type, "DISTRICT");
  assert.equal(eff.timezone, "America/Los_Angeles");
  assert.deepEqual(
    eff.terms.map((t) => [t.startDate, t.endDate]),
    [
      ["2026-08-17", "2026-12-18"],
      ["2027-01-04", "2027-05-28"],
    ],
  );
  assert.deepEqual(
    eff.breaks.map((b) => [b.name, b.startDate, b.scopeType]),
    [
      ["Winter break", "2026-12-21", "DISTRICT"],
      ["Grandma visit", "2027-02-08", "LEARNER"],
      ["Summer", "2027-06-01", "DISTRICT"],
    ],
  );
  assert.equal(firstSchoolDayAfter("2027-02-12", eff.breaks, eff.terms), "2027-02-15");

  // brain-svc re-lays pacing for the new break days (outbox, same tx).
  const [row] = await db
    .select()
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.idempotencyKey, `pacing-refresh|learning_period|${body.breakId}`));
  assert.ok(row, "learning period enqueues pacing.refresh.requested");
  assert.equal(row.audience, "brain-svc");
  assert.equal(row.targetPath, "/api/brain/pacing/internal/pacing-refresh");
  assert.deepEqual(row.payload, { tenantId: w.tenant.id, reason: "learning_period_created", learnerIds: [w.learner.id] });

  // The system never proposes over the family's own period (it plans that one itself).
  installRecommendStub();
  await runAt(db, "2027-02-03T20:00:00Z", [w.learner.id]);
  assert.equal((await plansFor(db, w.learner.id)).filter((p: any) => p.breakId === body.breakId).length, 0);
});

/**
 * IX03 yield world on top of setupWorld: the learner's classroom had an LMS
 * calendar (terms + a Nov 2-6 break), the school's admin then published a
 * hand-entered calendar with terms (+ Thanksgiving), so brain-svc wrote the
 * classroom's zero-term yield row.
 */
async function setupLmsYield(db: any, w: Awaited<ReturnType<typeof setupWorld>>) {
  const { schools, classrooms, classroomEnrollments, learners, schoolCalendars, schoolCalendarTerms, schoolCalendarBreaks } =
    await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [school] = await db.insert(schools).values({ tenantId: w.tenant.id, name: uniq("ix03-school") } as any).returning();
  const [room] = await db
    .insert(classrooms)
    .values({ tenantId: w.tenant.id, schoolId: school.id, name: "Room 5" } as any)
    .returning();
  await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: w.learner.id } as any);
  await db.update(learners).set({ schoolId: school.id } as any).where(eq(learners.id, w.learner.id));

  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000);
  // 1. Classroom Sync imported the LMS course calendar (terms + a break).
  const [lms] = await db
    .insert(schoolCalendars)
    .values({
      tenantId: w.tenant.id, scopeType: "CLASSROOM", scopeId: room.id, name: "Canvas course",
      academicYear: "2026-27", timezone: "America/Denver", source: "lms",
      sourceRef: { provider: "canvas_lms", externalCourseId: "101" }, createdAt: at(30),
    } as any)
    .returning();
  for (const t of TERMS) await db.insert(schoolCalendarTerms).values({ calendarId: lms.id, ...t } as any);
  const [lmsBreak] = await db
    .insert(schoolCalendarBreaks)
    .values({ calendarId: lms.id, kind: "break", name: "LMS fall break", startDate: "2026-11-02", endDate: "2026-11-06" } as any)
    .returning();
  // 2. The school's admin published a hand-entered calendar with terms ...
  const [schoolCal] = await db
    .insert(schoolCalendars)
    .values({
      tenantId: w.tenant.id, scopeType: "SCHOOL", scopeId: school.id, name: "School 2026-27",
      academicYear: "2026-27", timezone: "America/New_York", createdAt: at(20),
    } as any)
    .returning();
  await db.insert(schoolCalendarTerms).values([
    { calendarId: schoolCal.id, termNumber: 1, title: "S1", startDate: "2026-08-24", endDate: "2027-01-15" },
    { calendarId: schoolCal.id, termNumber: 2, title: "S2", startDate: "2027-01-19", endDate: "2027-06-04" },
  ] as any);
  const [thanksgiving] = await db
    .insert(schoolCalendarBreaks)
    .values({ calendarId: schoolCal.id, kind: "holiday", name: "Thanksgiving", startDate: "2026-11-25", endDate: "2026-11-27" } as any)
    .returning();
  // 3. ... so brain-svc wrote the classroom's zero-term yield row.
  await db.insert(schoolCalendars).values({
    tenantId: w.tenant.id, scopeType: "CLASSROOM", scopeId: room.id, name: "Canvas course",
    academicYear: "2026-27", timezone: "America/New_York", source: "lms",
    sourceRef: { provider: "canvas_lms", externalCourseId: "101", yieldedTo: { scopeType: "SCHOOL", calendarId: schoolCal.id } },
    createdAt: at(10),
  } as any);
  return { school, room, lms, lmsBreak, schoolCal, thanksgiving };
}

test("after an LMS yield the school calendar's terms govern, never the superseded LMS row", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const w = await setupWorld(db);
  const { schoolCal } = await setupLmsYield(db, w);

  const { resolveEffectiveCalendar, learnerTimezone } = await import("../src/lib/holiday-calendar.js");
  const eff = (await resolveEffectiveCalendar(db, w.learner.id))!;
  assert.equal(eff.calendarId, schoolCal.id, "the school's terms govern after the yield");
  assert.equal(eff.scope.type, "SCHOOL");
  assert.equal(eff.timezone, "America/New_York");
  assert.deepEqual(eff.terms.map((t) => t.startDate), ["2026-08-24", "2027-01-19"]);
  // Breaks: newest row per scope only — the superseded LMS row adds none.
  assert.deepEqual(
    eff.breaks.map((b) => [b.name, b.scopeType]),
    [
      ["Thanksgiving", "SCHOOL"],
      ["Winter break", "DISTRICT"],
      ["Summer", "DISTRICT"],
    ],
  );
  assert.equal(await learnerTimezone(db, w.learner.id), "America/New_York");
});

test("after an LMS yield the parent is never offered the superseded LMS row's break", { skip: SKIP }, async (t) => {
  const { app, db } = await bootstrap();
  const w = await setupWorld(db, { holidayLearning: "ask_me" });
  const { lmsBreak, schoolCal, thanksgiving } = await setupLmsYield(db, w);
  breakWindows.set(`${w.learner.id}|${thanksgiving.id}`, { breakId: thanksgiving.id, start: "2026-11-25", end: "2026-11-27" });
  installRecommendStub();

  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-26T16:00:00Z") });
  try {
    const headersNow = async () => ({
      authorization: `Bearer ${await tokenFor({ sub: w.parent.id, tenantId: w.tenant.id, role: "PARENT", email: w.parent.email })}`,
      "content-type": "application/json",
    });
    const base = `/api/family/learners/${w.learner.id}/holiday-plans`;
    // Nov 2-6 are school days on the governing school calendar: the next
    // break is Thanksgiving, never the old LMS row's "fall break".
    const elig = await app.inject({ method: "GET", url: `${base}/eligibility`, headers: await headersNow() });
    assert.equal(elig.statusCode, 200, elig.body);
    const upcoming = elig.json().upcomingBreak;
    assert.equal(upcoming.breakId, thanksgiving.id, elig.body);
    assert.equal(upcoming.calendarId, schoolCal.id);
    assert.equal(upcoming.scope, "SCHOOL");
    assert.equal(upcoming.timezone, "America/New_York");

    // A client still holding the superseded break id can neither preview
    // nor create a plan over it.
    const stalePreview = await app.inject({
      method: "POST", url: `${base}/preview`, headers: await headersNow(),
      payload: { breakId: lmsBreak.id, preferences: {} },
    });
    assert.equal(stalePreview.statusCode, 404, stalePreview.body);
    const staleCreate = await app.inject({
      method: "POST", url: base, headers: await headersNow(),
      payload: { breakId: lmsBreak.id, preferences: {}, days: [] },
    });
    assert.equal(staleCreate.statusCode, 404, staleCreate.body);
    assert.equal((await plansFor(db, w.learner.id)).length, 0);

    const preview = await app.inject({
      method: "POST", url: `${base}/preview`, headers: await headersNow(),
      payload: { breakId: thanksgiving.id, preferences: {} },
    });
    assert.equal(preview.statusCode, 200, preview.body);
    assert.equal(preview.json().breakRef.breakId, thanksgiving.id);
  } finally {
    t.mock.timers.reset();
  }
});

test("holidayLearning round-trips through the learner-settings route (closed keys)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await setupWorld(db, { tenantDefault: "off" });
  const url = `/api/family/learner-settings/${w.learner.id}`;

  const initial = await app.inject({ method: "GET", url, headers: w.headers });
  assert.equal(initial.statusCode, 200);
  assert.deepEqual(initial.json().holidayLearningEffective, { holidayLearning: "off", source: "tenant_default" });

  const put = await app.inject({ method: "PUT", url, headers: w.headers, payload: { alignmentPreferences: { holidayLearning: "automatic" } } });
  assert.equal(put.statusCode, 200, put.body);
  assert.equal(put.json().alignmentPreferences.holidayLearning, "automatic");
  assert.deepEqual(put.json().holidayLearningEffective, { holidayLearning: "automatic", source: "learner" });
  assert.ok(put.json().alignmentEffective, "BX06's teacherAlignment answer is still there");

  const get = await app.inject({ method: "GET", url, headers: w.headers });
  assert.equal(get.json().alignmentPreferences.holidayLearning, "automatic");
  assert.deepEqual(get.json().holidayLearningEffective, { holidayLearning: "automatic", source: "learner" });

  const bad = await app.inject({ method: "PUT", url, headers: w.headers, payload: { alignmentPreferences: { holidayLearning: "weekends" } } });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().code, "invalid_alignment_preferences");
  assert.equal(bad.json().field, "holidayLearning");

  const cleared = await app.inject({ method: "PUT", url, headers: w.headers, payload: { alignmentPreferences: { holidayLearning: null } } });
  assert.equal(cleared.statusCode, 200);
  assert.equal(cleared.json().alignmentPreferences.holidayLearning, undefined);
  assert.deepEqual(cleared.json().holidayLearningEffective, { holidayLearning: "off", source: "tenant_default" });

  // A stranger parent cannot write it.
  const other = await setupWorld(db);
  const denied = await app.inject({ method: "PUT", url, headers: other.headers, payload: { alignmentPreferences: { holidayLearning: "automatic" } } });
  assert.equal(denied.statusCode, 403);
});

// ─────────────────────── review fixes (paging, approval, copy, tz) ───────────────────────

/** Another child (own parent) in `w`'s district, governed by the same district calendar. */
async function addDistrictLearner(db: any, w: Awaited<ReturnType<typeof setupWorld>>, holidayLearning?: string) {
  const { users, learners, learnerSettings } = await import("@aivo/db");
  const [parent] = await db
    .insert(users)
    .values({ tenantId: w.tenant.id, name: "Other Parent", role: "PARENT", email: `${uniq("op")}@test.local`, emailVerified: true } as any)
    .returning();
  const [kid] = await db
    .insert(users)
    .values({ tenantId: w.tenant.id, name: "Kid", role: "LEARNER", email: `${uniq("ok")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: w.tenant.id,
      userId: kid.id,
      parentId: parent.id,
      name: "Sam Lee",
      gradeLevel: "5",
      schoolingMode: "in_school",
      districtId: w.districtId,
    } as any)
    .returning();
  myLearners.push(learner.id);
  if (holidayLearning) {
    await db.insert(learnerSettings).values({ learnerId: learner.id, alignmentPreferences: { holidayLearning } } as any);
  }
  breakWindows.set(`${learner.id}|${w.winter.id}`, { breakId: w.winter.id, start: WINTER.startDate, end: WINTER.endDate });
  breakWindows.set(`${learner.id}|${w.summer.id}`, { breakId: w.summer.id, start: SUMMER.startDate, end: SUMMER.endDate });
  const headers = {
    authorization: `Bearer ${await tokenFor({ sub: parent.id, tenantId: w.tenant.id, role: "PARENT", email: parent.email })}`,
    "content-type": "application/json",
  };
  return { parent, learner, headers };
}

test("a district larger than one page: every learner gets a plan in one tick, every approved plan activates and ends", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  installRecommendStub();
  const { runHolidayLifecycleOnce } = await import("../src/lib/holiday-proposer.js");
  const w = await setupWorld(db, { holidayLearning: "ask_me" });
  const others = [];
  for (let i = 0; i < 4; i++) others.push(await addDistrictLearner(db, w, "ask_me"));
  const offKid = await addDistrictLearner(db, w, "off");
  const ids = [w.learner.id, ...others.map((o) => o.learner.id), offKid.learner.id];
  const run = (iso: string) =>
    runHolidayLifecycleOnce(db, { now: new Date(iso), env: FLAG_ON, onlyLearnerIds: ids, learnerLimit: 2, planLimit: 1 });

  // Page size 2, five learners who need a plan: one tick reaches all of them.
  const r1 = await run("2026-12-14T20:00:00Z");
  assert.equal(r1.proposed, 5);
  for (const id of ids.slice(0, 5)) assert.equal((await plansFor(db, id)).length, 1, `learner ${id} has a plan`);
  assert.equal((await plansFor(db, offKid.learner.id)).length, 0);
  // The next tick re-reads none of them (already decided learners are left out in SQL).
  const before = recommendCalls.length;
  const r2 = await run("2026-12-15T20:00:00Z");
  assert.equal(r2.proposed, 0);
  assert.equal(r2.skipped.plan_exists ?? 0, 0, "planned learners are not even candidates");
  assert.equal(recommendCalls.length, before);

  // The first learner's DRAFT waits (ask_me); the four others are approved by
  // their parents. Plan page size 1 must not let the waiting DRAFT crowd them out.
  for (const o of others) {
    const [plan] = await plansFor(db, o.learner.id);
    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${o.learner.id}/holiday-plans/${plan.id}/approve`,
      headers: o.headers,
      payload: { reminderPreference: "none" },
    });
    assert.equal(res.statusCode, 200, res.body);
  }
  const r3 = await run("2026-12-21T20:00:00Z");
  assert.equal(r3.activated, 4);
  for (const o of others) assert.equal((await plansFor(db, o.learner.id))[0].status, "ACTIVE");
  assert.equal((await plansFor(db, w.learner.id))[0].status, "DRAFT");

  // First school day: every live plan ends in one tick, page size 1.
  const r4 = await run("2027-01-04T20:00:00Z");
  assert.equal(r4.ended, 5);
  for (const id of ids.slice(0, 5)) assert.equal((await plansFor(db, id))[0].status, "ENDED");
});

test("automatic + a plan the parent approved: activation is recorded as the parent's approval", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  installRecommendStub();
  const w = await setupWorld(db, { holidayLearning: "automatic" });
  await runAt(db, "2026-12-14T20:00:00Z", [w.learner.id]);
  let [plan] = await plansFor(db, w.learner.id);
  const res = await app.inject({
    method: "POST",
    url: `/api/family/learners/${w.learner.id}/holiday-plans/${plan.id}/approve`,
    headers: w.headers,
    payload: { reminderPreference: "none" },
  });
  assert.equal(res.statusCode, 200, res.body);
  await runAt(db, "2026-12-21T20:00:00Z", [w.learner.id]);
  [plan] = await plansFor(db, w.learner.id);
  assert.equal(plan.status, "ACTIVE");
  assert.equal(plan.parentApprovedBy, w.parent.id, "the parent's own approval stamp stays");
  const { holidayLearningProgressEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const evs = await db.select().from(holidayLearningProgressEvents).where(eq(holidayLearningProgressEvents.planId, plan.id));
  const act = evs.find((e: any) => e.eventType === "plan_activated");
  assert.equal((act.payload as any).approvalBasis, "parent_approved");
  const detail = await app.inject({ method: "GET", url: `/api/family/learners/${w.learner.id}/holiday-plans/${plan.id}`, headers: w.headers });
  assert.equal(detail.json().approval.approvedBy, w.parent.id);
});

test("a family learning period plan ends with neutral copy (no 'school is back')", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await setupWorld(db, { holidayLearning: "ask_me" });
  const res = await app.inject({
    method: "POST",
    url: `/api/family/learners/${w.learner.id}/learning-periods`,
    headers: w.headers,
    payload: { periodType: "family_break", name: "Grandma visit", startDate: "2027-02-08", endDate: "2027-02-12" },
  });
  assert.equal(res.statusCode, 201, res.body);
  const period = res.json();
  // The parent's own plan for their period, running (seeded state — the
  // wizard's create/approve/activate routes are covered in holiday-plans.test.ts).
  const { holidayLearningPlans } = await import("@aivo/db");
  const [plan] = await db
    .insert(holidayLearningPlans)
    .values({
      tenantId: w.tenant.id,
      learnerId: w.learner.id,
      calendarId: period.calendarId,
      breakId: period.breakId,
      status: "ACTIVE",
      startDate: "2027-02-08",
      endDate: "2027-02-12",
      timezone: "America/Los_Angeles",
      parentApprovedBy: w.parent.id,
      parentApprovedAt: new Date("2027-02-01T00:00:00Z"),
      activatedAt: new Date("2027-02-08T16:00:00Z"),
      sourceSnapshot: {},
    } as any)
    .returning();
  const r = await runAt(db, "2027-02-15T20:00:00Z", [w.learner.id]);
  assert.equal(r.ended, 1);
  const note = (await notificationsFor(db, w.learner.id)).find((n: any) => n.type === "holiday_plan_ended");
  assert.ok(note, "the parent hears the plan ended");
  assert.doesNotMatch(`${note.title} ${note.body}`, /school/i);
  assert.equal(note.body, "The Grandma visit plan (February 8 – February 12) has ended.");
  assert.equal((await plansFor(db, w.learner.id)).find((p: any) => p.id === plan.id).status, "ENDED");
});

test("learning periods and eligibility read today in the learner's timezone, not UTC", { skip: SKIP }, async (t) => {
  const { app, db } = await bootstrap();
  const w = await setupWorld(db, { holidayLearning: "ask_me" });
  const { schoolCalendars, schoolCalendarBreaks } = await import("@aivo/db");
  // An older family calendar on the column default timezone, with a period
  // that comes before the district's winter break.
  const [fam] = await db
    .insert(schoolCalendars)
    .values({ tenantId: w.tenant.id, scopeType: "LEARNER", scopeId: w.learner.id, learnerId: w.learner.id, name: "Family learning calendar", timezone: "America/Chicago" } as any)
    .returning();
  await db.insert(schoolCalendarBreaks).values({ calendarId: fam.id, kind: "break", name: "Cousins", startDate: "2026-12-01", endDate: "2026-12-04" } as any);

  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-25T20:00:00Z") });
  try {
    // Tokens are signed on the mocked clock, so each "now" signs its own.
    const headersNow = async () => ({
      authorization: `Bearer ${await tokenFor({ sub: w.parent.id, tenantId: w.tenant.id, role: "PARENT", email: w.parent.email })}`,
      "content-type": "application/json",
    });
    const elig = await app.inject({ method: "GET", url: `/api/family/learners/${w.learner.id}/holiday-plans/eligibility`, headers: await headersNow() });
    assert.equal(elig.statusCode, 200, elig.body);
    assert.equal(elig.json().upcomingBreak.name, "Cousins");
    assert.equal(elig.json().upcomingBreak.timezone, "America/Los_Angeles", "the learner's effective timezone, not the family calendar's default");

    // 2027-02-13 05:00Z is still Feb 12 (21:00) in Los Angeles: a period
    // ending Feb 12 is not over yet.
    t.mock.timers.setTime(new Date("2027-02-13T05:00:00Z").getTime());
    const url = `/api/family/learners/${w.learner.id}/learning-periods`;
    const evening = await app.inject({
      method: "POST", url, headers: await headersNow(),
      payload: { periodType: "family_break", name: "Ski trip", startDate: "2027-02-10", endDate: "2027-02-12" },
    });
    assert.equal(evening.statusCode, 201, evening.body);

    // Feb 13 09:00Z = Feb 13 01:00 in LA: now it is over.
    t.mock.timers.setTime(new Date("2027-02-13T09:00:00Z").getTime());
    const late = await app.inject({
      method: "POST", url, headers: await headersNow(),
      payload: { periodType: "travel_period", name: "Road trip", startDate: "2027-02-11", endDate: "2027-02-12" },
    });
    assert.equal(late.statusCode, 400, late.body);
    assert.equal(late.json().code, "period_already_over");
  } finally {
    t.mock.timers.reset();
  }
});
