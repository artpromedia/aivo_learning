// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { RequestRespondClient } from "./RequestRespondClient";

const { list, save, complete } = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn(), complete: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key, useFormatter: () => ({}) }));
vi.mock("@/lib/api", () => ({ listTaskRequests: list, createObservation: save, completeTaskRequest: complete }));
const row = { id: "req-1", learnerId: "child-1", kind: "observation_requested", status: "REQUESTED", supportsObservationReplay: true };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  window.localStorage.clear();
});

it("recovers a lost response from the server reservation, then retries completion alone", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  list.mockResolvedValueOnce({ status: "success", data: [row] }).mockResolvedValue({
    status: "success", data: [{ ...row, completionEvidenceKind: "observation", completionEvidenceId: "obs-1" }],
  });
  save.mockResolvedValue({ status: "error", error: { code: "NETWORK" } });
  complete.mockResolvedValue({ status: "success", data: { completed: true } });
  window.localStorage.setItem("aivo.task-request-draft.req-1", "Read on Tuesday");
  try {
    await act(async () => { root.render(<RequestRespondClient requestId="req-1" />); });
    const submit = () => [...host.querySelectorAll("button")].find(b => /submitAndComplete|retryCompletion/.test(b.textContent ?? ""))!;
    await act(async () => { submit().click(); });
    expect(save).toHaveBeenCalledWith({ taskRequestId: "req-1", learnerId: "child-1", notes: "Read on Tuesday" });
    expect(submit().textContent).toBe("retryCompletion");
    expect(host.textContent).not.toContain("saveFailed");
    await act(async () => { submit().click(); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledWith("req-1", { kind: "observation", id: "obs-1" });
    expect(host.textContent).toContain("doneTitle");
    expect(window.localStorage.getItem("aivo.task-request-draft.req-1")).toBeNull();
  } finally {
    act(() => root.unmount());
  }
});

it("does not carry the previous child's draft into a different request", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  list.mockResolvedValue({ status: "success", data: [row, { ...row, id: "req-2", learnerId: "child-2" }] });
  window.localStorage.setItem("aivo.task-request-draft.req-1", "Child one");
  try {
    await act(async () => { root.render(<RequestRespondClient requestId="req-1" />); });
    expect(host.querySelector("textarea")?.value).toBe("Child one");
    await act(async () => { root.render(<RequestRespondClient requestId="req-2" />); });
    expect(host.querySelector("textarea")?.value).toBe("");
    expect(window.localStorage.getItem("aivo.task-request-draft.req-2")).toBeNull();
  } finally {
    act(() => root.unmount());
  }
});
