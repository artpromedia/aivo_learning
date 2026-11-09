// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { loadMessages } from "@/i18n/messages";
import { DeploymentDetailClient } from "../DeploymentDetailClient";

const api = vi.hoisted(() => ({
  getDeployment: vi.fn(),
  patchDeployment: vi.fn(),
  patchDeploymentTask: vi.fn(),
  refreshDeploymentSignals: vi.fn(),
  attestMilestone: vi.fn(),
  blockMilestone: vi.fn(),
  unblockMilestone: vi.fn(),
  createDeploymentTask: vi.fn(),
  previewDeploymentReview: vi.fn(),
  submitDeploymentReview: vi.fn(),
}));
vi.mock("@/lib/platform-api/school-deployments", () => api);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const detail = {
  deployment: {
    id: "deployment-1", tenantId: "tenant-1", schoolId: null, status: "active", version: 4,
    schoolContact: { name: "Example School", email: "school@example.test", role: "Principal" },
    aivoOwnerUserId: "owner-1", aivoOwnerRole: "CS", launchScope: { grades: ["4"] },
    objectives: [], milestonePlan: {}, reviewSchedule: [],
  },
  milestones: [{
    id: "milestone-1", key: "roster_ready", status: "attested",
    observed: { status: "observed", at: "2027-01-01T00:00:00.000Z" },
    attested: { note: "Reviewed by school", at: "2027-01-02T00:00:00.000Z" },
  }],
  tasks: [{
    id: "task-1", kind: "manual", title: "Prepare staff", status: "open", updatedBy: "operator-7",
    createdAt: "2027-01-03T00:00:00.000Z", updatedAt: "2027-01-03T00:00:00.000Z",
    evidence: { history: [{ actorId: "operator-7", at: "2027-01-03T00:00:00.000Z", action: "created" }] },
  }],
  reviews: [],
  signals: { learners: 4, privateNote: "must not render" },
};
const preview = {
  before: { seatLimit: 20, status: "active" },
  after: { seatLimit: 20, status: "active" },
  learnersAffected: 0,
  destructive: false,
  digest: `sha256:${"a".repeat(64)}`,
};

let messages: ComponentProps<typeof NextIntlClientProvider>["messages"];
let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(async () => {
  messages = (await loadMessages("en")) as ComponentProps<typeof NextIntlClientProvider>["messages"];
  vi.clearAllMocks();
  vi.spyOn(window, "confirm").mockReturnValue(false);
  api.getDeployment.mockResolvedValue({ status: "success", data: detail });
  api.patchDeployment.mockResolvedValue({ status: "error", code: "STALE_VERSION", error: "deployment changed" });
  api.previewDeploymentReview.mockResolvedValue({ status: "success", data: { entitlementPreview: preview } });
  api.submitDeploymentReview.mockResolvedValue({ status: "success", data: { review: { billingReceipt: { accepted: true } } } });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

async function mount(canManage = true) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <DeploymentDetailClient
          id="deployment-1"
          canManage={canManage}
          operator={{ name: "Operator", email: "operator@example.test", initials: "OP" }}
        />
      </NextIntlClientProvider>,
    );
  });
}

const button = (name: string) =>
  [...document.querySelectorAll("button")].find((element) => element.textContent?.trim() === name) as HTMLButtonElement;
