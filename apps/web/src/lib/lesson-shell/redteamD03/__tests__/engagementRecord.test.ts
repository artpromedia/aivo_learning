import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  sendLessonShellEventDurable: vi.fn(),
  pauseLessonShellSession: vi.fn(),
}));

vi.mock("@/lib/api/lesson-shell", () => api);

import {
  independentEvidence,
  pauseForReturn,
  rewardsState,
  sendBreakTransition,
} from "../engagementRecord";

beforeEach(() => {
  api.sendLessonShellEventDurable.mockReset();
  api.pauseLessonShellSession.mockReset();
});

describe("sendBreakTransition", () => {
  const input = {
    sessionId: "session-1",
    kind: "break_started" as const,
    stepId: "step-2",
    clientEventId: "event-key-1",
    accountId: "account-1",
  };

  it("confirms only a live accepted event", async () => {
    api.sendLessonShellEventDurable.mockResolvedValue({
      status: "success",
      data: { accepted: true, queued: false },
    });
    await expect(sendBreakTransition(input)).resolves.toBe("confirmed");
    expect(api.sendLessonShellEventDurable).toHaveBeenCalledWith(
      "session-1",
      { eventType: "break_started", stepId: "step-2", clientEventId: "event-key-1" },
      "account-1",
    );
  });

  it("reports a durable offline outbox result as queued, not confirmed", async () => {
    api.sendLessonShellEventDurable.mockResolvedValue({
      status: "success",
      data: { accepted: false, queued: true },
    });
    await expect(sendBreakTransition(input)).resolves.toBe("queued");
  });

  it("retries a transition with the caller's same client event key", async () => {
    api.sendLessonShellEventDurable
      .mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "offline" } })
      .mockResolvedValueOnce({ status: "success", data: { accepted: true } });
    await sendBreakTransition(input);
    await sendBreakTransition(input);
    expect(api.sendLessonShellEventDurable.mock.calls[0][1].clientEventId).toBe("event-key-1");
    expect(api.sendLessonShellEventDurable.mock.calls[1][1].clientEventId).toBe("event-key-1");
  });

  it("fails on non-accepted results and thrown errors", async () => {
    api.sendLessonShellEventDurable.mockResolvedValueOnce({
      status: "success",
      data: { accepted: false, queued: false },
    });
    await expect(sendBreakTransition(input)).resolves.toBe("failed");
    api.sendLessonShellEventDurable.mockRejectedValueOnce(new Error("unexpected"));
    await expect(sendBreakTransition(input)).resolves.toBe("failed");
  });
});

describe("pauseForReturn", () => {
  it("returns a confirmed pause and nullable return window", async () => {
    api.pauseLessonShellSession.mockResolvedValue({
      status: "success",
      data: { accepted: true, resumableUntil: "2026-11-05T12:00:00.000Z" },
    });
    await expect(pauseForReturn("session-1")).resolves.toEqual({
      state: "confirmed",
      resumableUntil: "2026-11-05T12:00:00.000Z",
    });
    api.pauseLessonShellSession.mockResolvedValue({ status: "success", data: { accepted: true } });
    await expect(pauseForReturn("session-1")).resolves.toEqual({
      state: "confirmed",
      resumableUntil: null,
    });
  });

  it("keeps network errors, timeouts, upstream failures and throws uncertain", async () => {
    for (const code of ["NETWORK", "REQUEST_TIMEOUT", "SERVICE_UNREACHABLE", "UNKNOWN", "SVC_500", "SVC_502", "SVC_503", "SVC_504"]) {
      api.pauseLessonShellSession.mockResolvedValue({
        status: "error",
        error: { code, message: "The save outcome is unknown" },
      });
      await expect(pauseForReturn("session-1")).resolves.toEqual({ state: "uncertain" });
    }
    api.pauseLessonShellSession.mockRejectedValueOnce(new Error("unexpected"));
    await expect(pauseForReturn("session-1")).resolves.toEqual({ state: "uncertain" });
  });

  it("does not interpret a missing acknowledgement as confirmation or refusal", async () => {
    api.pauseLessonShellSession.mockResolvedValue({ status: "success" });
    await expect(pauseForReturn("session-1")).resolves.toEqual({ state: "uncertain" });
    api.pauseLessonShellSession.mockResolvedValue({ status: "error" });
    await expect(pauseForReturn("session-1")).resolves.toEqual({ state: "uncertain" });
  });

  it("reports explicit refusals without calling them uncertain", async () => {
    api.pauseLessonShellSession.mockResolvedValue({
      status: "error",
      error: { code: "SESSION_CLOSED", message: "closed" },
    });
    await expect(pauseForReturn("session-1")).resolves.toEqual({
      state: "refused",
      code: "SESSION_CLOSED",
    });
    api.pauseLessonShellSession.mockResolvedValue({ status: "success", data: { accepted: false } });
    await expect(pauseForReturn("session-1")).resolves.toEqual({
      state: "refused",
      code: "NOT_ACCEPTED",
    });
  });
});

describe("rewardsState", () => {
  it("distinguishes an echoed award from absent rewards", () => {
    expect(rewardsState({ xpAwarded: 4, level: 2, levelUp: null, newBadges: [] })).toBe("confirmed");
    expect(rewardsState(null)).toBe("not_confirmed");
    expect(rewardsState(undefined)).toBe("not_confirmed");
  });
});

describe("independentEvidence", () => {
  it("returns independent evidence when solo work is present", () => {
    expect(independentEvidence({ scored: true, independent: { solo: 3, supported: 2 } })).toEqual({
      kind: "independent",
      solo: 3,
      total: 5,
    });
  });

  it("returns supported-only evidence when no solo work is present", () => {
    expect(independentEvidence({ scored: true, independent: { solo: 0, supported: 2 } })).toEqual({
      kind: "supported_only",
      supported: 2,
    });
  });

  it("does not infer evidence from an empty or absent split", () => {
    expect(independentEvidence({ scored: true, independent: { solo: 0, supported: 0 } })).toEqual({
      kind: "not_reported",
    });
    expect(independentEvidence({ scored: true, independent: undefined })).toEqual({ kind: "not_reported" });
    expect(independentEvidence({ scored: undefined, independent: { solo: 4, supported: 1 } })).toEqual({
      kind: "not_reported",
    });
  });

  it("marks explicitly unscored work", () => {
    expect(independentEvidence({ scored: false, independent: { solo: 2, supported: 1 } })).toEqual({
      kind: "unscored",
    });
  });
});
