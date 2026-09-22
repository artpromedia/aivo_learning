/**
 * D01 §1 fix round 2 (verify-1 T1) — the lesson-shell dual transport keeps
 * a LOST response a lost response.
 *
 * In the deployed topology the session belongs to learning-svc (prepared
 * through the BFF). A lost response on a session-scoped call — the BFF's
 * own `502 SERVICE_UNREACHABLE` when `fetch(learning-svc)` throws, or an
 * upstream 502/503 — is a SETUP code, so `dual()` consults the in-process
 * mirror; that mirror never owned the session and answers `404 NOT_FOUND`.
 * The caller must receive the PRIMARY's transient (retryable with the same
 * attempt key: the server replays the receipt it may have committed), never
 * the mirror's 404 (a definitive refusal that sends the learner out of the
 * lesson). Under `SERVICE_UNCONFIGURED` the mirror IS the authority and its
 * answer stands, 404 included; a real decline from the mirror (403, 409) is
 * surfaced as before; a mirror success is a success.
 *
 * Real `dual` / `jsonCall`, `fetch` stubbed with the exact envelopes of the
 * BFF proxy (`api/bff/[svc]/[...path]/route.ts`) and the web-local routes
 * (`server/core/http.ts` `fail()`); the mapper the card reads is real too.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { answerLessonShellStep, getLessonShellSummary, SETUP_CODES, TRANSIENT_SETUP_CODES } from "../lesson-shell";
import { answerFailureCode, attemptSyncFromFailure } from "@/lib/lesson-shell/attemptSync";

const SESSION = "svc-sess-1";
const BFF_ANSWER = `/api/bff/learning/api/learning/lesson-shell/${SESSION}/answer`;
const LOCAL_ANSWER = `/api/lesson-shell/${SESSION}/answer`;

type Stub = { status: number; body: unknown } | "throw";
const routes = new Map<string, Stub>();
const hits: Array<{ path: string; body: unknown }> = [];

const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const path = url.replace(/^https?:\/\/[^/]+/, "");
  hits.push({ path, body: init?.body ? JSON.parse(String(init.body)) : null });
  const stub = routes.get(path);
  if (!stub) throw new Error(`unexpected fetch ${path}`);
  if (stub === "throw") throw new TypeError("Failed to fetch");
  return {
    ok: stub.status >= 200 && stub.status < 300,
    status: stub.status,
    json: async () => stub.body,
  };
});

beforeEach(() => {
  routes.clear();
  hits.length = 0;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The BFF proxy's own envelope when learning-svc cannot be reached. */
const BFF_UNREACHABLE: Stub = {
  status: 502,
  body: { status: "error", error: { code: "SERVICE_UNREACHABLE", message: 'Could not reach "learning"', ref: "AIVO-BFF-502" } },
};
/** The BFF proxy's own envelope when learning-svc is not configured here. */
const BFF_UNCONFIGURED: Stub = {
  status: 503,
  body: { status: "error", error: { code: "SERVICE_UNCONFIGURED", message: 'Service "learning" is not configured', ref: "AIVO-BFF-503" } },
};
/** An upstream 503 passed straight through by the proxy (a bare body, not an envelope). */
const UPSTREAM_503: Stub = { status: 503, body: { error: "upstream unavailable" } };
/** The web-local route for a session it never owned (`fail("NOT_FOUND", …, 404)`). */
const LOCAL_NOT_FOUND: Stub = {
  status: 404,
  body: { status: "error", error: { code: "NOT_FOUND", message: "Session not found", ref: "AIVO-404-NOT_FOUND" } },
};
/** A bare Next.js 404 (no such local route at all). */
const LOCAL_BARE_404: Stub = { status: 404, body: null };
const LOCAL_FORBIDDEN: Stub = {
  status: 403,
  body: { status: "error", error: { code: "FORBIDDEN", message: "No access to this learner", ref: "AIVO-403-FORBIDDEN" } },
};

const answerInput = { stepId: "s1", response: { choiceIndex: 0 }, hintsUsed: 0, inputMode: "tap" as const, clientEventId: "k-lost" };

const receipt = {
  result: "correct",
  masteryDelta: 0.1,
  advance: true,
  replayed: true,
  receipt: { receiptId: "evt-1", stepId: "s1", attemptKey: "k-lost", eventType: "answer_correct", recordedAt: "2026-09-22T00:00:00Z" },
};

