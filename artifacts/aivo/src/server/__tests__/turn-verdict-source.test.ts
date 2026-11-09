/**
 * Audit A06 — the web-local brain turn (POST /api/brain/:learnerId/turn →
 * takeTurn → runTutorTurn) never credits a client-asserted verdict.
 *
 * Two callers reach this path with a `signal` the CLIENT chose: the lesson
 * chat drawer (with a durable lesson-shell session) and the legacy Stage
 * chips (without one). These tests drive the REAL takeTurn against PGlite
 * and pin, through the persisted brain state:
 *
 *   1. no durable session ⇒ the observation is the caller's own signal, so
 *      mastery moves NOTHING whatever it claims ("correct" or "stuck");
 *   2. with a durable session ⇒ the SERVER's verdict phase decides: a
 *      "correct" chip on an unanswered step is not a correct answer (mastery
 *      goes down), and after the answer route graded a step right the
 *      client's "incorrect" cannot take that credit away (mastery goes up).
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { correctAnswerFor, type Lesson, type Step } from "@aivo/lesson-shell";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "tvs-pip";
let T: string;
let actor: { id: string; role: "learner"; tenantId: string };

async function json(res: Response) {
  return res.json() as Promise<{ status: string; data?: Record<string, unknown> }>;
}

async function postAnswer(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/answer/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/answer`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
}

async function storedLesson(sessionId: string): Promise<Lesson> {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  const shell = row ? shellOf(row) : null;
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  return shell.lesson;
}

/** The persisted web-local mastery the turn path writes (0..1). */
async function persistedMastery(subject = "math"): Promise<number> {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const [row] = await (await getDb())
    .select({ masteryLevels: s.brainStates.masteryLevels })
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, LEARNER)));
  return ((row?.masteryLevels as Record<string, number> | null) ?? {})[subject] ?? 0.5;
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-turn-verdict-source-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  // The prepare gate chain and the turn gates read REAL rows: a learner with
  // a grade, an approved brain, a baseline, and an active parental consent.
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Pip", lastName: "Hale", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  await db.insert(s.consents).values({ tenantId: T, learnerId: LEARNER, guardianId: "tvs-guardian" });

  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

describe("A06: the web-local brain turn credits only the server's verdict", () => {
  it("without a durable session the client's signal moves nothing, whatever it claims", async () => {
    const { getDb } = await import("../db/client");
    const { takeTurn } = await import("../services/brain/turn");
    const db = await getDb();
    const before = await persistedMastery();

    const claimed = await takeTurn(db, actor, LEARNER, { tutorId: "nova", signal: "correct" });
    expect(claimed.utterance.length).toBeGreaterThan(0); // the tutor still answers
    expect(claimed.masteryAfter).toBe(claimed.masteryBefore);
    expect(await persistedMastery()).toBe(before);

    const stuck = await takeTurn(db, actor, LEARNER, { tutorId: "nova", signal: "stuck" });
    expect(stuck.action).toBe("offer_break"); // the signal still shapes the MOVE
    expect(stuck.masteryAfter).toBe(stuck.masteryBefore);
    expect(await persistedMastery()).toBe(before);
  });

  it("with a durable session the server's verdict phase decides, not the client's signal", async () => {
    const { getDb } = await import("../db/client");
    const { prepareShellSession } = await import("../services/lesson-shell/store");
    const { takeTurn } = await import("../services/brain/turn");
    const db = await getDb();

    const prepared = await prepareShellSession(db, actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
    expect(prepared.status).toBe("ready");
    const sessionId = prepared.sessionId!;

    // Nothing answered yet: a "correct" chip is not a correct answer.
    const idleBefore = await persistedMastery();
    const idle = await takeTurn(db, actor, LEARNER, { tutorId: "nova", signal: "correct", context: { sessionId } });
    expect(idle.masteryBefore).toBe(idleBefore);
    expect(idle.masteryAfter).toBeLessThan(idle.masteryBefore);
    expect(await persistedMastery()).toBe(idle.masteryAfter);

    // Walk the STORED (keyed) lesson through the real answer route up to and
    // including the first scored choice step, answered RIGHT by the server.
    const stored = await storedLesson(sessionId);
    let graded: Step | null = null;
    for (const step of stored.steps) {
      const res = await postAnswer(sessionId, {
        stepId: step.id,
        response: correctAnswerFor(step),
        hintsUsed: 0,
        inputMode: "tap",
        clientEventId: `tvs-walk-${step.id}`,
      });
      expect(res.status).toBe(200);
      const verdict = (await json(res)).data!;
      expect(["correct", "accepted"]).toContain(verdict.result);
      if (verdict.result === "correct") {
        graded = step;
        break;
      }
    }
    expect(graded, "the Nova lesson has a server-graded correct step").not.toBeNull();

    // The client now says "incorrect": the graded verdict stands and credits.
    const rightBefore = await persistedMastery();
    const right = await takeTurn(db, actor, LEARNER, {
      tutorId: "nova",
      signal: "incorrect",
      context: { sessionId, stepId: graded!.id },
    });
    expect(right.masteryBefore).toBe(rightBefore);
    expect(right.masteryAfter).toBeGreaterThan(right.masteryBefore);
    expect(await persistedMastery()).toBe(right.masteryAfter);
  });
});
