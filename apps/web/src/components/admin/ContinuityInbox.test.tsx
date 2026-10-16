// @vitest-environment jsdom
import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../../messages/en.json";

const mocks = vi.hoisted(() => ({
  useResult: vi.fn(),
  decide: vi.fn(),
}));

vi.mock("@/lib/api/useResult", () => ({ useResult: mocks.useResult }));
vi.mock("@/lib/api/continuity-admin", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/continuity-admin")>("@/lib/api/continuity-admin");
  return { ...actual, decideContinuityTransition: mocks.decide };
});
vi.mock("next/navigation", () => ({ useParams: () => ({ transitionId: "transition-1" }) }));
vi.mock("next/link", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    default: ({ href, children, ...props }: { href: string; children: React.ReactNode; [key: string]: unknown }) =>
      createElement("a", { ...props, href }, children),
  };
});

import { ContinuityDecisionDetail, ContinuityInbox } from "./ContinuityInbox";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const transitionRead = {
  transition: {
    id: "transition-1",
    kind: "school_change",
    status: "awaiting_decisions",
    learnerId: "learner-1",
    version: 8,
    previewVersion: 3,
    createdAt: "2026-01-01T00:00:00.000Z",
    requiredDecisions: [{ party: "destination_admin" }],
    preview: {
      willLink: ["linked profile"],
      willTransfer: ["course record"],
      staysPrivate: ["private note"],
      requiresReview: ["support plan"],
      unavailable: ["legacy note"],
    },
  },
  decisions: [],
  receipts: [],
};

let container: HTMLDivElement;
let root: Root;
let reload: ReturnType<typeof vi.fn>;

function ui(child: React.ReactNode) {
  return (
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages as never}>
      {child}
    </NextIntlClientProvider>
  );
}

