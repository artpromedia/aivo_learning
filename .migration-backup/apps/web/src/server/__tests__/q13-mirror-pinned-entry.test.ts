/**
 * Platform follow-up Q13 / R5 — the web-local prepare MIRROR (the dual()
 * fallback when learning-svc is unconfigured/unreachable/502/503) cannot
 * validate or bind a teacher assignment, a confirmed homework intake, a
 * holiday-plan item or a resolved concept. Its body schema used to STRIP
 * those fields, so a pinned entry silently became an ordinary lesson.
 * Now a pinned entry is refused as a recoverable `tutor_unavailable` state
 * and no session row is written; an unpinned start still serves.
 * Synthetic learner; PGlite.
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

const LEARNER = "q13-mirror-ivy";
let T: string;

async function prepare(body: Record<string, unknown>) {
  const { POST } = await import("../../app/api/lesson-shell/prepare/route");
  const res = await POST(
    new Request("http://localhost/api/lesson-shell/prepare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, json: (await res.json()) as { data?: Record<string, any>; error?: { code: string } } };
}

async function sessionCount(): Promise<number> {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const rows = await (await getDb()).select().from(s.webLessonShellSessions).where(eq(s.webLessonShellSessions.learnerId, LEARNER));
  return rows.length;
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-q13-mirror-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Ivy", lastName: "Mirror", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

describe("Q13: the prepare mirror never swaps a pinned objective for an ordinary lesson", () => {
  it.each([
    [{ entrySource: "teacher_assigned", assignmentId: "a-1", assignmentVersion: 2 }, "assignmentId,assignmentVersion,entrySource"],
    [{ entrySource: "homework_upload", intakeId: "i-1" }, "entrySource,intakeId"],
    [{ holidayPlanItemId: "h-1" }, "holidayPlanItemId"],
    [{ conceptId: "science.cells.plant-animal" }, "conceptId"],
  ])("refuses %j as a recoverable state and writes no session", async (pinned, detail) => {
    const before = await sessionCount();
    const res = await prepare({ learnerId: LEARNER, tutorSlug: "nova", ...pinned });
    expect(res.status).toBe(200);
    expect(res.json.data?.status).toBe("tutor_unavailable");
    expect(res.json.data?.stateContext).toMatchObject({ reason: "entry_requires_learning_service", detail, retryable: 1 });
    expect(res.json.data?.sessionId ?? null).toBeNull();
    expect(await sessionCount()).toBe(before);
  });

  it("an unpinned start is still served by the mirror (outside production)", async () => {
    const res = await prepare({ learnerId: LEARNER, tutorSlug: "nova", startFresh: true });
    expect(res.status).toBe(200);
    expect(res.json.data?.status).not.toBe("tutor_unavailable");
  });
});
