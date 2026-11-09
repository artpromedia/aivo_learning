/**
 * Aivo redesign D10: the web-local quiz attempt ledger
 * (GET/POST /api/quiz-sessions/:quizId).
 *
 * Drives the REAL route handlers against an isolated PGlite store:
 *  - the round trip that makes "finish later" and "come back to this one"
 *    real: answers AND flags are read back exactly as saved, which is the
 *    reload the runner used to lose;
 *  - the ledger holds the IN-FLIGHT attempt only: a submitted attempt reads
 *    back as null rather than as a stale half-answered quiz;
 *  - the body is .strict(), so a client can never smuggle a score in beside
 *    the answers (grading stays a family-svc write);
 *  - learner-self in BOTH directions: an adult never types answers for a
 *    child (403), and a cross-learner call 404s (F-15).
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined; // aivo_session for the acting user
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const QUIZ = "quiz-fractions-1";
const BASE = (quizId: string) => `http://localhost/api/quiz-sessions/${quizId}`;

type SessionWire = {
  quizId: string;
  answers: Record<string, string>;
  flaggedQuestionIds: string[];
  status: string;
  updatedAt: string;
};

async function json(res: Response) {
  return res.json() as Promise<{ status: string; data?: unknown; error?: { code: string } }>;
}

async function getSession(quizId: string, learnerId?: string) {
  const { GET } = await import("../../app/api/quiz-sessions/[quizId]/route");
  const url = learnerId ? `${BASE(quizId)}?learnerId=${encodeURIComponent(learnerId)}` : BASE(quizId);
  return GET(new Request(url), { params: Promise.resolve({ quizId }) });
}

async function postSession(quizId: string, body: unknown) {
  const { POST } = await import("../../app/api/quiz-sessions/[quizId]/route");
  return POST(new Request(BASE(quizId), { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ quizId }),
  });
}

async function saveOk(quizId: string, body: unknown): Promise<SessionWire> {
  const res = await postSession(quizId, body);
  const payload = await json(res);
  expect(payload.status).toBe("success");
  return (payload.data as { session: SessionWire }).session;
}

async function readSession(quizId: string, learnerId?: string): Promise<SessionWire | null> {
  const res = await getSession(quizId, learnerId);
  expect(res.status).toBe(200);
  return ((await json(res)).data as { session: SessionWire | null }).session;
}

let T: string;
let asAmi: string; // learner "qz-ami"
let asBex: string; // a DIFFERENT learner
let asParent: string; // guardian of qz-ami

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-quizsess-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values([
      { id: "qz-ami", tenantId: T, firstName: "Ami", lastName: "Sato", grade: "Grade 5", guardianIds: ["qz-parent"] },
      { id: "qz-bex", tenantId: T, firstName: "Bex", lastName: "Nwosu", grade: "Grade 5", guardianIds: ["qz-parent"] },
    ])
    .onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  asAmi = await sealSession({ userId: "qz-ami", role: "learner", tenantId: T });
  asBex = await sealSession({ userId: "qz-bex", role: "learner", tenantId: T });
  asParent = await sealSession({ userId: "qz-parent", role: "parent", tenantId: T });
}, 120_000);

describe("quiz attempt: the round trip that survives a reload", () => {
  it("GET starts as null: no empty attempt is fabricated", async () => {
    currentCookie = asAmi;
    expect(await readSession(QUIZ)).toBeNull();
  });

  it("answers AND flags come back exactly as saved (the lost-on-reload bug)", async () => {
    currentCookie = asAmi;
    const saved = await saveOk(QUIZ, {
      learnerId: "qz-ami",
      answers: { q1: "one half", q2: "true" },
      flaggedQuestionIds: ["q3", "q5"],
    });
    expect(saved).toMatchObject({
      quizId: QUIZ,
      answers: { q1: "one half", q2: "true" },
      flaggedQuestionIds: ["q3", "q5"],
      status: "in_progress",
    });

    // The reload: a completely fresh read of the store.
    const reloaded = await readSession(QUIZ);
    expect(reloaded?.answers).toEqual({ q1: "one half", q2: "true" });
    expect(reloaded?.flaggedQuestionIds).toEqual(["q3", "q5"]);
    expect(typeof reloaded?.updatedAt).toBe("string");
  });

  it("a later save replaces the attempt (unflagging is a real edit, not an append)", async () => {
    currentCookie = asAmi;
    await saveOk(QUIZ, {
      learnerId: "qz-ami",
      answers: { q1: "one half", q2: "false", q3: "12" },
      flaggedQuestionIds: ["q5"],
    });
    const reloaded = await readSession(QUIZ);
    expect(reloaded?.answers).toEqual({ q1: "one half", q2: "false", q3: "12" });
    expect(reloaded?.flaggedQuestionIds).toEqual(["q5"]);
  });

  it("duplicate flags collapse: a retry is not a second flag", async () => {
    currentCookie = asAmi;
    const saved = await saveOk(QUIZ, {
      learnerId: "qz-ami",
      answers: {},
      flaggedQuestionIds: ["q5", "q5", "q2"],
    });
    expect(saved.flaggedQuestionIds).toEqual(["q5", "q2"]);
  });

  it("one row per (learner, quiz): saving twice never forks the attempt", async () => {
    currentCookie = asAmi;
    await saveOk(QUIZ, { learnerId: "qz-ami", answers: { q1: "a" }, flaggedQuestionIds: [] });
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const db = await getDb();
    const rows = await db
      .select()
      .from(s.webQuizSessions)
      .where(and(eq(s.webQuizSessions.learnerId, "qz-ami"), eq(s.webQuizSessions.quizId, QUIZ)));
    expect(rows).toHaveLength(1);
  });

  it("a submitted attempt reads back as null: the ledger holds in-flight work only", async () => {
    currentCookie = asAmi;
    const saved = await saveOk(QUIZ, {
      learnerId: "qz-ami",
      answers: { q1: "a" },
      flaggedQuestionIds: [],
      status: "submitted",
    });
    expect(saved.status).toBe("submitted");
    expect(await readSession(QUIZ)).toBeNull();
  });

  it("separate quizzes keep separate attempts", async () => {
    currentCookie = asAmi;
    await saveOk("quiz-other", { learnerId: "qz-ami", answers: { z: "9" }, flaggedQuestionIds: ["z"] });
    const other = await readSession("quiz-other");
    expect(other?.answers).toEqual({ z: "9" });
    expect(other?.flaggedQuestionIds).toEqual(["z"]);
  });

  it("each save is audited (counts only, never what the learner wrote)", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const db = await getDb();
    const rows = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "quiz_session_saved")));
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows.map((r) => r.details))).not.toContain("one half");
  });
});

describe("quiz attempt: the body is strict", () => {
  it("rejects a smuggled score alongside the answers", async () => {
    currentCookie = asAmi;
    const res = await postSession(QUIZ, {
      learnerId: "qz-ami",
      answers: { q1: "a" },
      flaggedQuestionIds: [],
      score: 100,
    });
    expect(res.status).toBe(400);
    expect((await json(res)).error?.code).toBe("VALIDATION");
  });

  it("rejects an unknown status and a non-string answer", async () => {
    currentCookie = asAmi;
    expect(
      (await postSession(QUIZ, { learnerId: "qz-ami", answers: {}, flaggedQuestionIds: [], status: "graded" })).status,
    ).toBe(400);
    expect(
      (await postSession(QUIZ, { learnerId: "qz-ami", answers: { q1: 4 }, flaggedQuestionIds: [] })).status,
    ).toBe(400);
  });
});

describe("quiz attempt: scope (learner-self only)", () => {
  it("an adult can never read or write a learner's attempt", async () => {
    currentCookie = asParent;
    const readRes = await getSession(QUIZ);
    expect(readRes.status).toBe(403);
    expect((await json(readRes)).error?.code).toBe("FORBIDDEN");
    const writeRes = await postSession(QUIZ, { learnerId: "qz-ami", answers: {}, flaggedQuestionIds: [] });
    expect(writeRes.status).toBe(403);
  });

  it("a learner cannot write another learner's attempt (404, existence hidden)", async () => {
    currentCookie = asBex;
    const res = await postSession(QUIZ, { learnerId: "qz-ami", answers: { q1: "x" }, flaggedQuestionIds: [] });
    expect(res.status).toBe(404);
    // …and the target attempt is untouched.
    currentCookie = asAmi;
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const db = await getDb();
    const [row] = await db
      .select()
      .from(s.webQuizSessions)
      .where(and(eq(s.webQuizSessions.learnerId, "qz-ami"), eq(s.webQuizSessions.quizId, QUIZ)));
    expect(row.answers).toEqual({ q1: "a" });
  });

  it("a learner asking for another learner's attempt by id 404s; their own id is fine", async () => {
    currentCookie = asBex;
    expect((await getSession(QUIZ, "qz-ami")).status).toBe(404);
    expect((await getSession(QUIZ, "qz-bex")).status).toBe(200);
  });

  it("unauthenticated calls are 401", async () => {
    currentCookie = undefined;
    expect((await getSession(QUIZ)).status).toBe(401);
    expect((await postSession(QUIZ, { learnerId: "qz-ami", answers: {}, flaggedQuestionIds: [] })).status).toBe(401);
  });
});
