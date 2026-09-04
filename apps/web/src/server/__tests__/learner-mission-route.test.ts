/**
 * Aivo redesign D2: the web-local mission mirror (GET /api/learner/mission).
 *
 * Drives the REAL route handler against an isolated PGlite store and pins the
 * two things that matter about it:
 *
 *  1. THE HONEST-NULL DISCIPLINE. This topology has no due-date store and no
 *     adaptive decision ledger, so dueAt / dueSource / recommendationReasonCode
 *     are null on EVERY rung, and estimatedMinutesRemaining is null even for a
 *     lesson mid-flight (the lesson contract carries no timing, so any number
 *     would be invented). These assertions are the point of the file: a future
 *     "helpful default" has to break a test to ship.
 *  2. The rung ladder and its scope: resumable run > tutor already worked with
 *     > choose a tutor, with the SAME isResumable predicate prepare uses, and
 *     F-15 scoping (cross-learner 404s, existence stays hidden).
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined; // aivo_session for the acting user
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const URL_FOR = (learnerId?: string) =>
  `http://localhost/api/learner/mission${learnerId === undefined ? "" : `?learnerId=${encodeURIComponent(learnerId)}`}`;

type MissionWire = {
  kind: string;
  lessonId: string | null;
  tutorSlug: string | null;
  title: string | null;
  currentStepIndex: number | null;
  totalSteps: number | null;
  estimatedMinutesRemaining: number | null;
  lastActivityAt: string | null;
  resumeSessionId: string | null;
  nextExpectedAction: string;
  offlineAvailability: string;
  dueAt: string | null;
  dueSource: string | null;
  recommendationReasonCode: string | null;
  whyKey: string | null;
  whyParams: Record<string, string> | null;
};

async function callMission(learnerId?: string) {
  const { GET } = await import("../../app/api/learner/mission/route");
  return GET(new Request(URL_FOR(learnerId)));
}

async function missionOf(learnerId: string): Promise<MissionWire> {
  const res = await callMission(learnerId);
  expect(res.status).toBe(200);
  const body = (await res.json()) as { status: string; data: { mission: MissionWire } };
  expect(body.status).toBe("success");
  return body.data.mission;
}

const DAY = 24 * 60 * 60 * 1000;

/** Minimal but REAL shell payload: what shellOf + isResumable actually read. */
function shellData(over: { stepIndex: number; steps: number; savedAt: Date; completed?: boolean }) {
  return {
    lesson: {
      title: "Fractions on a number line",
      steps: Array.from({ length: over.steps }, (_, i) => ({ id: `step-${i}` })),
    },
    state: {
      stepIndex: over.stepIndex,
      completedAt: over.completed ? over.savedAt.toISOString() : null,
      paused: true,
      pausedAt: over.savedAt.toISOString(),
      clockAt: over.savedAt.toISOString(),
      startedAt: over.savedAt.toISOString(),
    },
    templateId: "tpl-fractions-01",
  } as unknown as Record<string, unknown>;
}

let T: string;
let asKit: string; // learner "mis-kit"
let asRon: string; // a DIFFERENT learner
let asParent: string; // guardian of mis-kit
let asStranger: string; // parent guarding NEITHER learner

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-mission-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values([
      { id: "mis-kit", tenantId: T, firstName: "Kit", lastName: "Alvarez", grade: "Grade 4", guardianIds: ["mis-parent"] },
      { id: "mis-ron", tenantId: T, firstName: "Ron", lastName: "Okoye", grade: "Grade 4", guardianIds: ["mis-parent"] },
    ])
    .onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  asKit = await sealSession({ userId: "mis-kit", role: "learner", tenantId: T });
  asRon = await sealSession({ userId: "mis-ron", role: "learner", tenantId: T });
  asParent = await sealSession({ userId: "mis-parent", role: "parent", tenantId: T });
  asStranger = await sealSession({ userId: "mis-stranger", role: "parent", tenantId: T });
}, 120_000);

beforeEach(async () => {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const db = await getDb();
  // Each case owns the whole shell history of these two learners.
  for (const id of ["mis-kit", "mis-ron"]) {
    await db.delete(s.webLessonShellSessions).where(eq(s.webLessonShellSessions.learnerId, id));
  }
});

