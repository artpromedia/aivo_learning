/**
 * E5 — My learning, my voice (contract learner-voice/v1), real Postgres.
 *
 * Executable acceptance cases (Complete Learning Experience master prompt):
 *   A17  goal linked to an authorized project objective (unauthorized refused);
 *        an optional AAC reflection and a skipped one (skipping changes nothing
 *        else); a support card; preview → share with the teacher → teacher
 *        reads and acknowledges → learner sees it; a new revision leaves the
 *        earlier share pinned; revoke → the teacher no longer sees it.
 *   A18  a request that would remove a REQUIRED accommodation becomes a real
 *        accommodation_change_requests row (parent decides); the authoritative
 *        accommodation is untouched and the learner gets an accessible reason;
 *        the routed owner's decision settles the review item.
 *   Second age/access profile: a younger learner using pictures/selection —
 *        the age policy is shown (guardians notified), not hidden.
 *   Authorization: learner token swap, unlinked adult, wrong tenant, foreign
 *        tenant teacher, adult-assisted attribution, learners cannot claim
 *        adult scribing.
 *   Workload, CAS, idempotency and the feature flag.
 *
 * Skipped without DATABASE_URL; FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1
 * without one (dbSuiteSkip).
 */
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
process.env.AIVO_FEATURE_LEARNER_VOICE ??= "true";

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerVoiceRoutes } = await import("../src/routes/learner-voice.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerVoiceRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${++counter}`;
async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

interface Actor {
  id: string;
  jwt: string;
}
interface World {
  tenantId: string;
  otherTenantId: string;
  parent: Actor;
  stranger: Actor;
  teacher: Actor;
  foreignTeacher: Actor;
  learner: { id: string; userId: string; jwt: string };
  sibling: { id: string; userId: string; jwt: string };
  young: { id: string; userId: string; jwt: string };
  projectId: string;
  siblingProjectId: string;
}

async function seedWorld(db: any): Promise<World> {
  const s = await import("@aivo/db");
  const [tenant] = await db.insert(s.tenants).values({ name: uniq("e5-school"), type: "B2B_SCHOOL" } as any).returning();
  const [other] = await db.insert(s.tenants).values({ name: uniq("e5-other"), type: "B2B_SCHOOL" } as any).returning();
  const mkUser = async (tenantId: string, role: string, name: string): Promise<Actor> => {
    const [u] = await db
      .insert(s.users)
      .values({ tenantId, name, role, email: `${uniq(name)}@test.local`, emailVerified: true } as any)
      .returning();
    return { id: u.id, jwt: await tokenFor({ sub: u.id, tenantId, role }) };
  };
  const parent = await mkUser(tenant.id, "PARENT", "e5-parent");
  const stranger = await mkUser(tenant.id, "PARENT", "e5-stranger");
  const teacher = await mkUser(tenant.id, "TEACHER", "Ms Rivera");
  const foreignTeacher = await mkUser(other.id, "TEACHER", "e5-foreign-teacher");
  const mkLearner = async (name: string, dob: string) => {
    const user = await mkUser(tenant.id, "LEARNER", name);
    const [row] = await db
      .insert(s.learners)
      .values({ tenantId: tenant.id, userId: user.id, parentId: parent.id, name, dateOfBirth: dob } as any)
      .returning();
    await db.insert(s.learnerParents).values({ tenantId: tenant.id, learnerId: row.id, userId: parent.id, isPrimary: true, source: "primary_parent", status: "ACTIVE", acceptedAt: new Date() } as any);
    await db.insert(s.learnerTeachers).values({ tenantId: tenant.id, learnerId: row.id, teacherEmail: `${uniq("t")}@test.local`, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED" } as any);
    const jwt = await tokenFor({ sub: user.id, tenantId: tenant.id, role: "LEARNER", learnerId: row.id });
    return { id: row.id as string, userId: user.id, jwt };
  };
  const learner = await mkLearner("Seventh Grader", "2013-02-10");
  const sibling = await mkLearner("Sibling", "2012-05-01");
  const young = await mkLearner("Young Learner", "2019-05-01");
  const mkProject = async (learnerId: string, userId: string) => {
    const [p] = await db
      .insert(s.learnerProjects)
      .values({
        tenantId: tenant.id,
        learnerId,
        title: "Plant and animal cells guide",
        drivingQuestion: "How are plant and animal cells different?",
        subjectKeys: ["science"],
        objectiveRefs: [{ ref: "MS-LS1-2", subjectKey: "science", label: "Cell parts and functions" }],
        status: "active",
        createdByUserId: userId,
        createdByKind: "learner",
        clientRequestId: uniq("proj"),
      })
      .returning();
    return p.id as string;
  };
  const projectId = await mkProject(learner.id, learner.userId);
  const siblingProjectId = await mkProject(sibling.id, sibling.userId);
  await db.insert(s.teacherLessonAssignments).values({
    tenantId: tenant.id,
    teacherId: teacher.id,
    title: "Ratios",
    subject: "math",
    status: "active",
    learnerIds: [learner.id],
    objectiveSnapshot: { standardCode: "7.RP.A.2", skillIds: ["ratio-1"], objectiveText: "Proportional relationships" },
  } as any);
  // Required accommodation set by an adult (the floor the accessibility route enforces).
  await db.insert(s.learnerSettings).values({ learnerId: learner.id, accommodations: { extendedTime: true, readAloud: false } } as any);
  // The family calendar: 20 minutes a day, weekends off → 100 minutes a week.
  await db.insert(s.holidayLearningPreferences).values({ tenantId: tenant.id, learnerId: learner.id, timezone: "UTC", maxMinutesPerDay: 20, restDays: ["saturday", "sunday"] } as any);
  return { tenantId: tenant.id, otherTenantId: other.id, parent, stranger, teacher, foreignTeacher, learner, sibling, young, projectId, siblingProjectId };
}

let W: World;
before(async () => {
  if (SKIP) return;
  const { db } = await bootstrap();
  W = await seedWorld(db);
});

async function call(method: string, url: string, jwt: string | null, payload?: unknown) {
  const { app } = await bootstrap();
  const res = await app.inject({ method, url, headers: jwt ? { authorization: `Bearer ${jwt}` } : {}, ...(payload !== undefined ? { payload } : {}) });
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
}

const text = (value: string) => ({ mode: "text", value, symbolRefs: [] });

test("A17: goal, optional reflections, support card, preview → share → acknowledge → revise (pinned) → revoke", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const s = await import("@aivo/db");
  const { eq, and, sql } = await import("drizzle-orm");

  // Goal linked to the learner's own project objective.
  const goal = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, {
    clientRequestId: "goal-cells-1",
    statement: text("I want to explain how plant cells are different"),
    objectiveRefs: ["MS-LS1-2"],
    projectId: W.projectId,
    nextStep: text("Label the cell wall in my guide"),
  });
  assert.equal(goal.status, 201, JSON.stringify(goal.body));
  assert.equal(goal.body.goal.status, "active");
  assert.equal(goal.body.goal.objectiveRefs[0].source, "project");
  assert.equal(goal.body.goal.contributorKind, "learner");
  assert.equal(goal.body.workload.fit, "unknown", "no minutes stated → no invented fit");

  // A teacher-assigned objective is also authorized; an invented one is refused.
  const assigned = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, { clientRequestId: "goal-ratio-1", statement: text("Get better at ratios"), objectiveRefs: ["7.RP.A.2"] });
  assert.equal(assigned.status, 201);
  assert.equal(assigned.body.goal.objectiveRefs[0].source, "assignment");
  const before = await db.select({ n: sql<number>`count(*)::int` }).from(s.learnerGoals).where(eq(s.learnerGoals.learnerId, W.learner.id));
  const refused = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, { clientRequestId: "goal-bad", statement: text("Calculus"), objectiveRefs: ["HSF-IF.B.4"] });
  assert.equal(refused.status, 422);
  assert.equal(refused.body.error.code, "objective_not_authorized");
  const afterRefusal = await db.select({ n: sql<number>`count(*)::int` }).from(s.learnerGoals).where(eq(s.learnerGoals.learnerId, W.learner.id));
  assert.equal(afterRefusal[0].n, before[0].n, "refusal writes nothing");

  // Idempotent create: same key + same body replays; same key + other body conflicts.
  const replay = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, {
    clientRequestId: "goal-cells-1",
    statement: text("I want to explain how plant cells are different"),
    objectiveRefs: ["MS-LS1-2"],
    projectId: W.projectId,
    nextStep: text("Label the cell wall in my guide"),
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.goal.id, goal.body.goal.id);
  const keyConflict = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, { clientRequestId: "goal-cells-1", statement: text("Something else") });
  assert.equal(keyConflict.status, 409);
  assert.equal(keyConflict.body.error.code, "idempotency_key_conflict");

  // Optional reflection through a nonverbal (AAC) mode.
  const aac = await call("POST", "/api/family/learner/voice/reflections", W.learner.jwt, {
    clientRequestId: "refl-aac-1",
    projectId: W.projectId,
    goalId: goal.body.goal.id,
    responses: { tried: { mode: "aac_symbols", value: null, symbolRefs: ["sym:microscope", "sym:look"] }, help_wanted: { mode: "selection", value: "show_me_first", symbolRefs: [] } },
  });
  assert.equal(aac.status, 201, JSON.stringify(aac.body));
  assert.equal(aac.body.reflection.responses.tried.mode, "aac_symbols");
  assert.equal(aac.body.reflection.evidenceNote, "reflections_are_not_learning_evidence");

  // Skipping is first-class and changes nothing else.
  const academic = async () => {
    const [ls] = await db.select({ n: sql<number>`count(*)::int` }).from(s.lessonSessions).where(eq(s.lessonSessions.learnerId, W.learner.id));
    const [ledger] = await db.select({ n: sql<number>`count(*)::int` }).from(s.assignmentCompletionLedger).where(eq(s.assignmentCompletionLedger.learnerId, W.learner.id));
    const [goals] = await db.select({ v: sql<string>`string_agg(${s.learnerGoals.id}::text || ':' || ${s.learnerGoals.version} || ':' || ${s.learnerGoals.status}, ',' ORDER BY ${s.learnerGoals.id})` }).from(s.learnerGoals).where(eq(s.learnerGoals.learnerId, W.learner.id));
    const [settings] = await db.select({ a: s.learnerSettings.accommodations }).from(s.learnerSettings).where(eq(s.learnerSettings.learnerId, W.learner.id));
    return JSON.stringify({ ls: ls.n, ledger: ledger.n, goals: goals.v, settings: settings.a });
  };
  const snapshot = await academic();
  const skipped = await call("POST", "/api/family/learner/voice/reflections", W.learner.jwt, { clientRequestId: "refl-skip-1", projectId: W.projectId, skipped: true });
  assert.equal(skipped.status, 201);
  assert.equal(skipped.body.reflection.skipped, true);
  assert.equal(await academic(), snapshot, "a skipped reflection touches no academic or support record");
  const emptyNotSkipped = await call("POST", "/api/family/learner/voice/reflections", W.learner.jwt, { clientRequestId: "refl-empty", projectId: W.projectId });
  assert.equal(emptyNotSkipped.status, 400);

  // Support card, revision 1.
  const card1 = await call("POST", "/api/family/learner/voice/support-card/revisions", W.learner.jwt, {
    clientRequestId: "card-1",
    expectedRevision: 0,
    strengths: [{ key: "drawing", expression: text("I am good at drawing diagrams") }],
    preferences: [{ context: "reading", expression: text("Short paragraphs help me today") }],
    usefulSupports: [{ expression: text("Seeing an example first"), example: null }],
    requests: [{ requestKey: "check_in_with_me", expression: null, context: "science" }],
  });
  assert.equal(card1.status, 201, JSON.stringify(card1.body));
  assert.equal(card1.body.card.revision, 1);
  assert.deepEqual(card1.body.conflicts, []);
  assert.equal(card1.body.authoritativeSupportsChanged, false);

  // Preview names exactly who will see it, then share what was previewed.
  const preview = await call("POST", "/api/family/learner/voice/shares/preview", W.learner.jwt, { subjectKind: "support_card", subjectId: card1.body.revisionId, audience: "teachers" });
  assert.equal(preview.status, 200);
  assert.deepEqual(preview.body.audience.map((a: any) => a.userId), [W.teacher.id]);
  assert.equal(preview.body.audience[0].displayName, "Ms Rivera");
  assert.equal(preview.body.policyNotice.required, false);
  assert.equal(preview.body.preview.requests[0].requestKey, "check_in_with_me");
  const share = await call("POST", "/api/family/learner/voice/shares", W.learner.jwt, {
    clientRequestId: "share-card-1",
    subjectKind: "support_card",
    subjectId: card1.body.revisionId,
    audience: "teachers",
    previewDigest: preview.body.previewDigest,
  });
  assert.equal(share.status, 201, JSON.stringify(share.body));
  const shareId = share.body.share.id;
  const tasks = await db.select().from(s.notificationTasks).where(and(eq(s.notificationTasks.audienceUserId, W.teacher.id), eq(s.notificationTasks.kind, "learner_voice_shared")));
  assert.equal(tasks.length, 1);
  assert.ok(!JSON.stringify(tasks[0]).includes("check_in_with_me"), "notifications never carry the learner's words or requests");

  // The teacher reads and acknowledges; outsiders cannot.
  const shared = await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.teacher.jwt);
  assert.equal(shared.status, 200);
  assert.equal(shared.body.shares.length, 1);
  assert.equal(shared.body.shares[0].preview.revision, 1);
  assert.equal((await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.stranger.jwt)).status, 403);
  assert.equal((await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.foreignTeacher.jwt)).status, 404);
  const parentView = await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.parent.jwt);
  assert.equal(parentView.body.shares.length, 0, "a share with the teacher is not silently widened to guardians");
  const ack = await call("POST", `/api/family/learners/${W.learner.id}/voice/shares/${shareId}/acknowledge`, W.teacher.jwt, { status: "acknowledged" });
  assert.equal(ack.status, 200);
  assert.equal(ack.body.share.ackStatus, "acknowledged");
  const mine = await call("GET", "/api/family/learner/voice", W.learner.jwt);
  assert.equal(mine.body.shares.find((x: any) => x.id === shareId).ackStatus, "acknowledged");
  const cardView = await call("GET", `/api/family/learners/${W.learner.id}/voice/support-card/shared-view`, W.teacher.jwt);
  assert.equal(cardView.body.card.revision, 1);

  // A new revision never expands the earlier share; a stale writer is refused.
  const card2 = await call("POST", "/api/family/learner/voice/support-card/revisions", W.learner.jwt, {
    clientRequestId: "card-2",
    expectedRevision: 1,
    strengths: [{ key: "drawing", expression: null }],
    requests: [{ requestKey: "quiet_space", expression: null, context: null }, { requestKey: "check_in_with_me", expression: null, context: null }],
  });
  assert.equal(card2.status, 201);
  assert.equal(card2.body.card.revision, 2);
  const stale = await call("POST", "/api/family/learner/voice/support-card/revisions", W.learner.jwt, { clientRequestId: "card-2b", expectedRevision: 1, requests: [] });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "stale_version");
  assert.equal(stale.body.error.currentVersion, 2);
  const stillPinned = await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.teacher.jwt);
  assert.equal(stillPinned.body.shares[0].preview.revision, 1);
  assert.equal(stillPinned.body.shares[0].preview.requests.length, 1);

  // Revoke → gone for the teacher; revoke is idempotent.
  const revoke = await call("POST", `/api/family/learner/voice/shares/${shareId}/revoke`, W.learner.jwt);
  assert.equal(revoke.status, 200);
  assert.equal((await call("POST", `/api/family/learner/voice/shares/${shareId}/revoke`, W.learner.jwt)).body.alreadyRevoked, true);
  assert.equal((await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.teacher.jwt)).body.shares.length, 0);
  assert.equal((await call("POST", `/api/family/learners/${W.learner.id}/voice/shares/${shareId}/acknowledge`, W.teacher.jwt, { status: "acknowledged" })).status, 404);
});