const click = async (element: Element) =>
  act(async () => element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const change = async (element: HTMLInputElement | HTMLSelectElement, value: string) =>
  act(async () => {
    const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });

describe("deployment detail workflows", () => {
  it("shows stale writes with an explicit reload and does not retry automatically", async () => {
    await mount();
    await click(button("Save changes"));
    expect(api.patchDeployment).toHaveBeenCalledTimes(1);
    expect(api.getDeployment).toHaveBeenCalledTimes(1);
    expect(button("Reload latest")).toBeTruthy();
    await click(button("Reload latest"));
    expect(api.getDeployment).toHaveBeenCalledTimes(2);
  });

  it("keeps observation separate from attestation and exposes counts only", async () => {
    await mount();
    expect(document.body.textContent).toContain("Product observation: observed");
    expect(document.body.textContent).toContain("Human attestation: Reviewed by school");
    expect(document.body.textContent).toContain('"learners": 4');
    expect(document.body.textContent).toContain("operator-7");
    expect(document.body.textContent).toContain("2027-01-03T00:00:00.000Z");
    expect(document.body.textContent).not.toContain("must not render");
  });

  it("hides every write action from read-only tenants roles", async () => {
    await mount(false);
    expect(button("Save changes")).toBeUndefined();
    expect(button("Refresh signals")?.disabled).toBe(true);
    expect(button("Preview entitlement")).toBeUndefined();
    expect(button("Add task")).toBeUndefined();
    expect(document.querySelector("select")?.disabled).toBe(true);
  });

  it("invalidates the preview when outcome or entitlement changes and submits its digest", async () => {
    await mount();
    await click(button("Preview entitlement"));
    expect(document.body.textContent).toContain(preview.digest);
    expect([...document.querySelectorAll("input[type=checkbox]")].every((el) => !(el as HTMLInputElement).checked)).toBe(true);

    const outcomeSelect = [...document.querySelectorAll("label")].find((label) => label.textContent?.startsWith("Outcome"))?.querySelector("select");
    await change(outcomeSelect!, "pause");
    expect(button("Submit review")).toBeUndefined();
    await click(button("Preview entitlement"));
    const seatLimit = [...document.querySelectorAll("label")].find((label) => label.textContent?.includes("seat limit"))?.querySelector("input");
    expect(seatLimit).toBeTruthy();
    await change(seatLimit!, "30");
    expect(button("Submit review")).toBeUndefined();
    await click(button("Preview entitlement"));
    const executeChoice = document.querySelector('input[type="checkbox"]')!;
    await click(executeChoice);
    await click(button("Submit review"));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(api.submitDeploymentReview).not.toHaveBeenCalled();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    await click([...dialog.querySelectorAll("button")].find((el) => el.textContent?.trim() === "Cancel")!);
    await click(executeChoice);
    await click(button("Submit review"));

    expect(api.previewDeploymentReview).toHaveBeenLastCalledWith("deployment-1", 4, "pause", { seatLimit: 30 });
    expect(api.submitDeploymentReview).toHaveBeenCalledWith("deployment-1", expect.objectContaining({
      outcome: "pause", proposedEntitlement: { seatLimit: 30 }, entitlementPreviewDigest: preview.digest, execute: false,
    }), undefined);
    await click(button("Preview entitlement"));
    await click(document.querySelector('input[type="checkbox"]')!);
    await click(button("Submit review"));
    await click([...document.querySelectorAll('[role="dialog"] button')].find((el) => el.textContent?.trim() === "Submit review")!);
    expect(api.submitDeploymentReview).toHaveBeenLastCalledWith("deployment-1", expect.objectContaining({ execute: true }), undefined);
  });

  it("walks planning → launching → active and unlocks review only when reviewable", async () => {
    const planning = { ...detail, deployment: { ...detail.deployment, status: "planning", version: 4 } };
    const launching = { ...detail, deployment: { ...detail.deployment, status: "launching", version: 5 } };
    const active = { ...detail, deployment: { ...detail.deployment, status: "active", version: 6 } };
    api.getDeployment
      .mockResolvedValueOnce({ status: "success", data: planning })
      .mockResolvedValueOnce({ status: "success", data: launching })
      .mockResolvedValueOnce({ status: "success", data: active });
    api.patchDeployment.mockResolvedValue({ status: "success", data: {} });
    await mount();

    // planning → only launching is offered; review is unavailable.
    expect(document.body.textContent).toContain("Review is not available");
    expect(button("Move to launching")).toBeTruthy();
    expect(button("Move to active")).toBeUndefined();
    expect(button("Preview entitlement")).toBeUndefined();

    await click(button("Move to launching"));
    expect(api.patchDeployment).not.toHaveBeenCalled();
    expect(window.confirm).not.toHaveBeenCalled();
    await click([...document.querySelectorAll('[role="dialog"] button')].find((el) => el.textContent?.trim() !== "Cancel")!);
    expect(api.patchDeployment).toHaveBeenCalledWith("deployment-1", { expectedVersion: 4, status: "launching" }, undefined);
    await flush();

    // launching → only active is offered.
    expect(button("Move to launching")).toBeUndefined();
    await click(button("Move to active"));
    await click([...document.querySelectorAll('[role="dialog"] button')].find((el) => el.textContent?.trim() !== "Cancel")!);
    expect(api.patchDeployment).toHaveBeenLastCalledWith("deployment-1", { expectedVersion: 5, status: "active" }, undefined);
    await flush();

    // active → review section is available.
    expect(document.body.textContent).not.toContain("Review is not available");
    expect(button("Preview entitlement")).toBeTruthy();
    expect(button("Move to in review")).toBeTruthy();
  });

  it("renders the backend refusal reason when a transition is refused", async () => {
    const planning = { ...detail, deployment: { ...detail.deployment, status: "planning", version: 4 } };
    api.getDeployment.mockResolvedValue({ status: "success", data: planning });
    api.patchDeployment.mockResolvedValue({ status: "error", code: "ILLEGAL_TRANSITION", error: "cannot move from planning to active" });
    await mount();
    await click(button("Move to launching"));
    expect(window.confirm).not.toHaveBeenCalled();
    await click([...document.querySelectorAll('[role="dialog"] button')].find((el) => el.textContent?.trim() !== "Cancel")!);
    await flush();
    expect(document.body.textContent).toContain("cannot move from planning to active");
    expect(api.getDeployment).toHaveBeenCalledTimes(1);
  });
});
