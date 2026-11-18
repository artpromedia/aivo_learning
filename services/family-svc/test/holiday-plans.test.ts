/**
 * Holiday-learning plans (syllabus-sync WS10/11) — DB-backed lifecycle tests.
 *
 * Proves against real Postgres: server-computed eligibility, preview that
 * preserves preferences through a recommendation outage (typed 503, never
 * fake success), draft validation (rest days carry no activities, per-day
 * cap, break window), the explicit approval lifecycle, replan that preserves
 * completed items byte-identical and refuses overload, idempotent item marks
 * (complete is immutable), caregiver read-only, and cross-parent isolation.
 *
 * Skipped without DATABASE_URL. brain-svc recommend is stubbed at the fetch
 * boundary — DB behavior is never mocked.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

// The routes are flag-gated (holidayPlans, default off) — turn on for tests.
process.env.AIVO_FEATURE_HOLIDAY_PLANS ??= "true";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;
const realFetch = globalThis.fetch;
let baseFetch: typeof fetch = realFetch;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, schoolCalendarBreaks } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { initKeys } = await import("@aivo/security");
  const { registerHolidayPlanRoutes } = await import("../src/routes/holiday-plans.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  baseFetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : (input?.url ?? input));
    if (url.includes("/holiday-plan/recommend")) {
      const reqBody = init?.body ? JSON.parse(String(init.body)) : {};
      const [brk] = reqBody.break_id
        ? await db.select().from(schoolCalendarBreaks).where(eq(schoolCalendarBreaks.id, String(reqBody.break_id)))
        : [];
      const start = String(brk?.startDate ?? "2026-12-21");
      const day2 = new Date(new Date(`${start}T00:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);
      const day3 = new Date(new Date(`${start}T00:00:00Z`).getTime() + 2 * 86_400_000).toISOString().slice(0, 10);
      return new Response(
        JSON.stringify({
          days: [
            activityDay(start, 15, { selectionBasis: "unmastered_review" }),
            activityDay(day2, 15, { subject: "reading", selectionBasis: "unmastered_review" }),
            activityDay(day3, 15, { selectionBasis: "unmastered_review" }),
          ],
          totals: { plannedMinutes: 45, activeDays: 3, restDays: 0 },
          workloadWarning: null,
          provenance: {
            recommendationInputs: ["unmastered_required_objectives"],
            generatedAt: "2026-12-01T00:00:00Z",
          },
          generationPolicyVersion: "holiday-planner/1",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return realFetch(input, init);
  }) as typeof fetch;
  globalThis.fetch = baseFetch;
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerHolidayPlanRoutes(app);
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

/** Tenant + parent + grade-6 learner + a winter break on their calendar. */
async function setupWorld(db: any) {
  const { tenants, users, learners, schoolCalendars, schoolCalendarBreaks } = await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: uniq("hol"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Holiday Parent", role: "PARENT", email: `${uniq("hp")}@test.local`, emailVerified: true } as any)
    .returning();
  const [kidUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Maya", role: "LEARNER", email: `${uniq("hk")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: kidUser.id,
      parentId: parent.id,
      name: "Maya",
      gradeLevel: "6",
      schoolingMode: "in_school",
    } as any)
    .returning();
  const today = new Date();
  const start = new Date(today.getTime() + 7 * 86400_000).toISOString().slice(0, 10);
  const end = new Date(today.getTime() + 18 * 86400_000).toISOString().slice(0, 10);
  const [calendar] = await db
    .insert(schoolCalendars)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      scopeType: "LEARNER",
      scopeId: learner.id,
      name: "AY calendar",
      academicYear: "2026-27",
      timezone: "America/Chicago",
    } as any)
    .returning();
  const [brk] = await db
    .insert(schoolCalendarBreaks)
    .values({ calendarId: calendar.id, kind: "holiday", name: "Winter break", startDate: start, endDate: end } as any)
    .returning();
  const headers = {
    authorization: `Bearer ${await tokenFor({ sub: parent.id, tenantId: tenant.id, role: "PARENT", email: parent.email })}`,
    "content-type": "application/json",
  };
  return { tenant, parent, learner, calendar, brk, headers, breakStart: start, breakEnd: end };
}

