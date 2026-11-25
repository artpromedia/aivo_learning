import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { LessonPausedScreenNative } from "@mobile/components/LessonPausedScreenNative";

test("native paused lesson screen offers resume only for a saved session and keeps manual recovery actions", () => {
  const onResume = jest.fn();
  const onRetry = jest.fn();
  const onBack = jest.fn();
  render(
    <LessonPausedScreenNative
      resume={{ sessionId: "session-1", lessonTitle: "Fractions" }}
      onResume={onResume}
      onRetry={onRetry}
      onBack={onBack}
    />,
  );

  expect(screen.getByText("Lessons are paused for now")).toBeTruthy();
  expect(screen.getByText("Your saved work is safe.")).toBeTruthy();
  fireEvent.press(screen.getAllByRole("button", { name: "Keep going with Fractions" })[1]!);
  fireEvent.press(screen.getAllByRole("button", { name: "Try again" })[1]!);
  fireEvent.press(screen.getAllByRole("button", { name: "Back to Today" })[1]!);
  expect(onResume).toHaveBeenCalledWith("session-1");
  expect(onRetry).toHaveBeenCalledTimes(1);
  expect(onBack).toHaveBeenCalledTimes(1);
});

test("native paused lesson screen does not invent a resume action without saved work", () => {
  render(
    <LessonPausedScreenNative
      resume={null}
      onResume={jest.fn()}
      onRetry={jest.fn()}
      onBack={jest.fn()}
    />,
  );
  expect(screen.queryByRole("button", { name: /Keep going with/ })).toBeNull();
  expect(screen.getAllByRole("button", { name: "Try again" }).length).toBeGreaterThan(0);
  expect(screen.getAllByRole("button", { name: "Back to Today" }).length).toBeGreaterThan(0);
});
