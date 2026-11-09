/**
 * Redesign addendum C1/C8 (WS5 mobile) — family-svc, real Postgres.
 *
 *   - GET /api/family/teacher/calendar: time/duration/location per event with
 *     per-kind `coverage`; confirmed-empty `state`; a failed source is 503
 *     (never `{events: []}`).
 *   - GET /api/family/learners/:learnerId/voice/shared: `preview` always an
 *     object whose list fields are arrays, `previewErrors` naming any missing
 *     or malformed field; a failed read is a typed 503.
 *   - POST/PATCH /api/family/therapist/goals/...: canonical care-team write
 *     policy, Idempotency-Key required, OperationReceipt, exact replay, 409 on
 *     key reuse and on a stale `expectedUpdatedAt`, typed denials, 503.
 *   - GET /api/family/therapist/sessions `noteVersion` + typed 409 codes on
 *     the session-note write.
 *
 * WS5_FIXTURES=1 prints the captured payloads for docs/redesign/addendum/ws5-mobile.md.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
process.env.AIVO_FEATURE_LEARNER_VOICE ??= "true";

const fx = (label: string, body: unknown) => {
  if (process.env.WS5_FIXTURES === "1") console.log(`WS5_FIXTURE ${label} ${JSON.stringify(body)}`);
};

/** A db handle whose reads of the named tables throw, as during an outage of that read. */
function failingOn(real: any, tables: unknown[]): any {
  const wrapBuilder = (builder: any) =>
    new Proxy(builder, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === "from") {
          return (table: unknown, ...rest: unknown[]) => {
            if (tables.includes(table)) throw new Error("simulated read outage");
            return value.call(target, table, ...rest);
          };
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return new Proxy(real, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "select" || prop === "selectDistinct") return (...args: unknown[]) => wrapBuilder(value.apply(target, args));
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

let db: any;
let teardown: (() => Promise<void>) | null = null;
let app: any;
const brokenApps: any[] = [];

async function buildApp(handle: any) {
  const Fastify = (await import("fastify")).default;
  const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { registerLearnerVoiceRoutes } = await import("../src/routes/learner-voice.js");
  const { registerEngagementRoutes } = await import("../src/routes/engagement.js");
  const a = Fastify({ logger: false });
  (a as any).db = handle;
  await registerTeacherRoutes(a);
  await registerTherapistRoutes(a);
  await registerLearnerVoiceRoutes(a);
  await registerEngagementRoutes(a);
  await a.ready();
  return a;
}

async function brokenApp(tables: unknown[]) {
  const a = await buildApp(failingOn(db, tables));
  brokenApps.push(a);
  return a;
}

interface World {
  tenantId: string;
  learnerId: string;
  parent: { id: string; jwt: string };
  teacher: { id: string; jwt: string };
  therapist: { id: string; jwt: string };
  strangerTherapist: { id: string; jwt: string };
  emptyTeacher: { id: string; jwt: string };
}

async function seed(): Promise<World> {
  const s = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const tenantId = randomUUID();
  await db.insert(s.tenants).values({ id: tenantId, name: "WS5", slug: `ws5-${tenantId}` } as any);
  const mk = async (role: string, name: string) => {
    const id = randomUUID();
    await db.insert(s.users).values({ id, tenantId, name, email: `${id}@example.test`, role } as any);
    return { id, jwt: await signJWT({ sub: id, tenantId, role }, "10m") };
  };
  const parent = await mk("PARENT", "Pat Parent");
  const teacher = await mk("TEACHER", "Tess Teacher");
  const therapist = await mk("THERAPIST", "Theo Therapist");
  const strangerTherapist = await mk("THERAPIST", "Stranger Therapist");
  const emptyTeacher = await mk("TEACHER", "Empty Teacher");
  const learnerUser = await mk("LEARNER", "Ada");
  const learnerId = randomUUID();
  await db.insert(s.learners).values({ id: learnerId, tenantId, userId: learnerUser.id, name: "Ada Learner", parentId: parent.id } as any);
  await db.insert(s.learnerParents).values({ tenantId, learnerId, userId: parent.id, isPrimary: true, source: "primary_parent", status: "ACTIVE", acceptedAt: new Date() } as any);
  await db.insert(s.learnerTeachers).values({ tenantId, learnerId, teacherUserId: teacher.id, teacherEmail: `${teacher.id}@example.test`, invitedBy: parent.id, status: "ACCEPTED" } as any);
  await db.insert(s.learnerTherapists).values({ tenantId, learnerId, therapistUserId: therapist.id, therapistEmail: `${therapist.id}@example.test`, invitedBy: parent.id, status: "ACCEPTED" } as any);
  return { tenantId, learnerId, parent, teacher, therapist, strangerTherapist, emptyTeacher };
}

async function call(a: any, method: string, url: string, jwt: string, payload?: unknown, headers: Record<string, string> = {}) {
  const res = await a.inject({ method, url, headers: { authorization: `Bearer ${jwt}`, ...headers }, ...(payload !== undefined ? { payload } : {}) });
  return { status: res.statusCode, body: res.body ? res.json() : null, headers: res.headers };
}

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { provisionTestDatabase } = await import("@aivo/db");
  const provisioned = await provisionTestDatabase();
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
});

