// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import { CollaborationLimitsClient } from "@/app/platform/collaboration-limits/CollaborationLimitsClient";
import { getContractCollaborationLimits, setContractCollaborationLimits } from "@/lib/platform-api";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/platform-api", () => ({
  getContractCollaborationLimits: vi.fn(),
  setContractCollaborationLimits: vi.fn(),
}));
vi.mock("@/components/auth/StepUpDialog", () => ({
  StepUpDialog: ({ operation, onElevated }: { operation: string; onElevated: (token: string) => void }) =>
    <button data-operation={operation} onClick={() => onElevated("limits-grant")}>Grant</button>,
}));
let root: Root | null = null;
let host: HTMLDivElement | null = null;
const operator = { name: "Synthetic Operator", email: "synthetic@example.test", initials: "SO" };
const contract = {
  contractId: "synthetic-contract", organizationName: "Synthetic Organization",
  collaborationLimitsProvisioned: true, contractVersion: "v1",
  limits: { parentsPerLearner: 2, caregiversPerLearner: 2, parentInvitedTherapistsPerLearner: 1, parentInvitedTeachersPerLearner: 1 },
  allow: { allowParentInvitations: true, allowCaregiverInvitations: true, allowTeacherInvitations: true, allowTherapistInvitations: true },
};
afterEach(() => {
  act(() => root?.unmount());
  host?.remove(); host = null; root = null;
  vi.unstubAllGlobals(); vi.clearAllMocks();
});
async function mount(node: ReactNode) {
  host = document.createElement("div"); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>{node}</NextIntlClientProvider>));
  return host;
}
async function click(text: string, within: ParentNode = document) {
  const button = Array.from(within.querySelectorAll("button")).find((b) => b.textContent?.trim() === text);
  expect(button, text).toBeDefined();
  await act(async () => button!.click());
}
async function input(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function response(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

describe("collaboration limits confirmation", () => {
  async function load(provisioned = true, canManage = true) {
    vi.mocked(getContractCollaborationLimits).mockResolvedValue({ status: "success", data: { ...contract, collaborationLimitsProvisioned: provisioned } });
    const el = await mount(<CollaborationLimitsClient canManage={canManage} operator={operator} />);
    await input(el.querySelector('input[aria-label="Enterprise contract ID"]')!, contract.contractId);
    await click("Load");
    await input(el.querySelector("textarea")!, "Synthetic justification");
    return el;
  }
  it.each(["", "abcd", " ".repeat(10), "x".repeat(1001)])("blocks submission with an invalid required reason", async (reason) => {
    const el = await load();
    await input(el.querySelector("textarea")!, reason);
    await click("Save limits");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(setContractCollaborationLimits).not.toHaveBeenCalled();
    const field = el.querySelector("textarea")!;
    expect(field.required).toBe(true);
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toContain("collaboration-reason-error");
    expect(el.querySelector("#collaboration-reason-error")?.textContent).toContain("5–1000");
    expect(el.querySelector("#collaboration-reason-count")?.textContent).toContain(String(reason.length));
  });
  it("validates an optional reference and sends it when present", async () => {
    const el = await load();
    const reference = el.querySelector<HTMLInputElement>("#collaboration-reference")!;
    await input(reference, "x".repeat(129));
    await click("Save limits");
    expect(setContractCollaborationLimits).not.toHaveBeenCalled();
    expect(reference.getAttribute("aria-invalid")).toBe("true");
    await input(reference, "CHANGE-42");
    vi.mocked(setContractCollaborationLimits).mockResolvedValue({ status: "success", data: contract });
    await click("Save limits");
    await click("Save limits", document.querySelector('[role="dialog"]')!);
    expect(setContractCollaborationLimits).toHaveBeenCalledWith(contract.contractId, expect.objectContaining({ reference: "CHANGE-42" }), undefined, expect.any(String));
    expect(el.textContent).toContain("Receipt unavailable");
  });
  it("elevates collaboration limits under its registered operation with the same action key and renders its receipt", async () => {
    const el = await load();
    vi.mocked(setContractCollaborationLimits)
      .mockResolvedValueOnce({ status: "error", error: "step_up_required", operation: "contract.collaboration_limits.write", scope: "config:update" })
      .mockResolvedValueOnce({ status: "success", data: { ...contract, receipt: {
        operationId: "limits-operation-1", actionKey: "contract.collaboration_limits.write",
        actor: { id: "hidden-actor", displayName: null }, at: "2026-11-02T00:00:00Z",
        result: "ok", auditStatus: "confirmed", deliveryStatus: "delivered",
      } } });
    await click("Save limits");
    await click("Save limits", document.querySelector('[role="dialog"]')!);
    expect(el.querySelector('[data-operation="contract.collaboration_limits.write"]')).not.toBeNull();
    await click("Grant");
    const [first, retry] = vi.mocked(setContractCollaborationLimits).mock.calls;
    expect(first[2]).toBeUndefined();
    expect(retry[2]).toBe("limits-grant");
    expect(first[3]).toBeTruthy();
    expect(retry[3]).toBe(first[3]);
    expect(first[1]).toEqual(retry[1]);
    expect(setContractCollaborationLimits).toHaveBeenCalledTimes(2);
    expect(el.textContent).toContain("limits-operation-1");
    expect(el.textContent).toContain("Actor name not recorded");
    expect(el.textContent).toContain("Delivered");
    expect(el.textContent).not.toContain("hidden-actor");
  });
  it.each(["reason_required", "invalid_reference", "effective_date_in_future", "invalid_effective_date", "limit_required", "invalid_limit", "contract_not_found"] as const)("maps backend %s into localized inline feedback", async (code) => {
    const el = await load();
    vi.mocked(setContractCollaborationLimits).mockResolvedValue({ status: "error", error: code, code, httpStatus: 400 });
    await click("Save limits");
    await click("Save limits", document.querySelector('[role="dialog"]')!);
    expect(el.textContent).toContain(messages.platformMutations.errors[code]);
    if (code === "reason_required") expect(el.querySelector("textarea")?.getAttribute("aria-invalid")).toBe("true");
    if (code === "invalid_reference") expect(el.querySelector("#collaboration-reference")?.getAttribute("aria-invalid")).toBe("true");
    expect(el.textContent).not.toContain("Collaboration limits provisioned.");
  });
  it("does not mutate before confirmation; cancellation preserves the draft", async () => {
    const el = await load();
    await input(el.querySelector('input[aria-label="Parents / guardians per learner"]')!, "4");
    await click("Save limits");
    expect(setContractCollaborationLimits).not.toHaveBeenCalled();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("2 → 4");
    expect(dialog.textContent).toContain(contract.contractId);
    await click("Cancel", dialog);
    expect((el.querySelector('input[aria-label="Parents / guardians per learner"]') as HTMLInputElement).value).toBe("4");
    await click("Save limits");
    vi.mocked(setContractCollaborationLimits).mockResolvedValue({ status: "success", data: { ...contract, limits: { ...contract.limits, parentsPerLearner: 4 } } });
    await click("Save limits", document.querySelector('[role="dialog"]')!);
    expect(setContractCollaborationLimits).toHaveBeenCalledWith(contract.contractId, { limits: { ...contract.limits, parentsPerLearner: 4 }, allow: contract.allow, contractVersion: "v1", reason: "Synthetic justification", reference: undefined }, undefined, expect.any(String));
    expect(el.textContent).toContain("Collaboration limits provisioned.");
  });
  it("leaves a failed confirmation open without success and allows retry", async () => {
    await load();
    vi.mocked(setContractCollaborationLimits).mockResolvedValue({ status: "error", error: "HTTP_503" });
    await click("Save limits");
    await click("Save limits", document.querySelector('[role="dialog"]')!);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.body.textContent).toContain("Could not save.");
    expect(document.body.textContent).not.toContain("Collaboration limits provisioned.");
  });
  it("renders unprovisioned limits as unset and refuses an incomplete save", async () => {
    const el = await load(false);
    for (const field of el.querySelectorAll<HTMLInputElement>('input[type="number"]')) expect(field.value).toBe("");
    await click("Save limits");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(el.textContent).toContain("Set a number or Unlimited");
    expect(el.textContent).not.toContain(messages.paA.collaborationLimits.failedLoad);
    expect(setContractCollaborationLimits).not.toHaveBeenCalled();
  });
  it("does not allow editing or saving with read-only access", async () => {
    const el = await load(true, false);
    for (const field of el.querySelectorAll<HTMLInputElement>('input[type="number"]')) expect(field.disabled).toBe(true);
    await click("Save limits");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(setContractCollaborationLimits).not.toHaveBeenCalled();
  });
  it("shows a failed source instead of editable empty limits", async () => {
    vi.mocked(getContractCollaborationLimits).mockResolvedValue({ status: "error", error: "HTTP_403" });
    const el = await mount(<CollaborationLimitsClient canManage operator={operator} />);
    await input(el.querySelector('input[aria-label="Enterprise contract ID"]')!, contract.contractId);
    await click("Load");
    expect(el.textContent).toContain("No limits are available.");
    expect(el.querySelector('input[type="number"]')).toBeNull();
  });
});