test("A17 relationship change: a teacher whose link ends stops seeing an active share on the next read", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const s = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const card = await call("GET", "/api/family/learner/voice/support-card", W.learner.jwt);
  const share = await call("POST", "/api/family/learner/voice/shares", W.learner.jwt, { clientRequestId: "share-card-live", subjectKind: "support_card", subjectId: card.body.card.revisionId, audience: "teachers" });
  assert.equal(share.status, 201);
  assert.equal((await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.teacher.jwt)).body.shares.length, 1);
  await db.update(s.learnerTeachers).set({ status: "REVOKED" }).where(and(eq(s.learnerTeachers.learnerId, W.learner.id), eq(s.learnerTeachers.teacherUserId, W.teacher.id)));
  assert.equal((await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.teacher.jwt)).status, 403);
  await db.update(s.learnerTeachers).set({ status: "ACCEPTED" }).where(and(eq(s.learnerTeachers.learnerId, W.learner.id), eq(s.learnerTeachers.teacherUserId, W.teacher.id)));
  await call("POST", `/api/family/learner/voice/shares/${share.body.share.id}/revoke`, W.learner.jwt);
});

test("A18: a request against a required accommodation routes to a real adult review and changes nothing authoritative", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const current = await call("GET", "/api/family/learner/voice/support-card", W.learner.jwt);
  const res = await call("POST", "/api/family/learner/voice/support-card/revisions", W.learner.jwt, {
    clientRequestId: "card-no-timer",
    expectedRevision: current.body.currentRevision,
    requests: [{ requestKey: "no_timer", expression: null, context: "tests" }],
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.conflicts.length, 1);
  const c = res.body.conflicts[0];
  assert.equal(c.conflictKind, "would_remove_required_accommodation");
  assert.equal(c.routedTo, "accommodation_change_request");
  assert.match(c.learnerMessage, /needs a grown-up to look at it first/);
  assert.equal(res.body.authoritativeSupportsChanged, false);

  const [item] = await db.select().from(s.learnerVoiceReviewItems).where(eq(s.learnerVoiceReviewItems.id, c.reviewItemId));
  const [request] = await db.select().from(s.accommodationChangeRequests).where(eq(s.accommodationChangeRequests.id, item.routedRefId));
  assert.equal(request.kind, "remove_support");
  assert.equal(request.field, "extendedTime");
  assert.equal(request.status, "pending");
  assert.equal(request.requestedBy, W.learner.userId);
  const [settings] = await db.select().from(s.learnerSettings).where(eq(s.learnerSettings.learnerId, W.learner.id));
  assert.equal((settings.accommodations as any).extendedTime, true, "the required accommodation stays in force");
  const inbox = await db.select().from(s.parentNotifications).where(eq(s.parentNotifications.learnerId, W.learner.id));
  assert.ok(inbox.some((n: any) => n.type === "accommodation_change_request"));

  // Re-saving the same request reuses the open review (no duplicate adult work).
  const again = await call("POST", "/api/family/learner/voice/support-card/revisions", W.learner.jwt, {
    clientRequestId: "card-no-timer-2",
    expectedRevision: res.body.card.revision,
    requests: [{ requestKey: "no_timer", expression: null, context: "tests" }],
  });
  assert.equal(again.body.conflicts[0].reviewItemId, c.reviewItemId);

  // The guardian sees the live owner status; the item can only be decided by that owner.
  const review = await call("GET", `/api/family/learners/${W.learner.id}/voice/review-items`, W.parent.jwt);
  const listed = review.body.reviewItems.find((r: any) => r.id === c.reviewItemId);
  assert.equal(listed.ownerStatus, "pending");
  const wrongOwner = await call("POST", `/api/family/learners/${W.learner.id}/voice/review-items/${c.reviewItemId}/resolve`, W.parent.jwt, { resolution: "resolved" });
  assert.equal(wrongOwner.status, 409);
  assert.equal(wrongOwner.body.error.code, "decided_by_owner");

  // The parent declines through the accommodation owner → the review settles, support unchanged.
  await db.update(s.accommodationChangeRequests).set({ status: "declined", resolvedBy: W.parent.id, resolvedAt: new Date() }).where(eq(s.accommodationChangeRequests.id, request.id));
  const learnerView = await call("GET", "/api/family/learner/voice", W.learner.jwt);
  const mine = learnerView.body.reviewItems.find((r: any) => r.id === c.reviewItemId);
  assert.equal(mine.learnerStatus, "grown_up_said_not_now");
  assert.equal(mine.routedTo, undefined, "the learner view carries no routing internals");
  const [settled] = await db.select().from(s.learnerVoiceReviewItems).where(eq(s.learnerVoiceReviewItems.id, c.reviewItemId));
  assert.equal(settled.status, "declined");
  assert.equal(settled.resolution, "accommodation_request_declined");
});

