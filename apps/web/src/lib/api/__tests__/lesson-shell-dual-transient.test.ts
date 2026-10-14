/** Real canonical transport; synthetic fetch responses, never production evidence. */
import { describe, it, expect, afterEach, vi } from "vitest";
import { answerLessonShellStep, getLessonShellSummary, prepareLessonShell } from "../lesson-shell";
import { attemptSyncFromFailure } from "@/lib/lesson-shell/attemptSync";
import { lessonRecovery } from "@/lib/lesson-shell/recovery";

afterEach(() => vi.unstubAllGlobals());
const input = { stepId: "s1", response: { choiceIndex: 0 }, hintsUsed: 0, inputMode: "tap" as const, clientEventId: "lost-key" };
const receipt = { result: "correct", masteryDelta: 1, advance: true, replayed: true,
  receipt: { receiptId: "evt-1", stepId: "s1", attemptKey: "lost-key", eventType: "answer_correct", recordedAt: "2026-09-22T00:00:00Z" } };
function response(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status }); }

describe("one canonical lesson authority through loss and reconnect", () => {
  it("a timed-out primary fetch aborts without consulting the local store", async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn((_url: unknown, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new Error("timeout")));
      }));
      vi.stubGlobal("fetch", fetch);
      const pending = prepareLessonShell({ learnerId: "a", tutorSlug: "nova", prepareRequestId: "durable-key" });
      await vi.advanceTimersByTimeAsync(60_000);
      expect((await pending).error?.code).toBe("NETWORK");
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });
  it.each(["SERVICE_UNREACHABLE", "SERVICE_UNCONFIGURED", "SVC_502", "SVC_503"])("%s never consults the local store, even if it would return success", async code => {
    const fetch = vi.fn(async (_url: unknown) => response({ status: "error", error: { code, message: "synthetic outage" } }, 503));
    vi.stubGlobal("fetch", fetch);
    const result = await answerLessonShellStep("session-1", input);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe("/api/bff/learning/api/learning/lesson-shell/session-1/answer");
    expect(result.error?.code).toBe(code);
    const sync = attemptSyncFromFailure(result.error, { attemptKey: input.clientEventId, stepId: input.stepId, retries: 0, online: true, savedOnDevice: true });
    expect(sync.phase).toBe("failed");
  });

  it("reconnect replays the canonical receipt under the same answer key", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new DOMException("response lost", "TimeoutError"))
      .mockResolvedValueOnce(response(receipt));
    vi.stubGlobal("fetch", fetch);
    expect((await answerLessonShellStep("session-1", input)).error?.code).toBe("NETWORK");
    const retry = await answerLessonShellStep("session-1", input);
    expect(retry.status).toBe("success");
    expect(retry.data?.receipt?.receiptId).toBe("evt-1");
    expect(fetch.mock.calls[0][0]).toBe(fetch.mock.calls[1][0]);
    expect(fetch.mock.calls[0][1].body).toBe(fetch.mock.calls[1][1].body);
  });

  it("prepare timeouts retain the durable launch key and return the primary ready session on reconnect", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
      .mockResolvedValueOnce(response({ status: "ready", sessionId: "primary-session" }));
    vi.stubGlobal("fetch", fetch);
    const launch = { learnerId: "learner-a", tutorSlug: "nova", startFresh: true, prepareRequestId: "durable-launch-key" };
    expect((await prepareLessonShell(launch)).error?.code).toBe("NETWORK");
    const retry = await prepareLessonShell(launch);
    expect(retry.data?.sessionId).toBe("primary-session");
    expect(fetch.mock.calls.map(call => call[0])).toEqual(Array(2).fill("/api/bff/learning/api/learning/lesson-shell/prepare"));
    expect(fetch.mock.calls[0][1].body).toBe(fetch.mock.calls[1][1].body);
  });

  it.each([
    ["instruction_contract_unresolved", ["approved_profile_or_effective_consent_missing"], "policy"],
    ["instruction_profile_unavailable", [], "profile"],
    ["lesson_generation_unavailable", [], "generation"],
    ["model_qualification_unresolved", [], "qualification"],
    ["instruction_contract_unresolved", ["conformant_content_missing"], "content"],
    ["curriculum_transport_unavailable", [], "transport"],
  ])("preserves typed %s recovery details without consulting a mirror", async (code, reasons, kind) => {
    const fetch = vi.fn(async () => response({ code, reasons }, 503));
    vi.stubGlobal("fetch", fetch);
    const result = await prepareLessonShell({ learnerId: "a", tutorSlug: "nova" });
    expect(lessonRecovery(result.error).kind).toBe(kind);
    expect(lessonRecovery(result.error).code).toBe(code);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("summary loss is still a primary transient, never the mirror's not-found", async () => {
    const fetch = vi.fn(async () => response({ error: "upstream unavailable" }, 503));
    vi.stubGlobal("fetch", fetch);
    expect((await getLessonShellSummary("primary")).error?.code).toBe("SVC_503");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
