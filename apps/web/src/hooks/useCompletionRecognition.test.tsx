// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useCompletionRecognition } from "./useCompletionRecognition";
import { getCompletionRecognition } from "@/lib/api/completion-recognition";
import { recognitionFixture as fixture } from "@/components/learner/stage/recognition.fixture";
import type { CompleteLessonShellResult } from "@/lib/api/lesson-shell";
import type { Result } from "@/lib/contracts/types";
import type { LearnerRecognitionProjection } from "@aivo/tutor-surface-protocol";
vi.mock("@/lib/api/completion-recognition", () => ({ getCompletionRecognition: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });
const complete = { sessionId: "session-one", status: "COMPLETED", summary: {} } as CompleteLessonShellResult;

it("uses only an authenticated supplied projection and skips recovery for local settlement", async () => {
  const view = renderHook(() => useCompletionRecognition("local-account", "learner", "session-one", { ...complete, settlement: "settlement-pending", learnerRecognition: fixture }));
  expect(view.result.current).toEqual({ kind: "saving", sessionId: "session-one", queued: true });
  expect(getCompletionRecognition).not.toHaveBeenCalled();
});
it("accepts late grant data with the same identity without an extra recovery read", async () => {
  const view = renderHook(({ projection }: { projection: LearnerRecognitionProjection }) => useCompletionRecognition("pending-account", "learner", "session-one", { ...complete, learnerRecognition: projection }), { initialProps: { projection: { ...fixture, grant: "pending" } as LearnerRecognitionProjection } });
  expect(view.result.current.kind).toBe("received");
  view.rerender({ projection: fixture });
  expect(view.result.current).toEqual({ kind: "granted", receipt: fixture.receipt, grant: fixture.grant });
  expect(getCompletionRecognition).not.toHaveBeenCalled();
});
it("purges in-flight cached projections when the account changes and discards a stale answer", async () => {
  let finishOld!: (value: Result<LearnerRecognitionProjection>) => void;
  vi.mocked(getCompletionRecognition).mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve; }))
    .mockResolvedValueOnce({ status: "success", data: { ...fixture, grant: "ineligible" } });
  const view = renderHook(({ accountId }) => useCompletionRecognition(accountId, "learner", "session-one"), { initialProps: { accountId: "old-account" } });
  view.rerender({ accountId: "new-account" });
  await waitFor(() => expect(view.result.current.kind).toBe("received"));
  await act(async () => finishOld({ status: "success", data: fixture }));
  expect(view.result.current).toEqual({ kind: "received", receipt: fixture.receipt, grant: "ineligible" });
  expect(getCompletionRecognition).toHaveBeenCalledTimes(2);
});
it("does not revive a cached projection after switching accounts away and back", async () => {
  vi.mocked(getCompletionRecognition).mockResolvedValueOnce({ status: "success", data: fixture })
    .mockImplementation(() => new Promise(() => {}));
  const view = renderHook(({ accountId }) => useCompletionRecognition(accountId, "learner", "session-one"), { initialProps: { accountId: "first-account" } });
  await waitFor(() => expect(view.result.current.kind).toBe("granted"));
  view.rerender({ accountId: "second-account" });
  view.rerender({ accountId: "first-account" });
  expect(view.result.current).toEqual({ kind: "saving", sessionId: "session-one", queued: false });
  expect(getCompletionRecognition).toHaveBeenCalledTimes(3);
});
it("maps a nonterminal recovery refusal to resume-needed without a receipt", async () => {
  vi.mocked(getCompletionRecognition).mockResolvedValue({ status: "error", error: { code: "SVC_409", message: "completion_not_committed" } });
  const view = renderHook(() => useCompletionRecognition("resume-account", "learner", "session-one"));
  await waitFor(() => expect(view.result.current).toEqual({ kind: "resume-needed", sessionId: "session-one" }));
});