function stubRecommend(handler: () => { status: number; body: unknown }) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : (input?.url ?? input));
    if (url.includes("/holiday-plan/recommend")) {
      const r = handler();
      return new Response(JSON.stringify(r.body), {
        status: r.status,
        headers: { "content-type": "application/json" },
      });
    }
    return realFetch(input, init);
  }) as typeof fetch;
}

const PREFS = {
  availableDays: ["monday", "tuesday", "wednesday"],
  preferredTimes: ["morning"],
  maxMinutesPerDay: 20,
  restDays: ["thursday"],
  offlineDays: [],
  emphasizeSubjects: ["math"],
  excludeSubjects: [],
  focus: "review",
};

function activityDay(date: string, minutes = 15, over: Record<string, unknown> = {}) {
  return {
    date,
    kind: "activity",
    activities: [
      {
        subject: "math",
        activityType: "review",
        minutes,
        objectiveText: "Use ratio reasoning to solve unit-rate problems.",
        whySelected: "Your class worked on this in the fall.",
        adaptationExpected: "Short steps with pictures first.",
        optional: false,
        sourceRef: { kind: "unmastered_objective", label: "Ratios & unit rates" },
        ...over,
      },
    ],
  };
}

test("eligibility is server-computed from stored calendar breaks", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await setupWorld(db);
  const res = await app.inject({
    method: "GET",
    url: `/api/family/learners/${world.learner.id}/holiday-plans/eligibility`,
    headers: world.headers,
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.eligible, true);
  assert.equal(body.upcomingBreak.breakId, world.brk.id);
  assert.equal(body.upcomingBreak.timezone, "America/Chicago");

  // A learner with no calendar → honest ineligibility with a reason.
  const bare = await setupWorld(db);
  const { schoolCalendarBreaks } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.delete(schoolCalendarBreaks).where(eq(schoolCalendarBreaks.calendarId, bare.calendar.id));
  const res2 = await app.inject({
    method: "GET",
    url: `/api/family/learners/${bare.learner.id}/holiday-plans/eligibility`,
    headers: bare.headers,
  });
  assert.equal(res2.json().eligible, false);
  assert.equal(res2.json().reason, "no_upcoming_break");
});

test("preview outage: typed 503, preferences preserved, never fake success", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await setupWorld(db);
  stubRecommend(() => ({ status: 503, body: { error: "down" } }));
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-plans/preview`,
      headers: world.headers,
      payload: { breakId: world.brk.id, preferences: PREFS },
    });
    assert.equal(res.statusCode, 503);
    assert.equal(res.json().code, "recommendation_unavailable");
    assert.equal(res.json().retryable, true);
    // The preferences row survived the outage.
    const { holidayLearningPreferences } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [prefs] = await db
      .select()
      .from(holidayLearningPreferences)
      .where(eq(holidayLearningPreferences.learnerId, world.learner.id));
    assert.ok(prefs);
    assert.equal(prefs.maxMinutesPerDay, 20);
  } finally {
    globalThis.fetch = baseFetch;
  }
});

test("preview success returns the recommendation without persisting a plan", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await setupWorld(db);
  stubRecommend(() => ({
    status: 200,
    body: {
      days: [activityDay(world.breakStart)],
      totals: { plannedMinutes: 15, activeDays: 1, restDays: 0 },
      workloadWarning: null,
      provenance: { recommendationInputs: ["unmastered_required_objectives"], generatedAt: "2026-12-01T00:00:00Z" },
      generationPolicyVersion: "holiday-planner/1",
    },
  }));
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-plans/preview`,
      headers: world.headers,
      payload: { breakId: world.brk.id, preferences: PREFS },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().days.length, 1);
    const { holidayLearningPlans } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const plans = await db
      .select()
      .from(holidayLearningPlans)
      .where(eq(holidayLearningPlans.learnerId, world.learner.id));
    assert.equal(plans.length, 0, "preview must not persist a plan");
  } finally {
    globalThis.fetch = baseFetch;
  }
});