after(async () => {
  if (SKIP) return;
  for (const a of brokenApps) await a.close();
  await app?.close();
  await teardown?.();
});

test("pure: lesson duration is measured or null, never 0-as-unknown", async () => {
  const { lessonDurationMinutes } = await import("../src/routes/teacher.js");
  const start = new Date("2026-11-02T10:00:00Z");
  assert.equal(lessonDurationMinutes(start, new Date("2026-11-02T10:25:00Z"), 0), 25);
  assert.equal(lessonDurationMinutes(start, null, 600), 10);
  assert.equal(lessonDurationMinutes(start, null, 0), null);
  assert.equal(lessonDurationMinutes(start, null, null), null);
});

test("pure: share preview normalisation names missing and malformed fields", async () => {
  const { normalizeSharePreview } = await import("../src/routes/learner-voice.js");
  const whole = normalizeSharePreview("support_card", { strengths: [], preferences: ["a"], usefulSupports: [], requests: [] });
  assert.deepEqual(whole.previewErrors, []);
  const broken = normalizeSharePreview("support_card", { strengths: "oops", preferences: [] });
  assert.deepEqual(broken.preview.strengths, []);
  assert.deepEqual(broken.preview.usefulSupports, []);
  assert.deepEqual(broken.previewErrors, [
    { field: "strengths", code: "malformed" },
    { field: "usefulSupports", code: "missing" },
    { field: "requests", code: "missing" },
  ]);
  assert.deepEqual(normalizeSharePreview("support_card", null).previewErrors, [{ field: "*", code: "preview_unreadable" }]);
});

