/**
 * Round 2 / D2 — family-svc, real Postgres.
 *
 *   - GET /api/family/learners/:learnerId/weekly-highlights: facts only
 *     (source + id + timestamp + label key), the week in the VIEWER's zone,
 *     unmeasured → null with a reason, canonical-policy typed denials
 *     (caregiver without a grant, stranger), goal tier withheld from a
 *     progress-only grant, 503 fail-closed.
 *   - /api/family/handoffs: mint → complete → read, single use, expiry,
 *     cancel, wrong principal refused (404), idempotent mint and completion,
 *     typed validation and scope denials.
 *
 * D2_FIXTURES=1 prints the captured payloads for
 * docs/redesign/round2/d2-highlights-handoff-export.md.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const fx = (label: string, body: unknown) => {
  if (process.env.D2_FIXTURES === "1") console.log(`D2_FIXTURE ${label} ${JSON.stringify(body)}`);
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
      if (prop === "select" || prop === "selectDistinct" || prop === "selectDistinctOn") {
        return (...args: unknown[]) => wrapBuilder(value.apply(target, args));
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

let db: any;
let teardown: (() => Promise<void>) | null = null;
let app: any;
const extraApps: any[] = [];

async function buildApp(handle: any) {
  const Fastify = (await import("fastify")).default;
  const { registerWeeklyHighlightsRoutes } = await import("../src/routes/weekly-highlights.js");
  const { registerWebHandoffRoutes } = await import("../src/routes/web-handoffs.js");
  const a = Fastify({ logger: false });
  (a as any).db = handle;
  await registerWeeklyHighlightsRoutes(a);
  await registerWebHandoffRoutes(a);
  await a.ready();
  return a;
}

interface Principal { id: string; jwt: string }
interface World {
  tenantId: string;
  learnerId: string;
  emptyLearnerId: string;
  parent: Principal;
  teacher: Principal;
  otherTeacher: Principal;
  therapist: Principal;
  caregiverNoGrant: Principal;
  caregiverProgressOnly: Principal;
  strangerParent: Principal;
}

async function seed(opts: { parentTimeZone?: string | null } = {}): Promise<World> {
  const s = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const tenantId = randomUUID();
  await db.insert(s.tenants).values({ id: tenantId, name: "D2", slug: `d2-${tenantId}` } as any);
  const mk = async (role: string, name: string, extra: Record<string, unknown> = {}) => {
    const id = randomUUID();
    await db.insert(s.users).values({ id, tenantId, name, email: `${id}@example.test`, role, ...extra } as any);
    return { id, jwt: await signJWT({ sub: id, tenantId, role }, "10m") };
  };
  const parent = await mk("PARENT", "Pat Parent", opts.parentTimeZone ? { timezone: opts.parentTimeZone } : {});
  const teacher = await mk("TEACHER", "Tess Teacher");
  const otherTeacher = await mk("TEACHER", "Other Teacher");
  const therapist = await mk("THERAPIST", "Theo Therapist");
  const caregiverNoGrant = await mk("CAREGIVER", "Cal NoGrant");
  const caregiverProgressOnly = await mk("CAREGIVER", "Cara Progress");
  const strangerParent = await mk("PARENT", "Stranger Parent");
  const learnerUser = await mk("LEARNER", "Ada");
  const learnerId = randomUUID();
  const emptyLearnerId = randomUUID();
  const emptyUser = await mk("LEARNER", "Bo");
  await db.insert(s.learners).values([
    { id: learnerId, tenantId, userId: learnerUser.id, name: "Ada Learner", parentId: parent.id },
    { id: emptyLearnerId, tenantId, userId: emptyUser.id, name: "Bo Learner", parentId: parent.id },
  ] as any);
  await db.insert(s.learnerTeachers).values({ tenantId, learnerId, teacherUserId: teacher.id, teacherEmail: `${teacher.id}@example.test`, invitedBy: parent.id, status: "ACCEPTED" } as any);
  await db.insert(s.learnerTherapists).values({ tenantId, learnerId, therapistUserId: therapist.id, therapistEmail: `${therapist.id}@example.test`, invitedBy: parent.id, status: "ACCEPTED" } as any);
  // A caregiver grant that carries progress but NOT goals.
  const [grant] = await db
    .insert(s.learnerAccessGrants)
    .values({ tenantId, learnerId, grantedBy: parent.id, userId: caregiverProgressOnly.id, relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED" } as any)
    .returning();
  await db.insert(s.accessGrantPermissions).values({ grantId: grant.id, permissionKey: "caregiver.progress.view", grantedBy: parent.id } as any);
  return { tenantId, learnerId, emptyLearnerId, parent, teacher, otherTeacher, therapist, caregiverNoGrant, caregiverProgressOnly, strangerParent };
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
  for (const a of extraApps) await a.close();
  await app?.close();
  await teardown?.();
});

// ─────────────────────────────────────────────────────────────────────────────
// Weekly highlights
// ─────────────────────────────────────────────────────────────────────────────

test("pure: the week is Monday→Monday in the viewer's zone, DST-correct", async () => {
  const { weekRangeInZone } = await import("../src/routes/weekly-highlights.js");
  // 2026-11-02T03:00Z is Monday in UTC but still Sunday evening in Los Angeles.
  const at = new Date("2026-11-02T03:00:00Z");
  const utc = weekRangeInZone(at, "UTC");
  assert.equal(utc.start.toISOString(), "2026-11-02T00:00:00.000Z");
  assert.equal(utc.endExclusive.toISOString(), "2026-11-09T00:00:00.000Z");
  const la = weekRangeInZone(at, "America/Los_Angeles");
  // Monday 2026-10-26 00:00 PDT (UTC-7) → Monday 2026-11-02 00:00 PST (UTC-8): 169 hours.
  assert.equal(la.start.toISOString(), "2026-10-26T07:00:00.000Z");
  assert.equal(la.endExclusive.toISOString(), "2026-11-02T08:00:00.000Z");
  const auckland = weekRangeInZone(at, "Pacific/Auckland");
  assert.equal(auckland.start.toISOString(), "2026-11-01T11:00:00.000Z");
});

test("pure: skill names come from the canonical skill graphs; unknown ids stay null", async () => {
  const { canonicalSkill } = await import("../src/routes/weekly-highlights.js");
  assert.equal(typeof canonicalSkill("ccss-math.K.CC.A.1")?.title, "string");
  assert.equal(canonicalSkill("not-a-real-skill"), null);
});

test("highlights: facts only, viewer-zone week boundary, newly mastered only, goal tier", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { weekRangeInZone, canonicalSkill } = await import("../src/routes/weekly-highlights.js");
  const tz = "America/Los_Angeles";
  const w = await seed({ parentTimeZone: tz });
  const week = weekRangeInZone(new Date(), tz);
  const inside = (mins: number) => new Date(week.start.getTime() + mins * 60_000);
  const before = (mins: number) => new Date(week.start.getTime() - mins * 60_000);

  const lessonIn = randomUUID();
  const lessonBefore = randomUUID();
  const lessonOpen = randomUUID();
  await db.insert(s.lessonSessions).values([
    { id: lessonIn, tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "math", startedAt: inside(1), completedAt: inside(21), status: "COMPLETED" },
    // Completed one minute before the viewer's Monday midnight: last week.
    { id: lessonBefore, tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "ela", startedAt: before(30), completedAt: before(1), status: "COMPLETED" },
    { id: lessonOpen, tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "math", startedAt: inside(30) },
  ] as any);

  const known = "ccss-math.K.CC.A.1";
  const evidence = (skillId: string, outcome: string, at: Date) => ({
    id: randomUUID(), tenantId: w.tenantId, learnerId: w.learnerId, lessonSessionId: lessonIn, subjectKey: "math",
    skillId, supportLevel: 0, attempted: 4, correct: 4, outcome, createdAt: at,
  });
  const firstMastery = evidence(known, "mastered_independent", inside(15));
  await db.insert(s.adaptiveMasteryEvidence).values([
    evidence(known, "emerging", before(60)),
    firstMastery,
    evidence(known, "mastered_independent", inside(25)), // re-confirmation, not a second highlight
    evidence("d2.old-skill", "mastered_with_support", before(120)), // mastered last week …
    evidence("d2.old-skill", "mastered_independent", inside(26)), // … re-confirmed this week: NOT newly mastered
    evidence("d2.unknown-skill", "mastered_with_support", inside(27)), // newly mastered, not in the graphs
    evidence("d2.emerging", "emerging", inside(28)),
  ] as any);

  await db.insert(s.learnerStreaks).values({ learnerId: w.learnerId, currentStreak: 4, longestStreak: 9, lastActiveDate: "2026-11-01", updatedAt: inside(5) } as any);

  const [goal] = await db
    .insert(s.therapyGoals)
    .values({ tenantId: w.tenantId, learnerId: w.learnerId, goalText: "Initiate peer greetings", domain: "social" } as any)
    .returning();
  const measurement = (at: Date, value: number) => ({
    tenantId: w.tenantId, learnerId: w.learnerId, goalId: goal.id, domain: "social", measureKind: "frequency",
    value, unit: "count", direction: "increase", evidenceChannel: "independent", occurredAt: at,
  });
  await db.insert(s.goalProgressMeasurements).values([measurement(inside(40), 3), measurement(before(5), 1)] as any);

  const res = await call(app, "GET", `/api/family/learners/${w.learnerId}/weekly-highlights`, w.parent.jwt);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const b = res.body;
  fx("highlights.200", b);
  assert.equal(b.contract, "learner-weekly-highlights.v1");
  assert.equal(b.window.timeZone, tz);
  assert.equal(b.window.timeZoneSource, "user_profile");
  assert.equal(b.window.start, week.start.toISOString());
  assert.equal(b.window.weekStartsOn, "monday");
  assert.equal(typeof b.readAt, "string");

  // Lessons: the in-week completion only (not last week's, not the open one).
  assert.equal(b.facts.lessonsCompleted.count, 1);
  assert.deepEqual(b.facts.lessonsCompleted.items.map((i: any) => i.sourceId), [lessonIn]);
  const lesson = b.facts.lessonsCompleted.items[0];
  assert.equal(lesson.source, "lesson_sessions");
  assert.equal(lesson.at, inside(21).toISOString());
  assert.equal(lesson.labelKey, "highlights.lessonCompleted");

  // Skills: first mastery in the window only; names from the graphs or null.
  const skills = b.facts.skillsMastered.items;
  assert.equal(b.facts.skillsMastered.count, 2);
  assert.deepEqual(skills.map((i: any) => i.skillId), [known, "d2.unknown-skill"]);
  assert.equal(skills[0].sourceId, firstMastery.id);
  assert.equal(skills[0].at, inside(15).toISOString());
  assert.equal(skills[0].skillName, canonicalSkill(known)!.title);
  assert.equal(skills[0].skillNameSource, "skill_graph");
  assert.equal(skills[1].skillName, null);
  assert.equal(skills[1].skillNameSource, null);
  assert.equal(b.facts.governedSkillsMastered.count, 1);
  assert.deepEqual(b.facts.governedSkillsMastered.items.map((i: any) => i.skillId), [known]);

  // Streak as recorded.
  assert.equal(b.facts.streak.currentDays, 4);
  assert.equal(b.facts.streak.longestDays, 9);
  assert.equal(b.facts.streak.source, "learner_streaks");
  assert.equal(b.facts.streak.at, inside(5).toISOString());

  // Goal progress: the owner holds the goal tier; only the in-week measurement.
  assert.equal(b.facts.goalProgress.count, 1);
  assert.equal(b.facts.goalProgress.items[0].goalId, goal.id);
  assert.equal(b.facts.goalProgress.items[0].at, inside(40).toISOString());
  assert.deepEqual(b.notMeasured, []);
  assert.equal(b.sourceAsOf, inside(40).toISOString());

  // No generated prose anywhere: every item is labelled by a key, never a sentence.
  const items = [...b.facts.lessonsCompleted.items, ...skills, b.facts.streak, ...b.facts.goalProgress.items];
  for (const item of items) {
    assert.match(item.labelKey, /^highlights\.[a-zA-Z]+$/);
    assert.ok(item.source && item.sourceId && item.at, "every item names its source row and time");
    for (const k of ["text", "message", "summary", "title", "description"]) assert.equal(item[k], undefined);
  }

  // A `?tz=` hint does not override the viewer's stored zone.
  const hinted = await call(app, "GET", `/api/family/learners/${w.learnerId}/weekly-highlights?tz=Pacific/Auckland`, w.parent.jwt);
  assert.equal(hinted.body.window.timeZone, tz);

  // A progress-only caregiver grant reads the progress facts but not the goal tier.
  const cg = await call(app, "GET", `/api/family/learners/${w.learnerId}/weekly-highlights`, w.caregiverProgressOnly.jwt);
  assert.equal(cg.status, 200, JSON.stringify(cg.body));
  // The caregiver has no stored zone, so their week is the UTC week: the lesson
  // completed one minute before LOS ANGELES' Monday midnight is inside it
  // whenever the UTC week has already started by then.
  const utcWeek = weekRangeInZone(new Date(), "UTC");
  const inUtcWeek = (d: Date) => d >= utcWeek.start && d < utcWeek.endExclusive;
  assert.equal(cg.body.facts.lessonsCompleted.count, [inside(21), before(1)].filter(inUtcWeek).length);
  assert.equal(cg.body.facts.goalProgress, null);
  assert.deepEqual(cg.body.notMeasured, [{ fact: "goalProgress", reason: "not_permitted" }]);
  // No stored zone and no hint: UTC, and the response says so.
  assert.equal(cg.body.window.timeZone, "UTC");
  assert.equal(cg.body.window.timeZoneSource, "fallback_utc");
});

test("highlights: the viewer's zone decides the boundary (same rows, different zone)", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { weekRangeInZone } = await import("../src/routes/weekly-highlights.js");
  const w = await seed({ parentTimeZone: "Pacific/Kiritimati" }); // UTC+14
  const kiri = weekRangeInZone(new Date(), "Pacific/Kiritimati");
  const utc = weekRangeInZone(new Date(), "UTC");
  // A completion inside Kiritimati's week but before the UTC week's start, when those differ.
  const at = new Date(Math.max(kiri.start.getTime(), utc.start.getTime() - 13 * 3_600_000) + 60_000);
  await db.insert(s.lessonSessions).values({ id: randomUUID(), tenantId: w.tenantId, learnerId: w.learnerId, tutorSku: "nova", subject: "math", startedAt: at, completedAt: at } as any);
  const inKiri = at >= kiri.start && at < kiri.endExclusive;
  const inUtc = at >= utc.start && at < utc.endExclusive;
  const parentView = await call(app, "GET", `/api/family/learners/${w.learnerId}/weekly-highlights`, w.parent.jwt);
  assert.equal(parentView.body.facts.lessonsCompleted.count, inKiri ? 1 : 0);
  // The teacher has no stored zone → UTC week.
  const teacherView = await call(app, "GET", `/api/family/learners/${w.learnerId}/weekly-highlights`, w.teacher.jwt);
  assert.equal(teacherView.status, 200);
  assert.equal(teacherView.body.facts.lessonsCompleted.count, inUtc ? 1 : 0);
  if (inKiri !== inUtc) assert.notEqual(parentView.body.facts.lessonsCompleted.count, teacherView.body.facts.lessonsCompleted.count);
});

test("highlights: unmeasured facts are null with a reason, never zero", { skip: SKIP }, async () => {
  const w = await seed();
  const res = await call(app, "GET", `/api/family/learners/${w.emptyLearnerId}/weekly-highlights`, w.parent.jwt);
  assert.equal(res.status, 200);
  fx("highlights.200.unmeasured", res.body);
  assert.deepEqual(res.body.facts, {
    lessonsCompleted: null,
    skillsMastered: null,
    governedSkillsMastered: null,
    streak: null,
    goalProgress: null,
  });
  assert.deepEqual(res.body.notMeasured, [
    { fact: "lessonsCompleted", reason: "no_lesson_records" },
    { fact: "skillsMastered", reason: "no_mastery_evidence" },
    { fact: "streak", reason: "no_streak_record" },
    { fact: "goalProgress", reason: "no_goals" },
  ]);
  assert.equal(res.body.sourceAsOf, null);
});

test("highlights: typed denials through the canonical policy", { skip: SKIP }, async () => {
  const w = await seed();
  const noGrant = await call(app, "GET", `/api/family/learners/${w.learnerId}/weekly-highlights`, w.caregiverNoGrant.jwt);
  assert.equal(noGrant.status, 403);
  assert.equal(typeof noGrant.body.code, "string");
  fx("highlights.403", noGrant.body);
  const stranger = await call(app, "GET", `/api/family/learners/${w.learnerId}/weekly-highlights`, w.strangerParent.jwt);
  assert.equal(stranger.status, 403);
  assert.equal(typeof stranger.body.code, "string");
  // Unknown learner answers exactly like an unrelated one.
  const unknown = await call(app, "GET", `/api/family/learners/${randomUUID()}/weekly-highlights`, w.strangerParent.jwt);
  assert.deepEqual(unknown.body, stranger.body);
  const anon = await app.inject({ method: "GET", url: `/api/family/learners/${w.learnerId}/weekly-highlights` });
  assert.equal(anon.statusCode, 401);
});

test("highlights: a source that cannot be read is 503, never an empty success", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const w = await seed();
  const broken = await buildApp(failingOn(db, [s.adaptiveMasteryEvidence]));
  extraApps.push(broken);
  const res = await call(broken, "GET", `/api/family/learners/${w.learnerId}/weekly-highlights`, w.parent.jwt);
  assert.equal(res.status, 503);
  assert.equal(res.body.code, "temporarily_unavailable");
  assert.equal(res.body.retryable, true);
  fx("highlights.503", res.body);
});

// ─────────────────────────────────────────────────────────────────────────────
// Web hand-offs
// ─────────────────────────────────────────────────────────────────────────────

const RECEIPT_KEYS = [
  "operationId", "actionKey", "actor", "impersonator", "at", "result", "auditStatus", "auditRef",
  "reason", "reference", "deliveryStatus", "resource", "scope", "receiptPath",
].sort();

function mintBody(w: World, extra: Record<string, unknown> = {}) {
  return {
    purpose: "quiz_submission_review",
    targetPath: `/teacher/quizzes/quiz-1/submissions/sub-9?learner=${w.learnerId}`,
    learnerId: w.learnerId,
    ...extra,
  };
}

test("hand-off: mint → complete → read, with receipts and idempotent replays", { skip: SKIP }, async () => {
  const w = await seed();
  const key = randomUUID();
  const minted = await call(app, "POST", "/api/family/handoffs", w.teacher.jwt, mintBody(w), { "idempotency-key": key });
  assert.equal(minted.status, 201, JSON.stringify(minted.body));
  fx("handoff.mint.201", minted.body);
  const h = minted.body.handoff;
  assert.equal(h.state, "pending");
  assert.equal(h.learnerId, w.learnerId);
  assert.equal(h.webPath, `/teacher/quizzes/quiz-1/submissions/sub-9?learner=${w.learnerId}&handoff=${h.id}`);
  assert.ok(new Date(h.expiresAt).getTime() - new Date(h.createdAt).getTime() === 30 * 60_000);
  assert.deepEqual(Object.keys(minted.body.receipt).sort(), RECEIPT_KEYS);
  assert.equal(minted.body.receipt.actionKey, "web_handoff.create");
  assert.equal(minted.body.receipt.actor.displayName, "Tess Teacher");
  assert.equal(minted.body.receipt.auditStatus, "confirmed");

  // Same key + same body → the exact original response.
  const replay = await call(app, "POST", "/api/family/handoffs", w.teacher.jwt, mintBody(w), { "idempotency-key": key });
  assert.equal(replay.status, 201);
  assert.equal(replay.headers["idempotent-replay"], "true");
  assert.deepEqual(replay.body, minted.body);
  // Same key + different body → 409, nothing written.
  const reused = await call(app, "POST", "/api/family/handoffs", w.teacher.jwt, mintBody(w, { targetPath: "/teacher/quizzes/quiz-2/submissions/sub-1?learner=" + w.learnerId }), { "idempotency-key": key });
  assert.equal(reused.status, 409);
  assert.equal(reused.body.code, "idempotency_key_reused");

  const polled = await call(app, "GET", `/api/family/handoffs/${h.id}`, w.teacher.jwt);
  assert.equal(polled.status, 200);
  assert.equal(polled.body.handoff.state, "pending");
  assert.equal(polled.body.handoff.receipt, null);

  // The web app completes it as the same principal.
  const done = await call(app, "POST", `/api/family/handoffs/${h.id}/complete`, w.teacher.jwt, { outcome: "succeeded", resultRef: { type: "quiz_submission", id: "sub-9" } });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  fx("handoff.complete.200", done.body);
  assert.equal(done.body.handoff.state, "completed");
  assert.deepEqual(done.body.handoff.completion.resultRef, { type: "quiz_submission", id: "sub-9" });
  assert.equal(done.body.handoff.completion.outcome, "succeeded");
  assert.equal(done.body.receipt.actionKey, "web_handoff.complete");
  assert.deepEqual(done.body.handoff.receipt, done.body.receipt);

  // Completion is idempotent on the hand-off; a different completion is refused.
  const again = await call(app, "POST", `/api/family/handoffs/${h.id}/complete`, w.teacher.jwt, { outcome: "succeeded", resultRef: { type: "quiz_submission", id: "sub-9" } });
  assert.equal(again.status, 200);
  assert.equal(again.headers["idempotent-replay"], "true");
  assert.deepEqual(again.body, done.body);
  const different = await call(app, "POST", `/api/family/handoffs/${h.id}/complete`, w.teacher.jwt, { outcome: "failed" });
  assert.equal(different.status, 409);
  assert.equal(different.body.code, "handoff_already_completed");
  fx("handoff.complete.409", different.body);

  // The mobile poll now carries the completion receipt.
  const read = await call(app, "GET", `/api/family/handoffs/${h.id}`, w.teacher.jwt);
  assert.equal(read.body.handoff.state, "completed");
  assert.deepEqual(read.body.handoff.receipt, done.body.receipt);
  fx("handoff.read.200", read.body);
  // A completed hand-off cannot be cancelled.
  const cancelLate = await call(app, "POST", `/api/family/handoffs/${h.id}/cancel`, w.teacher.jwt);
  assert.equal(cancelLate.status, 409);
  assert.equal(cancelLate.body.code, "handoff_already_completed");

  // Exactly one completion receipt and one audit row per transition.
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const receipts = await db.select().from(s.operationReceipts).where(eq(s.operationReceipts.resourceId, h.id));
  assert.deepEqual(receipts.map((r: any) => r.actionKey).sort(), ["web_handoff.complete", "web_handoff.create"]);
});

test("hand-off: wrong principal is refused with the unknown-id answer", { skip: SKIP }, async () => {
  const w = await seed();
  const minted = await call(app, "POST", "/api/family/handoffs", w.teacher.jwt, mintBody(w), { "idempotency-key": randomUUID() });
  const id = minted.body.handoff.id;
  for (const [method, url, payload] of [
    ["GET", `/api/family/handoffs/${id}`, undefined],
    ["POST", `/api/family/handoffs/${id}/complete`, { outcome: "succeeded" }],
    ["POST", `/api/family/handoffs/${id}/cancel`, undefined],
  ] as const) {
    const res = await call(app, method, url, w.otherTeacher.jwt, payload);
    assert.equal(res.status, 404, `${method} ${url}`);
    assert.deepEqual(res.body, { error: "not_found", code: "handoff_not_found" });
  }
  const unknown = await call(app, "GET", `/api/family/handoffs/${randomUUID()}`, w.teacher.jwt);
  assert.deepEqual(unknown.body, { error: "not_found", code: "handoff_not_found" });
  fx("handoff.read.404", unknown.body);
  // The owner's hand-off is untouched by the refused attempts.
  const still = await call(app, "GET", `/api/family/handoffs/${id}`, w.teacher.jwt);
  assert.equal(still.body.handoff.state, "pending");
});

test("hand-off: expiry and cancellation are single-use terminal states", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const w = await seed();
  const expiring = await call(app, "POST", "/api/family/handoffs", w.teacher.jwt, mintBody(w), { "idempotency-key": randomUUID() });
  const id = expiring.body.handoff.id;
  await db.update(s.webHandoffs).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(s.webHandoffs.id, id));
  const read = await call(app, "GET", `/api/family/handoffs/${id}`, w.teacher.jwt);
  assert.equal(read.body.handoff.state, "expired");
  assert.equal(read.body.handoff.receipt, null);
  const late = await call(app, "POST", `/api/family/handoffs/${id}/complete`, w.teacher.jwt, { outcome: "succeeded" });
  assert.equal(late.status, 409);
  assert.equal(late.body.code, "handoff_expired");
  const lateCancel = await call(app, "POST", `/api/family/handoffs/${id}/cancel`, w.teacher.jwt);
  assert.equal(lateCancel.status, 409);
  assert.equal(lateCancel.body.code, "handoff_expired");
  fx("handoff.cancel.409", lateCancel.body);

  const toCancel = await call(app, "POST", "/api/family/handoffs", w.teacher.jwt, { purpose: "review_queue", targetPath: "/teacher/review-queue" }, { "idempotency-key": randomUUID() });
  assert.equal(toCancel.status, 201, JSON.stringify(toCancel.body));
  const cid = toCancel.body.handoff.id;
  const cancelled = await call(app, "POST", `/api/family/handoffs/${cid}/cancel`, w.teacher.jwt);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.handoff.state, "cancelled");
  assert.equal(cancelled.body.receipt.actionKey, "web_handoff.cancel");
  fx("handoff.cancel.200", cancelled.body);
  const cancelledAgain = await call(app, "POST", `/api/family/handoffs/${cid}/cancel`, w.teacher.jwt);
  assert.deepEqual(cancelledAgain.body, cancelled.body);
  const completeCancelled = await call(app, "POST", `/api/family/handoffs/${cid}/complete`, w.teacher.jwt, { outcome: "succeeded" });
  assert.equal(completeCancelled.status, 409);
  assert.equal(completeCancelled.body.code, "handoff_cancelled");
});

test("hand-off: concurrent completions commit exactly one", { skip: SKIP }, async () => {
  const w = await seed();
  const minted = await call(app, "POST", "/api/family/handoffs", w.teacher.jwt, mintBody(w), { "idempotency-key": randomUUID() });
  const id = minted.body.handoff.id;
  const results = await Promise.all([
    call(app, "POST", `/api/family/handoffs/${id}/complete`, w.teacher.jwt, { outcome: "succeeded" }),
    call(app, "POST", `/api/family/handoffs/${id}/complete`, w.teacher.jwt, { outcome: "succeeded" }),
    call(app, "POST", `/api/family/handoffs/${id}/complete`, w.teacher.jwt, { outcome: "abandoned" }),
  ]);
  const ok = results.filter((r) => r.status === 200);
  const final = await call(app, "GET", `/api/family/handoffs/${id}`, w.teacher.jwt);
  assert.equal(final.body.handoff.state, "completed");
  for (const r of ok) assert.deepEqual(r.body.receipt, final.body.handoff.receipt, "every 200 names the one committed completion");
  for (const r of results.filter((x) => x.status !== 200)) assert.equal(r.body.code, "handoff_already_completed");
});

test("hand-off: typed validation and scope denials at mint", { skip: SKIP }, async () => {
  const w = await seed();
  const mint = (jwt: string, body: unknown, key: string | null = randomUUID()) =>
    call(app, "POST", "/api/family/handoffs", jwt, body, key ? { "idempotency-key": key } : {});
  const noKey = await mint(w.teacher.jwt, mintBody(w), null);
  assert.equal(noKey.status, 400);
  assert.equal(noKey.body.code, "idempotency_key_required");
  const badPurpose = await mint(w.teacher.jwt, mintBody(w, { purpose: "anything" }));
  assert.equal(badPurpose.body.code, "invalid_purpose");
  const badPath = await mint(w.teacher.jwt, mintBody(w, { targetPath: "https://evil.example/teacher/quizzes/a/submissions/b" }));
  assert.equal(badPath.status, 422);
  assert.equal(badPath.body.code, "invalid_target_path");
  fx("handoff.mint.422", badPath.body);
  const mismatch = await mint(w.teacher.jwt, mintBody(w, { learnerId: w.emptyLearnerId }));
  assert.equal(mismatch.body.code, "learner_scope_mismatch");
  const wrongRole = await mint(w.teacher.jwt, { purpose: "iep_input", targetPath: `/therapist/iep-input/req-1?learner=${w.learnerId}`, learnerId: w.learnerId });
  assert.equal(wrongRole.status, 403);
  assert.equal(wrongRole.body.code, "handoff_purpose_forbidden");
  // A teacher cannot name a learner the canonical policy does not let them read.
  const foreign = await mint(w.otherTeacher.jwt, mintBody(w));
  assert.equal(foreign.status, 403);
  assert.equal(typeof foreign.body.code, "string");
  // The therapist's own task is accepted.
  const therapist = await mint(w.therapist.jwt, { purpose: "iep_input", targetPath: `/therapist/iep-input/req-1?learner=${w.learnerId}`, learnerId: w.learnerId });
  assert.equal(therapist.status, 201, JSON.stringify(therapist.body));
});

test("hand-off: a store outage is 503, never a guess", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const w = await seed();
  const minted = await call(app, "POST", "/api/family/handoffs", w.teacher.jwt, mintBody(w), { "idempotency-key": randomUUID() });
  const broken = await buildApp(failingOn(db, [s.webHandoffs]));
  extraApps.push(broken);
  const res = await call(broken, "GET", `/api/family/handoffs/${minted.body.handoff.id}`, w.teacher.jwt);
  assert.equal(res.status, 503);
  assert.equal(res.body.code, "temporarily_unavailable");
});
