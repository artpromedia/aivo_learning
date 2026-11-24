/**
 * today-resume/v1 — the composer's read of the learner's resume source.
 *
 * The reader asks learning-svc with the SESSION's own token and no learner
 * id, validates what comes back, and returns null on every failure so Today
 * is served without the field rather than with a guess.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TODAY_RESUME_SOURCE_VERSION, type TodayResumeSource } from "@aivo/tutor-surface-protocol";

const sessionMock = vi.hoisted(() => ({ value: null as null | { userId: string; role: string; accessToken?: string; tenantId?: string } }));
const mintMock = vi.hoisted(() => ({ value: null as string | null, calls: 0 }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => sessionMock.value }));
vi.mock("@/lib/services/auth", () => ({
  mintServiceToken: async () => {
    mintMock.calls += 1;
    return mintMock.value;
  },
}));

import { readTodayResumeSource, wantsTodayResume } from "../todayResume";

const LEARNER = "3f0c1f6e-7d0a-4a55-9d53-1a1c6f0a9e11";
const source: TodayResumeSource = {
  version: TODAY_RESUME_SOURCE_VERSION,
  learnerId: LEARNER,
  asOf: "2026-11-20T10:30:00.000Z",
  sessions: [
    {
      sessionId: "8d6f3b52-0b0e-4f4b-9a0e-2f2a52a3c001",
      tutorId: "nova",
      taskOccurrenceId: null,
      assignmentId: null,
      assignmentVersion: null,
      resume: {
        contractVersion: "today-resume/v1",
        sessionId: "8d6f3b52-0b0e-4f4b-9a0e-2f2a52a3c001",
        stepId: "n4",
        workRevision: 2,
        artifactSummary: "Saved work: 2 typed lines.",
        artifactParts: [{ kind: "typed_step", count: 2 }],
        outstandingQuestion: "Which fraction is larger?",
        helpUsed: false,
        savedAt: "2026-11-20T10:15:00.000Z",
        confirmed: true,
        contentChanged: false,
      },
    },
  ],
  rewards: [],
};

const realFetch = globalThis.fetch;
let calls: Array<{ url: string; init: RequestInit }> = [];
let respond: () => Response | Promise<Response> = () => new Response(JSON.stringify(source), { status: 200 });

beforeEach(() => {
  calls = [];
  respond = () => new Response(JSON.stringify(source), { status: 200 });
  sessionMock.value = { userId: LEARNER, role: "learner", accessToken: "learner-access-token", tenantId: "tenant-1" };
  mintMock.value = null;
  mintMock.calls = 0;
  process.env.LEARNING_SVC_URL = "http://learning.internal:4002/";
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return respond();
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.LEARNING_SVC_URL;
});

describe("readTodayResumeSource", () => {
  it("asks learning-svc as the signed-in session, with no learner id anywhere in the request", async () => {
    expect(await readTodayResumeSource()).toEqual(source);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("http://learning.internal:4002/api/learning/lesson-shell/today-resume");
    expect(calls[0]!.url).not.toContain(LEARNER);
    expect(calls[0]!.init.method ?? "GET").toBe("GET");
    expect(calls[0]!.init.body).toBeUndefined();
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer learner-access-token");
    expect(Object.keys(headers).map((key) => key.toLowerCase()).sort()).toEqual(["accept", "authorization"]);
    expect(mintMock.calls, "a real access token is forwarded, never replaced").toBe(0);
  });

  it("mints the session-bound stand-in token when the session has no access token", async () => {
    sessionMock.value = { userId: LEARNER, role: "learner", tenantId: "tenant-1" };
    mintMock.value = "minted-for-this-session";
    expect(await readTodayResumeSource()).toEqual(source);
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer minted-for-this-session");
  });

  it("returns null without calling out when there is no learning service, no session or no token", async () => {
    delete process.env.LEARNING_SVC_URL;
    expect(await readTodayResumeSource()).toBeNull();
    process.env.LEARNING_SVC_URL = "http://learning.internal:4002";
    sessionMock.value = null;
    expect(await readTodayResumeSource()).toBeNull();
    sessionMock.value = { userId: LEARNER, role: "learner", tenantId: "tenant-1" };
    mintMock.value = null;
    expect(await readTodayResumeSource()).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("returns null on a refusal, an outage, a thrown fetch and a body that is not the contract", async () => {
    for (const status of [401, 403, 404, 500, 503]) {
      respond = () => new Response(JSON.stringify({ error: "nope" }), { status });
      expect(await readTodayResumeSource(), String(status)).toBeNull();
    }
    respond = () => {
      throw new Error("connection reset");
    };
    expect(await readTodayResumeSource()).toBeNull();
    respond = () => new Response("not json", { status: 200 });
    expect(await readTodayResumeSource()).toBeNull();
    respond = () => new Response(JSON.stringify({ ...source, version: "today-resume-source/v0" }), { status: 200 });
    expect(await readTodayResumeSource()).toBeNull();
    // A body that tries to carry learner work alongside the resume is refused whole.
    const leaking = { ...source, sessions: [{ ...source.sessions[0], resume: { ...source.sessions[0]!.resume, text: "what the learner typed" } }] };
    respond = () => new Response(JSON.stringify(leaking), { status: 200 });
    expect(await readTodayResumeSource()).toBeNull();
  });
});

describe("wantsTodayResume", () => {
  it("is opt-in by query or header, and nothing else turns it on", () => {
    const req = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers });
    expect(wantsTodayResume(req("http://localhost/api/learn/plan/today"))).toBe(false);
    expect(wantsTodayResume(req("http://localhost/api/learn/plan/today?schemaVersion=2"))).toBe(false);
    expect(wantsTodayResume(req("http://localhost/api/learn/plan/today", { "x-aivo-today-schema-version": "2" }))).toBe(false);
    expect(wantsTodayResume(req("http://localhost/api/learn/plan/today?resume=0"))).toBe(false);
    expect(wantsTodayResume(req("http://localhost/api/learn/plan/today?resume=true"))).toBe(false);
    expect(wantsTodayResume(req("http://localhost/api/learn/plan/today?resume=1"))).toBe(true);
    expect(wantsTodayResume(req("http://localhost/api/learn/plan/today?schemaVersion=2&resume=1"))).toBe(true);
    expect(wantsTodayResume(req("http://localhost/api/learn/plan/today", { "x-aivo-today-resume": "1" }))).toBe(true);
  });
});