test("teacher calendar: time/duration/location, coverage, empty state, 503 fail-closed", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const w = await seed();
  const started = new Date(Date.now() - 3 * 3_600_000);
  const lessonDone = randomUUID();
  const lessonOpen = randomUUID();
  await db.insert(s.lessonSessions).values([
    { id: lessonDone, tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "math", startedAt: started, completedAt: new Date(started.getTime() + 25 * 60_000) },
    { id: lessonOpen, tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "math", startedAt: new Date(started.getTime() + 3_600_000) },
  ] as any);
  await db.insert(s.teacherParentInvites).values({
    tenantId: w.tenantId, teacherUserId: w.teacher.id, learnerId: w.learnerId, parentEmail: "pending@example.test",
    status: "PENDING", tokenHash: `ws5-${randomUUID()}`, expiresAt: new Date(Date.now() + 5 * 86_400_000),
  } as any);

  const res = await call(app, "GET", "/api/family/teacher/calendar", w.teacher.jwt);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.headers["cache-control"], "private, no-store");
  assert.equal(res.body.state, "ok");
  assert.ok(Date.parse(res.body.readAt));
  assert.deepEqual(res.body.coverage.map((c: any) => c.kind), ["iep", "meetings", "lessons"]);
  const done = res.body.events.find((e: any) => e.id === `lesson-${lessonDone}`);
  assert.equal(done.durationMinutes, 25);
  assert.equal(done.startsAt, started.toISOString());
  assert.equal(done.date, started.toISOString(), "legacy field unchanged");
  assert.equal(done.allDay, false);
  assert.equal(done.location, null);
  const open = res.body.events.find((e: any) => e.id === `lesson-${lessonOpen}`);
  assert.equal(open.durationMinutes, null, "an unfinished lesson has no measured duration");
  const invite = res.body.events.find((e: any) => e.kind === "meetings");
  assert.equal(invite.allDay, false);
  assert.equal(invite.durationMinutes, null);
  fx("teacher-calendar.ok", res.body);

  const empty = await call(app, "GET", "/api/family/teacher/calendar", w.emptyTeacher.jwt);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.events, []);
  assert.equal(empty.body.state, "empty");

  const broken = await brokenApp([s.teacherParentInvites]);
  const down = await call(broken, "GET", "/api/family/teacher/calendar", w.teacher.jwt);
  assert.equal(down.status, 503);
  assert.deepEqual(down.body, { error: "temporarily_unavailable", code: "temporarily_unavailable", source: "meetings", retryable: true });
  fx("teacher-calendar.503", down.body);
});

test("voice/shared: preview fields always arrays with previewErrors; typed denial; 503", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const w = await seed();
  const base = {
    tenantId: w.tenantId, learnerId: w.learnerId, subjectKind: "support_card", audience: "guardians",
    audienceUserIds: [w.parent.id], status: "active", createdByKind: "learner", createdByUserId: w.parent.id,
  };
  await db.insert(s.learnerVoiceShares).values([
    { ...base, subjectId: randomUUID(), clientRequestId: `ws5-a-${randomUUID()}`, preview: { kind: "support_card", revision: 1, strengths: [{ key: "drawing", expression: null }], preferences: [], usefulSupports: [], requests: [] }, createdAt: new Date(Date.now() - 1000) },
    { ...base, subjectId: randomUUID(), clientRequestId: `ws5-b-${randomUUID()}`, preview: { kind: "support_card", revision: 2, strengths: "not-a-list", requests: [] } },
  ] as any);

  const url = `/api/family/learners/${w.learnerId}/voice/shared`;
  const res = await call(app, "GET", url, w.parent.jwt);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.state, "ok");
  assert.ok(Date.parse(res.body.readAt));
  assert.equal(res.body.shares.length, 2);
  for (const share of res.body.shares) {
    for (const field of ["strengths", "preferences", "usefulSupports", "requests"]) assert.ok(Array.isArray(share.preview[field]), field);
    assert.ok(Array.isArray(share.previewErrors));
  }
  const broken = res.body.shares.find((x: any) => x.preview.revision === 2);
  assert.deepEqual(broken.previewErrors, [
    { field: "strengths", code: "malformed" },
    { field: "preferences", code: "missing" },
    { field: "usefulSupports", code: "missing" },
  ]);
  fx("voice-shared.ok", res.body);

  const denied = await call(app, "GET", url, w.strangerTherapist.jwt);
  assert.equal(denied.status, 403);
  assert.equal(denied.body.error.code, "relationship_required");

  const down = await call(await brokenApp([s.learnerVoiceShares]), "GET", url, w.parent.jwt);
  assert.equal(down.status, 503);
  assert.equal(down.body.error.code, "temporarily_unavailable");
  assert.equal(down.body.error.retryable, true);
  fx("voice-shared.503", down.body);
});

