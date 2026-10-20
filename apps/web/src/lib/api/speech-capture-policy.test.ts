import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getSpeechCapturePolicy,
  getSpeechCapturePolicyForContext,
} from "./speech-capture-policy";

const fetchMock = vi.fn();

function setPolicyResponse(
  payload: unknown,
  options: { ok?: boolean } = {},
) {
  fetchMock.mockResolvedValue({
    ok: options.ok ?? true,
    json: async () => payload,
  });
}

function requestedUrl(): URL {
  return new URL(String(fetchMock.mock.calls[0]?.[0]), "http://localhost");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("speech capture policy API", () => {
  it("keeps lesson queries unchanged", async () => {
    setPolicyResponse({ allowed: true, responseLanguage: "en-US" });

    await expect(
      getSpeechCapturePolicyForContext({
        kind: "lesson",
        sessionId: "session-1",
        turnId: "turn-2",
      }),
    ).resolves.toMatchObject({ allowed: true, responseLanguage: "en-US" });

    expect(requestedUrl().pathname).toBe(
      "/api/bff/family/api/family/learner/capture-policy",
    );
    expect(requestedUrl().search).toBe("?sessionId=session-1&turnId=turn-2");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      credentials: "same-origin",
      cache: "no-store",
    });
  });

  it("keeps the legacy lesson function as a lesson-context wrapper", async () => {
    setPolicyResponse({ allowed: true });

    await getSpeechCapturePolicy("session-legacy", "turn-legacy");

    expect(requestedUrl().search).toBe(
      "?sessionId=session-legacy&turnId=turn-legacy",
    );
  });

  it("builds the homework query with the problem index", async () => {
    setPolicyResponse({ allowed: true });

    await getSpeechCapturePolicyForContext({
      kind: "homework",
      homeworkSessionId: "homework-1",
      problemIndex: 0,
    });

    expect(requestedUrl().search).toBe(
      "?context=homework&homeworkSessionId=homework-1&problemIndex=0",
    );
  });

  it("builds the homework intake query", async () => {
    setPolicyResponse({ allowed: true });

    await getSpeechCapturePolicyForContext({ kind: "homework_intake" });

    expect(requestedUrl().search).toBe("?context=homework_intake");
  });

  it("returns null for non-OK responses", async () => {
    setPolicyResponse({ allowed: true }, { ok: false });

    await expect(
      getSpeechCapturePolicyForContext({ kind: "homework_intake" }),
    ).resolves.toBeNull();
  });

  it("returns null when allowed is not a boolean", async () => {
    setPolicyResponse({ allowed: "true" });

    await expect(
      getSpeechCapturePolicyForContext({ kind: "homework_intake" }),
    ).resolves.toBeNull();
  });

  it("returns null when the request throws", async () => {
    fetchMock.mockRejectedValue(new Error("network unavailable"));

    await expect(
      getSpeechCapturePolicyForContext({ kind: "homework_intake" }),
    ).resolves.toBeNull();
  });

  it("returns null when response parsing throws", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => {
        throw new Error("invalid JSON");
      },
    });

    await expect(
      getSpeechCapturePolicyForContext({ kind: "homework_intake" }),
    ).resolves.toBeNull();
  });
});
