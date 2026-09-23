/**
 * P04 — the completion classifier: what a completion failure MEANS, from
 * the transport code and the server's typed body alone.
 */
import { describe, expect, it } from "vitest";
import {
  completionDiagnosticToken,
  completionFailureRetryable,
  completionRetryDelayMs,
  completionSyncFromFailure,
} from "../completionSync";

const ctx = { sessionId: "s1", attempts: 1, savedOnDevice: false, online: true };

describe("completionFailureRetryable", () => {
  it.each([
    ["NETWORK", undefined, true],
    ["SERVICE_UNREACHABLE", undefined, true],
    ["SVC_502", undefined, true],
    ["SVC_503", undefined, true],
    ["SVC_504", undefined, true],
    ["SVC_500", { error: "completion_not_saved", retryable: true }, true],
    ["SVC_500", undefined, true], // an older server's bare 500: the completion is idempotent
    ["SVC_401", undefined, true], // the auth layer refreshes before the next attempt
    ["SVC_429", undefined, true],
    ["SVC_409", { error: "session_changed", retryable: true }, true],
    ["SVC_409", { error: "not_a_lesson_shell_session" }, false],
    ["SVC_404", { error: "Session not found" }, false],
    ["SVC_403", undefined, false],
    ["SVC_400", undefined, false],
  ])("%s %j → retryable=%s", (code, details, expected) => {
    expect(completionFailureRetryable({ code, details })).toBe(expected);
  });

  it("a missing error is a transport loss (retryable)", () => {
    expect(completionFailureRetryable(undefined)).toBe(true);
  });
});

describe("completionSyncFromFailure", () => {
  it("queued ONLY when the network is down AND the intent was read back from a durable store", () => {
    expect(completionSyncFromFailure({ code: "NETWORK" }, { ...ctx, savedOnDevice: true }).phase).toBe("queued");
    expect(completionSyncFromFailure({ code: "NETWORK" }, ctx).phase).toBe("retrying");
    // The server answered (5xx): not an offline state, whatever the device holds.
    expect(completionSyncFromFailure({ code: "SVC_500" }, { ...ctx, savedOnDevice: true }).phase).toBe("retrying");
    // The connectivity signal reads offline: the loss is offline-like.
    expect(completionSyncFromFailure({ code: "SVC_500" }, { ...ctx, savedOnDevice: true, online: false }).phase).toBe("queued");
    expect(completionSyncFromFailure({ code: "SVC_404" }, { ...ctx, savedOnDevice: true }).phase).toBe("refused");
  });

  it("carries only codes and correlation data — never free text", () => {
    const s = completionSyncFromFailure(
      {
        code: "SVC_500",
        message: "completion_not_saved",
        details: { error: "completion_not_saved", correlationId: "abc-123", sqlstate: "23514", leak: "insert into …" },
      },
      ctx,
    );
    expect(s).toEqual({
      sessionId: "s1",
      phase: "retrying",
      code: "SVC_500",
      reason: "completion_not_saved",
      correlationId: "abc-123",
      sqlstate: "23514",
      retryable: true,
      attempts: 1,
      savedOnDevice: false,
      inFlight: false,
    });
    expect(completionSyncFromFailure({ code: "SVC_500", details: { sqlstate: "not a state" } }, ctx).sqlstate).toBeNull();
    // A transport prose message is not a reason code.
    expect(completionSyncFromFailure({ code: "SVC_500", message: "Request failed (500)" }, ctx).reason).toBeNull();
  });
});

describe("completionRetryDelayMs / completionDiagnosticToken", () => {
  it("backs off 2 s, 5 s, 15 s, 30 s, then every 60 s", () => {
    expect([1, 2, 3, 4, 5, 9].map(completionRetryDelayMs)).toEqual([2_000, 5_000, 15_000, 30_000, 60_000, 60_000]);
  });

  it("stamps only testID-safe tokens", () => {
    expect(completionDiagnosticToken("SVC_500")).toBe("SVC_500");
    expect(completionDiagnosticToken("3f1c9a52-7d7e-4c1b")).toBe("3f1c9a52-7d7e-4c1b");
    expect(completionDiagnosticToken("a b/c")).toBe("abc");
    expect(completionDiagnosticToken("")).toBeNull();
    expect(completionDiagnosticToken(null)).toBeNull();
  });
});