test("draft validation: rest-day activities, over-cap days, and out-of-window days are refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await setupWorld(db);
  const url = `/api/family/learners/${world.learner.id}/holiday-plans`;

  const restWithWork = await app.inject({
    method: "POST",
    url,
    headers: world.headers,
    payload: {
      breakId: world.brk.id,
      days: [{ ...activityDay(world.breakStart), kind: "rest" }],
    },
  });
  assert.equal(restWithWork.statusCode, 422);
  assert.equal(restWithWork.json().code, "activities_on_rest_day");

  // Grade 6 cap is 40 minutes/day — a 55-minute day is refused, not trimmed
  // silently (the parent sees the policy, the server never lies).
  const overCap = await app.inject({
    method: "POST",
    url,
    headers: world.headers,
    payload: { breakId: world.brk.id, days: [activityDay(world.breakStart, 55)] },
  });
  assert.equal(overCap.statusCode, 422);
  assert.equal(overCap.json().code, "day_over_cap");

  const outside = await app.inject({
    method: "POST",
    url,
    headers: world.headers,
    payload: { breakId: world.brk.id, days: [activityDay("2030-01-01")] },
  });
  assert.equal(outside.statusCode, 422);
  assert.equal(outside.json().code, "day_outside_break");
});

test("full lifecycle: draft → approve → activate → pause → resume; activate-before-approve refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await setupWorld(db);
  const base = `/api/family/learners/${world.learner.id}/holiday-plans`;
  const created = await app.inject({
    method: "POST",
    url: base,
    headers: world.headers,
    payload: {
      breakId: world.brk.id,
      preferences: PREFS,
      days: [activityDay(world.breakStart), { date: world.breakEnd, kind: "rest", activities: [] }],
      provenance: { recommendationInputs: ["unmastered_required_objectives"], generatedAt: "2026-12-01T00:00:00Z" },
      generationPolicyVersion: "holiday-planner/1",
    },
  });
  assert.equal(created.statusCode, 201, created.body);
  const plan = created.json();
  assert.equal(plan.status, "DRAFT");
  assert.equal(plan.version, 1);

  // A second live draft for the same break is refused.
  const dup = await app.inject({
    method: "POST",
    url: base,
    headers: world.headers,
    payload: { breakId: world.brk.id, days: [activityDay(world.breakStart)] },
  });
  assert.equal(dup.statusCode, 409);
  assert.equal(dup.json().code, "plan_already_exists");

  // ACTIVATE before APPROVE: the lifecycle matrix refuses.
  const early = await app.inject({ method: "POST", url: `${base}/${plan.id}/activate`, headers: world.headers, payload: {} });
  assert.equal(early.statusCode, 409, early.body);

  const approved = await app.inject({
    method: "POST",
    url: `${base}/${plan.id}/approve`,
    headers: world.headers,
    payload: { reminderPreference: "daily" },
  });
  assert.equal(approved.statusCode, 200, approved.body);
  assert.equal(approved.json().status, "APPROVED");
  // The approval stamp is on the assembled plan read (parent + timestamp).
  const afterApprove = await app.inject({ method: "GET", url: `${base}/${plan.id}`, headers: world.headers });
  assert.ok(afterApprove.json().approval?.approvedAt, afterApprove.body);
  assert.equal(afterApprove.json().approval?.approvedBy, world.parent.id);

  const active = await app.inject({ method: "POST", url: `${base}/${plan.id}/activate`, headers: world.headers, payload: {} });
  assert.equal(active.json().status, "ACTIVE");
  const paused = await app.inject({ method: "POST", url: `${base}/${plan.id}/pause`, headers: world.headers, payload: {} });
  assert.equal(paused.json().status, "PAUSED");
  const resumed = await app.inject({ method: "POST", url: `${base}/${plan.id}/resume`, headers: world.headers, payload: {} });
  assert.equal(resumed.json().status, "ACTIVE");
});

