// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ProfileRecommendation } from "@/lib/api/recommendation-approvals";
import { DifficultyDecisionForm } from "./DifficultyDecisionForm";

const { write } = vi.hoisted(() => ({ write: vi.fn() }));
vi.mock("@/lib/api/wire/transport", () => ({ viaServiceWrite: write }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (key: string, values?: { from: string; to: string }) =>
  values ? `${values.from} to ${values.to}` : key }));

const recommendation: ProfileRecommendation = {
  id: "rec-1", learnerId: "learner-1", type: "delivery_level_change", title: "Math", parentSummary: "Building fluency",
  currentValue: "4", proposedValue: { from: "4", to: "5" }, confidence: 0.85,
  status: "PENDING", safety: { requiresParentApproval: true, affectsIEP: false, affectsInstructionalAccess: true, reversible: true },
  createdAt: "2026-10-01", updatedAt: "2026-10-01", difficultyDecision: { canDecide: true, rule: "district_teacher_or_parent" },
};

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it.each([
  ["accept", "accept", "APPLIED"],
  ["extraExamples", "amend", "AMENDED"],
  ["decline", "decline", "DECLINED"],
])("submits %s with adult context and waits for a confirmed decision", async (choice, endpoint, status) => {
  write.mockResolvedValue({ status: "success", data: { ...recommendation, status } });
  render(<DifficultyDecisionForm recommendation={recommendation} reload={() => {}} />);
  expect(screen.getByText("4 to 5")).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: choice } });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Allow time for reading" } });
  fireEvent.click(screen.getByRole("button", { name: "submit" }));
  await screen.findByText("saved");
  expect(write.mock.calls[0]?.slice(0, 3)).toEqual(["recommendations", `/api/recommendations/rec-1/${endpoint}`, {
    method: "POST", body: { context: { freeText: "Allow time for reading" }, ...(choice === "extraExamples"
      ? { variation: { kind: "same_level_with_supports", addedSupports: ["extra_worked_examples"] } } : {}) },
  }]);
});

it("does not offer a decision to an adult with read-only access", () => {
  render(<DifficultyDecisionForm recommendation={{ ...recommendation, difficultyDecision: { canDecide: false, rule: "district_teacher_or_parent" } }} reload={() => {}} />);
  expect(screen.getByText("forbidden")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});

it("keeps failed writes retryable without reporting that the decision was recorded", async () => {
  write.mockResolvedValue({ status: "success", data: null });
  render(<DifficultyDecisionForm recommendation={recommendation} reload={() => {}} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "smallerStep" } });
  fireEvent.click(screen.getByRole("button", { name: "submit" }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("failed"));
  expect(screen.queryByText("saved")).toBeNull();
});

it("does not confirm an approval when the server reports a decline", async () => {
  write.mockResolvedValue({ status: "success", data: { ...recommendation, status: "DECLINED" } });
  render(<DifficultyDecisionForm recommendation={recommendation} reload={() => {}} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "accept" } });
  fireEvent.click(screen.getByRole("button", { name: "submit" }));
  await screen.findByRole("alert");
  expect(screen.queryByText("saved")).toBeNull();
});

it("records a follow-up decline while displaying the standing approval", async () => {
  const approved = {
    ...recommendation,
    status: "APPLIED" as const,
    difficultyDecision: { canDecide: false, canRecordFollowUp: true, rule: "district_teacher_or_parent" },
  };
  const followUp = {
    actorId: "parent-1",
    actorRole: "parent",
    responseType: "decline",
    context: { freeText: "Review the pacing after the next lesson." },
    recordedAt: "2026-10-02T12:00:00Z",
    approvalStood: true,
  };
  write.mockImplementation((_service, _path, _request, map) => Promise.resolve({
    status: "success",
    data: map({ recommendation: approved, approvalStands: true, followUpResponses: [followUp] }),
  }));

  render(<DifficultyDecisionForm recommendation={approved} reload={() => {}} />);
  expect(screen.queryByRole("combobox")).toBeNull();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: followUp.context.freeText } });
  fireEvent.click(screen.getByRole("button", { name: "recordFollowUp" }));
  expect(await screen.findByText(followUp.context.freeText)).toBeTruthy();
  expect(screen.getByText("approvalStands")).toBeTruthy();
  expect(write.mock.calls[0]?.slice(0, 3)).toEqual([
    "recommendations", "/api/recommendations/rec-1/decline",
    { method: "POST", body: { context: { freeText: followUp.context.freeText } } },
  ]);
});