test("therapist goals: receipt, idempotent replay, key reuse 409, version 409, typed denials, 503", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const w = await seed();
  // A parent-invited therapist has NO goal-write authority by default; the
  // parent grants it explicitly (the "Clinical (full)" preset).
  const [grant] = await db
    .insert(s.learnerAccessGrants)
    .values({ tenantId: w.tenantId, learnerId: w.learnerId, grantedBy: w.parent.id, userId: w.therapist.id, relationship: "parent_invited_therapist", invitationSource: "parent_invited", status: "ACCEPTED" } as any)
    .returning();
  for (const permissionKey of ["therapist.goals.view", "therapist.goals.write"]) {
    await db.insert(s.accessGrantPermissions).values({ grantId: grant.id, permissionKey, grantedBy: w.parent.id, sensitiveCategory: permissionKey.endsWith(".write") ? "clinical" : null } as any);
  }
  const url = `/api/family/therapist/goals/${w.learnerId}`;
  const body = { goalText: "Produce /s/ in initial position with 80% accuracy", domain: "speech", baseline: "40%", targetCriteria: "80% over 3 sessions" };

  const noKey = await call(app, "POST", url, w.therapist.jwt, body);
  assert.equal(noKey.status, 400);
  assert.equal(noKey.body.code, "idempotency_key_required");

  const key = `ws5-goal-${randomUUID()}`;
  const created = await call(app, "POST", url, w.therapist.jwt, body, { "idempotency-key": key });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const { goal, receipt } = created.body;
  assert.equal(goal.title, body.goalText);
  assert.equal(goal.currentProgress, null, "no invented progress");
  assert.deepEqual(Object.keys(receipt).sort(), ["actor", "at", "auditRef", "auditStatus", "operationId", "result"]);
  assert.deepEqual(receipt.actor, { id: w.therapist.id, displayName: "Theo Therapist" });
  assert.equal(receipt.result, "ok");
  assert.equal(receipt.auditStatus, "confirmed");
  const [auditRow] = await db.select().from(s.auditEvents).where(eq(s.auditEvents.id, receipt.auditRef));
  assert.equal(auditRow.eventType, "THERAPY_GOAL_CREATED");
  const [opRow] = await db.select().from(s.operationReceipts).where(eq(s.operationReceipts.operationId, receipt.operationId));
  assert.equal(opRow.actionKey, "therapist.goal.create");
  fx("therapist-goal.create.201", created.body);

  const replay = await call(app, "POST", url, w.therapist.jwt, body, { "idempotency-key": key });
  assert.equal(replay.status, 201);
  assert.equal(replay.headers["idempotent-replay"], "true");
  assert.deepEqual(replay.body, created.body);
  const goals = await db.select().from(s.therapyGoals).where(eq(s.therapyGoals.learnerId, w.learnerId));
  assert.equal(goals.length, 1, "a replay writes nothing");

  const reused = await call(app, "POST", url, w.therapist.jwt, { ...body, goalText: "Different" }, { "idempotency-key": key });
  assert.equal(reused.status, 409);
  assert.equal(reused.body.code, "idempotency_key_reused");
  fx("therapist-goal.key-reused.409", reused.body);

  const mismatch = await call(app, "POST", url, w.therapist.jwt, { ...body, operationId: "other" }, { "idempotency-key": `k-${randomUUID()}` });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.body.code, "idempotency_key_mismatch");

  const invalid = await call(app, "POST", url, w.therapist.jwt, { goalText: "" }, { "idempotency-key": `k-${randomUUID()}` });
  assert.equal(invalid.status, 422);
  assert.equal(invalid.body.code, "invalid_goal_text");

  // Teachers are excluded by the clinical write policy; an unrelated therapist has no grant.
  const teacher = await call(app, "POST", url, w.teacher.jwt, body, { "idempotency-key": `k-${randomUUID()}` });
  assert.equal(teacher.status, 403);
  assert.equal(typeof teacher.body.code, "string");
  const stranger = await call(app, "POST", url, w.strangerTherapist.jwt, body, { "idempotency-key": `k-${randomUUID()}` });
  assert.equal(stranger.status, 403);
  assert.equal(typeof stranger.body.code, "string");
  fx("therapist-goal.denied.403", stranger.body);

  // Update: the current version applies; a stale one is a typed 409 with the current goal.
  const patchUrl = `${url}/${goal.id}`;
  const updated = await call(app, "PATCH", patchUrl, w.therapist.jwt, { expectedUpdatedAt: goal.updatedAt, currentProgress: "55%" }, { "idempotency-key": `p-${randomUUID()}` });
  assert.equal(updated.status, 200, JSON.stringify(updated.body));
  assert.equal(updated.body.goal.currentProgress, "55%");
  assert.notEqual(updated.body.goal.updatedAt, goal.updatedAt);
  fx("therapist-goal.update.200", updated.body);

  const stale = await call(app, "PATCH", patchUrl, w.therapist.jwt, { expectedUpdatedAt: goal.updatedAt, status: "completed" }, { "idempotency-key": `p-${randomUUID()}` });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, "goal_version_conflict");
  assert.equal(stale.body.current.currentProgress, "55%");
  assert.equal(stale.body.current.updatedAt, updated.body.goal.updatedAt);
  fx("therapist-goal.stale.409", stale.body);

  const missing = await call(app, "PATCH", `${url}/${randomUUID()}`, w.therapist.jwt, { expectedUpdatedAt: goal.updatedAt, status: "completed" }, { "idempotency-key": `p-${randomUUID()}` });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, "goal_not_found");

  const noVersion = await call(app, "PATCH", patchUrl, w.therapist.jwt, { status: "completed" }, { "idempotency-key": `p-${randomUUID()}` });
  assert.equal(noVersion.status, 422);
  assert.equal(noVersion.body.code, "expected_updated_at_required");

  // The new goal is visible to the existing read.
  const read = await call(app, "GET", url, w.therapist.jwt);
  assert.equal(read.status, 200);
  assert.equal(read.body[0].id, goal.id);

  const down = await call(await brokenApp([s.users]), "POST", url, w.therapist.jwt, body, { "idempotency-key": `k-${randomUUID()}` });
  assert.equal(down.status, 503);
  assert.equal(down.body.code, "temporarily_unavailable");
  fx("therapist-goal.503", down.body);
});