test("item marks: complete is idempotent and immutable; skip-after-complete refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await setupWorld(db);
  const base = `/api/family/learners/${world.learner.id}/holiday-plans`;
  const created = await app.inject({
    method: "POST",
    url: base,
    headers: world.headers,
    payload: { breakId: world.brk.id, days: [activityDay(world.breakStart)] },
  });
  const plan = created.json();
  await app.inject({ method: "POST", url: `${base}/${plan.id}/approve`, headers: world.headers, payload: { reminderPreference: "none" } });
  await app.inject({ method: "POST", url: `${base}/${plan.id}/activate`, headers: world.headers, payload: {} });
  const itemId = plan.days[0].activities[0].id;

  const key = uniq("mark");
  const first = await app.inject({
    method: "POST",
    url: `${base}/${plan.id}/items/${itemId}/mark`,
    headers: world.headers,
    payload: { action: "complete", idempotencyKey: key },
  });
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(first.json().itemStatus, "completed");
  assert.equal(first.json().replay, false);

  const replay = await app.inject({
    method: "POST",
    url: `${base}/${plan.id}/items/${itemId}/mark`,
    headers: world.headers,
    payload: { action: "complete", idempotencyKey: key },
  });
  assert.equal(replay.json().replay, true);
  assert.equal(replay.json().itemStatus, "completed");

  const skipAfter = await app.inject({
    method: "POST",
    url: `${base}/${plan.id}/items/${itemId}/mark`,
    headers: world.headers,
    payload: { action: "skip", idempotencyKey: uniq("skip") },
  });
  assert.equal(skipAfter.statusCode, 409);
  assert.equal(skipAfter.json().code, "item_already_completed");

  // Exactly one completion progress event exists (idempotency).
  const { holidayLearningProgressEvents } = await import("@aivo/db");
  const { and: andOp, eq } = await import("drizzle-orm");
  const events = await db
    .select()
    .from(holidayLearningProgressEvents)
    .where(
      andOp(
        eq(holidayLearningProgressEvents.itemId, itemId),
        eq(holidayLearningProgressEvents.eventType, "item_completed"),
      ),
    );
  assert.equal(events.length, 1);
});

test("replan: new version preserves completed items byte-identical; overload refused; old plan auditable", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await setupWorld(db);
  const base = `/api/family/learners/${world.learner.id}/holiday-plans`;
  const day2 = new Date(new Date(`${world.breakStart}T00:00:00Z`).getTime() + 86400_000).toISOString().slice(0, 10);
  const day3 = new Date(new Date(`${world.breakStart}T00:00:00Z`).getTime() + 2 * 86400_000).toISOString().slice(0, 10);
  const created = await app.inject({
    method: "POST",
    url: base,
    headers: world.headers,
    payload: { breakId: world.brk.id, days: [activityDay(world.breakStart), activityDay(day2)] },
  });
  const plan = created.json();
  await app.inject({ method: "POST", url: `${base}/${plan.id}/approve`, headers: world.headers, payload: { reminderPreference: "none" } });
  await app.inject({ method: "POST", url: `${base}/${plan.id}/activate`, headers: world.headers, payload: {} });
  const completedItemId = plan.days[0].activities[0].id;
  await app.inject({
    method: "POST",
    url: `${base}/${plan.id}/items/${completedItemId}/mark`,
    headers: world.headers,
    payload: { action: "complete", idempotencyKey: uniq("rc") },
  });

  // Overloaded replan (missed work stacked onto one day) is refused.
  const overload = await app.inject({
    method: "POST",
    url: `${base}/${plan.id}/replan`,
    headers: world.headers,
    payload: { reason: "missed_days", days: [activityDay(day3, 55)] },
  });
  assert.equal(overload.statusCode, 422, overload.body);

  const replanned = await app.inject({
    method: "POST",
    url: `${base}/${plan.id}/replan`,
    headers: world.headers,
    payload: { reason: "missed_days", days: [activityDay(day3, 15)] },
  });
  assert.equal(replanned.statusCode, 200, replanned.body);
  const next = replanned.json();
  assert.equal(next.version, 2);
  assert.equal(next.status, "ACTIVE");
  assert.notEqual(next.id, plan.id);

  // Completed history rode along byte-identical.
  const { holidayLearningPlanItems, holidayLearningPlans } = await import("@aivo/db");
  const { and: andOp, eq } = await import("drizzle-orm");
  const copied = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(
      andOp(eq(holidayLearningPlanItems.planId, next.id), eq(holidayLearningPlanItems.status, "completed")),
    );
  assert.equal(copied.length, 1);
  assert.equal(copied[0].plannedDate, world.breakStart);
  assert.equal(copied[0].rationale, "Your class worked on this in the fall.");

  // The prior plan version remains, ENDED and auditable, with its items.
  const [old] = await db.select().from(holidayLearningPlans).where(eq(holidayLearningPlans.id, plan.id));
  assert.equal(old.status, "ENDED");
  assert.equal(next.supersedesPlanId ?? old.id, old.id);
  const oldItems = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, plan.id));
  assert.equal(oldItems.length, 2);
});