test("second age/access profile: a younger learner using pictures and selection sees the age policy", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const s = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const goal = await call("POST", "/api/family/learner/voice/goals", W.young.jwt, {
    clientRequestId: "young-goal",
    statement: { mode: "picture", value: null, symbolRefs: ["sym:plant", "sym:grow"] },
  });
  assert.equal(goal.status, 201);
  const sel = await call("POST", "/api/family/learner/voice/reflections", W.young.jwt, {
    clientRequestId: "young-refl",
    goalId: goal.body.goal.id,
    responses: { helped: { mode: "selection", value: "pictures_helped", symbolRefs: [] } },
  });
  assert.equal(sel.status, 201);
  const card = await call("POST", "/api/family/learner/voice/support-card/revisions", W.young.jwt, {
    clientRequestId: "young-card",
    expectedRevision: 0,
    requests: [{ requestKey: "use_pictures", expression: { mode: "picture", value: null, symbolRefs: ["sym:pictures"] }, context: null }],
  });
  assert.equal(card.status, 201);
  assert.equal(card.body.conflicts[0].conflictKind, "policy_requires_adult_involvement");
  assert.equal(card.body.conflicts[0].routedTo, "guardian_review_task");
  const guardianTasks = await db.select().from(s.notificationTasks).where(and(eq(s.notificationTasks.audienceUserId, W.parent.id), eq(s.notificationTasks.kind, "learner_voice_review")));
  assert.ok(guardianTasks.length >= 1);

  const preview = await call("POST", "/api/family/learner/voice/shares/preview", W.young.jwt, { subjectKind: "support_card", subjectId: card.body.revisionId, audience: "teachers" });
  assert.equal(preview.body.policyNotice.required, true);
  assert.equal(preview.body.policyNotice.guardiansAlsoNotified, true);
  assert.ok(preview.body.policyNotice.notice);
  const share = await call("POST", "/api/family/learner/voice/shares", W.young.jwt, { clientRequestId: "young-share", subjectKind: "support_card", subjectId: card.body.revisionId, audience: "teachers" });
  assert.equal(share.status, 201);
  const shareTasks = await db.select().from(s.notificationTasks).where(eq(s.notificationTasks.kind, "learner_voice_shared"));
  const recipients = shareTasks.filter((t: any) => t.learnerId === W.young.id).map((t: any) => t.audienceUserId).sort();
  assert.deepEqual(recipients, [W.parent.id, W.teacher.id].sort(), "the guardian is told, visibly, alongside the teacher");
});

