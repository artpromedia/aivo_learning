import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { LessonRegulationSupportsNative } from "@mobile/components/RegulationSupportsNative";

describe("LessonRegulationSupportsNative (AG2-3)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("renders nothing when neither first_then nor visual_timer is requested", () => {
    const ui = render(
      <LessonRegulationSupportsNative
        source={{ supports: ["Read aloud", "Smaller steps"] }}
        firstLabel="Warm up"
        thenLabel="Practice"
        stepKey="s1"
      />,
    );
    expect(ui.queryByTestId("lesson-regulation-supports")).toBeNull();
    expect(ui.queryByTestId("lesson-first-then-strip")).toBeNull();
    expect(ui.queryByTestId("lesson-visual-timer")).toBeNull();
  });

  it("renders first-then strip and non-pressuring visual timer only when requested, and never fails at 0:00", () => {
    const ui = render(
      <LessonRegulationSupportsNative
        source={{ regulationSupports: ["first_then", "visual_timer"] }}
        firstLabel="Practice"
        thenLabel="Check in"
        stepKey="s2"
        plannedSeconds={10}
      />,
    );

    expect(ui.getByTestId("lesson-first-then-strip")).toBeTruthy();
    expect(ui.getByText("Practice")).toBeTruthy();
    expect(ui.getByText("Check in")).toBeTruthy();
    expect(ui.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:00");

    act(() => {
      jest.advanceTimersByTime(4000);
    });
    expect(ui.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:04");

    // Toggle to remaining view (6 seconds left)
    fireEvent.press(ui.getByTestId("lesson-visual-timer-mode-toggle"));
    expect(ui.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:06");

    // Advance past planned duration: stays calmly at 0:00 with a no-rush note, never fails the step
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(ui.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:00");
    expect(ui.getByTestId("lesson-visual-timer-no-rush")).toBeTruthy();
  });

  it("preserves elapsed seconds across an unmount/remount break and resets on the next step (F6)", () => {
    const elapsedByStepRef = { current: {} as Record<string, number> };
    const ui = render(
      <LessonRegulationSupportsNative
        source={{ regulationSupports: ["first_then", "visual_timer"] }}
        firstLabel="Practice"
        thenLabel="Practice"
        stepKey="sess-1:s2"
        elapsedByStepRef={elapsedByStepRef}
      />,
    );

    // Same-word First and Then must not duplicate
    expect(ui.getByTestId("lesson-first-then-strip-first")).toBeTruthy();
    expect(ui.getByText("Finish and celebrate")).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(4000);
    });
    expect(ui.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:04");

    // Simulate TutorStage taking the `onBreak` branch (unmounting the step body)
    ui.unmount();

    // Return from break on the same step: timer resumes from 0:04 instead of restarting at 0:00
    const resumed = render(
      <LessonRegulationSupportsNative
        source={{ regulationSupports: ["first_then", "visual_timer"] }}
        firstLabel="Practice"
        thenLabel="Check in"
        stepKey="sess-1:s2"
        elapsedByStepRef={elapsedByStepRef}
      />,
    );
    expect(resumed.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:04");

    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(resumed.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:06");

    // Advancing to a new step resets to 0:00
    resumed.rerender(
      <LessonRegulationSupportsNative
        source={{ regulationSupports: ["first_then", "visual_timer"] }}
        firstLabel="Check in"
        thenLabel={null}
        stepKey="sess-1:s3"
        elapsedByStepRef={elapsedByStepRef}
      />,
    );
    expect(resumed.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:00");
  });
});
