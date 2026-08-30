/**
 * Aivo redesign D1: the web-local response-method mirror
 * (POST /api/lesson-shell/:sessionId/response-method).
 *
 * How the learner answers is THEIR choice for the session: switching is
 * always allowed, changes nothing about the lesson or the scoring, and
 * survives a resume because it lives on the durable shell state. These tests
 * drive the REAL handler and pin the contract the learning-svc twin declares:
 * the closed RESPONSE_METHODS enum, { accepted, method } on success, and the
 * same scope + not-a-shell-session behavior as the sibling event route.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

async function json(res: Response) {
  return res.json() as Promise<{ status: string; data?: unknown; error?: { code: string } }>;
}

async function setMethod(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/response-method/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/response-method`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ sessionId }) },
  );
}

/** Minimal but REAL shell payload: what shellOf + tickClock actually read. */
function shellData() {
  const now = new Date().toISOString();
  return {
    lesson: { title: "Counting on", steps: [{ id: "step-0" }, { id: "step-1" }] },
    state: {
      version: 1,
      mode: "lesson",
      stepIndex: 0,
      attempts: 0,
      hintLevel: 0,
      hintsUsed: 0,
      stars: 0,
      masteryStart: 50,
      masteryEst: 50,
      breaks: 0,
      paused: false,
      pausedAt: null,
      activeMs: 0,
      clockAt: now,
      outcomes: [],
      applied: {},
      startedAt: now,
      completedAt: null,
    },
    templateId: "tpl-counting-01",
  } as unknown as Record<string, unknown>;
}

let T: string;
let asPip: string; // learner "rm-pip", owner of the session
let asOtherLearner: string;
let sessionId: string;
let strangerSessionId: string;
let notAShellSessionId: string;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-respmethod-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values([
      { id: "rm-pip", tenantId: T, firstName: "Pip", lastName: "Hale", grade: "Grade 2", guardianIds: [] },
      { id: "rm-quill", tenantId: T, firstName: "Quill", lastName: "Baros", grade: "Grade 2", guardianIds: [] },
    ])
    .onConflictDoNothing();
  const rows = await db
    .insert(s.webLessonShellSessions)
    .values([
      { tenantId: T, learnerId: "rm-pip", tutorSlug: "nova", mode: "lesson", status: "in_progress", sessionData: shellData() },
      { tenantId: T, learnerId: "rm-quill", tutorSlug: "nova", mode: "lesson", status: "in_progress", sessionData: shellData() },
      { tenantId: T, learnerId: "rm-pip", tutorSlug: "nova", mode: "lesson", status: "in_progress", sessionData: {} },
    ])
    .returning();
  sessionId = rows[0].id;
  strangerSessionId = rows[1].id;
  notAShellSessionId = rows[2].id;

  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  asPip = await sealSession({ userId: "rm-pip", role: "learner", tenantId: T });
  asOtherLearner = await sealSession({ userId: "rm-quill", role: "learner", tenantId: T });
}, 120_000);

describe("response method: the learner's session-scoped choice", () => {
  it("accepts a method from the shared enum and persists it on the shell state", async () => {
    currentCookie = asPip;
    const res = await setMethod(sessionId, { method: "aac" });
    expect(res.status).toBe(200);
    expect((await json(res)).data).toEqual({ accepted: true, method: "aac" });

    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    const [row] = await db
      .select()
      .from(s.webLessonShellSessions)
      .where(eq(s.webLessonShellSessions.id, sessionId));
    const stored = row.sessionData as { state: { responseMethod?: string; stepIndex: number } };
    expect(stored.state.responseMethod).toBe("aac");
    // Switching a method touches nothing else about the lesson.
    expect(stored.state.stepIndex).toBe(0);
  });

  it("switching again is always allowed and logs from -> to", async () => {
    currentCookie = asPip;
    expect((await json(await setMethod(sessionId, { method: "switch" }))).data).toEqual({
      accepted: true,
      method: "switch",
    });

    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const db = await getDb();
    const events = await db
      .select()
      .from(s.webLessonShellEvents)
      .where(and(eq(s.webLessonShellEvents.sessionId, sessionId), eq(s.webLessonShellEvents.eventType, "response_method_changed")));
    expect(events.length).toBe(2);
    const payloads = events.map((e) => e.payload as { from: string | null; to: string });
    expect(payloads).toContainEqual({ from: null, to: "aac" });
    expect(payloads).toContainEqual({ from: "aac", to: "switch" });
  });

  it("every one of the eight shared methods is accepted", async () => {
    const { RESPONSE_METHODS } = await import("@aivo/lesson-shell");
    currentCookie = asPip;
    for (const method of RESPONSE_METHODS) {
      const res = await setMethod(sessionId, { method });
      expect(res.status).toBe(200);
      expect((await json(res)).data).toEqual({ accepted: true, method });
    }
  });

  it("rejects a method outside the enum, and a missing one", async () => {
    currentCookie = asPip;
    const res = await setMethod(sessionId, { method: "telepathy" });
    expect(res.status).toBe(400);
    expect((await json(res)).error?.code).toBe("invalid_response_method");
    expect((await setMethod(sessionId, {})).status).toBe(400);
  });

  it("404s an unknown session and 409s a row that is not a lesson-shell session", async () => {
    currentCookie = asPip;
    expect((await setMethod("no-such-session", { method: "tap" })).status).toBe(404);
    const res = await setMethod(notAShellSessionId, { method: "tap" });
    expect(res.status).toBe(409);
    expect((await json(res)).error?.code).toBe("not_a_lesson_shell_session");
  });

  it("another learner cannot set the method on someone else's session", async () => {
    currentCookie = asOtherLearner;
    const res = await setMethod(sessionId, { method: "voice" });
    expect(res.status).toBe(403);
    expect((await json(res)).error?.code).toBe("FORBIDDEN");
    // The owner's own session still answers.
    currentCookie = asPip;
    expect((await setMethod(strangerSessionId, { method: "voice" })).status).toBe(403);
  });

  it("unauthenticated calls are 401", async () => {
    currentCookie = undefined;
    expect((await setMethod(sessionId, { method: "tap" })).status).toBe(401);
  });
});
