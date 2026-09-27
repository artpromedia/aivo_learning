/**
 * P04 — the completion classifier: what a completion failure MEANS, from
 * the transport code and the server's typed body alone.
 */
import { describe, expect, it } from "vitest";
import {
  completionDiagnosticToken,
  completionFailureIsNetwork,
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
    ["SVC_500", { error: "completion_not_saved", retryable: true, failureClass: "transient" }, true],
    // The server classified its own failure as deterministic: resending the
    // same completion fails the same way until the server changes.
    ["SVC_500", { error: "completion_not_saved", retryable: false, failureClass: "integrity" }, false],
    ["SVC_500", { error: "completion_not_saved", retryable: false, failureClass: "internal" }, false],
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

describe("completionFailureIsNetwork — only a request that could not be SENT says the device is offline", () => {
  it.each([
    ["NETWORK", true],
    ["SERVICE_UNREACHABLE", false], // the BFF could not reach learning-svc — our side, not the device
    ["SVC_502", false],
    ["SVC_503", false],
    ["SVC_504", false],
    ["SVC_408", false],
    ["SVC_500", false],
  ])("%s → %s", (code, expected) => {
    expect(completionFailureIsNetwork({ code })).toBe(expected);
  });
});

describe("completionSyncFromFailure", () => {
  it("queued ONLY when the DEVICE is offline AND the intent was read back from a durable store", () => {
    expect(completionSyncFromFailure({ code: "NETWORK" }, { ...ctx, savedOnDevice: true }).phase).toBe("queued");
    expect(completionSyncFromFailure({ code: "NETWORK" }, ctx).phase).toBe("retrying");
    // The server answered (5xx): not an offline state, whatever the device holds.
    expect(completionSyncFromFailure({ code: "SVC_500" }, { ...ctx, savedOnDevice: true }).phase).toBe("retrying");
    // The connectivity signal reads offline: the loss is offline-like.
    expect(completionSyncFromFailure({ code: "SVC_500" }, { ...ctx, savedOnDevice: true, online: false }).phase).toBe("queued");
    expect(completionSyncFromFailure({ code: "SVC_404" }, { ...ctx, savedOnDevice: true }).phase).toBe("refused");
  });

  it.each(["SVC_502", "SVC_503", "SVC_504", "SERVICE_UNREACHABLE", "SVC_408"])(
    "an ONLINE device whose server is unavailable (%s) is 'retrying' — never 'queued' / \"you're offline\"",
    (code) => {
      const s = completionSyncFromFailure({ code, details: { error: "upstream" } }, { ...ctx, savedOnDevice: true, online: true });
      expect(s.phase).toBe("retrying");
      expect(s.retryable).toBe(true);
    },
  );

  it("the same unavailable-server code while the connectivity signal reads OFFLINE is honestly queued", () => {
    expect(completionSyncFromFailure({ code: "SVC_503" }, { ...ctx, savedOnDevice: true, online: false }).phase).toBe("queued");
  });

  it("a server failure typed NOT retryable is 'deferred' (stop resending, keep the intent) — never 'refused'", () => {
    const s = completionSyncFromFailure(
      {
        code: "SVC_500",
        details: { error: "completion_not_saved", retryable: false, failureClass: "integrity", stage: "engagement", correlationId: "c-1", sqlstate: "23505" },
      },
      { ...ctx, savedOnDevice: true },
    );
    expect(s).toMatchObject({ phase: "deferred", retryable: false, stage: "engagement", sqlstate: "23505", correlationId: "c-1" });
  });

  it("carries only codes and correlation data — never free text", () => {
    const s = completionSyncFromFailure(
      {
        code: "SVC_500",
        message: "completion_not_saved",
        details: {
          error: "completion_not_saved",
          retryable: true,
          correlationId: "abc-123",
          sqlstate: "40001",
          stage: "policy_outcome",
          leak: "insert into …",
        },
      },
      ctx,
    );
    expect(s).toEqual({
      sessionId: "s1",
      phase: "retrying",
      code: "SVC_500",
      reason: "completion_not_saved",
      correlationId: "abc-123",
      sqlstate: "40001",
      stage: "policy_outcome",
      relation: null,
      column: null,
      retryable: true,
      attempts: 1,
      savedOnDevice: false,
      inFlight: false,
    });
    expect(completionSyncFromFailure({ code: "SVC_500", details: { sqlstate: "not a state" } }, ctx).sqlstate).toBeNull();
    expect(completionSyncFromFailure({ code: "SVC_500", details: { stage: "Drop Table x;" } }, ctx).stage).toBeNull();
    // A transport prose message is not a reason code.
    expect(completionSyncFromFailure({ code: "SVC_500", message: "Request failed (500)" }, ctx).reason).toBeNull();
  });

  it("keeps the schema identity of a NOT NULL violation (relation + column), and only as identifiers", () => {
    const s = completionSyncFromFailure(
      {
        code: "SVC_500",
        details: {
          error: "completion_not_saved",
          retryable: false,
          stage: "engagement",
          sqlstate: "23502",
          relation: "learner_milestones",
          column: "shared",
        },
      },
      ctx,
    );
    expect(s).toMatchObject({ phase: "deferred", sqlstate: "23502", relation: "learner_milestones", column: "shared" });
    const injected = completionSyncFromFailure(
      { code: "SVC_500", details: { relation: "learners; drop table learners", column: "Ada Lovelace" } },
      ctx,
    );
    expect(injected.relation).toBeNull();
    expect(injected.column).toBeNull();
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
