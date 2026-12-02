// @vitest-environment jsdom
/**
 * Teacher "Recommendations · you decide" (Adult & Admin Console).
 *
 *   • quiet surface: an unavailable recommendation service renders nothing;
 *   • Accept writes the SAME decision the parent card writes and confirms
 *     with the design's "queued for the next lesson plan." plus a review link
 *     (never an undo we do not have);
 *   • "Not now" declines with a decision record that carries the requested
 *     two-week window, and only PROMISES the two weeks when the decided row
 *     comes back with a live suppression window;
 *   • a failed decision keeps the buttons and toasts — never a fake outcome.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ProfileRecommendation } from "@/lib/api/recommendation-approvals";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const toastSpy = vi.fn();
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

const listPending = vi.fn();
const decide = vi.fn();
const dismiss = vi.fn();
const inviteParent = vi.fn();
const getDistrictBrainReview = vi.fn();
const approveDistrictBrainReview = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/api")>(),
  inviteParent: (...args: unknown[]) => inviteParent(...args),
  getDistrictBrainReview: (...args: unknown[]) => getDistrictBrainReview(...args),
  approveDistrictBrainReview: (...args: unknown[]) => approveDistrictBrainReview(...args),
}));
vi.mock("@/lib/api/recommendation-approvals", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/recommendation-approvals")>(
    "@/lib/api/recommendation-approvals",
  );
  return {
    ...actual,
    listPendingProfileRecommendations: () => listPending(),
    decideProfileRecommendation: (...args: unknown[]) => decide(...args),
    dismissProfileRecommendationForNow: (...args: unknown[]) => dismiss(...args),
  };
});

import { TeacherRecommendationDecisions } from "./TeacherRecommendationDecisions";
import { DistrictBrainReview } from "./DistrictBrainReview";

const REC: ProfileRecommendation = {
  id: "rec-1",
  learnerId: "learner-1",
  type: "delivery_level_change",
  title: "Re-teach add-within-5 with the ten frame",
  parentSummary: "Two solve-together steps this week.",
  teacherSummary: "Two solve-together steps this week; concept gap from the re-teach ledger.",
  currentValue: "K",
  proposedValue: "K",
  confidence: 0.86,
  safety: {
    requiresParentApproval: true,
    affectsIEP: false,
    affectsInstructionalAccess: false,
    reversible: true,
  },
  status: "PENDING",
  createdAt: "2026-08-05T10:00:00.000Z",
  updatedAt: "2026-08-05T10:00:00.000Z",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function render(ui: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(ui);
  });
  return container;
}

function button(label: string): HTMLButtonElement {
  const found = [...(container?.querySelectorAll("button") ?? [])].find(
    (b) => (b.textContent ?? "").trim() === label,
  );
  if (!found) throw new Error(`No button labelled ${label}`);
  return found as HTMLButtonElement;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});

describe("TeacherRecommendationDecisions", () => {
  it("keeps placement parent-only and submits a learner-scoped parent invitation", async () => {
    listPending.mockResolvedValue({ status: "success", data: [{
      ...REC, proposedValue: { changeKind: "placement_probe_consent" },
    }] });
    inviteParent.mockResolvedValue({ status: "success", data: { sent: true, emailDelivery: "failed" } });
    const el = await render(<TeacherRecommendationDecisions learnerId="learner-1" canInvitePlacementParent />);
    expect(el.textContent).toContain("Parent consent needed");
    // The adaptive-persona journey finds a recommendation by this hook.
    expect(
      [...el.querySelectorAll('[data-testid="recommendation-title"]')].map((node) => node.textContent?.trim()),
    ).toEqual(["Re-teach add-within-5 with the ten frame"]);
    expect([...el.querySelectorAll("button")].map((control) => control.textContent)).toEqual(["Invite parent"]);
    await act(async () => button("Invite parent").click());
    const field = el.querySelector<HTMLInputElement>('input[type="email"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "parent@example.test");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("Send invitation").click());
    expect(inviteParent).toHaveBeenCalledWith({ learnerId: "learner-1", parentEmail: "parent@example.test" });
    expect(el.querySelector('[role="status"]')?.textContent).toContain("Email delivery could not be confirmed.");
    expect(decide).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("requires both confirmations, then accepts only a newer canonical approval", async () => {
    getDistrictBrainReview.mockResolvedValue({ status: "success", data: {
      learnerId: "learner-1", version: 3, approvalStatus: "pending_parent_review",
    } });
    approveDistrictBrainReview.mockResolvedValueOnce({ status: "success", data: {
      learnerId: "learner-1", version: 3, approvalStatus: "approved",
    } }).mockResolvedValueOnce({ status: "success", data: {
      learnerId: "learner-1", version: 4, approvalStatus: "approved",
    } });
    const el = await render(<DistrictBrainReview learnerId="learner-1" />);
    const [authorized, raised] = [...el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(button("Approve Virtual Brain").disabled).toBe(true);
    await act(async () => authorized.click());
    expect(button("Approve Virtual Brain").disabled).toBe(true);
    await act(async () => raised.click());
    await act(async () => button("Approve Virtual Brain").click());
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Approval could not be confirmed.");
    expect(el.querySelector('[data-testid="district-brain-approved"]')).toBeNull();
    await act(async () => button("Approve Virtual Brain").click());
    expect(approveDistrictBrainReview).toHaveBeenLastCalledWith("learner-1", 3);
    expect(el.querySelector('[data-testid="district-brain-approved"]')?.getAttribute("data-brain-version")).toBe("4");
  });

  it("keeps approval unavailable when the canonical review denies access", async () => {
    getDistrictBrainReview.mockResolvedValue({ status: "error", error: { code: "DISTRICT_REVIEW_NOT_AVAILABLE" } });
    const el = await render(<DistrictBrainReview learnerId="learner-1" />);
    expect(el.textContent).toContain("Virtual Brain review is unavailable for this learner.");
    expect(el.querySelector("button")).toBeNull();
    expect(approveDistrictBrainReview).not.toHaveBeenCalled();
  });

  it("renders nothing when the recommendation service is UNCONFIGURED (PGlite topology)", async () => {
    listPending.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "off" } });
    const el = await render(<TeacherRecommendationDecisions learnerId="learner-1" />);
    expect(el.textContent).toBe("");
  });

  it("renders the honest unavailable card on an outage — never silence or empty copy", async () => {
    listPending.mockResolvedValue({
      status: "error",
      error: {
        code: "RECOMMENDATIONS_UNAVAILABLE",
        message: "Recommendations are unavailable right now.",
        ref: "AIVO-REC-503",
      },
    });
    const el = await render(<TeacherRecommendationDecisions learnerId="learner-1" />);
    const text = el.textContent ?? "";
    expect(text).toContain("Recommendations can't be reached");
    expect(text).toContain("AIVO-REC-503");
    expect(text).not.toContain("Recommendations · you decide");
  });

  it("shows the teacher projection with a worded confidence, not a bare number", async () => {
    listPending.mockResolvedValue({ status: "success", data: [REC] });
    const el = await render(<TeacherRecommendationDecisions learnerId="learner-1" />);
    const text = el.textContent ?? "";
    expect(text).toContain("Recommendations · you decide");
    expect(text).toContain("Two solve-together steps this week; concept gap from the re-teach ledger.");
    expect(text).toContain("Aivo is confident in this");
  });

  it("Accept records the decision and confirms with the lesson-plan copy plus a review link", async () => {
    listPending.mockResolvedValue({ status: "success", data: [REC] });
    decide.mockResolvedValue({ status: "success", data: { ...REC, status: "APPROVED" } });
    const el = await render(<TeacherRecommendationDecisions learnerId="learner-1" />);
    await act(async () => {
      button("Accept").click();
    });
    expect(decide).toHaveBeenCalledWith("rec-1", "accept");
    const text = el.textContent ?? "";
    expect(text).toContain("Accepted — queued for the next lesson plan.");
    expect(text).toContain("Review in Curriculum");
    expect(el.querySelector("a")?.getAttribute("href")).toBe("/teacher/syllabus");
    // The prototype's undo promise is deliberately not shipped.
    expect(text).not.toContain("undo");
  });

  it("'Not now' promises two weeks only when the server returns a live window", async () => {
    listPending.mockResolvedValue({ status: "success", data: [REC] });
    dismiss.mockResolvedValue({
      status: "success",
      data: { ...REC, status: "DECLINED", cooldownUntil: "2099-01-01T00:00:00.000Z" },
    });
    const el = await render(<TeacherRecommendationDecisions learnerId="learner-1" />);
    await act(async () => {
      button("Not now").click();
    });
    expect(dismiss).toHaveBeenCalledWith("rec-1");
    expect(el.textContent).toContain("Not now — Aivo will not re-suggest for 2 weeks.");
  });

  it("'Not now' falls back to the recorded-decision copy without a server window", async () => {
    listPending.mockResolvedValue({ status: "success", data: [REC] });
    dismiss.mockResolvedValue({ status: "success", data: { ...REC, status: "DECLINED" } });
    const el = await render(<TeacherRecommendationDecisions learnerId="learner-1" />);
    await act(async () => {
      button("Not now").click();
    });
    const text = el.textContent ?? "";
    expect(text).toContain("Not now — your decision is recorded and this suggestion is closed.");
    expect(text).not.toContain("2 weeks");
  });

  it("a failed decision toasts and keeps the choice open", async () => {
    listPending.mockResolvedValue({ status: "success", data: [REC] });
    decide.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "boom" } });
    const el = await render(<TeacherRecommendationDecisions learnerId="learner-1" />);
    await act(async () => {
      button("Accept").click();
    });
    expect(toastSpy).toHaveBeenCalled();
    expect(el.textContent).not.toContain("Accepted — queued for the next lesson plan.");
    expect(button("Accept")).toBeTruthy();
  });
});