test("therapist sessions: noteVersion on the list; typed version_conflict on the note write", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const w = await seed();
  const [link] = await db.select().from(s.learnerTherapists).where(eq(s.learnerTherapists.therapistUserId, w.therapist.id));
  const sessionId = randomUUID();
  await db.insert(s.therapySessions).values({ id: sessionId, tenantId: w.tenantId, learnerId: w.learnerId, therapistId: link.id, sessionDate: new Date(Date.now() - 86_400_000), duration: "30 min" } as any);

  const before = await call(app, "GET", "/api/family/therapist/sessions", w.therapist.jwt);
  assert.equal(before.status, 200);
  assert.equal(before.body.find((x: any) => x.id === sessionId).noteVersion, null);

  const filed = await call(app, "POST", "/api/family/therapist/session-notes", w.therapist.jwt, { sessionId, learnerId: w.learnerId, body: "Worked on /s/.", state: "final", clientRequestId: `n-${randomUUID()}` });
  assert.equal(filed.status, 201, JSON.stringify(filed.body));

  const after_ = await call(app, "GET", "/api/family/therapist/sessions", w.therapist.jwt);
  assert.equal(after_.body.find((x: any) => x.id === sessionId).noteVersion, 1);
  fx("therapist-sessions.ok", after_.body.filter((x: any) => x.id === sessionId));

  const stale = await call(app, "POST", "/api/family/therapist/session-notes", w.therapist.jwt, { sessionId, learnerId: w.learnerId, body: "Amended.", state: "final", baseVersion: 3, clientRequestId: `n-${randomUUID()}` });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error, "version_conflict");
  assert.equal(stale.body.code, "version_conflict");
  assert.equal(stale.body.currentVersion, 1);
  fx("therapist-session-note.409", stale.body);
});

