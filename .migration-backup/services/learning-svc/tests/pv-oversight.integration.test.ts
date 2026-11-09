/**
 * Profile Visibility & Recap pack — adult oversight read model
 * (adult-oversight/1) against a real Postgres, through the real routes.
 *
 *   P18  a parent sees the objective and the content actually served, the
 *        required support and what the device reported, independent vs
 *        helped evidence with uncertainty, the next action and the recap —
 *        explicitly not learning evidence;
 *   P19  a teacher sees the same persisted facts trimmed to their authority
 *        (family/care-team provenance hidden), may pin/assign but has no
 *        profile-amending action; the class view lists actionable
 *        exceptions in roster order;
 *   P20  no-data, insufficient-evidence, unavailable-support, partial,
 *        stale, service-unavailable and unauthorized are distinguishable —
 *        a failed read is never an empty success;
 *   §5   a support_unavailable refusal at prepare (no session) is durable in
 *        the decision record and opens a review path to the support owner.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { writeFixture } from "./helpers/handoff-fixtures.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
  learnerToken: string;
  teacherToken: string;
  teacherId: string;
  strangerToken: string;
  classroomId: string;
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, learnerTeachers, schools, classrooms, classroomEnrollments } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `pvo-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const mk = async (role: string, name: string) =>
    (await db.insert(users).values({ tenantId: t.id, name, email: `pvo-${role.toLowerCase()}-${name.replace(/\W/g, "")}-${stamp}@test.local`, role } as any).returning())[0];
  const parent = await mk("PARENT", "PVO Parent");
  const child = await mk("LEARNER", "PVO Learner");
  const teacher = await mk("TEACHER", "PVO Teacher");
  const stranger = await mk("PARENT", "PVO Stranger");
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Avery Synthetic", gradeLevel: "3" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000) } as any);
  await db.insert(learnerTeachers).values({ tenantId: t.id, learnerId: learner.id, teacherEmail: `pvo-teacher-${stamp}@test.local`, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED" } as any);
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `PVO School ${stamp}` } as any).returning();
  const [classroom] = await db.insert(classrooms).values({ tenantId: t.id, schoolId: school.id, name: "Maths 3", subject: "math", teacherId: teacher.id } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: classroom.id, learnerId: learner.id } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" }),
    teacherToken: await signJWT({ sub: teacher.id, tenantId: t.id, role: "TEACHER" }),
    teacherId: teacher.id,
    strangerToken: await signJWT({ sub: stranger.id, tenantId: t.id, role: "PARENT" }),
    classroomId: classroom.id,
  };
}

async function approveRevision(fam: Family, accommodations: Array<{ accommodation: string; required: boolean; source?: string }>) {
  const { learnerAdaptiveProfiles } = await import("@aivo/db");
  const [row] = await db
    .insert(learnerAdaptiveProfiles)
    .values({ tenantId: fam.tenantId, learnerId: fam.learnerId, profileVersion: 1, enrolledGrade: "3", targetCurriculumGrade: "3", accessProfile: {}, cognitiveProfile: {}, reviewStatus: "approved", accommodations } as any)
    .returning();
  return row;
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload !== undefined ? { payload } : {}) });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body };
}

const prepare = (fam: Family, extra: Record<string, unknown> = {}) =>
  call(fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", ...extra });
const subject = (fam: Family, token = fam.parentToken, tutor = "nova") => call(token, "GET", `/api/learning/learners/${fam.learnerId}/oversight/${tutor}`);

before(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_LESSON_EXPLAINERS = "true";
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => {
  if (SKIP) return;
  delete process.env.AIVO_FEATURE_LESSON_EXPLAINERS;
  const { setOversightCaseOpenerForTests } = await import("../src/routes/adult-oversight.js");
  const { setOversightFaultsForTests } = await import("../src/services/adult-oversight.js");
  setOversightCaseOpenerForTests(null);
  setOversightFaultsForTests(null);
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("P20 no-data: a learner who has not started is not-run everywhere — never zero, never blank", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const list = await call(fam.parentToken, "GET", `/api/learning/learners/${fam.learnerId}/oversight`);
  assert.equal(list.status, 200, JSON.stringify(list.body).slice(0, 300));
  assert.equal(list.body.version, "adult-oversight/1");
  assert.equal(list.body.audience, "family");
  assert.equal(list.body.subjects.reason, "no_data", JSON.stringify(list.body.subjects.data.filter((c: any) => c.reason !== "no_data")));
  assert.equal(list.body.subjects.data.length, 14);
  assert.ok(list.body.subjects.data.every((c: any) => c.reason === "no_data" && c.openGaps === 0));
  assert.equal(list.body.corrections.reason, "no_data");
  writeFixture("oversight.list.no-data", { ...list.body, subjects: { ...list.body.subjects, data: list.body.subjects.data.slice(0, 2) } });

  const d = await subject(fam);
  assert.equal(d.status, 200);
  assert.equal(d.body.state, "not-run");
  assert.equal(d.body.reason, "no_data");
  assert.equal(d.body.objective.reason, "no_data");
  assert.equal(d.body.evidence.reason, "no_data");
  assert.equal(d.body.supports.reason, "no_data");
  assert.equal(d.body.supports.data.profileStatus, "none_on_file");
  assert.equal(d.body.recap.reason, "no_data");
  assert.equal(d.body.recap.data.countsAsLearningEvidence, false);
  assert.deepEqual(d.body.gaps.data, []);
  assert.equal(d.body.adaptation.data.nextAction.kind, "start_learning");
  assert.deepEqual(d.body.subjectKeys, ["math"]);
  writeFixture("oversight.subject.no-data", d.body);
});

test("P18/P19: parent and teacher see the same persisted facts, permission-trimmed", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const revision = await approveRevision(fam, [
    { accommodation: "read_aloud", required: true, source: "iep" },
    { accommodation: "extended_time", required: true, source: "parent" },
  ]);
  const r = await prepare(fam, { clientCapabilities: { tts: true, audio_output: true } });
  assert.equal(r.body.status, "ready", JSON.stringify(r.body).slice(0, 300));
  const revisionNo = r.body.supports.revision;
  const used = await call(fam.parentToken, "POST", `/api/learning/lesson-shell/${r.body.sessionId}/support-delivery`, { supportKey: "read_aloud", state: "used", supportsRevision: revisionNo, clientEventId: "pvo-used-1", surface: "web" });
  assert.equal(used.status, 200, JSON.stringify(used.body));

  const parent = await subject(fam);
  assert.equal(parent.status, 200);
  const o = parent.body;
  assert.equal(o.audience, "family");
  // Objective + the content actually served.
  assert.equal(o.objective.data.contentServed.lessonSessionId, r.body.sessionId);
  assert.equal(o.objective.data.contentServed.lessonTemplateId, "nova.comparing-fractions.v1");
  assert.ok(o.objective.data.contentServed.lessonTitle);
  // Required supports: provenance visible to the family, the device report labelled as such.
  const readAloud = o.supports.data.items.find((i: any) => i.key === "read_aloud");
  assert.equal(readAloud.level, "required");
  assert.equal(readAloud.authority, "school_plan");
  assert.equal(readAloud.outcome, "delivered_reported");
  assert.equal(readAloud.lastReport.state, "used");
  const extended = o.supports.data.items.find((i: any) => i.key === "extended_time");
  assert.equal(extended.authority, "family");
  assert.equal(o.supports.data.profileStatus, "approved");
  assert.equal(o.supports.data.latestDecision.boundary, "prepare");
  assert.equal(o.supports.data.latestDecision.lessonSessionId, r.body.sessionId);
  // Nothing scored yet → honest insufficient evidence, not zero.
  assert.ok(["no_data", "insufficient_evidence"].includes(o.evidence.reason), o.evidence.reason);
  // Recap is engagement only.
  assert.equal(o.recap.data.countsAsLearningEvidence, false);
  assert.ok(o.recap.data.items.some((i: any) => i.kind === "quick_preview" && i.status === "offered"));
  // Family actions: view + request a change (approval required); never an amend.
  const actions = Object.fromEntries(o.actions.map((a: any) => [a.action, a]));
  assert.equal(actions.view_profile.permitted, true);
  assert.equal(actions.request_profile_change.permitted, true);
  assert.equal(actions.request_profile_change.route, `/api/assessments/learner/${fam.learnerId}/profile/revisions/${revision.id}/acknowledge`);
  assert.equal(actions.review_profile_revision.permitted, false);
  assert.equal(actions.pin_objective, undefined);
  assert.ok(o.actions.every((a: any) => a.amendsProfile === false));
  writeFixture("oversight.subject.family-supports-delivered", o);

  const teacher = await subject(fam, fam.teacherToken);
  assert.equal(teacher.status, 200, JSON.stringify(teacher.body).slice(0, 300));
  const t = teacher.body;
  assert.equal(t.audience, "teacher");
  assert.equal(t.objective.data.contentServed.lessonSessionId, r.body.sessionId, "same persisted facts");
  assert.equal(t.supports.data.items.find((i: any) => i.key === "read_aloud").authority, "school_plan");
  assert.equal(t.supports.data.items.find((i: any) => i.key === "extended_time").authority, null, "family provenance trimmed for the teacher");
  const tActions = Object.fromEntries(t.actions.map((a: any) => [a.action, a]));
  assert.equal(tActions.pin_objective.permitted, true);
  assert.equal(tActions.assign_practice.permitted, true);
  assert.equal(tActions.request_profile_change, undefined, "a teacher cannot request the family's profile change");
  assert.equal(tActions.review_profile_revision.permitted, false, "formal profile review belongs to school review roles");
  writeFixture("oversight.subject.teacher-view", t);
});

test("§5/P20 unavailable support: a refusal with no session is durable, distinguishable and reviewable", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await approveRevision(fam, [{ accommodation: "read_aloud", required: true, source: "iep" }]);
  const blocked = await prepare(fam, { clientCapabilities: { tts: false } });
  assert.equal(blocked.body.status, "support_unavailable");
  const { lessonSupportDecisions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const decisions = await db.select().from(lessonSupportDecisions).where(eq(lessonSupportDecisions.learnerId, fam.learnerId));
  assert.equal(decisions.length, 1);
  assert.equal(decisions[0].lessonSessionId, null);
  assert.equal(decisions[0].status, "blocked_recoverable");
  assert.deepEqual(decisions[0].unavailableKeys, ["read_aloud"]);

  const d = await subject(fam);
  assert.equal(d.body.reason, "unavailable_support");
  assert.equal(d.body.state, "degraded");
  assert.equal(d.body.supports.reason, "unavailable_support");
  assert.equal(d.body.supports.data.latestDecision.status, "blocked_recoverable");
  // No session or plan exists — the approved revision's required support is still listed, as unavailable.
  const ra = d.body.supports.data.items.find((i: any) => i.key === "read_aloud");
  assert.equal(ra.level, "required");
  assert.equal(ra.authority, "school_plan");
  assert.equal(ra.outcome, "unavailable");
  const gap = d.body.gaps.data.find((g: any) => g.kind === "support_unavailable");
  assert.ok(gap, JSON.stringify(d.body.gaps));
  assert.deepEqual(gap.detail.supportKeys, ["read_aloud"]);
  assert.equal(gap.reviewPath.action, "request_support_review");
  assert.equal(gap.reviewPath.amendsProfile, false);
  assert.equal(d.body.adaptation.data.nextAction.kind, "resolve_support");
  writeFixture("oversight.subject.unavailable-support", d.body);

  // The review path is real: the support-case owner receives an access_failure case.
  const { setOversightCaseOpenerForTests } = await import("../src/routes/adult-oversight.js");
  const seen: any[] = [];
  setOversightCaseOpenerForTests(async (req) => {
    seen.push(req);
    return seen.length === 1 ? { status: "opened", caseId: "00000000-0000-4000-8000-0000000000aa" } : { status: "merged", caseId: "00000000-0000-4000-8000-0000000000aa" };
  });
  try {
    const opened = await call(fam.parentToken, "POST", gap.reviewPath.route, gap.reviewPath.body);
    assert.equal(opened.status, 201, JSON.stringify(opened.body));
    assert.equal(opened.body.status, "opened");
    assert.equal(seen[0].category, "access_failure");
    assert.equal(seen[0].idempotencyKey, `oversight-review:${fam.learnerId}:nova:${gap.id}`);
    writeFixture("oversight.review-request.opened", opened.body);
    const again = await call(fam.teacherToken, "POST", gap.reviewPath.route, gap.reviewPath.body);
    assert.equal(again.status, 200);
    assert.equal(again.body.status, "merged");
    const stale = await call(fam.parentToken, "POST", gap.reviewPath.route, { gapId: "support_unavailable:calculator" });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.code, "gap_not_open");
    setOversightCaseOpenerForTests(async () => ({ status: "unavailable", reason: "support_service_not_configured" }));
    const down = await call(fam.parentToken, "POST", gap.reviewPath.route, gap.reviewPath.body);
    assert.equal(down.status, 503);
    assert.equal(down.body.status, "unavailable");
    assert.equal(down.body.caseId, null);
    writeFixture("oversight.review-request.unavailable", down.body);
  } finally {
    setOversightCaseOpenerForTests(null);
  }

  // The class view lists the exception, roster-ordered, with no clinical detail.
  const cls = await call(fam.teacherToken, "GET", `/api/learning/classes/${fam.classroomId}/oversight/exceptions`);
  assert.equal(cls.status, 200, JSON.stringify(cls.body).slice(0, 300));
  assert.equal(cls.body.ordering, "display_name");
  const row = cls.body.learners.find((l: any) => l.learnerId === fam.learnerId);
  assert.deepEqual(row.exceptions.map((e: any) => [e.kind, e.tutorSlug]), [["support_unavailable", "nova"]]);
  assert.equal(JSON.stringify(cls.body).includes("iep"), false, "no provenance in the class view");
  writeFixture("oversight.class-exceptions", cls.body);
  const strangerClass = await call(fam.strangerToken, "GET", `/api/learning/classes/${fam.classroomId}/oversight/exceptions`);
  assert.equal(strangerClass.status, 403);

  // Once the device can deliver it, the gap closes (the latest decision is ready).
  const ok = await prepare(fam, { clientCapabilities: { tts: true, audio_output: true } });
  assert.equal(ok.body.status, "ready");
  const after = await subject(fam);
  assert.equal(after.body.gaps.data.some((g: any) => g.kind === "support_unavailable"), false);
  assert.notEqual(after.body.reason, "unavailable_support");
});

test("P20 unauthorized: the learner's own token, an unrelated adult and another tenant are refused — never an empty 200", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const other = await seedFamily();
  const self = await subject(fam, fam.learnerToken);
  assert.equal(self.status, 403);
  assert.equal(self.body.error.code, "relationship_required");
  const stranger = await subject(fam, fam.strangerToken);
  assert.equal(stranger.status, 403);
  const foreign = await subject(fam, other.parentToken);
  assert.equal(foreign.status, 404);
  assert.equal(foreign.body.error.code, "learner_not_found");
  writeFixture("oversight.unauthorized", stranger.body);
  const unknown = await subject(fam, fam.parentToken, "nobody");
  assert.equal(unknown.status, 404);
});

test("P20 service-unavailable and partial: a failed read is its own retryable state; the rest still renders", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await approveRevision(fam, [{ accommodation: "read_aloud", required: true, source: "iep" }]);
  const r = await prepare(fam, { clientCapabilities: { tts: true, audio_output: true } });
  assert.equal(r.body.status, "ready");
  const { setOversightFaultsForTests } = await import("../src/services/adult-oversight.js");
  try {
    setOversightFaultsForTests(["domain"]);
    const d = await subject(fam);
    assert.equal(d.status, 200);
    for (const s of ["objective", "evidence", "adaptation"]) {
      assert.equal(d.body[s].reason, "service_unavailable", s);
      assert.equal(d.body[s].state, "unavailable");
      assert.equal(d.body[s].data, null, `${s} is not an empty success`);
      assert.deepEqual(d.body[s].retry, { retryable: true, afterSeconds: 30 });
    }
    assert.equal(d.body.supports.reason, undefined, "supports still render");
    assert.equal(d.body.supports.data.items[0].key, "read_aloud");
    assert.equal(d.body.gaps.reason, "partial");
    assert.equal(d.body.reason, "partial");
    writeFixture("oversight.subject.service-unavailable", d.body);

    setOversightFaultsForTests(["decision", "barriers"]);
    const p = await subject(fam);
    assert.equal(p.body.supports.reason, "partial");
    assert.ok(p.body.supports.data, "partial keeps the facts that were read");

    setOversightFaultsForTests(["profile", "latest_session", "decision", "domain", "session_ids", "pin"]);
    const all = await call(fam.parentToken, "GET", `/api/learning/learners/${fam.learnerId}/oversight`);
    assert.equal(all.status, 200);
    assert.ok(all.body.subjects.data.every((c: any) => c.reason === "service_unavailable" || c.reason === "partial"));
    setOversightFaultsForTests(["corrections"]);
    const corr = await call(fam.parentToken, "GET", `/api/learning/learners/${fam.learnerId}/oversight`);
    assert.equal(corr.body.corrections.reason, "service_unavailable");
  } finally {
    setOversightFaultsForTests(null);
  }
});

test("P20 insufficient vs ok vs stale evidence are judged from the evidence rows' own age", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r = await prepare(fam);
  const { adaptiveMasteryEvidence, lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(lessonSessions).set({ status: "COMPLETED", completedAt: new Date() }).where(eq(lessonSessions.id, r.body.sessionId));
  const row = (attempted: number, createdAt: Date, extra: Record<string, unknown> = {}) => ({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    lessonSessionId: r.body.sessionId,
    subjectKey: "math",
    skillId: "ccss-math.3.NF.A.3",
    standardCode: "3.NF.A.3",
    supportLevel: 1,
    attempted,
    correct: attempted,
    hintsUsed: 0,
    outcome: "mastered_independent",
    createdAt,
    ...extra,
  });
  await db.insert(adaptiveMasteryEvidence).values(row(1, new Date()) as any);
  let d = await subject(fam);
  assert.equal(d.body.evidence.reason, "insufficient_evidence");
  assert.ok(d.body.evidence.data.uncertainty.includes("few_observations"));
  writeFixture("oversight.subject.insufficient-evidence", d.body.evidence);

  await db.insert(adaptiveMasteryEvidence).values([row(2, new Date()), row(2, new Date(), { hintsUsed: 2, outcome: "mastered_with_support" })] as any);
  d = await subject(fam);
  assert.equal(d.body.evidence.reason, undefined, JSON.stringify(d.body.evidence).slice(0, 300));
  assert.equal(d.body.evidence.state, "live");
  assert.equal(d.body.evidence.data.counts.independent, 2);
  assert.equal(d.body.evidence.data.counts.supported, 1);
  assert.equal(d.body.evidence.data.freshness, "fresh");

  const old = new Date(Date.now() - 40 * 86_400_000);
  await db.update(adaptiveMasteryEvidence).set({ createdAt: old }).where(eq(adaptiveMasteryEvidence.learnerId, fam.learnerId));
  await db.update(lessonSessions).set({ startedAt: old, completedAt: old }).where(eq(lessonSessions.id, r.body.sessionId));
  d = await subject(fam);
  assert.equal(d.body.evidence.reason, "stale");
  assert.equal(d.body.evidence.data.freshness, "stale");
  assert.ok(d.body.evidence.data.ageDays >= 40);
  assert.equal(d.body.objective.reason, "stale");
  writeFixture("oversight.subject.stale", d.body);
  const cls = await call(fam.teacherToken, "GET", `/api/learning/classes/${fam.classroomId}/oversight/exceptions`);
  assert.ok(cls.body.learners[0].exceptions.some((e: any) => e.kind === "evidence_stale"));
});
