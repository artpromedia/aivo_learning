import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { HomeworkReviewButton, TeacherHomeworkReviews } from "@mobile/components/HomeworkOversightReview";
import { api } from "@mobile/shared";
import { LocaleProvider } from "@mobile/i18n";
import { getHomeworkOversight } from "@/lib/api/homework-oversight";

jest.mock("@mobile/shared", () => ({ api: { getHomeworkArtifact: jest.fn(), listHomework: jest.fn() }, useResult: jest.requireActual("@/lib/api/useResult").useResult }));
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

it("loads shared worksheets for the selected learner and keeps a teacher review read-only", async () => {
  (api.listHomework as jest.Mock).mockResolvedValue({ status: "success", data: [
    { id: "shared-item", subject: "Reading", createdAt: "2026-11-27" },
  ] });
  (getHomeworkOversight as jest.Mock).mockResolvedValue({
    status: "success", data: { assignmentId: "shared-item", createdAt: "2026-11-27", hasPhoto: false,
      problems: ["Read the first paragraph."], sessions: [], sharedWithTeachers: true,
      balance: { state: "limited", remainingSeconds: 600 } },
  });
  render(<TeacherHomeworkReviews learnerId="selected-learner" />);
  expect(await screen.findByText(/Reading/)).toBeTruthy();
  expect(api.listHomework).toHaveBeenCalledWith("selected-learner");
  fireEvent.press(screen.getByRole("button", { name: "Review homework" }));
  expect(await screen.findByText(/Read the first paragraph/)).toBeTruthy();
  expect(getHomeworkOversight).toHaveBeenCalledWith("shared-item");
  expect(screen.queryByText(/minutes left|Stop sharing|Share this worksheet/)).toBeNull();
});

it("distinguishes a failed linked-teacher read from a successful empty shared list on retry", async () => {
  (api.listHomework as jest.Mock)
    .mockResolvedValueOnce({ status: "error", error: { code: "learner_access_denied" } })
    .mockResolvedValueOnce({ status: "error", error: { code: "SVC_503" } })
    .mockResolvedValueOnce({ status: "success", data: [] });
  render(<TeacherHomeworkReviews learnerId="learner-without-uploads" />);
  expect(await screen.findByText("This homework has not been shared with you.")).toBeTruthy();
  expect(screen.queryByText("The family has not shared any homework yet.")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Homework could not be loaded.")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("The family has not shared any homework yet.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Review homework" })).toBeNull();
});

it("shows access denial if sharing ends before the teacher opens the worksheet", async () => {
  (api.listHomework as jest.Mock).mockResolvedValue({ status: "success", data: [
    { id: "revoked-item", subject: "Art", createdAt: "2026-11-27" },
  ] });
  (getHomeworkOversight as jest.Mock).mockResolvedValue({ status: "error", error: { code: "SVC_403" } });
  render(<TeacherHomeworkReviews learnerId="learner" />);
  fireEvent.press(await screen.findByRole("button", { name: "Review homework" }));
  expect(await screen.findByText("This homework has not been shared with you.")).toBeTruthy();
  expect(screen.queryByRole("header", { name: "Help given" })).toBeNull();
});

it("shows the Spanish unlimited allowance from the shared catalog", async () => {
  (getHomeworkOversight as jest.Mock).mockResolvedValue({ status: "success", data: {
    assignmentId: "item", createdAt: "2026-11-27", hasPhoto: false, sharedWithTeachers: false,
    problems: [], sessions: [], balance: { state: "unlimited", remainingSeconds: null },
  } });
  render(<LocaleProvider initialLocale="es"><HomeworkReviewButton assignmentId="item" /></LocaleProvider>);
  fireEvent.press(screen.getByRole("button", { name: "Revisar tarea" }));
  expect(await screen.findByText("Minutos disponibles este mes · Sin límite")).toBeTruthy();
});
