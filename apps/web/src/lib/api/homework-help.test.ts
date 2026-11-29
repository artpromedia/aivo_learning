/**
 * E2E-02: the Homework Helper's typed availability reaches the web through
 * the real transport. Each case drives the exported api function against a
 * stubbed `fetch` with the exact shapes tutor-svc answers
 * (services/tutor-svc/tests/cc1-homework-help-unavailable.test.ts).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as api from "./index";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubFetch(status: number, body: unknown) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      calls.push(String(input));
      return {
        ok: status >= 200 && status < 300,
        status,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => body,
      } as unknown as Response;
    }),
  );
  return calls;
}

const helperChatUnavailable = (reason: string, nextStep: string) => ({
  contract: "homework-help-availability/1",
  state: "unavailable",
  reason,
  nextStep,
  servedBy: null,
});

describe("getHomeworkCapabilities", () => {
  it("reads photo reading and helper chat for the learner from the capabilities route", async () => {
    const calls = stubFetch(200, {
      contract: "homework-capabilities/1",
      ocr: "unavailable",
      ocrReason: "model_not_served",
      typedEntry: true,
      helperChat: helperChatUnavailable("guardian_consent_required", "ask_grown_up"),
      pdf: { textLayer: true, scanned: false, maxPages: 10 },
    });
    const res = await api.getHomeworkCapabilities("learner 1");
    expect(calls[0]).toContain("/api/bff/tutor/api/tutors/homework/capabilities?learnerId=learner%201");
    expect(res.status).toBe("success");
    expect(res.data).toEqual({
      ocr: "unavailable",
      ocrReason: "model_not_served",
      typedEntry: true,
      helperChat: { state: "unavailable", reason: "guardian_consent_required", nextStep: "ask_grown_up", servedBy: null },
      pdf: { textLayer: true, scanned: false, maxPages: 10 },
    });
  });

  it("never reads an unknown photo state as available, and keeps a missing helperChat unknown", async () => {
    stubFetch(200, { contract: "homework-capabilities/1", ocr: "maybe", typedEntry: true });
    const res = await api.getHomeworkCapabilities("learner-1");
    expect(res.data?.ocr).toBe("unavailable");
    expect(res.data?.helperChat).toBeNull();
  });

  it("an available helper says who serves it", async () => {
    stubFetch(200, {
      ocr: "available",
      ocrReason: null,
      helperChat: { contract: "homework-help-availability/1", state: "available", reason: null, nextStep: null, servedBy: "hosted_backup" },
    });
    const res = await api.getHomeworkCapabilities("learner-1");
    expect(res.data?.ocr).toBe("available");
    expect(res.data?.helperChat).toEqual({ state: "available", reason: null, nextStep: null, servedBy: "hosted_backup" });
  });
});

describe("sendHomeworkMessage failure", () => {
  it("keeps the 503 body's unavailable block and reviewed cue on the result", async () => {
    stubFetch(503, {
      error: "Homework chat failed",
      code: "homework_chat_unavailable",
      retryable: false,
      unavailable: { contract: "homework-help-availability/1", reason: "tenant_not_listed", nextStep: "keep_working", retryable: false },
      cue: "What is the question asking you to find?",
      helper: { cue: "What is the question asking you to find?", consumesHint: false },
    });
    const res = await api.sendHomeworkMessage("sess-1", "help", "en");
    expect(res.status).toBe("error");
    expect(api.homeworkChatFailureOf(res.error)).toEqual({
      nextStep: "keep_working",
      cue: "What is the question asking you to find?",
    });
  });

  it("a 503 with no typed block, an unknown next step, or a network failure is try_again", async () => {
    stubFetch(503, { error: "Homework chat failed" });
    expect(api.homeworkChatFailureOf((await api.sendHomeworkMessage("sess-1", "help")).error)).toEqual({
      nextStep: "try_again",
      cue: null,
    });
    stubFetch(503, { code: "homework_chat_unavailable", unavailable: { nextStep: "call_a_wizard" } });
    expect(api.homeworkChatFailureOf((await api.sendHomeworkMessage("sess-1", "help")).error).nextStep).toBe("try_again");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network down"); }));
    const offline = await api.sendHomeworkMessage("sess-1", "help");
    expect(offline.status).toBe("error");
    expect(api.homeworkChatFailureOf(offline.error)).toEqual({ nextStep: "try_again", cue: null });
  });
});

describe("listParentHomework", () => {
  it("reads each child's helper block from the parent route", async () => {
    const calls = stubFetch(200, {
      children: [
        {
          learnerId: "child-1",
          learnerName: "Sample Child",
          helper: {
            contract: "homework-help-availability/1",
            typedEntry: true,
            photoReading: "unavailable",
            photoReadingReason: "model_not_served",
            helperChat: helperChatUnavailable("guardian_consent_required", "ask_grown_up"),
          },
          assignments: [{ id: "hw-1", subject: "MATH", status: "READY", createdAt: "2026-11-29T00:00:00Z" }],
        },
        { learnerId: "child-2", learnerName: "Other", assignments: [] },
      ],
    });
    const res = await api.listParentHomework("parent-1");
    expect(calls[0]).toContain("/api/bff/tutor/api/tutors/homework/parent/parent-1");
    expect(res.data?.[0].helper).toEqual({
      typedEntry: true,
      photoReading: "unavailable",
      photoReadingReason: "model_not_served",
      helperChat: { state: "unavailable", reason: "guardian_consent_required", nextStep: "ask_grown_up", servedBy: null },
    });
    expect(res.data?.[0].assignments).toEqual([{ id: "hw-1", subject: "MATH", status: "READY", createdAt: "2026-11-29T00:00:00Z" }]);
    // An older tutor-svc with no helper block claims nothing.
    expect(res.data?.[1].helper).toBeNull();
  });
});
