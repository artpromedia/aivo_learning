/**
 * A01 / A02 — the connected Complete Learning Experience journey, end to end
 * through the REAL learning-svc and family-svc apps (JWT auth hooks, real
 * lesson-shell prepare/answer, real co-learning, projects, portfolio,
 * classroom-live and learner-voice routes) against one real Postgres.
 *
 *   assignment → learner goal → assignment lesson (prepare) joined to a live
 *   class → parent/caregiver joins by code → supported attempt → hand-back →
 *   fresh independent attempt → debrief → project + photo + revisions →
 *   teacher feedback → portfolio entry shared to the teacher (pinned) →
 *   reflection + support-card request acknowledged → teacher signals/review
 *   → session end (late command stale) → one workload path → one export.
 *
 * ONE parameterized journey runs twice:
 *   A01  grade 7, science (spark, concept science.cells.plant-animal,
 *        MS-LS1-2), text + photo work, guardian helper, text goal.
 *   A02  grade 3, mathematics (nova, 3.OA.D.9), AAC/selection goal and
 *        reflection, caregiver helper.
 * No subject-specific conditionals: every difference is a parameter.
 * Identity continuity (learner, tenant, objective, lesson session, project,
 * revision) and attribution are asserted at every handoff. Synthetic data.
 *
 * DB cases skip without DATABASE_URL (and FAIL under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
process.env.NODE_ENV = "test";
process.env.AIVO_FEATURE_CO_LEARNING_COACH = "true";
process.env.AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO = "true";
process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = "true";
process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES = "true";
process.env.AIVO_FEATURE_LEARNER_VOICE = "true";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let learningApp: any;
let familyApp: any;
let db: any;
let closeDb: any;
let s: any;
let d: any;
let lessonShell: any;
let signJWT: any;
let mediaDir = "";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("synthetic-photo-of-physical-work")]);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

before(async () => {
  if (SKIP) return;
  mediaDir = await mkdtemp(join(tmpdir(), "lx-a01-media-"));
  process.env.PROJECT_MEDIA_LOCAL_DIR = mediaDir;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  s = await import("@aivo/db");
  d = await import("drizzle-orm");
  lessonShell = await import("@aivo/lesson-shell");
  closeDb = s.closeDb;
  // Migrate once (advisory-locked) before either app opens its own pool.
  const provisioned = await s.provisionTestDatabase(process.env.DATABASE_URL);
  db = provisioned.db;
  const { buildApp: buildLearning } = await import("../src/index.js");
  const { buildApp: buildFamily } = await import("../../family-svc/src/index.js");
  // No identity-svc in this suite: the tenant has not cut over to the canonical IEP store.
  const { __setIepCutoverLoaderForTests } = await import("../../family-svc/src/lib/iep-cutover.js");
  __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
  learningApp = await buildLearning();
  familyApp = await buildFamily();
  await learningApp.ready();
  await familyApp.ready();
});

after(async () => {
  if (SKIP) return;
  await learningApp?.close?.();
  await familyApp?.close?.();
  if (db && closeDb) await closeDb(db);
  if (mediaDir) await rm(mediaDir, { recursive: true, force: true });
});

async function call(app: any, token: string | null, method: string, url: string, payload?: unknown, headers: Record<string, string> = {}) {
  const res = await app.inject({ method, url, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, payload: payload as never });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body, raw: res.body as string };
}
const L = (token: string, method: string, url: string, payload?: unknown, headers?: Record<string, string>) => call(learningApp, token, method, url, payload, headers);
const F = (token: string, method: string, url: string, payload?: unknown) => call(familyApp, token, method, url, payload);

interface JourneyParams {
  label: "A01" | "A02";
  grade: string;
  subject: "science" | "math";
  tutorSlug: string;
  conceptId: string | null;
  objective: { standardCode: string; objectiveText: string; targetGrade: string; conceptId?: string };
  projectTemplate: string;
  helper: "guardian" | "caregiver";
  goalStatement: { mode: string; value: string | null; symbolRefs: string[] };
  reflection: Record<string, { mode: string; value: string | null; symbolRefs: string[] }>;
  supportRequest: string;
  workText: [string, string, string];
}

interface World {
  tenantId: string;
  classroomId: string;
  learnerId: string;
  learnerUserId: string;
  learnerToken: string;
  absentLearnerId: string;
  unrelatedLearnerId: string;
  teacherId: string;
  teacherToken: string;
  helperId: string;
  helperToken: string;
}

async function seedWorld(p: JourneyParams): Promise<World> {
  const stamp = `${p.label}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(s.tenants).values({ name: `lx-a01-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const user = async (role: string, name: string) =>
    (await db.insert(s.users).values({ tenantId: tenant.id, name, email: `${role.toLowerCase()}-${stamp}-${randomUUID().slice(0, 4)}@test.local`, role } as any).returning())[0];
  const parent = await user("PARENT", "Robin Parent");
  const teacher = await user("TEACHER", "Ms Okafor");
  const mkLearner = async (name: string) => {
    const u = await user("LEARNER", name);
    const [l] = await db.insert(s.learners).values({ tenantId: tenant.id, userId: u.id, parentId: parent.id, name, gradeLevel: p.grade } as any).returning();
    return { u, l };
  };
  const main = await mkLearner("Sam Synthetic");
  const absent = await mkLearner("Ari Synthetic");
  const unrelated = await mkLearner("Noor Synthetic");
  // Provisional starting point (E1 seeding): science sits below grade
  // (delivery level 5 for a grade-7 target); mathematics has a measured estimate.
  await db.insert(s.brainStates).values({
    tenantId: tenant.id,
    learnerId: main.l.id,
    masteryLevels: p.subject === "math" ? { math: 0.62 } : {},
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: p.subject === "math" ? { grade_band: p.grade } : { grade_band: p.grade, delivery_level: "5" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(s.learnerProfiles).values({
    learnerId: main.l.id,
    tenantId: tenant.id,
    thetaPlacement: p.subject === "math" ? 0.1 : 0,
    subjectThetas: p.subject === "math" ? { math: 0.1 } : {},
  } as any);
  await db.insert(s.subscriptions).values({ tenantId: tenant.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  // Several learners share this tenant, so the tenant subscription never
  // covers one implicitly (one payment never covers two children): the
  // journey learner holds their own per-learner plan assignment.
  const { PLAN_CATALOG } = await import("@aivo/billing-entitlements");
  await db.insert(s.learnerPlanAssignments).values({
    learnerId: main.l.id,
    tenantId: tenant.id,
    accountOwnerId: parent.id,
    planId: "premium",
    planVersion: (PLAN_CATALOG as any).premium.version,
    status: "active",
    sponsorshipType: "consumer",
    subscriptionItemId: `si_a01_${stamp}`,
    currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
  } as any);
  // Real class + enrollment + accepted teacher link.
  const [school] = await db.insert(s.schools).values({ tenantId: tenant.id, name: `A01 School ${stamp}` } as any).returning();
  const [classroom] = await db.insert(s.classrooms).values({ tenantId: tenant.id, schoolId: school.id, name: `${p.subject} ${p.grade}`, subject: p.subject, teacherId: teacher.id } as any).returning();
  for (const l of [main.l, absent.l]) await db.insert(s.classroomEnrollments).values({ classroomId: classroom.id, learnerId: l.id } as any);
  await db.insert(s.learnerTeachers).values({ tenantId: tenant.id, learnerId: main.l.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED" } as any);

  let helperId = parent.id;
  let helperToken = await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" });
  if (p.helper === "caregiver") {
    const cg = await user("CAREGIVER", "Jo Caregiver");
    await db.insert(s.learnerCaregivers).values({ tenantId: tenant.id, learnerId: main.l.id, caregiverEmail: cg.email, caregiverUserId: cg.id, invitedBy: parent.id, status: "ACCEPTED" } as any);
    helperId = cg.id;
    helperToken = await signJWT({ sub: cg.id, tenantId: tenant.id, role: "CAREGIVER" });
  }
  return {
    tenantId: tenant.id,
    classroomId: classroom.id,
    learnerId: main.l.id,
    learnerUserId: main.u.id,
    learnerToken: await signJWT({ sub: main.u.id, tenantId: tenant.id, role: "LEARNER", learnerId: main.l.id }),
    absentLearnerId: absent.l.id,
    unrelatedLearnerId: unrelated.l.id,
    teacherId: teacher.id,
    teacherToken: await signJWT({ sub: teacher.id, tenantId: tenant.id, role: "TEACHER" }),
    helperId,
    helperToken,
  };
}

async function stored(sessionId: string): Promise<{ lesson: { objective: string; skillCode: string; steps: any[] }; state: any; entry?: any }> {
  const [row] = await db.select().from(s.lessonSessions).where(d.eq(s.lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell;
}

async function answerCurrent(w: World, sessionId: string, key: string) {
  const shell = await stored(sessionId);
  const cur = shell.lesson.steps[shell.state.stepIndex]!;
  const r = await L(w.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: cur.id,
    response: lessonShell.correctAnswerFor(cur),
    hintsUsed: 0,
    inputMode: "tap",
    clientEventId: key,
  });
  assert.equal(r.status, 200, `answer ${cur.id}: ${JSON.stringify(r.body).slice(0, 300)}`);
  return cur;
}

async function advanceToChoiceItem(w: World, sessionId: string): Promise<any> {
  for (let guard = 0; guard < 40; guard++) {
    const shell = await stored(sessionId);
    const cur = shell.lesson.steps[shell.state.stepIndex]!;
    if ((cur.kind === "mcq" || cur.kind === "guided") && (cur.choices ?? []).some((c: any) => c.correct)) return cur;
    await answerCurrent(w, sessionId, `adv-${cur.id}-${guard}`);
  }
  assert.fail("no choice item reached");
}

async function journey(p: JourneyParams) {
  const w = await seedWorld(p);

  // 1. Teacher assignment — roster-checked; an unrelated learner is refused.
  const refused = await L(w.teacherToken, "POST", "/api/learning/assignments", { title: "x", subject: p.subject, learnerIds: [w.learnerId, w.unrelatedLearnerId] });
  assert.equal(refused.status, 403, JSON.stringify(refused.body));
  assert.deepEqual(refused.body.refusedLearnerIds, [w.unrelatedLearnerId]);
  const created = await L(w.teacherToken, "POST", "/api/learning/assignments", {
    title: `${p.subject} — ${p.objective.objectiveText}`,
    subject: p.subject,
    learnerIds: [w.learnerId, w.absentLearnerId],
    objectiveSnapshot: p.objective,
    metadata: { tutorSlug: p.tutorSlug },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const assignment = created.body as { id: string; version: number };

  // 2. Learner goal linked to the assignment's objective (family-svc).
  const badGoal = await F(w.learnerToken, "POST", "/api/family/learner/voice/goals", { clientRequestId: `goal-bad-${p.label}`, statement: p.goalStatement, objectiveRefs: ["HSF-IF.B.4"] });
  assert.equal(badGoal.status, 422, JSON.stringify(badGoal.body));
  assert.equal(badGoal.body.error.code, "objective_not_authorized");
  const goal = await F(w.learnerToken, "POST", "/api/family/learner/voice/goals", {
    clientRequestId: `goal-${p.label}`,
    statement: p.goalStatement,
    objectiveRefs: [p.objective.standardCode],
  });
  assert.equal(goal.status, 201, JSON.stringify(goal.body));
  assert.equal(goal.body.goal.objectiveRefs[0].source, "assignment");
  assert.equal(goal.body.goal.contributorKind, "learner");
  assert.equal(goal.body.goal.statement.mode, p.goalStatement.mode);

  // 3. Teacher prepares and starts the live class; the learner enters through the EXISTING prepare.
  const prepare = await L(w.teacherToken, "GET", `/api/learning/classes/${w.classroomId}/prepare?assignmentId=${assignment.id}`);
  assert.equal(prepare.status, 200, JSON.stringify(prepare.body));
  const live = await L(w.teacherToken, "POST", `/api/learning/classes/${w.classroomId}/live-sessions`, { clientRequestId: `live-${p.label}`, assignmentId: assignment.id });
  assert.equal(live.status, 201, JSON.stringify(live.body));
  const liveId: string = live.body.sessionId;
  const listing = await L(w.learnerToken, "GET", "/api/learning/learner/classroom-sessions");
  assert.equal(listing.status, 200, JSON.stringify(listing.body));
  const entry = listing.body.sessions.find((x: any) => x.sessionId === liveId);
  assert.ok(entry, "the learner sees the live class");
  assert.equal(entry.lessonEntry.body.assignmentId, assignment.id);
  const lessonPrepare = await L(w.learnerToken, "POST", entry.lessonEntry.path, {
    ...entry.lessonEntry.body,
    tutorSlug: p.tutorSlug,
    ...(p.conceptId ? { conceptId: p.conceptId } : {}),
  });
  assert.equal(lessonPrepare.status, 200, JSON.stringify(lessonPrepare.body).slice(0, 400));
  assert.ok(["ready", "resume"].includes(lessonPrepare.body.status), JSON.stringify(lessonPrepare.body).slice(0, 400));
  const lessonSessionId: string = lessonPrepare.body.sessionId;
  const shell0 = await stored(lessonSessionId);
  assert.equal(shell0.entry?.assignmentId, assignment.id, "the lesson session is bound to the assignment");
  const [lessonRow] = await db.select().from(s.lessonSessions).where(d.eq(s.lessonSessions.id, lessonSessionId));
  assert.equal(lessonRow.learnerId, w.learnerId);
  assert.equal(lessonRow.tenantId, w.tenantId);
  const join = await L(w.learnerToken, "POST", `/api/learning/classroom-sessions/${liveId}/join`, { lessonSessionId });
  assert.equal(join.status, 200, JSON.stringify(join.body));
  assert.equal(join.body.effectiveState, "working");

  // 4. The child asks for adult help; the helper joins by code and coaches.
  const item = await advanceToChoiceItem(w, lessonSessionId);
  const ask = await L(w.learnerToken, "POST", "/api/learning/co-learning/sessions", { clientRequestId: `ask-${p.label}`, lessonSessionId, mode: "paired_device" });
  assert.equal(ask.status, 201, JSON.stringify(ask.body));
  const coId: string = ask.body.sessionId;
  const joined = await L(w.helperToken, "POST", "/api/learning/co-learning/join", { code: ask.body.invite.code });
  assert.equal(joined.status, 200, JSON.stringify(joined.body));
  assert.equal(joined.body.learnerId, w.learnerId, "joined the intended child");
  assert.equal((await L(w.learnerToken, "GET", `/api/learning/co-learning/sessions/${coId}/coach`)).status, 403);
  const coach = await L(w.helperToken, "GET", `/api/learning/co-learning/sessions/${coId}/coach`);
  assert.equal(coach.status, 200, JSON.stringify(coach.body));
  assert.equal(coach.body.lessonSessionId, lessonSessionId);
  assert.equal(coach.body.goal.objective, shell0.lesson.objective, "the coach view explains the lesson's actual goal");
  assert.equal(coach.body.currentStep.stepId, item.id);
  assert.equal(coach.body.adultRole, p.helper);
  const hint = await L(w.helperToken, "POST", `/api/learning/co-learning/sessions/${coId}/actions`, { clientEventId: `hint-${p.label}`, action: "offer_hint", stepId: item.id, helpGiven: ["gave_hint"] });
  assert.equal(hint.status, 200, JSON.stringify(hint.body));
  assert.equal(hint.body.itemEffect, "assisted");
  const handBack = await L(w.helperToken, "POST", `/api/learning/co-learning/sessions/${coId}/actions`, { clientEventId: `hb-${p.label}`, action: "hand_back" });
  assert.equal(handBack.body.status, "handed_back");
  // The helped item is guided practice even after hand-back …
  await answerCurrent(w, lessonSessionId, `helped-${p.label}`);
  let shell = await stored(lessonSessionId);
  const helpedOutcome = shell.state.outcomes.find((o: any) => o.stepId === item.id);
  assert.equal(helpedOutcome.practice, "guided");
  assert.equal(helpedOutcome.practiceReason, "adult_co_learning");
  // … and a FRESH scored item afterwards is an independent attempt.
  let freshStepId: string | null = null;
  for (let guard = 0; guard < 20 && !freshStepId; guard++) {
    shell = await stored(lessonSessionId);
    const cur = shell.lesson.steps[shell.state.stepIndex]!;
    await answerCurrent(w, lessonSessionId, `fresh-${p.label}-${guard}`);
    if (lessonShell.isScoredKind(cur.kind) && cur.id !== item.id) freshStepId = cur.id;
  }
  assert.ok(freshStepId, "a fresh scored item was answered");
  shell = await stored(lessonSessionId);
  const freshOutcome = shell.state.outcomes.find((o: any) => o.stepId === freshStepId);
  assert.equal(freshOutcome.practice, undefined, "the fresh item after hand-back is independent");
  const ended = await L(w.helperToken, "POST", `/api/learning/co-learning/sessions/${coId}/end`);
  assert.equal(ended.status, 200, JSON.stringify(ended.body));
  const debrief = ended.body.debrief;
  assert.ok(debrief.neededSupport.some((x: any) => x.stepId.split("~")[0] === item.id.split("~")[0] && x.help.includes("gave_hint")), JSON.stringify(debrief.neededSupport));
  assert.ok(debrief.demonstrated.some((x: any) => x.stepId === freshStepId && x.independent === true), JSON.stringify(debrief.demonstrated));
  assert.ok(debrief.demonstrated.every((x: any) => x.stepId !== item.id || x.independent === false));
  assert.equal(debrief.evidenceNote, "observations_are_not_validated_evidence");
  assert.ok(debrief.followUp?.templateKey?.startsWith(`${p.subject}.`), JSON.stringify(debrief.followUp));

  // 5. Project on the same objective: revisions, photo of physical work, feedback, pinned share.
  const proj = await L(w.learnerToken, "POST", `/api/learning/learners/${w.learnerId}/projects`, {
    clientRequestId: `proj-${p.label}`,
    templateKey: p.projectTemplate,
    objectiveRefs: [p.objective.standardCode],
  });
  assert.equal(proj.status, 201, JSON.stringify(proj.body));
  const project = proj.body.project;
  assert.equal(project.learnerId ?? w.learnerId, w.learnerId);
  assert.ok(project.objectiveRefs.some((o: any) => o.ref === p.objective.standardCode && o.source !== "template"), JSON.stringify(project.objectiveRefs));
  assert.deepEqual(proj.body.unverifiedObjectiveRefs, []);
  const art = await L(w.learnerToken, "POST", `/api/learning/projects/${project.id}/artifacts`, { clientRequestId: `art-${p.label}`, kind: "mixed", title: "My work" });
  assert.equal(art.status, 201, JSON.stringify(art.body));
  const artifactId: string = art.body.artifact.id;
  const save = (base: string | null, blocks: unknown[], mediaIds: string[] = []) =>
    L(w.learnerToken, "POST", `/api/learning/artifacts/${artifactId}/revisions`, { clientRevisionId: randomUUID(), baseRevisionId: base, content: { blocks }, mediaIds, deviceId: "tablet" });
  const r1 = await save(null, [{ id: "b1", type: "text", text: p.workText[0] }]);
  assert.equal(r1.status, 201, JSON.stringify(r1.body));
  assert.deepEqual(r1.body.revision.provenance.contributions.map((c: any) => c.kind), ["learner_authored"]);
  const intent = await L(w.learnerToken, "POST", `/api/learning/projects/${project.id}/media/intents`, { uploadKey: `photo-${p.label}`, kind: "photo", mime: "image/png", bytes: PNG.length, sha256: sha(PNG), altText: "Photo of my paper model" });
  assert.equal(intent.status, 201, JSON.stringify(intent.body));
  const mediaId: string = intent.body.media.id;
  const put = await learningApp.inject({ method: "PUT", url: `/api/learning/media/${mediaId}/content`, headers: { authorization: `Bearer ${w.learnerToken}`, "content-type": "application/octet-stream" }, payload: PNG });
  assert.ok([200, 201].includes(put.statusCode), put.body);
  assert.equal(put.json().media.status, "ready", put.body);
  const r2 = await save(r1.body.revision.id, [{ id: "b1", type: "text", text: p.workText[1] }, { id: "m1", type: "media", mediaId }], [mediaId]);
  assert.equal(r2.status, 201, JSON.stringify(r2.body));
  const rev2: string = r2.body.revision.id;
  const fb = await L(w.teacherToken, "POST", `/api/learning/artifacts/${artifactId}/feedback`, { clientRequestId: `fb-${p.label}`, revisionId: rev2, body: "Can you label one more part?" });
  assert.equal(fb.status, 201, JSON.stringify(fb.body));
  assert.equal(fb.body.feedback.currency, "current");
  assert.equal(fb.body.feedback.authorKind, "adult");
  const pEntry = await L(w.learnerToken, "POST", `/api/learning/learners/${w.learnerId}/portfolio/entries`, { clientRequestId: `entry-${p.label}`, artifactId, revisionId: rev2, title: "My best work" });
  assert.equal(pEntry.status, 201, JSON.stringify(pEntry.body));
  assert.equal(pEntry.body.entry.status, "private");
  const entryId: string = pEntry.body.entry.id;
  const sharePreview = await L(w.learnerToken, "POST", `/api/learning/portfolio/entries/${entryId}/shares/preview`, { audience: "teachers" });
  assert.equal(sharePreview.status, 200, JSON.stringify(sharePreview.body));
  assert.deepEqual(sharePreview.body.members.map((m: any) => m.userId), [w.teacherId]);
  assert.equal(sharePreview.body.revision.id, rev2);
  const share = await L(w.learnerToken, "POST", `/api/learning/portfolio/entries/${entryId}/shares`, { clientRequestId: `share-${p.label}`, audience: "teachers" });
  assert.equal(share.status, 201, JSON.stringify(share.body));
  const shareId: string = share.body.share.id;
  const teacherRead = await L(w.teacherToken, "GET", `/api/learning/portfolio/shares/${shareId}`);
  assert.equal(teacherRead.status, 200, JSON.stringify(teacherRead.body));
  assert.equal(teacherRead.body.revision.id, rev2);
  const r3 = await save(rev2, [{ id: "b1", type: "text", text: p.workText[2] }, { id: "m1", type: "media", mediaId }], [mediaId]);
  assert.equal(r3.status, 201, JSON.stringify(r3.body));
  const stillPinned = await L(w.teacherToken, "GET", `/api/learning/portfolio/shares/${shareId}`);
  assert.equal(stillPinned.body.revision.id, rev2, "a later private edit never expands the earlier share");
  assert.equal(stillPinned.body.revision.content.blocks[0].text, p.workText[1]);
  const detail = await L(w.learnerToken, "GET", `/api/learning/projects/${project.id}`);
  const artView = detail.body.artifacts.find((a: any) => a.id === artifactId);
  assert.equal(artView.head.id, r3.body.revision.id);
  assert.equal(artView.feedback.find((x: any) => x.id === fb.body.feedback.id).currency, "stale", "feedback on revision 2 no longer reads as current");

  // 6. Optional reflection on the project + a support-card request shared and acknowledged.
  const reflection = await F(w.learnerToken, "POST", "/api/family/learner/voice/reflections", {
    clientRequestId: `refl-${p.label}`,
    projectId: project.id,
    goalId: goal.body.goal.id,
    responses: p.reflection,
  });
  assert.equal(reflection.status, 201, JSON.stringify(reflection.body));
  assert.equal(reflection.body.reflection.evidenceNote, "reflections_are_not_learning_evidence");
  const card = await F(w.learnerToken, "POST", "/api/family/learner/voice/support-card/revisions", {
    clientRequestId: `card-${p.label}`,
    expectedRevision: 0,
    requests: [{ requestKey: p.supportRequest, expression: null, context: p.subject }],
  });
  assert.equal(card.status, 201, JSON.stringify(card.body));
  assert.deepEqual(card.body.conflicts, []);
  const voicePreview = await F(w.learnerToken, "POST", "/api/family/learner/voice/shares/preview", { subjectKind: "support_card", subjectId: card.body.revisionId, audience: "teachers" });
  assert.equal(voicePreview.status, 200, JSON.stringify(voicePreview.body));
  assert.deepEqual(voicePreview.body.audience.map((a: any) => a.userId), [w.teacherId]);
  const voiceShare = await F(w.learnerToken, "POST", "/api/family/learner/voice/shares", {
    clientRequestId: `vshare-${p.label}`,
    subjectKind: "support_card",
    subjectId: card.body.revisionId,
    audience: "teachers",
    previewDigest: voicePreview.body.previewDigest,
  });
  assert.equal(voiceShare.status, 201, JSON.stringify(voiceShare.body));
  const teacherVoice = await F(w.teacherToken, "GET", `/api/family/learners/${w.learnerId}/voice/shared`);
  assert.equal(teacherVoice.status, 200, JSON.stringify(teacherVoice.body));
  assert.equal(teacherVoice.body.shares[0].preview.requests[0].requestKey, p.supportRequest);
  const ack = await F(w.teacherToken, "POST", `/api/family/learners/${w.learnerId}/voice/shares/${voiceShare.body.share.id}/acknowledge`, { status: "acknowledged" });
  assert.equal(ack.status, 200, JSON.stringify(ack.body));
  const mine = await F(w.learnerToken, "GET", "/api/family/learner/voice");
  assert.equal(mine.body.shares.find((x: any) => x.id === voiceShare.body.share.id).ackStatus, "acknowledged");

  // 7. Teacher signals and review: supported and independent evidence kept apart; approval via assignments.
  const signals = await L(w.teacherToken, "GET", `/api/learning/classroom-sessions/${liveId}/signals`);
  assert.equal(signals.status, 200, JSON.stringify(signals.body));
  const mineSignal = signals.body.learners.find((x: any) => x.learnerId === w.learnerId);
  assert.equal(mineSignal.joinStatus, "joined");
  assert.ok(mineSignal.evidence.supported >= 1, `supported attempt counted: ${JSON.stringify(mineSignal.evidence)}`);
  assert.ok(mineSignal.evidence.correct >= 1, "independent correct attempt counted");
  assert.ok(mineSignal.evidence.correct < mineSignal.evidence.attempted, "the supported attempt is not counted as an independent correct answer");
  assert.equal(signals.body.learners.find((x: any) => x.learnerId === w.absentLearnerId).joinStatus, "expected");
  const review = await L(w.teacherToken, "GET", `/api/learning/classroom-sessions/${liveId}/review`);
  assert.equal(review.status, 200, JSON.stringify(review.body));
  assert.equal(review.body.contract, "classroom-review/v1");
  const catchUp = review.body.nextTeaching.find((n: any) => n.kind === "catch_up_for_missed_session");
  assert.deepEqual(catchUp.learnerIds, [w.absentLearnerId]);
  assert.equal(catchUp.approveVia.method, "POST");
  assert.equal(catchUp.approveVia.path, "/api/learning/assignments");
  assert.deepEqual(catchUp.approveVia.body.objectiveSnapshot, p.objective, "the follow-up keeps the same objective");
  const endLive = await L(w.teacherToken, "POST", `/api/learning/classroom-sessions/${liveId}/end`);
  assert.equal(endLive.status, 200, JSON.stringify(endLive.body));
  const late = await L(w.teacherToken, "POST", `/api/learning/classroom-sessions/${liveId}/commands`, { clientCommandId: `late-${p.label}`, kind: "pause_class" });
  assert.equal(late.status, 409);
  assert.equal(late.body.error.code, "stale_session");

  // 8. One workload path: the assignment and the project's next milestone appear once each.
  const day = await F(w.learnerToken, "GET", "/api/family/learner/day-context");
  assert.equal(day.status, 200, JSON.stringify(day.body).slice(0, 400));
  const assignmentItems = day.body.assignments.filter((a: any) => a.assignmentId === assignment.id);
  assert.equal(assignmentItems.length, 1, "the assignment appears once");
  const projectItems = day.body.projectWork.filter((x: any) => x.projectId === project.id);
  assert.equal(projectItems.length, 1, "one next milestone per active project");
  assert.match(projectItems[0].id, new RegExp(`^project-milestone:${project.id}:`));
  const ids = [...day.body.assignments.map((a: any) => a.id), ...day.body.projectWork.map((x: any) => x.id)];
  assert.equal(new Set(ids).size, ids.length, "no work item id appears twice");

  // 9. Lifecycle: one export would carry the connected journey. TODAY the N5
  // owner refuses a realistic learner because PRE-EXISTING review_required
  // classes are populated (brain state, guardian/teacher/caregiver links,
  // enrollments, usage ledgers, notification tasks, teacher assignments…).
  // Pin that hold honestly: none of the NEW E1–E5 classes is among the
  // blockers (they are all owned), and nothing is partially exported.
  const { learningData } = await import("../src/services/learning-data-lifecycle.js");
  const NEW_CLASSES = ["co_learning_sessions", "co_learning_events", "co_learning_followups", "learner_projects", "learner_project_milestones", "learner_project_artifacts", "learner_project_artifact_revisions", "learner_project_media", "learner_project_feedback", "learner_portfolio_entries", "learner_portfolio_shares", "classroom_session_participants", "classroom_help_requests", "learner_voice_goals", "learner_reflections", "learner_support_card_revisions", "learner_voice_shares"];
  const refusedExport = await learningData(db, { subjectId: w.learnerId, tenantId: w.tenantId }).then(() => null, (e: Error) => e);
  assert.ok(refusedExport, "a realistic learner's export is held by pre-existing unowned classes");
  const blockers = refusedExport.message.replace(/^learner_lifecycle_owner_review_required:/, "").split(",");
  for (const cls of NEW_CLASSES) assert.equal(blockers.includes(cls), false, `${cls} must never block the lifecycle owner`);
  // Identity continuity straight from the owning tables.
  const [coRow] = await db.select().from(s.coLearningSessions).where(d.eq(s.coLearningSessions.id, coId));
  assert.equal(coRow.lessonSessionId, lessonSessionId, "co-learning stays bound to the same lesson session");
  assert.equal(coRow.learnerId, w.learnerId);
  assert.equal(coRow.adultUserId, w.helperId, "the adult is the verified caller who joined");
  const [participant] = await db.select().from(s.classroomSessionParticipants).where(d.and(d.eq(s.classroomSessionParticipants.liveSessionId, liveId), d.eq(s.classroomSessionParticipants.learnerId, w.learnerId)));
  assert.equal(participant.lessonSessionId, lessonSessionId, "the class participant points at the same lesson session");
  const [shareRow] = await db.select().from(s.learnerPortfolioShares).where(d.eq(s.learnerPortfolioShares.id, shareId));
  assert.equal(shareRow.revisionId, rev2);
  assert.equal(shareRow.learnerId, w.learnerId);
  const [goalRow] = await db.select().from(s.learnerGoals).where(d.eq(s.learnerGoals.id, goal.body.goal.id));
  assert.equal(goalRow.learnerId, w.learnerId);
  assert.equal(goalRow.tenantId, w.tenantId);
  return { w, assignment, lessonSessionId, projectId: project.id, rev2 };
}

const A01: JourneyParams = {
  label: "A01",
  grade: "7",
  subject: "science",
  tutorSlug: "spark",
  conceptId: "science.cells.plant-animal",
  objective: { standardCode: "MS-LS1-2", conceptId: "science.cells.plant-animal", objectiveText: "Compare plant and animal cell parts", targetGrade: "7" },
  projectTemplate: "science-cell-guide",
  helper: "guardian",
  goalStatement: { mode: "text", value: "I want to explain how plant cells are different", symbolRefs: [] },
  reflection: {
    tried: { mode: "selection", value: "drew_a_diagram", symbolRefs: [] },
    help_wanted: { mode: "selection", value: "show_me_first", symbolRefs: [] },
  },
  supportRequest: "check_in_with_me",
  workText: ["Plant cells have a wall.", "Plant cells have a wall and chloroplasts.", "Plant cells have a wall, chloroplasts and a big vacuole."],
};

const A02: JourneyParams = {
  label: "A02",
  grade: "3",
  subject: "math",
  tutorSlug: "nova",
  conceptId: null,
  objective: { standardCode: "3.OA.D.9", objectiveText: "Identify arithmetic patterns", targetGrade: "3" },
  projectTemplate: "math-pattern-investigation",
  helper: "caregiver",
  goalStatement: { mode: "aac_symbols", value: null, symbolRefs: ["sym:numbers", "sym:pattern", "sym:find"] },
  reflection: {
    tried: { mode: "aac_symbols", value: null, symbolRefs: ["sym:count", "sym:blocks"] },
    helped: { mode: "selection", value: "counting_out_loud", symbolRefs: [] },
  },
  supportRequest: "use_pictures",
  workText: ["2, 4, 6, 8", "2, 4, 6, 8 — it grows by 2.", "2, 4, 6, 8, 10 — it grows by 2 each time."],
};

test("A01 connected cells journey: assignment → goal → class lesson → co-learning → project → portfolio → voice → review → one workload → one export", { skip: SKIP }, async () => {
  await journey(A01);
});

test("A02 generalization: unrelated mathematics objective, younger learner, AAC/selection expression, caregiver helper — same journey, no subject conditionals", { skip: SKIP }, async () => {
  await journey(A02);
});