function clickButton(label: string) {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent?.includes(label));
  if (!button) throw new Error(`No button containing "${label}"`);
  return act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  reload = vi.fn();
  mocks.useResult.mockReset();
  mocks.decide.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("continuity admin inbox and decision detail", () => {
  it("shows a loading state", async () => {
    mocks.useResult.mockReturnValue({ status: "loading", reload, isFetching: true, isEnabled: true });
    await act(async () => root.render(ui(<ContinuityInbox />)));
    expect(container.textContent).toContain("Loading continuity requests...");
  });

  it("shows forbidden and unavailable states without inventing empty results", async () => {
    mocks.useResult.mockReturnValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden" },
      reload,
      isFetching: false,
      isEnabled: true,
    });
    await act(async () => root.render(ui(<ContinuityInbox />)));
    expect(container.textContent).toContain("You do not have permission to view these requests.");

    mocks.useResult.mockReturnValue({
      status: "error",
      error: { code: "CONTINUITY_UNAVAILABLE", message: "Unavailable" },
      reload,
      isFetching: false,
      isEnabled: true,
    });
    await act(async () => root.render(ui(<ContinuityInbox />)));
    expect(container.textContent).toContain("Something went wrong");
    expect(container.textContent).toContain("Try again");
  });

  it("shows the exact empty state and links the permitted learner projection", async () => {
    mocks.useResult.mockReturnValue({ status: "success", data: [], reload, isFetching: false, isEnabled: true });
    await act(async () => root.render(ui(<ContinuityInbox />)));
    expect(container.textContent).toContain("No requests are waiting for your school.");

    mocks.useResult.mockReturnValue({
      status: "success",
      data: [{
        ...transitionRead,
        pendingDecision: { party: "destination_admin", role: "district_admin" },
        requestedAt: "2026-01-01T00:00:00.000Z",
      }],
      reload,
      isFetching: false,
      isEnabled: true,
    });
    await act(async () => root.render(ui(<ContinuityInbox />)));
    expect(container.textContent).toContain("Learner ID: learner-1");
    expect(container.textContent).toContain("Request type: School change");
    expect(container.textContent).toContain("Status: Awaiting decisions · version 8");
    expect(container.textContent).toContain("Pending decision: Destination administrator");
    expect(container.textContent).not.toContain("2026-01-01T00:00:00.000Z");
    expect(container.querySelector("time")?.getAttribute("dateTime")).toBe("2026-01-01T00:00:00.000Z");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/admin/continuity/transition-1");
  });

  it("requires confirmation to reject and renders the returned decision receipt", async () => {
    mocks.useResult.mockReturnValue({ status: "success", data: transitionRead, reload, isFetching: false, isEnabled: true });
    const receipt = {
      id: "decision-1",
      transitionId: "transition-1",
      party: "destination_admin",
      decision: "reject",
      previewVersion: 3,
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    mocks.decide.mockResolvedValue({
      status: "success",
      data: { ...transitionRead, decisions: [receipt] },
    });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));

    expect(container.textContent).toContain("linked profile");
    expect(container.textContent).toContain("course record");
    expect(container.textContent).toContain("private note");
    expect(container.textContent).toContain("support plan");
    expect(container.textContent).toContain("legacy note");
    await clickButton("Reject");
    expect(container.textContent).toContain("Reject this request?");
    expect(mocks.decide).not.toHaveBeenCalled();

    await clickButton("Confirm rejection");
    expect(mocks.decide).toHaveBeenCalledWith("transition-1", {
      party: "destination_admin",
      decision: "reject",
      expectedVersion: 8,
      previewVersion: 3,
    });
    expect(container.textContent).toContain("DecisionReject");
    expect(container.textContent).toContain("PartyDestination administrator");
    expect(container.textContent).toContain("Preview version3");
    expect(container.textContent).toContain("Recorded");
    expect(container.textContent).not.toContain("{");
    expect(container.textContent).not.toContain('"decision"');
  });

  it("holds a stale decision until the administrator explicitly reloads", async () => {
    mocks.useResult.mockReturnValue({ status: "success", data: transitionRead, reload, isFetching: false, isEnabled: true });
    mocks.decide.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_409",
        message: "Stale version",
        details: { error: { code: "STALE_VERSION" } },
      },
    });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    await clickButton("Approve");

    expect(container.textContent).toContain("This request changed before your decision was saved.");
    expect(container.textContent).toContain("Reload latest");
    expect(mocks.decide).toHaveBeenCalledTimes(1);
    await clickButton("Reload latest");
    expect(reload).toHaveBeenCalledTimes(1);
    expect(mocks.decide).toHaveBeenCalledTimes(1);
  });

  it("requires recovery verification details and sends the selected method and reference", async () => {
    const recoveryRead = {
      ...transitionRead,
      transition: { ...transitionRead.transition, kind: "account_manager_recovery" },
    };
    mocks.useResult.mockReturnValue({ status: "success", data: recoveryRead, reload, isFetching: false, isEnabled: true });
    mocks.decide.mockResolvedValue({
      status: "success",
      data: {
        ...recoveryRead,
        decisions: [{
          id: "decision-2",
          party: "destination_admin",
          decision: "approve",
          previewVersion: 3,
        }],
      },
    });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));

    const approve = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Approve"));
    expect(approve?.disabled).toBe(true);
    expect(container.textContent).toContain("choose how verification was performed");

    const select = container.querySelector("select");
    const input = container.querySelector("input");
    if (!select || !input) throw new Error("Recovery verification controls were not rendered");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(select, "admin_review");
      select.dispatchEvent(new Event("change", { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "review-123");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const readyApprove = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Approve"));
    expect(readyApprove?.disabled).toBe(false);
    await clickButton("Approve");
    expect(mocks.decide).toHaveBeenCalledWith("transition-1", {
      party: "destination_admin",
      decision: "approve",
      expectedVersion: 8,
      previewVersion: 3,
      verification: { method: "admin_review", ref: "review-123" },
    });
  });
});
