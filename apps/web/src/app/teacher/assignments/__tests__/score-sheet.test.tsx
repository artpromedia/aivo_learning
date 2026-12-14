// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import TeacherAssignmentsPage from "../page";

const { save, toast } = vi.hoisted(() => ({ save: vi.fn(), toast: vi.fn() }));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ number: (value: number) => value.toLocaleString("en-US") }),
}));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/components/teacher/AdaptiveAssignmentsSection", () => ({ AdaptiveAssignmentsSection: () => null }));
vi.mock("@/lib/api", () => {
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  const assignment = { id: "asg", title: "Quiz", maxPoints: 20, status: "published" };
  return {
    listGradeCategories: () => ok([]),
    listGradeAssignments: () => ok([assignment]),
    getPointsGradebook: () => ok({ categories: [], learners: [] }),
    getGradePolicy: () => ok({ weightMode: "relative", source: "default" }),
    getAssignmentScores: () => ok({
      assignment: { ...assignment, scoreVersion: "sheet-1" },
      scores: [{ learnerId: "learner", name: "Sam", pointsEarned: 12, notes: "Keep this" }],
    }),
    saveAssignmentScores: save,
  };
});
afterEach(cleanup);

it("keeps a points-only edit open on a conflict or incomplete receipt and confirms the exact saved count", async () => {
  save.mockResolvedValueOnce({ status: "error", error: { code: "version_conflict" } })
    .mockResolvedValueOnce({ status: "success", data: { saved: 0 } })
    .mockResolvedValueOnce({ status: "success", data: { saved: 1 } });
  render(<TeacherAssignmentsPage />);
  fireEvent.click(await screen.findByText("enterScores"));
  const input = await screen.findByDisplayValue("12");
  fireEvent.change(input, { target: { value: "16" } });
  for (const count of [1, 2]) {
    fireEvent.click(screen.getByText("saveScores"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(count));
    expect(toast).toHaveBeenLastCalledWith("validation.saveFailed", { tone: "error" });
    expect(screen.getByDisplayValue("16")).toBe(input);
    expect(save).toHaveBeenLastCalledWith("asg", [{ learnerId: "learner", pointsEarned: 16 }], { ifMatch: "sheet-1" });
  }
  fireEvent.click(screen.getByText("saveScores"));
  await waitFor(() => expect(screen.queryByText("saveScores")).toBeNull());
  expect(toast).toHaveBeenLastCalledWith("validation.looksGood", { tone: "success" });
});