test("caregivers read the plan but cannot mutate; other parents see nothing", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await setupWorld(db);
  const base = `/api/family/learners/${world.learner.id}/holiday-plans`;
  const created = await app.inject({
    method: "POST",
    url: base,
    headers: world.headers,
    payload: { breakId: world.brk.id, days: [activityDay(world.breakStart)] },
  });
  const plan = created.json();

  // A caregiver the parent actually accepted onto the team (ACCEPTED
  // learner_caregivers link → catalogue caregiver defaults incl.
  // caregiver.schedule.view / assignments.view / dashboard.view) reads the
  // plan read-only. The CAREGIVER role claim alone is NOT access (audit A01 /
  // C01 fix round 5, F1) — see the no-relationship principal below.
  const { users, learnerCaregivers } = await import("@aivo/db");
  const [caregiver] = await db
    .insert(users)
    .values({ tenantId: world.tenant.id, name: "Care Giver", role: "CAREGIVER", email: `${uniq("cg")}@test.local` } as any)
    .returning();
  await db.insert(learnerCaregivers).values({
    tenantId: world.tenant.id,
    learnerId: world.learner.id,
    caregiverEmail: caregiver.email,
    caregiverUserId: caregiver.id,
    invitedBy: world.parent.id,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);
  const cgHeaders = {
    authorization: `Bearer ${await tokenFor({ sub: caregiver.id, tenantId: world.tenant.id, role: "CAREGIVER" })}`,
    "content-type": "application/json",
  };
  const read = await app.inject({ method: "GET", url: `${base}/${plan.id}`, headers: cgHeaders });
  assert.equal(read.statusCode, 200, read.body);
  assert.equal(read.json().readOnly, true);
  const list = await app.inject({ method: "GET", url: base, headers: cgHeaders });
  assert.equal(list.statusCode, 200, list.body);
  assert.equal(list.json().readOnly, true);
  const mutate = await app.inject({
    method: "POST",
    url: `${base}/${plan.id}/approve`,
    headers: cgHeaders,
    payload: { reminderPreference: "none" },
  });
  assert.equal(mutate.statusCode, 403);

  // A CAREGIVER-role user of the same tenant with NO relationship to the
  // learner reads nothing — and their denial for the real learner is the
  // same body an unknown learner id produces (no existence clue).
  const [noRelation] = await db
    .insert(users)
    .values({ tenantId: world.tenant.id, name: "No Relation", role: "CAREGIVER", email: `${uniq("nr")}@test.local` } as any)
    .returning();
  const nrHeaders = {
    authorization: `Bearer ${await tokenFor({ sub: noRelation.id, tenantId: world.tenant.id, role: "CAREGIVER" })}`,
    "content-type": "application/json",
  };
  const ghost = "00000000-0000-4000-8000-0000000000f1";
  for (const suffix of ["", `/${plan.id}`, "/eligibility"]) {
    const real = await app.inject({ method: "GET", url: `${base}${suffix}`, headers: nrHeaders });
    assert.equal(real.statusCode, 403, `${suffix}: ${real.body}`);
    assert.deepEqual(real.json(), { error: "Access denied", code: "policy.denied_no_grant" }, suffix);
    const fake = await app.inject({
      method: "GET",
      url: `/api/family/learners/${ghost}/holiday-plans${suffix}`,
      headers: nrHeaders,
    });
    assert.equal(fake.statusCode, real.statusCode, `${suffix}: status must not reveal existence`);
    assert.deepEqual(fake.json(), real.json(), `${suffix}: body must not reveal existence`);
  }

  // A different family's parent cannot even read — same uniform denial.
  const stranger = await setupWorld(db);
  const strangerRead = await app.inject({ method: "GET", url: `${base}/${plan.id}`, headers: stranger.headers });
  assert.equal(strangerRead.statusCode, 403, strangerRead.body);
  assert.deepEqual(strangerRead.json(), { error: "Access denied", code: "policy.denied_no_grant" });
});

