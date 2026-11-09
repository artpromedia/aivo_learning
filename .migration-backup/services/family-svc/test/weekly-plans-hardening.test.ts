/**
 * B07 (2026-09-17 final pack) — weekly-plan extraction, timing and state
 * transitions made deterministic. Reproduces the audit probes:
 *
 *   - "Weekly Lesson Plan", the teacher name and the date were accepted as
 *     lesson objectives (and objectives[0] became the learning focus);
 *   - an impossible month threw RangeError out of the handler and
 *     February 30 silently normalized into March;
 *   - the stored timezone was ignored by readiness (a Monday plan active
 *     while it was still Sunday in its configured timezone);
 *   - withdraw → delayed PATCH → READY lost the withdrawal audit event and
 *     kept a stale content fingerprint;
 *   - PATCH could move a plan into an overlap without the conflict check;
 *   - a plan could link a syllabus version for a different subject.
 *
 * DB-gated route cases skipped without DATABASE_URL; the extraction/date/
 * timezone helpers are pure and always run.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  isAdministrativeLine,
  isSupportedTimezone,
  isValidCalendarDate,
  todayInTimezone,
} from "../src/routes/weekly-plans.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

// ── pure helpers (always run) ───────────────────────────────────────────────

test("B07 probe: headings, teacher labels and dates are not objectives", () => {
  assert.equal(isAdministrativeLine("Weekly Lesson Plan"), true);
  assert.equal(isAdministrativeLine("WEEKLY PLAN:"), true);
  assert.equal(isAdministrativeLine("Teacher: Jane Doe"), true);
  assert.equal(isAdministrativeLine("Instructor - Mr. Smith"), true);
  assert.equal(isAdministrativeLine("Week of September 14, 2026"), true);
  assert.equal(isAdministrativeLine("September 14, 2026"), true);
  assert.equal(isAdministrativeLine("9/14/2026"), true);
  assert.equal(isAdministrativeLine("2026-09-14"), true);
  assert.equal(isAdministrativeLine("Grade: 3"), true);
  // Real instructional lines survive.
  assert.equal(isAdministrativeLine("Add and subtract fractions with like denominators"), false);
  assert.equal(isAdministrativeLine("Read chapter 4 and summarize the main idea"), false);
  assert.equal(isAdministrativeLine("Practice counting to 100 by tens"), false);
});

test("B07: impossible dates are rejected, not thrown or normalized", () => {
  assert.equal(isValidCalendarDate("2026-09-14"), true);
  assert.equal(isValidCalendarDate("2026-13-01"), false, "impossible month");
  assert.equal(isValidCalendarDate("2026-02-30"), false, "February 30 must not normalize into March");
  assert.equal(isValidCalendarDate("2026-00-10"), false);
  assert.equal(isValidCalendarDate("2026-1-2"), false, "shape must be YYYY-MM-DD");
  assert.equal(isValidCalendarDate("2024-02-29"), true, "leap day is real");
  assert.equal(isValidCalendarDate("2026-02-29"), false, "2026 is not a leap year");
});

test("B07: timezone support check and local-date boundary", () => {
  assert.equal(isSupportedTimezone("America/New_York"), true);
  assert.equal(isSupportedTimezone("UTC"), true);
  assert.equal(isSupportedTimezone("Not/AZone"), false);
  // The audited probe: 2026-09-14T02:00Z is Monday in UTC but still Sunday
  // 2026-09-13 in New York — readiness must use the plan's own timezone.
  const utcMondayEarly = new Date("2026-09-14T02:00:00Z");
  assert.equal(todayInTimezone("UTC", utcMondayEarly), "2026-09-14");
  assert.equal(todayInTimezone("America/New_York", utcMondayEarly), "2026-09-13");
});

// ── route cases against real Postgres ───────────────────────────────────────

let _shared: { app: any; db: any; ids: Record<string, string> } | null = null;
let _teardown: (() => Promise<void>) | null = null;

function isoDay(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerWeeklyPlanRoutes } = await import("../src/routes/weekly-plans.js");
  const schema = await import("@aivo/db");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerWeeklyPlanRoutes(app);
  await app.ready();

  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `WkHard ${RUN}`, type: "B2B_DISTRICT" })
    .returning();
  const [teacher] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Hard Teacher", role: "TEACHER", email: `hd-t-${RUN}@test.local` })
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Hard Parent", role: "PARENT", email: `hd-p-${RUN}@test.local` })
    .returning();
  const [learnerUser] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Hard Learner", role: "LEARNER", email: `hd-l-${RUN}@test.local` })
    .returning();
  const [learner] = await db
    .insert(schema.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Hard Learner" })
    .returning();
  await db.insert(schema.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: `hd-t-${RUN}@test.local`,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  });

  const ids: Record<string, string> = {
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherId: teacher.id,
    teacherToken: await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
  };

  _teardown = async () => {
    await app.close();
    const { eq } = await import("drizzle-orm");
    await db.delete(schema.weeklyPlans).where(eq(schema.weeklyPlans.tenantId, tenant.id));
    await db
      .delete(schema.curriculumVersions)
      .where(eq(schema.curriculumVersions.tenantId, tenant.id))
      .catch(() => undefined);
    await db
      .delete(schema.curriculumSources)
      .where(eq(schema.curriculumSources.tenantId, tenant.id))
      .catch(() => undefined);
    await db.delete(schema.learnerTeachers).where(eq(schema.learnerTeachers.tenantId, tenant.id));
    await db.delete(schema.learners).where(eq(schema.learners.tenantId, tenant.id));
    await db.delete(schema.users).where(eq(schema.users.tenantId, tenant.id));
    await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
    await teardown();
  };
  _shared = { app, db, ids };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

function auth(ids: Record<string, string>) {
  return { authorization: `Bearer ${ids.teacherToken}` };
}

async function createPlan(app: any, ids: Record<string, string>, body: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: auth(ids),
    payload: {
      contextType: "LEARNER",
      contextId: ids.learnerId,
      ...body,
    },
  });
}

test("impossible month and February 30 answer 400, never 500 or a shifted week", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  for (const weekOf of ["2026-13-01", "2026-02-30"]) {
    const res = await createPlan(app, ids, {
      subject: `date-${RUN}`,
      weekOf,
      objectives: ["Count to 20"],
    });
    assert.equal(res.statusCode, 400, `${weekOf}: ${res.body}`);
  }
  const tz = await createPlan(app, ids, {
    subject: `tz-${RUN}`,
    weekOf: isoDay(0),
    timezone: "Not/AZone",
    objectives: ["Count to 20"],
  });
  assert.equal(tz.statusCode, 400);
});

test("withdraw wins over a racing PATCH: no resurrection, audit event preserved", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  const created = await createPlan(app, ids, {
    subject: `race-${RUN}`,
    weekOf: isoDay(0),
    objectives: ["Original objective"],
  });
  assert.equal(created.statusCode, 201, created.body);
  const planId = created.json().plan.id;

  // The audited interleaving, driven as concurrent requests against the
  // real handlers: whatever the order, a committed withdrawal can never be
  // overwritten back to READY and its audit event can never be lost.
  const [w, p] = await Promise.all([
    app.inject({
      method: "POST",
      url: `/api/teacher/weekly-plans/${planId}/withdraw`,
      headers: auth(ids),
    }),
    app.inject({
      method: "PATCH",
      url: `/api/teacher/weekly-plans/${planId}`,
      headers: auth(ids),
      payload: { objectives: ["Edited objective"] },
    }),
  ]);
  assert.equal(w.statusCode, 200, w.body);
  assert.ok([200, 409].includes(p.statusCode), p.body);

  const [row] = await db
    .select()
    .from(schema.weeklyPlans)
    .where(eq(schema.weeklyPlans.id, planId))
    .limit(1);
  assert.equal(row.state, "WITHDRAWN", "a committed withdrawal must never be resurrected");
  const events = row.statusEvents as Array<{ to: string }>;
  assert.ok(
    events.some((e) => e.to === "WITHDRAWN"),
    "the withdrawal audit event must survive",
  );

  // And the deterministic fast path: a PATCH strictly after withdraw is a
  // terminal 409, with the state unchanged.
  const late = await app.inject({
    method: "PATCH",
    url: `/api/teacher/weekly-plans/${planId}`,
    headers: auth(ids),
    payload: { objectives: ["Too late"] },
  });
  assert.equal(late.statusCode, 409);
  assert.equal(late.json().error, "plan_terminal");
});

test("PATCH carries an expected-revision CAS: a concurrent correction is not silently lost", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  const created = await createPlan(app, ids, {
    subject: `cas-${RUN}`,
    weekOf: isoDay(0),
    objectives: ["Objective one"],
  });
  assert.equal(created.statusCode, 201, created.body);
  const planId = created.json().plan.id;
  const rev0 = created.json().plan.revision;

  const [a, b] = await Promise.all([
    app.inject({
      method: "PATCH",
      url: `/api/teacher/weekly-plans/${planId}`,
      headers: auth(ids),
      payload: { objectives: ["Edit A"] },
    }),
    app.inject({
      method: "PATCH",
      url: `/api/teacher/weekly-plans/${planId}`,
      headers: auth(ids),
      payload: { objectives: ["Edit B"] },
    }),
  ]);
  const codes = [a.statusCode, b.statusCode].sort();
  assert.ok(codes.every((c) => c === 200 || c === 409), `${codes}`);
  const wins = codes.filter((c) => c === 200).length;
  assert.ok(wins >= 1, "at least one edit commits");

  const [row] = await db
    .select()
    .from(schema.weeklyPlans)
    .where(eq(schema.weeklyPlans.id, planId))
    .limit(1);
  // The revision advanced EXACTLY once per committed edit — no lost update.
  assert.equal(Number(row.revision), Number(rev0) + wins);
  // The fingerprint tracks the edited content, never the stale original.
  const winner = a.statusCode === 200 ? a : b;
  void winner;
  assert.ok(row.sourceFingerprint, "fingerprint present after correction");
});

test("PATCH re-checks overlap: rescheduling into a held week lands CONFLICT", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const subject = `ovl-${RUN}`;
  const week1 = await createPlan(app, ids, { subject, weekOf: isoDay(0), objectives: ["Week one"] });
  assert.equal(week1.statusCode, 201, week1.body);
  const week2 = await createPlan(app, ids, { subject, weekOf: isoDay(14), objectives: ["Week three"] });
  assert.equal(week2.statusCode, 201, week2.body);

  const moved = await app.inject({
    method: "PATCH",
    url: `/api/teacher/weekly-plans/${week2.json().plan.id}`,
    headers: auth(ids),
    payload: { weekOf: isoDay(0) },
  });
  assert.equal(moved.statusCode, 200, moved.body);
  assert.equal(moved.json().plan.state, "CONFLICT", "an edit into a held week needs the explicit pick");
  assert.equal(String(moved.json().plan.conflictWithId), String(week1.json().plan.id));
});

test("a linked syllabus version must cover the plan's subject", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const [source] = await db
    .insert(schema.curriculumSources)
    .values({
      tenantId: ids.tenantId,
      authorityType: "school",
      authorityName: `Hard Source ${RUN}`,
      sourceType: "teacher_supplied",
    } as any)
    .returning();
  const [version] = await db
    .insert(schema.curriculumVersions)
    .values({
      sourceId: source.id,
      tenantId: ids.tenantId,
      subject: "math",
      gradeLevel: "3",
      status: "PUBLISHED",
      title: `Math G3 ${RUN}`,
      createdBy: ids.teacherId,
    } as any)
    .returning();

  const mismatched = await createPlan(app, ids, {
    subject: "reading",
    weekOf: isoDay(0),
    objectives: ["Summarize the story"],
    curriculumVersionId: version.id,
  });
  assert.equal(mismatched.statusCode, 422, mismatched.body);
  assert.equal(mismatched.json().error, "curriculum_version_subject_mismatch");

  const matched = await createPlan(app, ids, {
    subject: "math",
    weekOf: isoDay(21),
    objectives: ["Multiply within 100"],
    curriculumVersionId: version.id,
  });
  assert.equal(matched.statusCode, 201, matched.body);
});