describe("D01 fix 2 — dual(): a lost response on a learning-svc session stays the lost response", () => {
  it("the transient subset is exactly the reachable-but-lost codes (SERVICE_UNCONFIGURED stays the mirror's cue)", () => {
    expect([...TRANSIENT_SETUP_CODES].sort()).toEqual(["SERVICE_UNREACHABLE", "SVC_502", "SVC_503"]);
    for (const code of TRANSIENT_SETUP_CODES) expect(SETUP_CODES.has(code)).toBe(true);
    expect(TRANSIENT_SETUP_CODES.has("SERVICE_UNCONFIGURED")).toBe(false);
  });

  it("BFF 502 SERVICE_UNREACHABLE then local 404 NOT_FOUND → the caller gets SERVICE_UNREACHABLE (mirror consulted once, same body; its refusal kept under details.fallback)", async () => {
    routes.set(BFF_ANSWER, BFF_UNREACHABLE);
    routes.set(LOCAL_ANSWER, LOCAL_NOT_FOUND);
    const result = await answerLessonShellStep(SESSION, answerInput);
    expect(hits.map((h) => h.path)).toEqual([BFF_ANSWER, LOCAL_ANSWER]);
    expect(hits[1].body).toEqual(hits[0].body);
    expect(result.status).toBe("error");
    const error = result.status === "error" ? result.error : undefined;
    expect(error?.code).toBe("SERVICE_UNREACHABLE");
    expect(error?.ref).toBe("AIVO-BFF-502");
    expect(error?.details).toEqual({ fallback: { code: "NOT_FOUND", message: "Session not found" } });
    // What the card reads: a retryable sync failure under the SAME key, coded by the transient.
    expect(answerFailureCode(error)).toBe("SERVICE_UNREACHABLE");
    const state = attemptSyncFromFailure(error, { attemptKey: "k-lost", stepId: "s1", retries: 0, online: true, savedOnDevice: true });
    expect(state.phase).toBe("failed");
    expect(state.phase === "failed" ? state.retryable : null).toBe(true);
    expect(state.phase === "failed" ? state.code : null).toBe("SERVICE_UNREACHABLE");
  });

  it("upstream 503 (bare body → SVC_503) then a bare local 404 (no envelope → SVC_404) → SVC_503 kept, retryable", async () => {
    routes.set(BFF_ANSWER, UPSTREAM_503);
    routes.set(LOCAL_ANSWER, LOCAL_BARE_404);
    const result = await answerLessonShellStep(SESSION, answerInput);
    expect(hits.map((h) => h.path)).toEqual([BFF_ANSWER, LOCAL_ANSWER]);
    const error = result.status === "error" ? result.error : undefined;
    expect(error?.code).toBe("SVC_503");
    // The passthrough body's own word stays where it was (`details.error`), the mirror's refusal beside it.
    expect(error?.details).toEqual({ error: "upstream unavailable", fallback: { code: "SVC_404", message: "Request failed (404)" } });
    const state = attemptSyncFromFailure(error, { attemptKey: "k-lost", stepId: "s1", retries: 0, online: true, savedOnDevice: true });
    expect(state.phase === "failed" ? state.retryable : null).toBe(true);
  });

  it("SERVICE_UNCONFIGURED then local 404 → the mirror IS the authority: NOT_FOUND stands (a definitive refusal)", async () => {
    routes.set(BFF_ANSWER, BFF_UNCONFIGURED);
    routes.set(LOCAL_ANSWER, LOCAL_NOT_FOUND);
    const result = await answerLessonShellStep(SESSION, answerInput);
    expect(hits.map((h) => h.path)).toEqual([BFF_ANSWER, LOCAL_ANSWER]);
    const error = result.status === "error" ? result.error : undefined;
    expect(error?.code).toBe("NOT_FOUND");
    expect(error?.details).toBeUndefined();
    const state = attemptSyncFromFailure(error, { attemptKey: "k-lost", stepId: "s1", retries: 0, online: true, savedOnDevice: true });
    expect(state.phase === "failed" ? state.retryable : null).toBe(false);
  });

  it("BFF 502 then a real local decline (403) → the decline surfaces as before (only 'not found' means 'never owned')", async () => {
    routes.set(BFF_ANSWER, BFF_UNREACHABLE);
    routes.set(LOCAL_ANSWER, LOCAL_FORBIDDEN);
    const result = await answerLessonShellStep(SESSION, answerInput);
    const error = result.status === "error" ? result.error : undefined;
    expect(error?.code).toBe("FORBIDDEN");
  });

  it("BFF 502 then the mirror commits (the self-contained topology) → the mirror's receipt, untouched", async () => {
    routes.set(BFF_ANSWER, BFF_UNREACHABLE);
    routes.set(LOCAL_ANSWER, { status: 200, body: { status: "success", data: receipt } });
    const result = await answerLessonShellStep(SESSION, answerInput);
    expect(result.status).toBe("success");
    expect(result.status === "success" ? result.data?.receipt?.receiptId : null).toBe("evt-1");
  });

  it("a NETWORK loss on the BFF is not a setup code: the mirror is not consulted, NETWORK surfaces (control)", async () => {
    routes.set(BFF_ANSWER, "throw");
    const result = await answerLessonShellStep(SESSION, answerInput);
    expect(hits.map((h) => h.path)).toEqual([BFF_ANSWER]);
    expect(result.status === "error" ? result.error?.code : null).toBe("NETWORK");
  });

  it("the same rule on another session-scoped read: 502 then the mirror's 404 for a summary it never stored → the transient, not 'not found'", async () => {
    const svc = `/api/bff/learning/api/learning/lesson-shell/${SESSION}/summary`;
    const local = `/api/lesson-shell/${SESSION}/summary`;
    routes.set(svc, BFF_UNREACHABLE);
    routes.set(local, LOCAL_NOT_FOUND);
    const result = await getLessonShellSummary(SESSION);
    expect(hits.map((h) => h.path)).toEqual([svc, local]);
    expect(result.status === "error" ? result.error?.code : null).toBe("SERVICE_UNREACHABLE");
  });
});
