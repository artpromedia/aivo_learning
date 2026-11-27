import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { HomeworkReviewButton } from "@mobile/components/HomeworkOversightReview";
import { getHomeworkOversight } from "@/lib/api/homework-oversight";

jest.mock("@mobile/i18n", () => ({ useLocale: () => ({ locale: "en" }) }));
jest.mock("@mobile/shared", () => ({ api: { getHomeworkArtifact: jest.fn() }, useResult: jest.requireActual("@/lib/api/useResult").useResult }));
jest.mock("@/lib/api/homework-oversight", () => ({ ...jest.requireActual("@/lib/api/homework-oversight"), getHomeworkOversight: jest.fn() }));
it("opens a teacher review with the recorded help and no family balance or sharing controls", async () => {
  (getHomeworkOversight as jest.Mock).mockResolvedValue({ status: "success", data: {
    assignmentId: "item", createdAt: "2026-11-27", hasPhoto: false, sharedWithTeachers: true,
    problems: ["Group the blocks."], balance: null, sessions: [{ id: "s1", startedAt: "2026-11-27", hints: [{ item: "1", text: "Try a smaller group." }], solutionReveals: 0 }],
  } });
  render(<HomeworkReviewButton assignmentId="item" />);
  fireEvent.press(screen.getByRole("button", { name: "Review homework" }));
  expect(await screen.findByText(/Group the blocks/)).toBeTruthy();
  expect(screen.getByText(/Try a smaller group/)).toBeTruthy();
  expect(screen.getByText("No solution was shown.")).toBeTruthy();
  expect(screen.queryByText(/minutes left|Stop sharing/)).toBeNull();
  expect(getHomeworkOversight).toHaveBeenCalledWith("item");
});
