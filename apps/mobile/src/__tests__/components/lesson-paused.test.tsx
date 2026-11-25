import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { LocaleProvider } from "@mobile/i18n";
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

test("shows the paused message and recovery actions in the learner's language", () => {
  const onResume = jest.fn();
  render(
    <LocaleProvider initialLocale="es">
      <LessonPausedScreenNative
        resume={{ sessionId: "sesión-1", lessonTitle: "Fracciones" }}
        onResume={onResume}
        onRetry={jest.fn()}
        onBack={jest.fn()}
      />
    </LocaleProvider>,
  );

  expect(screen.getByText("Las lecciones están en pausa por ahora")).toBeTruthy();
  expect(screen.getByText("Tu trabajo guardado está a salvo.")).toBeTruthy();
  fireEvent.press(screen.getAllByRole("button", { name: "Continúa con Fracciones" })[1]!);
  expect(onResume).toHaveBeenCalledWith("sesión-1");
  expect(screen.getAllByRole("button", { name: "Intentar de nuevo" }).length).toBeGreaterThan(0);
  expect(screen.getAllByRole("button", { name: "Volver a Hoy" }).length).toBeGreaterThan(0);
});
