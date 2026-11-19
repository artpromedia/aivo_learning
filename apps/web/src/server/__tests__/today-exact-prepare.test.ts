import { beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { deriveTaskActivationCommandId } from "@aivo/tutor-surface-protocol";

let cookie: string;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (key: string) => key === "aivo_session" ? { value: cookie } : undefined }), headers: async () => ({ get: () => null }) }));
vi.mock("../services/adaptive-plan/discoveryReadiness", async (original) => {
  const readiness = await original<typeof import("../services/adaptive-plan/discoveryReadiness")>();
  return { ...readiness, resolveDiscoveryForToday: async (...args: Parameters<typeof readiness.resolveDiscoveryForToday>) =>
    ({ ...await readiness.resolveDiscoveryForToday(...args), activeLearningPermitted: true }) };
});
const learnerId = "today-exact-learner";
let actor: { id: string; tenantId: string; role: "learner" };
async function prepare(body: Record<string, unknown>) {
  const { POST } = await import("../../app/api/lesson-shell/prepare/route");
  return POST(new Request("http://localhost/api/lesson-shell/prepare", { method: "POST", body: JSON.stringify({ learnerId, tutorSlug: "nova", ...body }) }));
}
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-today-exact-${Date.now()}-${Math.random()}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  const s = await import("../db/schema");
  actor = { id: learnerId, tenantId: DEFAULT_TENANT_ID, role: "learner" };
  const db = await getDb();
  await db.insert(s.learners).values({ id: learnerId, tenantId: actor.tenantId, firstName: "Test", lastName: "Today", grade: "Grade 3", guardianIds: [] });
  await db.insert(s.brainStates).values({ tenantId: actor.tenantId, learnerId, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: actor.tenantId, learnerId, score: 4, total: 5, responses: [] });
  await db.insert(s.learnerPlanAssignments).values({ tenantId: actor.tenantId, learnerId, planId: "premium", status: "active", source: "today-fixture" });
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  cookie = await sealSession({ userId: learnerId, tenantId: actor.tenantId, role: "learner" });
}, 120_000);

