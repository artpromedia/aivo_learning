// @vitest-environment jsdom
/**
 * HW-AG1-3: confirmScratchPadRecognition must send recourse mode, correctedValue,
 * and operationId, and return the server's signed receipt instead of dropping it.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { confirmScratchPadRecognition } from "../index";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("HW-AG1-3 confirmScratchPadRecognition API client", () => {
  it("sends resolutionMode, correctedValue, and operationId and preserves the returned receipt", async () => {
    const serverReceipt = {
      scratchPadSessionId: "sp-1",
      recognitionId: "rec-1",
      artifactId: "art-1",
      artifactRevision: 1,
      lessonSessionId: "ls-1",
      lessonStepId: "step-1",
      scoringConstruct: "academic_equivalent",
      resolutionMode: "typed_fallback",
      receiptDigest: "sha256:abc123",
      issuedAt: "2026-12-13T15:00:00.000Z",
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          confirmed: true,
          by: "learner",
          recognitionId: "rec-1",
          resolutionMode: "typed_fallback",
          selectedAnswer: "3/4",
          receipt: serverReceipt,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await confirmScratchPadRecognition("sp-1", "rec-1", {
      resolutionMode: "typed_fallback",
      correctedValue: "3/4",
      operationId: "op-hw13",
    });

    expect(res.status).toBe("success");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body ?? "{}"))).toEqual({
      recognitionId: "rec-1",
      resolutionMode: "typed_fallback",
      correctedValue: "3/4",
      operationId: "op-hw13",
    });
    expect(res.data?.receipt).toEqual(serverReceipt);
  });

  it("HW-DV1-1: sends stated_answer with the learner's input mode, which learning-svc requires", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ confirmed: true, by: "learner", recognitionId: "rec-2", resolutionMode: "stated_answer" }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await confirmScratchPadRecognition("sp-2", "rec-2", {
      resolutionMode: "stated_answer",
      correctedValue: "5/8",
      operationId: "op-stated",
      inputMode: "number_pad",
    });

    expect(res.status).toBe("success");
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body ?? "{}"))).toEqual({
      recognitionId: "rec-2",
      resolutionMode: "stated_answer",
      correctedValue: "5/8",
      operationId: "op-stated",
      inputMode: "number_pad",
    });
  });
});
