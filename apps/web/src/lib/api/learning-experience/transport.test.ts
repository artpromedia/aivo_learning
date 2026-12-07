import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../wire/base", () => ({
  apiUrl: (path: string) => path,
  authHeaders: () => ({ "x-session": "session" }),
  // RT-27: the transport asks for a 401 handler; web installs none.
  currentUnauthorizedHandler: () => null,
}));

import { familyRead, learningRead, learningWrite, newIdempotencyKey } from "./transport";

const fetchMock = vi.fn();

function respond(status: number, body: unknown) {
  fetchMock.mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("learning experience service transport", () => {
  it("routes learning reads through the learning BFF and returns Result data", async () => {
    respond(200, { sessions: [] });

    await expect(learningRead("/api/learning/co-learning/sessions")).resolves.toEqual({
      status: "success",
      data: { sessions: [] },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/learning/api/learning/co-learning/sessions",
      expect.objectContaining({ headers: expect.objectContaining({ accept: "application/json", "x-session": "session" }) }),
    );
  });

  it("routes family reads through the family BFF", async () => {
    respond(200, { goals: [] });

    await familyRead("/api/family/learner/voice");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/family/api/family/learner/voice",
      expect.any(Object),
    );
  });

  it("sends caller-owned idempotency body fields unchanged", async () => {
    respond(201, { saved: true });
    const body = { clientRevisionId: newIdempotencyKey(), opId: "intent-1" };
    await learningWrite("/api/learning/artifacts/a/revisions", "POST", body);
    await learningWrite("/api/learning/artifacts/a/revisions", "POST", body);

    expect(fetchMock.mock.calls.map(([, init]) => (init as RequestInit).body)).toEqual([
      JSON.stringify(body),
      JSON.stringify(body),
    ]);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/bff/learning/api/learning/artifacts/a/revisions");
  });

  it("generates a contract-compatible request key", () => {
    expect(newIdempotencyKey()).toMatch(/^[A-Za-z0-9._:-]{1,128}$/);
  });
});