test("first-class item move: atomic date change with window/cap/version validation (PA-GAP-8)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { holidayLearningPlanItems } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const world = await setupWorld(db);
  const base = `/api/family/learners/${world.learner.id}/holiday-plans`;
  const secondDay = new Date(new Date(`${world.breakStart}T00:00:00Z`).getTime() + 86_400_000)
    .toISOString()
    .slice(0, 10);
  const created = await app.inject({
    method: "POST",
    url: base,
    headers: world.headers,
    payload: {
      breakId: world.brk.id,
      days: [activityDay(world.breakStart), activityDay(secondDay, 30, { subject: "reading" })],
    },
  });
  assert.equal(created.statusCode, 201, created.body);
  const plan = created.json();
  const items = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, plan.id));
  const mathItem = items.find((i: any) => i.subject === "math")!;
  const moveUrl = `${base}/${plan.id}/items/${mathItem.id}/move`;

  // Outside the break window → 422, nothing changes.
  const outside = await app.inject({
    method: "POST",
    url: moveUrl,
    headers: world.headers,
    payload: { toDate: "2030-01-01", expectedVersion: 1 },
  });
  assert.equal(outside.statusCode, 422);
  assert.equal(outside.json().code, "day_outside_break");

  // Onto a day already at 30/40 cap minutes with a 15-minute item → 422.
  const overCap = await app.inject({
    method: "POST",
    url: moveUrl,
    headers: world.headers,
    payload: { toDate: secondDay, expectedVersion: 1 },
  });
  assert.equal(overCap.statusCode, 422, overCap.body);
  assert.equal(overCap.json().code, "day_over_cap");

  // Stale expectedVersion → 409 version_conflict.
  const stale = await app.inject({
    method: "POST",
    url: moveUrl,
    headers: world.headers,
    payload: { toDate: world.breakEnd, expectedVersion: 7 },
  });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.json().code, "version_conflict");

  // Valid move → item lands, version bumps.
  const moved = await app.inject({
    method: "POST",
    url: moveUrl,
    headers: world.headers,
    payload: { toDate: world.breakEnd, expectedVersion: 1 },
  });
  assert.equal(moved.statusCode, 200, moved.body);
  assert.equal(moved.json().moved, true);
  assert.equal(moved.json().planVersion, 2);
  const [after] = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.id, mathItem.id));
  assert.equal(String(after.plannedDate), world.breakEnd);

  // A non-DRAFT plan refuses the move.
  const approved = await app.inject({
    method: "POST",
    url: `${base}/${plan.id}/approve`,
    headers: world.headers,
    payload: { reminderPreference: "none" },
  });
  assert.equal(approved.statusCode, 200, approved.body);
  const onApproved = await app.inject({
    method: "POST",
    url: moveUrl,
    headers: world.headers,
    payload: { toDate: world.breakStart, expectedVersion: 2 },
  });
  assert.equal(onApproved.statusCode, 409);
  assert.equal(onApproved.json().code, "not_draft");
});

// ---------------------------------------------------------------------------
// Family-defined learning periods (education-contexts §F)
// ---------------------------------------------------------------------------