test("authorization: token swap, unlinked/foreign adults, wrong tenant, adult-assisted attribution", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const goal = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, { clientRequestId: "authz-goal", statement: text("Finish my diagram") });
  const goalId = goal.body.goal.id;

  // The sibling's token can only ever act on the sibling.
  assert.equal((await call("PATCH", `/api/family/learner/voice/goals/${goalId}`, W.sibling.jwt, { expectedVersion: 1, status: "paused" })).status, 404);
  const foreignRef = await call("POST", "/api/family/learner/voice/reflections", W.sibling.jwt, { clientRequestId: "swap-refl", projectId: W.projectId, skipped: true });
  assert.equal(foreignRef.status, 404);
  assert.equal(foreignRef.body.error.code, "reference_not_found");
  const foreignProjectGoal = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, { clientRequestId: "swap-goal", statement: text("x"), projectId: W.siblingProjectId });
  assert.equal(foreignProjectGoal.status, 404);
  const siblingObjective = await call("POST", "/api/family/learner/voice/goals", W.sibling.jwt, { clientRequestId: "swap-obj", statement: text("x"), objectiveRefs: ["7.RP.A.2"] });
  assert.equal(siblingObjective.status, 422, "another learner's assignment objective is not this learner's plan");

  // Wrong tenant on the learner token; adults on learner routes; learners on adult routes.
  const wrongTenant = await tokenFor({ sub: W.learner.userId, tenantId: W.otherTenantId, role: "LEARNER", learnerId: W.learner.id });
  assert.equal((await call("GET", "/api/family/learner/voice", wrongTenant)).status, 404);
  assert.equal((await call("GET", "/api/family/learner/voice", W.parent.jwt)).status, 403);
  assert.equal((await call("GET", `/api/family/learners/${W.learner.id}/voice/shared`, W.learner.jwt)).status, 403);
  assert.equal((await call("GET", "/api/family/learner/voice", null)).status, 401);

  // A learner cannot claim adult scribing; an adult helper's words are attributed.
  const claimScribe = await call("POST", "/api/family/learner/voice/reflections", W.learner.jwt, { clientRequestId: "self-scribe", goalId, responses: { tried: { mode: "adult_scribed", value: "x", symbolRefs: [] } } });
  assert.equal(claimScribe.status, 400);
  const assisted = await call("POST", `/api/family/learners/${W.learner.id}/voice/reflections`, W.parent.jwt, {
    clientRequestId: "assisted-refl",
    goalId,
    responses: { tried: { mode: "adult_scribed", value: "I looked at the onion skin cells", symbolRefs: [] } },
  });
  assert.equal(assisted.status, 201, JSON.stringify(assisted.body));
  assert.equal(assisted.body.reflection.contributorKind, "adult_assisted");
  const [row] = await db.select().from(s.learnerReflections).where(eq(s.learnerReflections.id, assisted.body.reflection.id));
  assert.equal(row.contributorUserId, W.parent.id);
  assert.equal((await call("POST", `/api/family/learners/${W.learner.id}/voice/reflections`, W.stranger.jwt, { clientRequestId: "x", goalId, skipped: true })).status, 403);
  assert.equal((await call("POST", `/api/family/learners/${W.learner.id}/voice/goals`, W.foreignTeacher.jwt, { clientRequestId: "x", statement: text("x") })).status, 404);
});

