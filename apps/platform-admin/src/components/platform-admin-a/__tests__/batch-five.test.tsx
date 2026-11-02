// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import Transition from "@/app/platform/continuity/transitions/[transitionId]/ContinuityTransitionClient";
import { WORKFLOW_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import type { ContinuityTransitionResponse } from "@/lib/platform-api/continuity";
import { focusCount, focusSum, liveFocusEntitlements } from "@/app/platform/focus-ops/focus-evidence";

const api = vi.hoisted(() => ({ get: vi.fn(), preview: vi.fn() }));
vi.mock("@/lib/platform-api/continuity", async (original) => ({
  ...await original<typeof import("@/lib/platform-api/continuity")>(),
  getContinuityTransition: api.get,
  previewContinuityTransition: api.preview,
}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root;
let host: HTMLDivElement;
const detail: ContinuityTransitionResponse = {
  transition: { id: "synthetic-transition", learnerId: "synthetic-learner", kind: "duplicate_review", status: "drafted", version: 3, previewVersion: 0, requiredDecisions: [] },
  decisions: [], receipts: [],
};
beforeEach(() => {
  vi.clearAllMocks();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  api.get.mockResolvedValue({ status: "success", data: detail });
  api.preview.mockResolvedValue({ status: "success", data: detail });
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
async function mount() {
  await act(async () => root.render(<NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}><Transition transitionId="synthetic-transition" /></NextIntlClientProvider>));
}
function button(text: string, scope: ParentNode = host) {
  return [...scope.querySelectorAll("button")].find((node) => node.textContent?.trim() === text)!;
}
describe("Batch 5 safety foundations", () => {
  it("preserves real zero counters but rejects missing and invalid Focus evidence", () => {
    expect(focusCount(0)).toBe(0);
    for (const value of [null, undefined, NaN, Infinity, -1, "0"]) expect(focusCount(value)).toBeNull();
    expect(focusSum(2, 3)).toBe(5);
    expect(focusSum(2, undefined)).toBeNull();
  });
  it("counts only a valid complete entitlement grouping, including a confirmed empty grouping", () => {
    expect(liveFocusEntitlements(null)).toBeNull();
    expect(liveFocusEntitlements({ active: NaN })).toBeNull();
    expect(liveFocusEntitlements({})).toBe(0);
    expect(liveFocusEntitlements({ active: 4, grace: 2, pending: 7 })).toBe(6);
  });
  it("pins the independent workflow source identities", () => {
    expect(WORKFLOW_SOURCE_IDS).toEqual({
      continuity: "family-svc · continuity", continuityTransition: "family-svc · transitions",
      corrections: "learning-svc · corrections", correctionIncident: "learning-svc · incident",
      correctionImpact: "learning-svc · impact-records", correctionReceipts: "learning-svc · receipts",
    });
  });
  it("does not treat a missing transition as a confirmed empty read", async () => {
    api.get.mockResolvedValue({ status: "success", data: { ...detail, transition: null } });
    await mount();
    expect(host.textContent).toContain(messages.paA.batchFive.reason);
    await act(async () => button(messages.paA.batchFive.retry).click());
    expect(api.get).toHaveBeenCalledTimes(2);
  });
  it("provides Retry after a failed initial read", async () => {
    api.get.mockResolvedValueOnce({ status: "error", code: "HTTP_503", error: "Unavailable" });
    await mount();
    expect(host.textContent).toContain(messages.paA.batchFive.reason);
    await act(async () => button(messages.paA.batchFive.retry).click());
    expect(host.textContent).toContain(messages.platformContinuity.detail.previewAction);
  });
  it("confirms a transition mutation with resource and version before dispatch", async () => {
    await mount();
    await act(async () => button(messages.platformContinuity.detail.previewAction).click());
    expect(api.preview).not.toHaveBeenCalled();
    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("synthetic-transition");
    expect(dialog.textContent).toContain("Version 3");
    await act(async () => button(messages.platformContinuity.detail.previewAction, dialog).click());
    expect(api.preview).toHaveBeenCalledWith("synthetic-transition", 3);
  });
  it("locks stale writes until a successful explicit reload", async () => {
    api.preview.mockResolvedValueOnce({ status: "error", code: "STALE_VERSION", error: "Stale version" });
    await mount();
    await act(async () => button(messages.platformContinuity.detail.previewAction).click());
    await act(async () => button(messages.platformContinuity.detail.previewAction, host.querySelector('[role="dialog"]')!).click());
    expect(button(messages.platformContinuity.detail.previewAction).disabled).toBe(true);
    api.get.mockResolvedValueOnce({ status: "error", code: "HTTP_503", error: "Unavailable" });
    await act(async () => button(messages.platformContinuity.detail.reloadLatest).click());
    expect(button(messages.platformContinuity.detail.previewAction).disabled).toBe(true);
    await act(async () => button(messages.platformContinuity.detail.reloadLatest).click());
    expect(button(messages.platformContinuity.detail.previewAction).disabled).toBe(false);
  });
});