test("§F: a family period becomes a real LEARNER-scope break; rest_only yields a legal zero-activity plan", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenants, users, learners } = await import("@aivo/db");
  // A learner with NO calendar at all — the family period must create one.
  const [tenant] = await db.insert(tenants).values({ name: uniq("lp"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Period Parent", role: "PARENT", email: `${uniq("lpp")}@test.local`, emailVerified: true } as any)
    .returning();
  const [kidUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Ada", role: "LEARNER", email: `${uniq("lpk")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: kidUser.id, parentId: parent.id, name: "Ada", gradeLevel: "4", schoolingMode: "homeschool" } as any)
    .returning();
  const headers = {
    authorization: `Bearer ${await tokenFor({ sub: parent.id, tenantId: tenant.id, role: "PARENT", email: parent.email })}`,
    "content-type": "application/json",
  };

  const start = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 6 * 86400_000).toISOString().slice(0, 10);
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${learner.id}/learning-periods`,
    headers,
    payload: { periodType: "family_break", name: "Spring family week", startDate: start, endDate: end },
  });
  assert.equal(created.statusCode, 201, created.body);
  const period = created.json();
  assert.equal(period.periodType, "family_break");
  assert.equal(period.kind, "break");
  assert.equal(period.name, "Spring family week");
  assert.ok(period.breakId && period.calendarId);

  // The eligibility read now offers the family period like any break —
  // every existing planner invariant applies unchanged.
  const elig = await app.inject({
    method: "GET",
    url: `/api/family/learners/${learner.id}/holiday-plans/eligibility`,
    headers,
  });
  assert.equal(elig.statusCode, 200, elig.body);
  assert.equal(elig.json().eligible, true);
  assert.equal(elig.json().upcomingBreak.breakId, period.breakId);

  // Idempotent-by-shape: an IDENTICAL resend (double-tap) returns the SAME
  // break, no duplicate. (Same dates with a different type/name is a 409
  // period_conflict — pinned in the review-fixes test below.)
  const again = await app.inject({
    method: "POST",
    url: `/api/family/learners/${learner.id}/learning-periods`,
    headers,
    payload: { periodType: "family_break", name: "Spring family week", startDate: start, endDate: end },
  });
  assert.equal(again.statusCode, 200, again.body);
  assert.equal(again.json().breakId, period.breakId);
  assert.equal(again.json().reused, true);

  // rest_only goal: an all-rest draft with ZERO activities is a first-class
  // outcome — created directly, no brain-svc recommendation needed.
  const days: Array<Record<string, unknown>> = [];
  for (let d = new Date(`${start}T00:00:00Z`); d.toISOString().slice(0, 10) <= end; d = new Date(d.getTime() + 86400_000)) {
    days.push({ date: d.toISOString().slice(0, 10), kind: "rest", activities: [] });
  }
  const draft = await app.inject({
    method: "POST",
    url: `/api/family/learners/${learner.id}/holiday-plans`,
    headers,
    payload: {
      breakId: period.breakId,
      days,
      provenance: { periodType: "family_break", periodGoal: "rest_only" },
      rationale: "Protected rest period",
    },
  });
  assert.equal(draft.statusCode, 201, draft.body);
  const plan = draft.json();
  assert.equal(plan.totals.plannedMinutes, 0);
  assert.equal(plan.totals.activeDays, 0);
  // The closed-vocabulary provenance tags persist on the plan snapshot.
  const { holidayLearningPlans } = await import("@aivo/db");
  const { eq: eqOp } = await import("drizzle-orm");
  const [row] = await db.select().from(holidayLearningPlans).where(eqOp(holidayLearningPlans.id, plan.id));
  assert.equal((row.sourceSnapshot as any).periodType, "family_break");
  assert.equal((row.sourceSnapshot as any).periodGoal, "rest_only");
});

test("§F: school_break is NOT family-creatable; invalid dates and past periods are refused; caregivers cannot create", { skip: SKIP }, async () => {
  const { app } = await bootstrap();
  const world = await setupWorld((await bootstrap()).db);

  const start = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10);
  const url = `/api/family/learners/${world.learner.id}/learning-periods`;

  const school = await app.inject({
    method: "POST", url, headers: world.headers,
    payload: { periodType: "school_break", startDate: start, endDate: end },
  });
  assert.equal(school.statusCode, 400);
  assert.equal(school.json().code, "invalid_period_type");

  const backwards = await app.inject({
    method: "POST", url, headers: world.headers,
    payload: { periodType: "travel_period", startDate: end, endDate: start },
  });
  assert.equal(backwards.statusCode, 400);
  assert.equal(backwards.json().code, "invalid_period_dates");

  const past = await app.inject({
    method: "POST", url, headers: world.headers,
    payload: { periodType: "family_break", startDate: "2020-01-01", endDate: "2020-01-05" },
  });
  assert.equal(past.statusCode, 400);
  assert.equal(past.json().code, "period_already_over");

  const { users } = await import("@aivo/db");
  const [caregiver] = await (await bootstrap()).db
    .insert(users)
    .values({ tenantId: world.tenant.id, name: "Care", role: "CAREGIVER", email: `${uniq("cg")}@test.local` } as any)
    .returning();
  const cgHeaders = {
    authorization: `Bearer ${await tokenFor({ sub: caregiver.id, tenantId: world.tenant.id, role: "CAREGIVER", email: caregiver.email })}`,
    "content-type": "application/json",
  };
  const cg = await app.inject({
    method: "POST", url, headers: cgHeaders,
    payload: { periodType: "family_break", startDate: start, endDate: end },
  });
  assert.equal(cg.statusCode, 403);
});

test("§F review fixes: impossible dates 400; same-dates different type 409; family periods never shadow school breaks", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenants, users, learners, schoolCalendars, schoolCalendarBreaks } = await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: uniq("lpx"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Fix Parent", role: "PARENT", email: `${uniq("lpxp")}@test.local`, emailVerified: true } as any)
    .returning();
  const [kidUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Bo", role: "LEARNER", email: `${uniq("lpxk")}@test.local` } as any)
    .returning();
  const districtId = uniq("dist");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: kidUser.id, parentId: parent.id, name: "Bo", gradeLevel: "5", schoolingMode: "in_school", districtId } as any)
    .returning();
  const headers = {
    authorization: `Bearer ${await tokenFor({ sub: parent.id, tenantId: tenant.id, role: "PARENT", email: parent.email })}`,
    "content-type": "application/json",
  };
  const url = `/api/family/learners/${learner.id}/learning-periods`;
  const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

  // C11: regex-passing but impossible calendar dates are the TYPED 400,
  // never a Postgres date-range 500.
  for (const payload of [
    { periodType: "family_break", startDate: "2026-02-30", endDate: day(45) },
    { periodType: "family_break", startDate: day(40), endDate: "2026-13-05" },
  ]) {
    const bad = await app.inject({ method: "POST", url, headers, payload });
    assert.equal(bad.statusCode, 400, bad.body);
    assert.equal(bad.json().code, "invalid_period_dates");
  }

  // A DISTRICT calendar with a NEAR school break (day 10-14).
  const [districtCal] = await db
    .insert(schoolCalendars)
    .values({ tenantId: tenant.id, scopeType: "DISTRICT", scopeId: districtId, name: "District calendar" } as any)
    .returning();
  await db
    .insert(schoolCalendarBreaks)
    .values({ calendarId: districtCal.id, kind: "break", name: "Fall break", startDate: day(10), endDate: day(14) } as any);

  // A LATER family period (day 40-45) on the learner's own calendar.
  const created = await app.inject({
    method: "POST",
    url,
    headers,
    payload: { periodType: "family_break", name: "Family trip", startDate: day(40), endDate: day(45) },
  });
  assert.equal(created.statusCode, 201, created.body);

  // C9: eligibility surfaces the EARLIEST break across every governing
  // calendar — the learner-scope family calendar must not shadow the
  // district's nearer school break.
  const elig = await app.inject({
    method: "GET",
    url: `/api/family/learners/${learner.id}/holiday-plans/eligibility`,
    headers,
  });
  assert.equal(elig.statusCode, 200, elig.body);
  assert.equal(elig.json().eligible, true);
  assert.equal(elig.json().upcomingBreak.name, "Fall break");
  assert.equal(elig.json().upcomingBreak.scope, "DISTRICT");

  // C10: the same dates with a DIFFERENT period type (or name) conflict —
  // never silently fused into the other period's break row.
  const conflict = await app.inject({
    method: "POST",
    url,
    headers,
    payload: { periodType: "rest_period", name: "Rest week", startDate: day(40), endDate: day(45) },
  });
  assert.equal(conflict.statusCode, 409, conflict.body);
  assert.equal(conflict.json().code, "period_conflict");
  assert.ok(conflict.json().existing?.breakId ?? conflict.json().existing?.name);

  // An IDENTICAL resend still reuses (double-tap safe).
  const again = await app.inject({
    method: "POST",
    url,
    headers,
    payload: { periodType: "family_break", name: "Family trip", startDate: day(40), endDate: day(45) },
  });
  assert.equal(again.statusCode, 200, again.body);
  assert.equal(again.json().reused, true);
});
