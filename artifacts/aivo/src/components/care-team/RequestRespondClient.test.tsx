// @vitest-environment jsdom
/**
 * D05/B12 — the respond flow keeps the completion truths:
 *   • completion always references the saved observation as evidence;
 *   • a failure AFTER the save is the honest partial, and Retry re-attempts
 *     ONLY completion (never a second observation);
 *   • a request the server no longer lists renders the SAFE not-available
 *     state (no note, no child data) — the revoked-recipient deep link.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(ns ? `${ns}.${key}` : key);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
    useFormatter: () => ({ dateTime: (d: Date) => d.toISOString().slice(0, 10) }),
  };
});
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

const listTaskRequests = vi.fn();
const createObservation = vi.fn();
const completeTaskRequest = vi.fn();
vi.mock("@/lib/api", () => ({
  listTaskRequests: (...a: unknown[]) => listTaskRequests(...a),
  createObservation: (...a: unknown[]) => createObservation(...a),
  completeTaskRequest: (...a: unknown[]) => completeTaskRequest(...a),
}));

import { RequestRespondClient } from "./RequestRespondClient";

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(el));
}
async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

const REQUEST = {
  id: "req-1",
  kind: "observation_requested",
  learnerId: "learner-1",
  requesterUserId: "therapist-1",
  note: "How does Maya handle transitions at home this week?",
  dueAt: "2026-09-25T00:00:00Z",
  status: "REQUESTED",
  createdAt: "2026-09-21T00:00:00Z",
};

beforeEach(() => {
  listTaskRequests.mockReset();
  createObservation.mockReset();
  completeTaskRequest.mockReset();
  window.localStorage.clear();
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

async function typeNotes(text: string) {
  const area = host!.querySelector("textarea") as HTMLTextAreaElement;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
    setter.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function submitButton() {
  return [...host!.querySelectorAll("button")].find(
    (b) => b.textContent?.includes("Submit") || b.textContent?.includes("Retry completion"),
  )!;
}

describe("RequestRespondClient (D05/B12)", () => {
  it("submit saves the observation then completes WITH it as evidence", async () => {
    listTaskRequests.mockResolvedValue({ status: "success", data: [REQUEST] });
    createObservation.mockResolvedValue({ status: "success", data: { id: "obs-9" } });
    completeTaskRequest.mockResolvedValue({ status: "success", data: { completed: true, deduped: false } });
    render(<RequestRespondClient requestId="req-1" />);
    await flush();
    expect(host!.textContent).toContain("How does Maya handle transitions");

    await typeNotes("Tuesday: one picture-card prompt, no distress.");
    await act(async () => submitButton().click());
    await flush();

    expect(createObservation).toHaveBeenCalledWith({
      learnerId: "learner-1",
      notes: "Tuesday: one picture-card prompt, no distress.",
    });
    expect(completeTaskRequest).toHaveBeenCalledWith("req-1", { kind: "observation", id: "obs-9" });
    expect(host!.textContent).toContain("Complete");
  });

  it("failure AFTER the save is the honest partial; Retry re-attempts ONLY completion", async () => {
    listTaskRequests.mockResolvedValue({ status: "success", data: [REQUEST] });
    createObservation.mockResolvedValue({ status: "success", data: { id: "obs-9" } });
    completeTaskRequest.mockResolvedValueOnce({ status: "error", error: { code: "SVC_503" } });
    render(<RequestRespondClient requestId="req-1" />);
    await flush();

    await typeNotes("Thursday: needed a 5-min warning.");
    await act(async () => submitButton().click());
    await flush();

    expect(host!.textContent).toContain("Your observation is safe");
    expect(createObservation).toHaveBeenCalledTimes(1);

    completeTaskRequest.mockResolvedValueOnce({ status: "success", data: { completed: true, deduped: false } });
    await act(async () => submitButton().click());
    await flush();

    // The retry completed WITHOUT a second observation.
    expect(createObservation).toHaveBeenCalledTimes(1);
    expect(completeTaskRequest).toHaveBeenCalledTimes(2);
    expect(completeTaskRequest).toHaveBeenLastCalledWith("req-1", { kind: "observation", id: "obs-9" });
    expect(host!.textContent).toContain("request is closed");
  });

  it("a request the server no longer lists renders the SAFE not-available state", async () => {
    listTaskRequests.mockResolvedValue({ status: "success", data: [] });
    render(<RequestRespondClient requestId="req-1" />);
    await flush();
    expect(host!.textContent).toContain("This request isn't available");
    // No child data and no request note leaks into the denial.
    expect(host!.textContent).not.toContain("Maya");
    expect(host!.querySelector("textarea")).toBeNull();
  });
});