test("support card: a learner keeps an adult's scribed words unchanged but can never author or edit them", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const w = await seedWorld(db);
  const scribed = (value: string) => ({ mode: "adult_scribed", value, symbolRefs: [] });
  // An authorized adult writes the learner's words down in every section, including the nested example.
  const adultCard = {
    strengths: [{ key: null, expression: scribed("Builds careful diagrams") }],
    preferences: [{ context: "reading", expression: scribed("Wants short paragraphs") }],
    usefulSupports: [{ expression: scribed("A worked example first"), example: scribed("Like the ratio table we did") }],
    requests: [{ requestKey: "more_time", expression: scribed("Extra minutes on tests"), context: "math" }],
  };
  const assisted = await call("POST", `/api/family/learners/${w.learner.id}/voice/support-card/revisions`, w.parent.jwt, {
    clientRequestId: "scribed-card-1",
    expectedRevision: 0,
    ...adultCard,
  });
  assert.equal(assisted.status, 201, JSON.stringify(assisted.body));
  const stored = assisted.body.card;

  // The learner re-sends every inherited item exactly as read back, and adds their own words.
  const kept = await call("POST", "/api/family/learner/voice/support-card/revisions", w.learner.jwt, {
    clientRequestId: "scribed-card-2",
    expectedRevision: 1,
    strengths: [...stored.strengths, { key: null, expression: text("I like puzzles") }],
    preferences: stored.preferences,
    usefulSupports: stored.usefulSupports,
    requests: stored.requests,
  });
  assert.equal(kept.status, 201, JSON.stringify(kept.body));
  assert.equal(kept.body.card.revision, 2);
  assert.equal(kept.body.card.contributorKind, "learner");
  assert.equal(kept.body.card.usefulSupports[0].example.mode, "adult_scribed", "the adult's words keep their attribution");

  // …and can keep them again from the learner's own revision.
  const keptAgain = await call("POST", "/api/family/learner/voice/support-card/revisions", w.learner.jwt, {
    clientRequestId: "scribed-card-3",
    expectedRevision: 2,
    strengths: kept.body.card.strengths,
    preferences: kept.body.card.preferences,
    usefulSupports: kept.body.card.usefulSupports,
    requests: kept.body.card.requests,
  });
  assert.equal(keptAgain.status, 201, JSON.stringify(keptAgain.body));
  const current = keptAgain.body.card;

  const refusedWith = async (key: string, body: Record<string, unknown>, field: string) => {
    const res = await call("POST", "/api/family/learner/voice/support-card/revisions", w.learner.jwt, {
      clientRequestId: key,
      expectedRevision: 3,
      strengths: current.strengths,
      preferences: current.preferences,
      usefulSupports: current.usefulSupports,
      requests: current.requests,
      ...body,
    });
    assert.equal(res.status, 400, `${key}: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.error.code, "invalid_mode");
    assert.deepEqual(res.body.fields, [field]);
  };
  // New adult attribution in each of the four sections and the nested example is still refused.
  await refusedWith("forge-strength", { strengths: [...current.strengths, { key: null, expression: scribed("Forged") }] }, "strengths[2].expression.mode");
  await refusedWith("forge-preference", { preferences: [...current.preferences, { context: "general", expression: scribed("Forged") }] }, "preferences[1].expression.mode");
  await refusedWith("forge-support", { usefulSupports: [...current.usefulSupports, { expression: scribed("Forged"), example: null }] }, "usefulSupports[1].expression.mode");
  await refusedWith(
    "forge-example",
    { usefulSupports: [{ ...current.usefulSupports[0], example: scribed("Forged example") }] },
    "usefulSupports[0].example.mode",
  );
  await refusedWith("forge-request", { requests: [...current.requests, { requestKey: "own_words", expression: scribed("Forged"), context: null }] }, "requests[1].expression.mode");
  // Editing the adult's words, duplicating them, or moving them to another slot is not inheriting them.
  await refusedWith("edit-scribed", { strengths: [{ key: null, expression: scribed("Builds careless diagrams") }] }, "strengths[0].expression.mode");
  await refusedWith("dup-scribed", { requests: [...current.requests, current.requests[0]] }, "requests[1].expression.mode");
  await refusedWith(
    "move-scribed",
    { strengths: [...current.strengths, { key: null, expression: current.requests[0].expression }] },
    "strengths[2].expression.mode",
  );
  const s = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const [latest] = await db
    .select({ revision: s.learnerSupportCardRevisions.revision })
    .from(s.learnerSupportCardRevisions)
    .where(and(eq(s.learnerSupportCardRevisions.learnerId, w.learner.id), eq(s.learnerSupportCardRevisions.isCurrent, true)));
  assert.equal(latest.revision, 3, "a refused forgery writes nothing");
});

test("workload: an over-capacity goal is refused or saved paused for an adult; CAS and transitions", { skip: SKIP }, async () => {
  const big = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, { clientRequestId: "big-goal", statement: text("Practise every day"), minutesPerWeek: 300 });
  assert.equal(big.status, 409);
  assert.equal(big.body.error.code, "workload_conflict");
  assert.equal(big.body.capacity.weeklyMinutes, 100);
  assert.deepEqual(big.body.options, ["reduce_minutes", "save_without_time", "ask_adult"]);
  const paused = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, { clientRequestId: "big-goal-ask", statement: text("Practise every day"), minutesPerWeek: 300, onWorkloadConflict: "save_paused_and_ask_adult" });
  assert.equal(paused.status, 201);
  assert.equal(paused.body.goal.status, "paused");
  assert.equal(paused.body.goal.workloadFit, "exceeds_capacity");
  assert.equal(paused.body.reviewItems[0].conflictKind, "exceeds_workload_capacity");
  const reactivate = await call("PATCH", `/api/family/learner/voice/goals/${paused.body.goal.id}`, W.learner.jwt, { expectedVersion: 1, status: "active" });
  assert.equal(reactivate.status, 409);
  assert.equal(reactivate.body.error.code, "workload_conflict");

  const small = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, { clientRequestId: "small-goal", statement: text("Ten minutes of cells"), minutesPerWeek: 30 });
  assert.equal(small.body.goal.workloadFit, "fits");
  const pause = await call("PATCH", `/api/family/learner/voice/goals/${small.body.goal.id}`, W.learner.jwt, { expectedVersion: 1, status: "paused" });
  assert.equal(pause.status, 200);
  assert.equal(pause.body.goal.version, 2);
  const stale = await call("PATCH", `/api/family/learner/voice/goals/${small.body.goal.id}`, W.learner.jwt, { expectedVersion: 1, status: "active" });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "stale_version");
  assert.equal(stale.body.error.currentVersion, 2);
  const withdraw = await call("PATCH", `/api/family/learner/voice/goals/${small.body.goal.id}`, W.learner.jwt, { expectedVersion: 2, status: "withdrawn" });
  assert.equal(withdraw.status, 200);
  const after = await call("PATCH", `/api/family/learner/voice/goals/${small.body.goal.id}`, W.learner.jwt, { expectedVersion: 3, status: "active" });
  assert.equal(after.status, 409);
  assert.equal(after.body.error.code, "illegal_transition");

  // The guardian resolves the workload review task; accommodations untouched.
  const items = await call("GET", `/api/family/learners/${W.learner.id}/voice/review-items`, W.parent.jwt);
  const workload = items.body.reviewItems.find((r: any) => r.conflictKind === "exceeds_workload_capacity");
  assert.equal(workload.routedTo, "guardian_review_task");
  assert.equal(workload.ownerStatus, "pending");
  assert.equal((await call("POST", `/api/family/learners/${W.learner.id}/voice/review-items/${workload.id}/resolve`, W.teacher.jwt, { resolution: "resolved" })).status, 403);
  const resolved = await call("POST", `/api/family/learners/${W.learner.id}/voice/review-items/${workload.id}/resolve`, W.parent.jwt, { resolution: "resolved" });
  assert.equal(resolved.status, 200);
  assert.equal(resolved.body.reviewItem.status, "resolved");
  assert.equal(resolved.body.accommodationsChanged, false);
});

test("flag off: new voice work is refused; reads and revocation keep working", { skip: SKIP }, async () => {
  const previous = process.env.AIVO_FEATURE_LEARNER_VOICE;
  process.env.AIVO_FEATURE_LEARNER_VOICE = "false";
  try {
    const refused = await call("POST", "/api/family/learner/voice/goals", W.learner.jwt, { clientRequestId: "off-goal", statement: text("x") });
    assert.equal(refused.status, 503);
    assert.equal(refused.body.error.code, "feature_disabled");
    assert.equal((await call("POST", "/api/family/learner/voice/reflections", W.learner.jwt, { clientRequestId: "off-r", projectId: W.projectId, skipped: true })).status, 503);
    const overview = await call("GET", "/api/family/learner/voice", W.learner.jwt);
    assert.equal(overview.status, 200);
    assert.equal(overview.body.enabled, false);
    assert.ok(overview.body.goals.length > 0, "existing work stays readable");
    const share = overview.body.shares.find((x: any) => x.status === "active");
    if (share) assert.equal((await call("POST", `/api/family/learner/voice/shares/${share.id}/revoke`, W.learner.jwt)).status, 200);
  } finally {
    process.env.AIVO_FEATURE_LEARNER_VOICE = previous;
  }
});

// ── B07: cache safety and typed unavailability on the adult inbox ─────────

test("B07: voice routes are private + no-store, including errors", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await seedWorld(db);
  const inbox = await app.inject({
    method: "GET",
    url: `/api/family/learners/${w.learner.id}/voice/shared`,
    headers: { authorization: `Bearer ${w.parent.jwt}` },
  });
  assert.equal(inbox.statusCode, 200);
  assert.equal(inbox.headers["cache-control"], "private, no-store");
  const denied = await app.inject({
    method: "GET",
    url: `/api/family/learners/${w.learner.id}/voice/shared`,
    headers: { authorization: `Bearer ${w.stranger.jwt}` },
  });
  assert.equal(denied.statusCode, 403);
  assert.equal(denied.headers["cache-control"], "private, no-store");
  const learnerSelf = await app.inject({
    method: "GET",
    url: "/api/family/learner/voice",
    headers: { authorization: `Bearer ${w.learner.jwt}` },
  });
  assert.equal(learnerSelf.headers["cache-control"], "private, no-store");
});

test("B07: an access check that cannot run is a typed, retryable 503 — not an empty inbox or a bare 500", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const w = await seedWorld(db);
  const Fastify = (await import("fastify")).default;
  const { registerLearnerVoiceRoutes } = await import("../src/routes/learner-voice.js");
  // Every query on this handle fails, as during a database outage.
  const broken = new Proxy({}, { get: () => () => { throw new Error("db unavailable"); } });
  const app = Fastify({ logger: false });
  (app as any).db = broken;
  await registerLearnerVoiceRoutes(app);
  await app.ready();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/api/family/learners/${w.learner.id}/voice/shared`,
      headers: { authorization: `Bearer ${w.parent.jwt}` },
    });
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.json().error, {
      code: "authorization_unavailable",
      message: "access could not be checked right now",
      retryable: true,
    });
  } finally {
    await app.close();
  }
});