test("pure: trend is stated only when both weeks have a value", async () => {
  const { trendOf, measuredMinutes } = await import("../src/routes/engagement.js");
  assert.equal(trendOf(3, 1), "up");
  assert.equal(trendOf(1, 3), "down");
  assert.equal(trendOf(2, 2), "flat");
  assert.equal(trendOf(null, 2), null);
  const start = new Date("2026-11-02T10:00:00Z");
  assert.equal(measuredMinutes({ startedAt: start, completedAt: new Date("2026-11-02T10:30:00Z"), durationSeconds: 0 }), 30);
  assert.equal(measuredMinutes({ startedAt: start, completedAt: null, durationSeconds: 0 }), null);
});

test("engagement: measured aggregates + trend, estimate flag, typed denial, 503", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const w = await seed();
  const url = `/api/family/learners/${w.learnerId}/engagement`;

  const fresh = await call(app, "GET", url, w.parent.jwt);
  assert.equal(fresh.status, 200, JSON.stringify(fresh.body));
  assert.equal(fresh.body.minutesTodayIsEstimate, true);
  assert.equal(fresh.body.aggregates.minutes.thisWeek, null, "no measured session is null, not 0");
  assert.equal(fresh.body.aggregates.trend.lessonsCompleted, null);
  assert.equal(fresh.body.aggregates.trend.trendReason, "insufficient_history");
  assert.equal(fresh.body.aggregates.sourceAsOf, null);

  const day = 86_400_000;
  const at = (daysAgo: number) => new Date(Date.now() - daysAgo * day);
  await db.insert(s.lessonSessions).values([
    // this week: two completed (20 + 10 min) + one unfinished
    { tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "math", startedAt: at(1), completedAt: new Date(at(1).getTime() + 20 * 60_000) },
    { tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "math", startedAt: at(2), completedAt: new Date(at(2).getTime() + 10 * 60_000) },
    { tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "math", startedAt: at(3) },
    // previous week: one completed (15 min)
    { tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "math", startedAt: at(9), completedAt: new Date(at(9).getTime() + 15 * 60_000) },
  ] as any);

  const res = await call(app, "GET", url, w.parent.jwt);
  assert.equal(res.status, 200);
  const agg = res.body.aggregates;
  assert.equal(agg.sessions.thisWeek, 3);
  assert.equal(agg.lessonsCompleted.thisWeek, 2);
  assert.equal(agg.lessonsCompleted.previousWeek, 1);
  assert.equal(agg.minutes.thisWeek, 30);
  assert.equal(agg.minutes.previousWeek, 15);
  assert.deepEqual(agg.minutes.unmeasuredSessions, { thisWeek: 1, previousWeek: 0 });
  assert.equal(agg.trend.lessonsCompleted, "up");
  assert.equal(agg.trend.minutes, "up");
  assert.equal(agg.trend.trendReason, null);
  assert.ok(agg.sourceAsOf);
  for (const key of ["currentStreakDays", "stars", "minutesToday", "lessonsToday", "week"]) assert.ok(key in res.body, `legacy ${key} kept`);
  fx("engagement.ok", res.body);

  const denied = await call(app, "GET", url, w.strangerTherapist.jwt);
  assert.equal(denied.status, 403);
  assert.equal(typeof denied.body.code, "string");

  const down = await call(await brokenApp([s.lessonSessions]), "GET", url, w.parent.jwt);
  assert.equal(down.status, 503);
  assert.equal(down.body.code, "temporarily_unavailable");
  fx("engagement.503", down.body);
});
