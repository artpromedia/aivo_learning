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
  route: { transitionId: "transition-1" },
}));

vi.mock("@/lib/api/useResult", () => ({ useResult: mocks.useResult }));
vi.mock("@/lib/api/continuity-admin", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/continuity-admin")>("@/lib/api/continuity-admin");
  return { ...actual, decideContinuityTransition: mocks.decide };
});
vi.mock("next/navigation", () => ({ useParams: () => mocks.route }));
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
      evidence: { compatible: [], incompatible: [], stale: [] },
      reassessmentRouted: false,
      irreversibleExternal: [],
      willLink: [
        "profile_basics",
        "progress_summary",
        "mastery_estimates",
        "accommodations_active",
        "assessment_history",
      ],
      willTransfer: ["payer", "account_management"],
      staysPrivate: ["iep_documents", "conversations"],
      requiresReview: ["reassessment", "guardian_verification", "second_guardian"],
      unavailable: [
        "affiliation",
        "external_school",
        "reassessment_routing",
        "evidence_compatibility",
        "plan_assignment",
        "candidate",
        "link",
        "staff:user-1",
        "future_preview_item",
      ],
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
  mocks.route.transitionId = "transition-1";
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
    // The shared AdminDataGrid owns the loading state: a labelled status skeleton, never an empty list.
    expect(container.querySelector('[role="status"][aria-label]')).not.toBeNull();
    expect(container.textContent).not.toContain("No requests are waiting for your school.");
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
    expect(container.textContent).toContain("This data could not be loaded.");
    expect(container.textContent).toContain("This is not an empty list.");
    expect(container.textContent).toContain("Retry");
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
    expect(container.textContent).not.toContain("1 total");
    expect(container.textContent).toContain("Learner ID");
    expect(container.textContent).toContain("learner-1");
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

    expect(container.textContent).toContain("Basic profile");
    expect(container.textContent).toContain("Progress summary");
    expect(container.textContent).toContain("Mastery estimates");
    expect(container.textContent).toContain("Active accommodations");
    expect(container.textContent).toContain("Assessment history");
    expect(container.textContent).toContain("Payment responsibility");
    expect(container.textContent).toContain("Account management");
    expect(container.textContent).toContain("Learning support documents");
    expect(container.textContent).toContain("Reassessment");
    expect(container.textContent).toContain("School affiliation");
    expect(container.textContent).toContain("Guardian verification");
    expect(container.textContent).toContain("Second guardian");
    expect(container.textContent).toContain("Evidence compatibility");
    expect(container.textContent).toContain("Plan assignment");
    expect(container.textContent).toContain("Candidate record");
    expect(container.textContent).toContain("School link");
    expect(container.textContent).toContain("Requested staff member");
    expect(container.textContent).toContain("Other");
    for (const identifier of [
      "profile_basics",
      "progress_summary",
      "mastery_estimates",
      "accommodations_active",
      "assessment_history",
      "iep_documents",
      "conversations",
      "payer",
      "account_management",
      "reassessment",
      "guardian_verification",
      "second_guardian",
      "affiliation",
      "external_school",
      "reassessment_routing",
      "evidence_compatibility",
      "plan_assignment",
      "candidate",
      "link",
      "staff:user-1",
      "future_preview_item",
    ]) {
      const renderedPreviewItems = [...container.querySelectorAll("section ul li")]
        .map((item) => item.textContent?.trim());
      expect(renderedPreviewItems).not.toContain(identifier);
    }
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

  it("applies the transition state from the decision response without a reload", async () => {
    mocks.useResult.mockReturnValue({ status: "success", data: transitionRead, reload, isFetching: false, isEnabled: true });
    const receipt = {
      id: "decision-2",
      transitionId: "transition-1",
      party: "destination_admin",
      decision: "approve",
      previewVersion: 3,
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    mocks.decide.mockResolvedValue({
      status: "success",
      data: {
        transition: { ...transitionRead.transition, status: "authorized", version: 9 },
        decisions: [receipt],
      },
    });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));

    expect(container.textContent).toContain("Status: Awaiting decisions · version 8");
    await clickButton("Approve");
    // The header moves to the response's transition — authorized v9, not the
    // pre-decision awaiting_decisions v8 — without result.reload() firing.
    expect(container.textContent).toContain("Status: Authorized · version 9");
    expect(container.textContent).not.toContain("Status: Awaiting decisions · version 8");
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("receiving school review", () => {
  const read = (data: unknown) => mocks.useResult.mockReturnValue({
    status: "success", data, reload, isFetching: false, isEnabled: true,
  });
  const button = (name: string) => [...container.querySelectorAll("button")].find(el => el.textContent === name);
  const saved = {
    transition: { ...transitionRead.transition, status: "authorized", version: 9 },
    decisions: [{ id: "d1", transitionId: "transition-1", party: "destination_admin",
      decision: "approve", actorId: "reviewer-1", previewVersion: 3 }], receipts: [],
  };

  it("offers a school-exit decision only while the service's alternative party is outstanding", async () => {
    const exit = { ...transitionRead.transition, kind: "school_programme_exit",
      requiredDecisions: [{ party: "source_guardian", alternatives: ["destination_admin"] }] };
    read({ ...transitionRead, transition: exit });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    expect(button("Approve")).toBeDefined();
    const prior = { id: "parent-approval", transitionId: exit.id, party: "source_guardian",
      decision: "approve", previewVersion: exit.previewVersion };
    read({ ...transitionRead, transition: exit, decisions: [prior] });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    expect(button("Approve")).toBeUndefined();
    expect(mocks.decide).not.toHaveBeenCalled();
  });

  it("keeps empty history separate from the pending queue", async () => {
    read([]);
    await act(async () => root.render(ui(<ContinuityInbox />)));
    await clickButton("Committed");
    expect(container.textContent).toContain("Nothing to show yet");
    expect(container.textContent).not.toContain("No requests are waiting for your school.");
  });

  it("keeps decisions closed if the preview is incomplete and labels a known empty section", async () => {
    read({ ...transitionRead, transition: { ...transitionRead.transition, preview: {} } });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    expect(button("Approve")).toBeUndefined();
    expect(button("Retry")).toBeDefined();
    read({ ...transitionRead, transition: { ...transitionRead.transition, preview: {
      ...transitionRead.transition.preview, staysPrivate: [], irreversibleExternal: ["external_school"],
    } } });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    expect(container.textContent).toContain("Kept privateNone");
    expect(container.textContent).toContain("may not be reversible (1)");
    expect(button("Approve")).toBeDefined();
  });

  it("preserves the current decision receipt on a fresh read without recovering the verifier reference", async () => {
    read({ ...saved, transition: { ...saved.transition, kind: "account_manager_recovery" } });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    expect(container.querySelector('section[aria-label="Decision receipt"]')).not.toBeNull();
    expect(container.querySelector("input")).toBeNull();
    expect(button("Approve")).toBeUndefined();
  });

  it("does not carry a receipt or verification form to another school request", async () => {
    read(transitionRead);
    mocks.decide.mockResolvedValue({ status: "success", data: saved });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    await clickButton("Approve");
    expect(container.textContent).toContain("Decision receipt");
    mocks.route.transitionId = "transition-2";
    // Even a retained read for the previous request must not render.
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    expect(container.textContent).not.toContain("learner-1");
    expect(container.textContent).not.toContain("Decision receipt");
    read({ ...transitionRead, transition: { ...transitionRead.transition, id: "transition-2", learnerId: "learner-2" } });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    expect(container.textContent).toContain("learner-2");
    expect(button("Approve")).toBeDefined();
  });

  it("withholds a receipt for another reviewer and requires an explicit fresh read", async () => {
    read(transitionRead);
    mocks.decide.mockResolvedValue({ status: "success", data: saved });
    await act(async () => root.render(ui(<ContinuityDecisionDetail actorId="reviewer-2" />)));
    await clickButton("Approve");
    expect(container.textContent).not.toContain("Decision receipt");
    await clickButton("Reload latest");
    expect(button("Approve")).toBeUndefined();
    read({ ...transitionRead, transition: { ...transitionRead.transition, version: 9 } });
    await act(async () => root.render(ui(<ContinuityDecisionDetail actorId="reviewer-2" />)));
    expect(button("Approve")).toBeDefined();
    expect(mocks.decide).toHaveBeenCalledTimes(1);
  });

  it("shows no receipt and holds further decisions after an unconfirmed server response", async () => {
    read(transitionRead);
    mocks.decide.mockResolvedValue({ status: "error", error: { code: "SVC_503" } });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    await clickButton("Approve");
    expect(container.textContent).not.toContain("Decision receipt");
    expect(button("Approve")).toBeUndefined();
    expect(button("Reload latest")).toBeDefined();
    expect(reload).not.toHaveBeenCalled();
    expect(mocks.decide).toHaveBeenCalledTimes(1);
  });

  it("withdraws the record and its controls when authority is lost during review", async () => {
    read(transitionRead);
    mocks.decide.mockResolvedValue({ status: "error", error: { code: "SVC_403", details: { error: { code: "AUTHORITY_REVOKED" } } } });
    await act(async () => root.render(ui(<ContinuityDecisionDetail />)));
    await clickButton("Approve");
    expect(container.textContent).toContain("You do not have permission");
    expect(container.textContent).not.toContain("learner-1");
    expect(button("Approve")).toBeUndefined();
  });
});