describe("Today exact destinations through the authenticated prepare seam", () => {
  it("confirms a legacy template's normalized Today objective without inventing a graph ID", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const planId = randomUUID();
    const taskOccurrenceId = randomUUID();
    const todayObjectiveId = "4.MD.C.5";
    const todayLessonId = "nova.right-angles.v1";
    const todayCommandId = deriveTaskActivationCommandId({ tenantId: actor.tenantId, learnerId, occurrenceId: taskOccurrenceId });
    await db.update(s.learners).set({ grade: "Grade 4" }).where(eq(s.learners.id, learnerId));
    try {
      await db.insert(s.webAdaptiveDailyPlans).values({
        id: planId, tenantId: actor.tenantId, learnerId, planDate: "2026-01-01", itemsJson: [], policyVersion: "today-test",
      });
      await db.insert(s.webAdaptiveTaskOccurrences).values({
        id: taskOccurrenceId, tenantId: actor.tenantId, learnerId, planId, civilDay: "2026-01-01",
        slotKey: "legacy-math", itemId: "legacy-math", targetKind: "lesson", tutorSlug: "nova",
        objectiveId: todayObjectiveId, graphSkillId: todayObjectiveId,
      });
      const response = await prepare({ taskOccurrenceId, todayCommandId, todayObjectiveId, todayLessonId });
      const body = await response.json();
      expect(response.status, JSON.stringify(body)).toBe(200);
      expect(body.data.todayBinding).toMatchObject({ taskOccurrenceId, objectiveId: todayObjectiveId, lessonId: todayLessonId });
    } finally {
      await db.update(s.learners).set({ grade: "Grade 3" }).where(eq(s.learners.id, learnerId));
    }
  });

  it("starts only after exact prepare and completes only the selected same-tutor task", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { POST: start } = await import("../../app/api/learn/plan/today/items/[itemId]/start/route");
    const { POST: complete } = await import("../../app/api/lesson-shell/[sessionId]/complete/route");
    const db = await getDb();
    const planId = randomUUID();
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    const tasks = ["ccss-math.3.NF.A.3a", "ccss-math.3.NF.A.1"].map((objectiveId, index) => ({
      id: `exact-math-${index}`, occurrenceId: randomUUID(), objectiveId, graphSkillId: objectiveId,
      kind: "lesson", sourceType: "tutor", tutorSlug: "nova", sourceId: objectiveId, state: "ready",
    }));
    await db.insert(s.webAdaptiveDailyPlans).values({
      id: planId, tenantId: actor.tenantId, learnerId, planDate: day, itemsJson: tasks, policyVersion: "today-test",
    });
    await db.insert(s.webAdaptivePlanEvents).values({
      tenantId: actor.tenantId, learnerId, planId, eventType: "civil_day_context", itemId: "day",
      payload: { start: new Date(now - 10000).toISOString(), end: new Date(now + 60000).toISOString() },
    });
    await db.insert(s.webAdaptiveTaskOccurrences).values(tasks.map((item) => ({
      id: item.occurrenceId, tenantId: actor.tenantId, learnerId, planId, civilDay: day,
      slotKey: item.id, itemId: item.id, targetKind: "targeted", tutorSlug: "nova",
      objectiveId: item.objectiveId, graphSkillId: item.graphSkillId,
    })));
    const [first, selected] = tasks;
    const taskOccurrenceId = selected.occurrenceId;
    const commandId = deriveTaskActivationCommandId({ tenantId: actor.tenantId, learnerId, occurrenceId: taskOccurrenceId });
    const readOccurrence = async (id: string) =>
      (await db.select().from(s.webAdaptiveTaskOccurrences).where(eq(s.webAdaptiveTaskOccurrences.id, id)))[0];
    const started = await start(new Request("http://localhost/start", {
      method: "POST", body: JSON.stringify({ planId, clientOpId: commandId, taskOccurrenceId }),
    }), { params: Promise.resolve({ itemId: selected.id }) });
    expect(started.status).toBe(200);
    expect((await started.json()).data.receipt.occurrenceId).toBe(taskOccurrenceId);
    expect((await readOccurrence(taskOccurrenceId)).state).toBe("ready");
    const target = { taskOccurrenceId, todayCommandId: commandId, todayObjectiveId: selected.objectiveId };
    expect((await prepare({ ...target, todayLessonId: "different-lesson" })).status).toBe(409);
    expect((await readOccurrence(taskOccurrenceId)).state).toBe("ready");
    await db.update(s.webAdaptiveTaskOccurrences).set({ state: "in-progress" })
      .where(eq(s.webAdaptiveTaskOccurrences.id, taskOccurrenceId));
    const prepared = await prepare(target);
    expect(prepared.status).toBe(200);
    const { sessionId, todayBinding } = (await prepared.json()).data;
    expect(todayBinding).toMatchObject({ taskOccurrenceId, objectiveId: selected.objectiveId, commandId });
    expect((await readOccurrence(taskOccurrenceId)).launchedSessionId).toBe(sessionId);
    const finish = () => complete(new Request("http://localhost/complete", { method: "POST" }), { params: Promise.resolve({ sessionId }) });
    expect((await finish()).status).toBe(200);
    const settlement = await readOccurrence(taskOccurrenceId);
    expect(settlement).toMatchObject({ state: "completed", launchedSessionId: sessionId });
    expect(settlement.completionId).toBeTruthy();
    expect((await finish()).status).toBe(200);
    expect((await readOccurrence(taskOccurrenceId)).completionId).toBe(settlement.completionId);
    expect(await readOccurrence(first.occurrenceId)).toMatchObject({ state: "ready", launchedSessionId: null, completionId: null });
  }, 30_000);

  it("reads per-skill review using the authenticated learner, exact session and subject", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { GET: summary } = await import("../../app/api/lesson-shell/[sessionId]/summary/route");
    const { GET: skills } = await import("../../app/api/learn/retention/skills/route");
    const db = await getDb();
    const sessionId = randomUUID();
    const scope = { tenantId: actor.tenantId, learnerId, sessionId, tutorSlug: "nova", subject: "math" };
    await db.insert(s.webLessonShellSummaries).values({
      ...scope, skillCode: "fractions", summary: { learnerId, governedEvidenceOutcome: "participation_only" },
    });
    const review = { ...scope, stepJson: {}, scheduledFor: new Date(), policyVersion: "fixture" };
    const responded = { outcome: "almost", respondedAt: new Date() };
    await db.insert(s.webRetentionChecks).values([
      { ...review, ...responded, stepId: "reviewed", skillCode: "compare-fractions" },
      { ...review, stepId: "pending", skillCode: "pending" },
      { ...review, ...responded, stepId: "other-subject", subject: "reading", skillCode: "reading" },
      { ...review, ...responded, stepId: "other-run", sessionId: randomUUID(), skillCode: "area" },
      { ...review, ...responded, stepId: "other-learner", learnerId: "someone-else", skillCode: "geometry" },
    ]);
    const result = await summary(new Request("http://localhost/summary"), { params: Promise.resolve({ sessionId }) });
    expect(result.status).toBe(200);
    expect((await result.json()).data.skillProgress).toEqual([
      { subject: "math", skillId: "compare-fractions", label: null, state: "reviewed" },
      { subject: "math", skillId: "fractions", label: null, state: "practised" },
    ]);
    const path = await skills(new Request(`http://localhost/skills?tutor=nova&learnerId=${learnerId}`));
    expect(path.status).toBe(200);
    expect((await path.json()).data.map((skill: { skillId: string }) => skill.skillId)).toEqual(["area", "compare-fractions", "reading"]);
    expect((await skills(new Request("http://localhost/skills?tutor=nova&learnerId=someone-else"))).status).toBe(404);
  });

  it("shows Sage's stored umbrella subject without merging explicitly scoped writing", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { GET: summary } = await import("../../app/api/lesson-shell/[sessionId]/summary/route");
    const { GET: skills } = await import("../../app/api/learn/retention/skills/route");
    const db = await getDb();
    const sessionId = randomUUID();
    const scope = { tenantId: actor.tenantId, learnerId, sessionId, tutorSlug: "sage", subject: "Reading & Writing" };
    await db.insert(s.webLessonShellSummaries).values({
      ...scope, skillCode: "sage-completion", summary: { learnerId, governedEvidenceOutcome: "mastered" },
    });
    const review = { ...scope, stepJson: {}, scheduledFor: new Date(), policyVersion: "fixture", outcome: "almost", respondedAt: new Date(), skillCode: "sage-review" };
    await db.insert(s.webRetentionChecks).values([
      { ...review, stepId: "legacy-review" },
      { ...review, stepId: "explicit-writing", subject: "writing" },
    ]);
    const result = await summary(new Request("http://localhost/summary"), { params: Promise.resolve({ sessionId }) });
    expect(result.status).toBe(200);
    expect((await result.json()).data.skillProgress).toEqual([
      { subject: "reading", skillId: "sage-review", label: null, state: "reviewed" },
      { subject: "reading", skillId: "sage-completion", label: null, state: "demonstrated" },
    ]);
    const path = await skills(new Request(`http://localhost/skills?tutor=sage&learnerId=${learnerId}`));
    expect(path.status).toBe(200);
    expect((await path.json()).data).toEqual([
      { subject: "reading", skillId: "sage-review", label: null, state: "reviewed" },
      { subject: "writing", skillId: "sage-review", label: null, state: "reviewed" },
    ]);
  });

  it("does not turn calm launch bookkeeping into completion", async () => {
    const { getDb } = await import("../db/client");
    const { readTodayPlan } = await import("../services/adaptive-plan/composer");
    const s = await import("../db/schema");
    const db = await getDb();
    const calmActor = { ...actor, id: "today-calm-learner" };
    await db.insert(s.learners).values({ id: calmActor.id, tenantId: actor.tenantId, firstName: "Calm", lastName: "Today", grade: "Grade 3", guardianIds: [] });
    const now = new Date();
    const before = (await readTodayPlan(db, calmActor, now)).plan.todayTasks;
    const calm = [before.primary, ...before.additional].find((task) => task?.target.kind === "calm")!;
    expect(calm.state).toBe("ready");
    await db.insert(s.webAdaptivePlanEvents).values({ tenantId: actor.tenantId, learnerId: calmActor.id, planId: before.planId!, itemId: calm.id, eventType: "started", payload: {}, clientOpId: "calm-launch" });
    const after = (await readTodayPlan(db, calmActor, now)).plan.todayTasks;
    expect([after.primary, ...after.additional].find((task) => task?.id === calm.id)?.state).toBe("ready");
  });
  it.each(["nova", "spark", "sage"] as const)("keeps %s and the requested run instead of a later run", async (tutorSlug) => {
    const { getDb } = await import("../db/client");
    const { prepareShellSession, getShellSession, shellOf, saveShell } = await import("../services/lesson-shell/store");
    const s = await import("../db/schema");
    const db = await getDb();
    const first = await prepareShellSession(db, actor, { learnerId, tutorSlug, mode: "lesson", startFresh: true });
    expect(first.status).toBe("ready");
    const row = (await getShellSession(db, first.sessionId!))!;
    const shell = shellOf(row)!;
    const stepIndex = Math.min(1, shell.lesson.steps.length - 1);
    await saveShell(db, row.id, { ...shell, state: { ...shell.state, stepIndex } });
    await db.insert(s.webLessonShellSessions).values({ ...row, id: randomUUID(), updatedAt: new Date(Date.now() + 1000) });
    if (tutorSlug === "nova") await db.update(s.learners).set({ grade: "Kindergarten" }).where(eq(s.learners.id, learnerId));
    const response = await prepare({ tutorSlug, resumeSessionId: first.sessionId });
    await db.update(s.learners).set({ grade: "Grade 3" }).where(eq(s.learners.id, learnerId));
    expect(response.status).toBe(200);
    expect((await response.json()).data).toMatchObject({ status: "ready", sessionId: first.sessionId, stepIndex });
    expect((await getShellSession(db, first.sessionId!))!.tutorSlug).toBe(tutorSlug);
  });
  it("returns typed unavailable for ended and wrong-tutor runs without a replacement", async () => {
    const { getDb } = await import("../db/client");
    const { prepareShellSession } = await import("../services/lesson-shell/store");
    const s = await import("../db/schema");
    const db = await getDb();
    const first = await prepareShellSession(db, actor, { learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true });
    const wrong = await prepare({ tutorSlug: "spark", resumeSessionId: first.sessionId });
    expect(wrong.status).toBe(409);
    expect((await wrong.json()).resumeUnavailable.reason).toBe("different_tutor");
    await db.update(s.webLessonShellSessions).set({ status: "completed" }).where(eq(s.webLessonShellSessions.id, first.sessionId!));
    const ended = await prepare({ resumeSessionId: first.sessionId });
    expect(ended.status).toBe(409);
    expect((await ended.json()).resumeUnavailable).toMatchObject({ requestedSessionId: first.sessionId, reason: "completed" });
  });
  it("rejects invalid version and exact-session identities before preparing", async () => {
    expect((await prepare({ assignmentId: "assignment", assignmentVersion: 0 })).status).toBe(400);
    expect((await prepare({ resumeSessionId: "" })).status).toBe(400);
    expect((await prepare({ resumeSessionId: "x".repeat(201) })).status).toBe(400);
  });
  it("rejects an expired saved first step without creating a replacement", async () => {
    const { getDb } = await import("../db/client");
    const { prepareShellSession, getShellSession, shellOf, saveShell } = await import("../services/lesson-shell/store");
    const s = await import("../db/schema");
    const db = await getDb();
    const first = await prepareShellSession(db, actor, { learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true });
    const shell = shellOf((await getShellSession(db, first.sessionId!))!)!;
    const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
    await saveShell(db, first.sessionId!, { ...shell, state: { ...shell.state, stepIndex: 0, pausedAt: old, clockAt: old } });
    const before = await db.select({ id: s.webLessonShellSessions.id }).from(s.webLessonShellSessions).where(eq(s.webLessonShellSessions.learnerId, learnerId));
    const response = await prepare({ resumeSessionId: first.sessionId });
    expect(response.status).toBe(409);
    expect((await response.json()).resumeUnavailable.reason).toBe("expired");
    const after = await db.select({ id: s.webLessonShellSessions.id }).from(s.webLessonShellSessions).where(eq(s.webLessonShellSessions.learnerId, learnerId));
    expect(after).toHaveLength(before.length);
  });
});
