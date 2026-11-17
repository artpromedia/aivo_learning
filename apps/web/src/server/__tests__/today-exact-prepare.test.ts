import { beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";

let cookie: string;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (key: string) => key === "aivo_session" ? { value: cookie } : undefined }), headers: async () => ({ get: () => null }) }));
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
