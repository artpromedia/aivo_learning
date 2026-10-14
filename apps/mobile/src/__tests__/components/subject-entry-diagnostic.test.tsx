import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { SubjectEntryDiagnostic } from "@mobile/components/SubjectEntryDiagnostic";
import { useSubjectEntryDiagnostic } from "@/lib/lesson-shell/useSubjectEntryDiagnostic";

jest.mock("@/lib/lesson-shell/useSubjectEntryDiagnostic", () => ({
  useSubjectEntryDiagnostic: jest.fn(),
}));
jest.mock("@mobile/components/SwitchScan", () => ({
  ScanTarget: ({ children }: any) => children,
}));
const hook = useSubjectEntryDiagnostic as jest.Mock;
const entry = {
  status: "IN_PROGRESS",
  prompt: "Describe a pattern",
  objective: "Compare patterns",
  accommodationRule: "Use your communication method",
};

test("native optional work sample sends partner attribution, not a score", () => {
  const submit = jest.fn();
  hook.mockReturnValue({ entry, submit });
  render(<SubjectEntryDiagnostic sessionId="session" />);
  expect(screen.queryByLabelText("Work sample or transcription")).toBeNull();
  fireEvent.press(screen.getByText("Optional one-task check"));
  fireEvent.changeText(
    screen.getByLabelText("Work sample or transcription"),
    "Learner words",
  );
  fireEvent.press(screen.getByText("A partner transcribed my response"));
  fireEvent.press(screen.getByText("Save for review"));
  expect(submit).toHaveBeenCalledWith("Learner words", "partner_transcribed");
});

test("native outage is retryable without a false completion; saved work promises review only", () => {
  hook.mockReturnValue({ error: true, retry: jest.fn() });
  const view = render(<SubjectEntryDiagnostic sessionId="session" />);
  expect(screen.getByText(/keep learning with support/)).toBeTruthy();
  expect(screen.queryByText(/saved for review/)).toBeNull();
  hook.mockReturnValue({ entry: { ...entry, status: "COMPLETED" } });
  view.rerender(<SubjectEntryDiagnostic sessionId="session" />);
  expect(
    screen.getByText(
      "Work sample saved for review. No grade or diagnosis has been assigned.",
    ),
  ).toBeTruthy();
});