describe("learner mission: the honest-null discipline", () => {
  it("no history at all: chooseTutor, and every evidence field is null", async () => {
    currentCookie = asKit;
    const mission = await missionOf("mis-kit");
    expect(mission.kind).toBe("chooseTutor");
    expect(mission.nextExpectedAction).toBe("choose_tutor");
    expect(mission.whyKey).toBe("pickTutor");
    // Not "0", not "", not a placeholder tutor. Null, so the card renders nothing.
    expect(mission.lessonId).toBeNull();
    expect(mission.tutorSlug).toBeNull();
    expect(mission.title).toBeNull();
    expect(mission.currentStepIndex).toBeNull();
    expect(mission.totalSteps).toBeNull();
    expect(mission.estimatedMinutesRemaining).toBeNull();
    expect(mission.lastActivityAt).toBeNull();
    expect(mission.resumeSessionId).toBeNull();
    expect(mission.dueAt).toBeNull();
    expect(mission.dueSource).toBeNull();
    expect(mission.recommendationReasonCode).toBeNull();
    expect(mission.whyParams).toBeNull();
  });

  it("a resumable run reports REAL step counts and still refuses to estimate minutes", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const savedAt = new Date(Date.now() - 2 * DAY);
    const [row] = await db
      .insert(s.webLessonShellSessions)
      .values({
        tenantId: T,
        learnerId: "mis-kit",
        tutorSlug: "nova",
        subject: "Math",
        mode: "lesson",
        status: "in_progress",
        sessionData: shellData({ stepIndex: 1, steps: 3, savedAt }),
        startedAt: savedAt,
      })
      .returning();

    currentCookie = asKit;
    const mission = await missionOf("mis-kit");
    expect(mission.kind).toBe("continue");
    expect(mission.nextExpectedAction).toBe("resume_step");
    expect(mission.resumeSessionId).toBe(row.id);
    expect(mission.tutorSlug).toBe("nova");
    expect(mission.lessonId).toBe("tpl-fractions-01");
    expect(mission.title).toBe("Fractions on a number line");
    expect(mission.currentStepIndex).toBe(1);
    expect(mission.totalSteps).toBe(3);
    expect(mission.lastActivityAt).toBe(savedAt.toISOString());
    // Progress is rendered from these two numbers; minutes are NOT knowable.
    expect(mission.estimatedMinutesRemaining).toBeNull();
    // The client owns the words; the server only names the key + substitutions.
    expect(mission.whyKey).toBe("resumeSaved");
    expect(mission.whyParams).toEqual({ step: "2", total: "3" });
    // The script was delivered once, but only the client knows if it kept it.
    expect(mission.offlineAvailability).toBe("unknown");
    // No local due store, so no due chip and no homeworkFirst rung.
    expect(mission.dueAt).toBeNull();
    expect(mission.dueSource).toBeNull();
  });

  it("a run outside the 7-day resume window is not offered as a resume", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const savedAt = new Date(Date.now() - 30 * DAY);
    await db.insert(s.webLessonShellSessions).values({
      tenantId: T,
      learnerId: "mis-kit",
      tutorSlug: "sage",
      mode: "lesson",
      status: "in_progress",
      sessionData: shellData({ stepIndex: 2, steps: 5, savedAt }),
      startedAt: savedAt,
    });

    currentCookie = asKit;
    const mission = await missionOf("mis-kit");
    // Same isResumable predicate prepare uses: the card can never offer a
    // resume prepare would decline.
    expect(mission.kind).toBe("start");
    expect(mission.resumeSessionId).toBeNull();
    expect(mission.tutorSlug).toBe("sage");
    expect(mission.nextExpectedAction).toBe("start_lesson");
    // No decision ledger locally, so no reason and therefore no "why" line.
    expect(mission.recommendationReasonCode).toBeNull();
    expect(mission.whyKey).toBeNull();
  });

  it("a completed run names the tutor the learner actually worked with", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const savedAt = new Date(Date.now() - 1 * DAY);
    await db.insert(s.webLessonShellSessions).values({
      tenantId: T,
      learnerId: "mis-kit",
      tutorSlug: "spark",
      mode: "lesson",
      status: "completed",
      sessionData: shellData({ stepIndex: 4, steps: 4, savedAt, completed: true }),
      startedAt: savedAt,
      completedAt: savedAt,
    });

    currentCookie = asKit;
    const mission = await missionOf("mis-kit");
    expect(mission.kind).toBe("start");
    expect(mission.tutorSlug).toBe("spark");
    expect(mission.title).toBeNull(); // nothing is mid-flight, so nothing to name
  });

  it("the newest resumable run wins over an older one", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const older = new Date(Date.now() - 3 * DAY);
    const newer = new Date(Date.now() - 1 * DAY);
    await db.insert(s.webLessonShellSessions).values({
      tenantId: T,
      learnerId: "mis-kit",
      tutorSlug: "sage",
      mode: "lesson",
      status: "in_progress",
      sessionData: shellData({ stepIndex: 1, steps: 4, savedAt: older }),
      startedAt: older,
    });
    const [recent] = await db
      .insert(s.webLessonShellSessions)
      .values({
        tenantId: T,
        learnerId: "mis-kit",
        tutorSlug: "nova",
        mode: "lesson",
        status: "in_progress",
        sessionData: shellData({ stepIndex: 2, steps: 4, savedAt: newer }),
        startedAt: newer,
      })
      .returning();

    currentCookie = asKit;
    const mission = await missionOf("mis-kit");
    expect(mission.resumeSessionId).toBe(recent.id);
    expect(mission.tutorSlug).toBe("nova");
  });
});

describe("learner mission: scope (F-15)", () => {
  it("a learner cannot read another learner's mission (404, existence hidden)", async () => {
    currentCookie = asRon;
    const res = await callMission("mis-kit");
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("NOT_FOUND");
  });

  it("a guardian reads their learner's mission; a non-guardian parent 404s", async () => {
    currentCookie = asParent;
    expect((await callMission("mis-kit")).status).toBe(200);
    currentCookie = asStranger;
    expect((await callMission("mis-kit")).status).toBe(404);
  });

  it("learnerId is required, and unauthenticated calls are 401", async () => {
    currentCookie = asKit;
    expect((await callMission()).status).toBe(400);
    currentCookie = undefined;
    expect((await callMission("mis-kit")).status).toBe(401);
  });
});
